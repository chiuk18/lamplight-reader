import { Image } from "expo-image";
import { useMemo } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import type { PageData } from "../lib/backend";
import type { PdfTint } from "../lib/readerPrefs";
import { rectsForPhrase } from "../../supabase/functions/_shared/highlights.ts";
import type { Highlight, Lang } from "../../supabase/functions/_shared/types.ts";
import { elevation, HL, radius, space, useColors } from "../theme";
import { Chip, cursorPointer, Icon, T } from "./ui";

const blend = Platform.OS === "web" ? ({ mixBlendMode: "multiply" } as object) : null;

/** One page image with marker-style highlights, search hits, PDF tint, bookmark badge, and interactive note card. */
export function PageCanvas({
  page,
  width,
  highlights,
  active,
  lang,
  tint = "none",
  bookmarked = false,
  searchQuery = "",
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
  const webScrollHint = Platform.OS === "web" ? ({ touchAction: "pan-y", userSelect: "none" } as object) : null;

  return (
    <View style={[styles.page, elevation(c, 2), { width, height }, webScrollHint]}>
      <Pressable
        onPress={active !== null ? () => onPressHighlight(null) : onPressPage}
        disabled={active === null && !onPressPage}
        style={[StyleSheet.absoluteFill, webScrollHint]}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={page.image} style={{ width, height }} contentFit="contain" transition={140} accessibilityLabel={`${page.pageNo}쪽`} />
        </View>
      </Pressable>

      {/* Gentle paper/night tint overlay to prevent dark-room glare */}
      {tintColor && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tintColor, borderRadius: 6 }]} />}

      {/* Bookmark ribbon */}
      {bookmarked && (
        <View pointerEvents="none" style={[styles.bmRibbon, { backgroundColor: c.brand }]}>
          <Icon name="bookmark" size={12} color="#1A1200" />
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

      {/* AI key-phrase highlight boxes */}
      {boxes.map((rects, i) =>
        rects.map((r, j) => (
          <Pressable
            key={`${i}-${j}`}
            onPress={() => onPressHighlight(active === i ? null : i)}
            accessibilityRole="button"
            accessibilityLabel={highlights[i].phrase}
            hitSlop={4}
            style={[
              cursorPointer,
              {
                position: "absolute",
                left: r.x * width - 1.5,
                top: r.y * height,
                width: r.w * width + 3,
                height: r.h * height,
                borderRadius: 2,
                backgroundColor: HL[highlights[i].kind].fill,
                opacity: active === null ? 0.5 : active === i ? 0.78 : 0.16,
              },
              blend,
            ]}
          />
        )),
      )}

      {/* Interactive Note Card for Active Highlight */}
      {active !== null && activeBox && highlights[active] && (
        <View
          style={[
            styles.note,
            elevation(c, 3),
            {
              width: cardW,
              backgroundColor: c.surface,
              borderColor: c.lineStrong,
              left: Math.max(space.sm, Math.min(activeBox.x * width, width - cardW - space.sm)),
              ...(below ? { top: (activeBox.y + activeBox.h) * height + 8 } : { bottom: height - activeBox.y * height + 8 }),
            },
          ]}
        >
          <View style={styles.noteTop}>
            <Chip
              text={HL[highlights[active].kind][lang]}
              color={c.isDark ? HL[highlights[active].kind].darkInk : HL[highlights[active].kind].ink}
              bg={HL[highlights[active].kind].fill + (c.isDark ? "28" : "55")}
            />
            {onSaveCard && (
              <Pressable
                onPress={() => onSaveCard(highlights[active])}
                hitSlop={8}
                style={({ pressed }) => [styles.saveBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="albums-outline" size={12} color={c.ink} />
                <T v="caption" style={{ fontSize: 11 }}>
                  {lang === "ko" ? "+ 카드" : "+ Card"}
                </T>
              </Pressable>
            )}
          </View>
          <T v="small" style={{ marginTop: 6 }}>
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
  note: { position: "absolute", borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, zIndex: 10 },
  noteTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  saveBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
});
