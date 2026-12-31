import { Image } from "expo-image";
import { type ComponentRef, useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import type { PageData } from "../lib/backend";
import { select, tap } from "../lib/haptics";
import { elevation, font, glassSurface, radius, space, useColors } from "../theme";
import { cursorPointer, IconButton, T } from "./ui";

/**
 * Apple Books / GoodNotes-style interactive page scrubber bar.
 * Drag finger or mouse along the track to glide across 50+ slides effortlessly with a live thumbnail preview bubble.
 */
export function PageScrubber({
  pages,
  currentPage,
  slideTitleFor,
  onJump,
  onPressCounter,
  compact = false,
  trailing,
}: {
  pages: PageData[];
  currentPage: number;
  slideTitleFor?: (pageNo: number) => string;
  onJump: (pageNo: number) => void;
  onPressCounter?: () => void;
  compact?: boolean;
  trailing?: React.ReactNode;
}) {
  const c = useColors();
  const total = pages.length;
  const [trackW, setTrackW] = useState(0);
  const [scrubPage, setScrubPage] = useState<number | null>(null);
  const trackRef = useRef<ComponentRef<typeof View>>(null);
  const trackRectRef = useRef<{ left: number; width: number }>({ left: 0, width: 0 });
  const draggingRef = useRef(false);
  const lastScrubRef = useRef(currentPage);

  const displayPage = scrubPage ?? currentPage;
  const ratio = total <= 1 ? 0 : Math.max(0, Math.min(1, (displayPage - 1) / (total - 1)));

  const pageFromClientX = useCallback(
    (clientX: number): number => {
      const { left, width } = trackRectRef.current;
      if (width <= 0 || total <= 1) return 1;
      const pct = Math.max(0, Math.min(1, (clientX - left) / width));
      return Math.max(1, Math.min(total, Math.round(pct * (total - 1)) + 1));
    },
    [total],
  );

  const measureTrackWeb = useCallback(() => {
    if (Platform.OS !== "web") return;
    const node = trackRef.current as unknown as HTMLElement | null;
    if (node && typeof node.getBoundingClientRect === "function") {
      const r = node.getBoundingClientRect();
      trackRectRef.current = { left: r.left, width: r.width };
    }
  }, []);

  // Web pointer/touch drag handling for buttery-smooth scrubbing on iPad Safari, iPhone & Mac
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = trackRef.current as unknown as HTMLElement | null;
    if (!node) return;

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      measureTrackWeb();
      draggingRef.current = true;
      try {
        node.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const p = pageFromClientX(e.clientX);
      lastScrubRef.current = p;
      setScrubPage(p);
    };

    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      const p = pageFromClientX(e.clientX);
      if (p !== lastScrubRef.current) {
        lastScrubRef.current = p;
        setScrubPage(p);
      }
    };

    const finish = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      try {
        node.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const target = pageFromClientX(e.clientX);
      setScrubPage(null);
      select();
      onJump(target);
    };

    node.addEventListener("pointerdown", onDown);
    node.addEventListener("pointermove", onMove);
    node.addEventListener("pointerup", finish);
    node.addEventListener("pointercancel", finish);
    return () => {
      node.removeEventListener("pointerdown", onDown);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerup", finish);
      node.removeEventListener("pointercancel", finish);
    };
  }, [measureTrackWeb, pageFromClientX, onJump]);

  const previewData = scrubPage ? pages[scrubPage - 1] : null;
  const previewTitle = scrubPage && slideTitleFor ? slideTitleFor(scrubPage) : "";
  const previewImgUri =
    previewData?.image && typeof previewData.image === "object" && "uri" in previewData.image
      ? previewData.image.uri
      : previewData?.image
        ? "asset"
        : "";
  const thumbLeft = Math.max(0, Math.min(trackW - 18, ratio * Math.max(0, trackW - 18)));
  const bubbleLeft = Math.max(8, Math.min(Math.max(8, trackW - 156), thumbLeft - 68));

  return (
    <View style={styles.root}>
      {/* Live Floating Preview Bubble while scrubbing */}
      {scrubPage !== null && previewData && (
        <View
          pointerEvents="none"
          style={[
            styles.previewBubble,
            elevation(c, 3),
            glassSurface(c),
            {
              borderColor: c.lineStrong,
              left: compact ? undefined : Math.max(12, bubbleLeft + 34),
              alignSelf: compact ? "center" : undefined,
            },
          ]}
        >
          {!!previewImgUri && (
            <View
              style={[
                styles.previewThumb,
                {
                  width: previewData.width > previewData.height ? 88 : 56,
                  height: 60,
                  borderColor: c.line,
                },
              ]}
            >
              <Image source={previewData.image} style={StyleSheet.absoluteFill} contentFit="cover" />
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T v="caption" color={c.brandInk} style={{ fontFamily: font.bold, fontSize: 12 }}>
              {scrubPage} / {total}
            </T>
            {!!previewTitle && (
              <T v="caption" color={c.ink} numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15 }}>
                {previewTitle}
              </T>
            )}
          </View>
        </View>
      )}

      <View style={styles.row}>
        <IconButton
          name="chevron-back"
          label="이전 페이지"
          size={compact ? 17 : 18}
          onPress={() => {
            if (currentPage > 1) {
              tap();
              onJump(currentPage - 1);
            }
          }}
        />

        {/* Interactive Scrubber Track */}
        <View
          ref={trackRef}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            setTrackW(w);
            if (Platform.OS !== "web") {
              trackRef.current?.measureInWindow((x, _y, width) => {
                trackRectRef.current = { left: x, width };
              });
            }
          }}
          onStartShouldSetResponder={() => Platform.OS !== "web"}
          onMoveShouldSetResponder={() => Platform.OS !== "web"}
          onResponderGrant={(e) => {
            if (Platform.OS === "web") return;
            const p = pageFromClientX(e.nativeEvent.pageX);
            lastScrubRef.current = p;
            setScrubPage(p);
          }}
          onResponderMove={(e) => {
            if (Platform.OS === "web") return;
            const p = pageFromClientX(e.nativeEvent.pageX);
            if (p !== lastScrubRef.current) {
              lastScrubRef.current = p;
              setScrubPage(p);
            }
          }}
          onResponderRelease={(e) => {
            if (Platform.OS === "web") return;
            const target = pageFromClientX(e.nativeEvent.pageX);
            setScrubPage(null);
            select();
            onJump(target);
          }}
          style={[
            styles.trackHit,
            cursorPointer,
            Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none" } as object) : null,
          ]}
        >
          <View style={[styles.trackBg, { backgroundColor: c.lineStrong }]}>
            <View style={[styles.trackFill, { backgroundColor: c.brand, width: `${ratio * 100}%` }]} />
          </View>
          <View
            style={[
              styles.thumb,
              elevation(c, 2),
              {
                left: thumbLeft,
                backgroundColor: "#FFFFFF",
                borderColor: scrubPage !== null ? c.brand : c.lineStrong,
                transform: [{ scale: scrubPage !== null ? 1.22 : 1 }],
              },
            ]}
          />
        </View>

        <IconButton
          name="chevron-forward"
          label="다음 페이지"
          size={compact ? 17 : 18}
          onPress={() => {
            if (currentPage < total) {
              tap();
              onJump(currentPage + 1);
            }
          }}
        />

        <Pressable
          onPress={() => {
            if (onPressCounter) {
              tap();
              onPressCounter();
            }
          }}
          style={({ pressed }) => [
            styles.counterPill,
            onPressCounter ? cursorPointer : null,
            { backgroundColor: c.surface2, opacity: pressed && onPressCounter ? 0.72 : 1 },
          ]}
        >
          <T v="caption" color={c.ink} style={{ fontFamily: font.semibold, fontSize: 12 }}>
            {displayPage} / {total}
          </T>
        </Pressable>

        {trailing}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "relative", flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  trackHit: {
    flex: 1,
    minWidth: 96,
    height: 32,
    justifyContent: "center",
    position: "relative",
  },
  trackBg: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    width: "100%",
  },
  trackFill: {
    height: "100%",
    borderRadius: 2,
  },
  thumb: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  counterPill: {
    paddingHorizontal: 9,
    height: 28,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 56,
  },
  previewBubble: {
    position: "absolute",
    bottom: 44,
    width: 210,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: 8,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 30,
  },
  previewThumb: {
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: "#FFFFFF",
    position: "relative",
  },
});
