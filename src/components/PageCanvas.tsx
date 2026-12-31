import { Image } from "expo-image";
import { useMemo } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import type { InkStroke } from "../lib/annotations";
import type { PageData } from "../lib/backend";
import type { PdfTint } from "../lib/readerPrefs";
import { rectsForPhrase } from "../../supabase/functions/_shared/highlights.ts";
import type { Highlight, Lang } from "../../supabase/functions/_shared/types.ts";
import { elevation, HL, radius, space, useColors } from "../theme";
import { AnnotationOverlay, type DrawTool, type SnipResult } from "./AnnotationOverlay";
import { Chip, cursorPointer, Icon, T } from "./ui";

const blend = Platform.OS === "web" ? ({ mixBlendMode: "multiply" } as object) : null;

/** One page image with marker-style highlights, direct SVG pen/highlighter ink, Moonlight Snip-to-Ask, search hits, PDF tint, and bookmark badge. */
export function PageCanvas({
  page,
  width,
  highlights,
  active,
  lang,
  tint = "none",
  bookmarked = false,
  searchQuery = "",
  strokes = [],
  drawTool = "off",
  drawColor = "#FDE047",
  onAddStroke,
  onSnip,
  onPressHighlight,
  onPressPage,
  onSaveCard,
}: {
  page: PageData;
  width: number;
  highlights: Highlight[];
  active: number | null;
  lang: Lang;
  tint?: PdfTint;
  bookmarked?: boolean;
  searchQuery?: string;
  strokes?: InkStroke[];
  drawTool?: DrawTool;
  drawColor?: string;
  onAddStroke?: (stroke: InkStroke) => void;
  onSnip?: (res: SnipResult) => void;
  onPressHighlight: (i: number | null) => void;
  onPressPage?: () => void;
  onSaveCard?: (h: Highlight) => void;
}) {
  const c = useColors();
  const height = (width * page.height) / page.width;
  const boxes = useMemo(() => highlights.map((h) => rectsForPhrase(page.items, h.phrase)), [highlights, page.items]);
  const searchBoxes = useMemo(() => {
    const q = searchQuery.trim();
    return q.length >= 2 ? rectsForPhrase(page.items, q) : [];
  }, [page.items, searchQuery]);

  const activeBox = active !== null ? boxes[active]?.[boxes[active].length - 1] : undefined;
  const cardW = Math.min(310, width - space.lg * 2);
  const below = activeBox ? activeBox.y + activeBox.h < 0.72 : true;

  const tintColor = tint === "sepia" ? "rgba(218, 184, 122, 0.24)" : tint === "dim" ? "rgba(18, 18, 24, 0.26)" : null;
  const webScrollHint = Platform.OS === "web" && drawTool === "off" ? ({ touchAction: "pan-x pan-y", userSelect: "none" } as object) : null;

  return (
    <View style={[styles.page, elevation(c, 2), { width, height }, webScrollHint]}>
      <Pressable
        onPress={active !== null ? () => onPressHighlight(null) : onPressPage}
        disabled={drawTool !== "off" || (active === null && !onPressPage)}
        style={[StyleSheet.absoluteFill, webScrollHint]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {typeof page.image === "object" && !page.image.uri ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: c.surface }}>
              <ActivityIndicator size="small" color={c.brand} />
              <T v="caption" color={c.muted}>
                슬라이드 {page.pageNo} 불러오는 중…
              </T>
            </View>
          ) : (
            <Image source={page.image} style={{ width, height }} contentFit="contain" transition={140} accessibilityLabel={`${page.pageNo}쪽`} />
          )}
        </View>
      </Pressable>

      {/* Gentle paper/night tint overlay to prevent dark-room glare */}
      {tintColor && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tintColor, borderRadius: 6 }]} />}

      {/* Bookmark ribbon */}
      {bookmarked && (
        <View pointerEvents="none" style={[styles.bmRibbon, { backgroundColor: c.brand }]}>
          <Icon name="bookmark" size={12} color="#FFFFFF" />
        </View>
      )}

      {/* Search highlight boxes */}
      {searchBoxes.map((r, j) => (
        <View
          key={`sq-${j}`}
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: r.x * width - 2,
              top: r.y * height - 1,
              width: r.w * width + 4,
              height: r.h * height + 2,
              borderRadius: 3,
              backgroundColor: "rgba(245, 158, 11, 0.42)",
              borderWidth: 1,
              borderColor: c.brand,
            },
          ]}
        />
      ))}

      {/* AI key-phrase highlight boxes (generous thumb hit area + explicit zIndex above base canvas) */}
      {boxes.map((rects, i) =>
        rects.map((r, j) => (
          <Pressable
            key={`${i}-${j}`}
            onPress={(e) => {
              e.stopPropagation?.();
              if (drawTool === "off") onPressHighlight(active === i ? null : i);
            }}
            accessibilityRole="button"
            accessibilityLabel={highlights[i].phrase}
            hitSlop={10}
            style={[
              cursorPointer,
              {
                position: "absolute",
                left: r.x * width - 3,
                top: Math.max(0, r.y * height - 3),
                width: r.w * width + 6,
                height: Math.max(18, r.h * height + 6),
                borderRadius: 4,
                backgroundColor: HL[highlights[i].kind].fill,
                borderBottomWidth: active === i ? 2 : 1,
                borderBottomColor: HL[highlights[i].kind].ink,
                opacity: active === null ? 0.56 : active === i ? 0.85 : 0.18,
                zIndex: 6,
              },
              blend,
            ]}
          />
        )),
      )}

      {/* Direct Vector Ink (Highlighter/Pen) & Moonlight Snip-to-Ask Overlay */}
      {(strokes.length > 0 || drawTool !== "off") && (
        <AnnotationOverlay
          width={width}
          height={height}
          strokes={strokes}
          tool={drawTool}
          color={drawColor}
          items={page.items}
          onAddStroke={(s) => onAddStroke?.(s)}
          onSnip={(r) => onSnip?.(r)}
        />
      )}

      {/* Interactive Note Card for Active Highlight (clamped strictly inside page so FlatList never clips it!) */}
      {drawTool === "off" && active !== null && activeBox && highlights[active] && (
        <View
          style={[
            styles.note,
            elevation(c, 3),
            {
              width: cardW,
              backgroundColor: c.surface,
              borderColor: HL[highlights[active].kind].fill,
              borderWidth: 1.5,
              left: Math.max(space.sm, Math.min(activeBox.x * width, width - cardW - space.sm)),
              ...(below
                ? { top: Math.min(height - 140, (activeBox.y + activeBox.h) * height + 10) }
                : { top: Math.max(space.sm, activeBox.y * height - 135) }),
            },
          ]}
        >
          <View style={styles.noteTop}>
            <Chip
              text={HL[highlights[active].kind][lang]}
              color={c.isDark ? HL[highlights[active].kind].darkInk : HL[highlights[active].kind].ink}
              bg={HL[highlights[active].kind].fill + (c.isDark ? "28" : "55")}
            />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {onSaveCard && (
                <Pressable
                  onPress={() => onSaveCard(highlights[active])}
                  hitSlop={8}
                  style={({ pressed }) => [styles.saveBtn, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.7 : 1 }]}
                >
                  <Icon name="albums-outline" size={12} color={c.brandInk} />
                  <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                    {lang === "ko" ? "+ 카드" : "+ Card"}
                  </T>
                </Pressable>
              )}
              <Pressable
                onPress={() => onPressHighlight(null)}
                hitSlop={8}
                style={({ pressed }) => [styles.closeBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="close" size={13} color={c.muted} />
              </Pressable>
            </View>
          </View>
          <T v="caption" color={c.muted} numberOfLines={2} style={{ marginTop: 6 }}>
            “{highlights[active].phrase}”
          </T>
          <T v="small" color={c.ink} style={{ marginTop: 4, lineHeight: 21 }}>
            {highlights[active].note}
          </T>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: "#fff", borderRadius: 6, overflow: "visible" },
  bmRibbon: { position: "absolute", top: 0, right: 14, width: 22, height: 26, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, alignItems: "center", justifyContent: "center", zIndex: 3 },
  note: { position: "absolute", borderRadius: radius.md, padding: space.md, zIndex: 20 },
  noteTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  saveBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  closeBtn: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
