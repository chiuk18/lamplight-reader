import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import type { InkStroke } from "../lib/annotations";
import type { PageData } from "../lib/backend";
import { translateText } from "../lib/liveTranslate";
import type { PdfTint } from "../lib/readerPrefs";
import { rectsForPhrase } from "../../supabase/functions/_shared/highlights.ts";
import type { Highlight, Lang, Rect, TextItem } from "../../supabase/functions/_shared/types.ts";
import { elevation, font, glassSurface, HL, radius, space, useColors } from "../theme";
import { AnnotationOverlay, type DrawTool, type SnipResult } from "./AnnotationOverlay";
import { Chip, cursorPointer, Icon, T } from "./ui";

const blend = Platform.OS === "web" ? ({ mixBlendMode: "multiply" } as object) : null;

interface TappedTextHit {
  word: string;
  line: string;
  wordRect: Rect;
  lineRect: Rect;
}

function findTappedText(items: TextItem[], nx: number, ny: number): TappedTextHit | null {
  if (!items.length) return null;
  let best: TextItem | null = null;
  let bestDist = Infinity;
  for (const it of items) {
    if (!it.s.trim()) continue;
    const padX = 0.012;
    const padY = 0.014;
    if (nx >= it.x - padX && nx <= it.x + it.w + padX && ny >= it.y - padY && ny <= it.y + it.h + padY) {
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      const d = Math.hypot(nx - cx, ny - cy);
      if (d < bestDist) {
        bestDist = d;
        best = it;
      }
    }
  }
  if (!best) return null;

  // Group all items on the same horizontal visual line
  const lineMidY = best.y + best.h / 2;
  const lineTol = Math.max(0.016, best.h * 0.9);
  const sameLine = items
    .filter((it) => it.s.trim() && Math.abs(it.y + it.h / 2 - lineMidY) <= lineTol)
    .sort((a, b) => a.x - b.x);

  const line = sameLine.map((it) => it.s).join(" ").replace(/\s+/g, " ").trim();
  const minX = Math.min(...sameLine.map((it) => it.x));
  const minY = Math.min(...sameLine.map((it) => it.y));
  const maxX = Math.max(...sameLine.map((it) => it.x + it.w));
  const maxY = Math.max(...sameLine.map((it) => it.y + it.h));

  // If the tapped span has multiple words, isolate the exact tapped word proportionally by X!
  const spanWords = best.s.trim().split(/\s+/).filter(Boolean);
  let word = best.s.trim();
  let wordRect: Rect = { x: best.x, y: best.y, w: best.w, h: best.h };
  if (spanWords.length > 1 && best.w > 0) {
    const rel = Math.max(0, Math.min(0.999, (nx - best.x) / best.w));
    const totalChars = best.s.length || 1;
    const targetChar = Math.floor(rel * totalChars);
    let cursor = 0;
    for (const w of spanWords) {
      const idx = best.s.indexOf(w, cursor);
      const start = idx >= 0 ? idx : cursor;
      const end = start + w.length;
      if (targetChar <= end + 1) {
        word = w.replace(/^[^a-zA-Z0-9가-힣]+|[^a-zA-Z0-9가-힣%$]+$/g, "") || w;
        wordRect = {
          x: best.x + (start / totalChars) * best.w,
          y: best.y,
          w: Math.max(0.03, (w.length / totalChars) * best.w),
          h: best.h,
        };
        break;
      }
      cursor = end;
    }
  } else {
    word = word.replace(/^[^a-zA-Z0-9가-힣]+|[^a-zA-Z0-9가-힣%$]+$/g, "") || word;
  }

  return {
    word,
    line: line || word,
    wordRect,
    lineRect: { x: minX, y: minY, w: Math.max(0.04, maxX - minX), h: Math.max(0.018, maxY - minY) },
  };
}

/** One page image with AI highlights, tap-to-define word/line lookup, Apple Pencil vector ink & eraser, Snip-to-Ask, search hits, tint, and bookmark badge. */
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
  pencilOnly = false,
  onAddStroke,
  onRemoveStroke,
  onSnip,
  onPressHighlight,
  onPressPage,
  onSaveCard,
  onSaveTextCard,
  onAskText,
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
  pencilOnly?: boolean;
  onAddStroke?: (stroke: InkStroke) => void;
  onRemoveStroke?: (strokeId: string) => void;
  onSnip?: (res: SnipResult) => void;
  onPressHighlight: (i: number | null) => void;
  onPressPage?: () => void;
  onSaveCard?: (h: Highlight) => void;
  onSaveTextCard?: (front: string, back: string, quote: string) => void;
  onAskText?: (text: string) => void;
}) {
  const c = useColors();
  const height = (width * page.height) / page.width;
  const boxes = useMemo(() => highlights.map((h) => rectsForPhrase(page.items, h.phrase)), [highlights, page.items]);
  const searchBoxes = useMemo(() => {
    const q = searchQuery.trim();
    return q.length >= 2 ? rectsForPhrase(page.items, q) : [];
  }, [page.items, searchQuery]);

  // Moonlight-style Instant Word / Line Tap Lookup on Original PDF!
  const [tapHit, setTapHit] = useState<TappedTextHit | null>(null);
  const [tapScope, setTapScope] = useState<"word" | "line">("line");
  const [tapTr, setTapTr] = useState<{ text: string; loading: boolean }>({ text: "", loading: false });

  useEffect(() => {
    if (drawTool !== "off" || active !== null) setTapHit(null);
  }, [drawTool, active]);

  const activeTapText = tapHit ? (tapScope === "word" ? tapHit.word : tapHit.line) : "";
  const activeTapRect = tapHit ? (tapScope === "word" ? tapHit.wordRect : tapHit.lineRect) : null;

  useEffect(() => {
    if (!activeTapText) {
      setTapTr({ text: "", loading: false });
      return;
    }
    let cancelled = false;
    setTapTr({ text: "", loading: true });
    translateText(activeTapText, lang === "en" ? "ko" : lang)
      .then((res) => {
        if (!cancelled) setTapTr({ text: res, loading: false });
      })
      .catch(() => {
        if (!cancelled) setTapTr({ text: activeTapText, loading: false });
      });
    return () => {
      cancelled = true;
    };
  }, [activeTapText, lang]);

  function handleCanvasPress(e: GestureResponderEvent) {
    if (drawTool !== "off") return;
    if (active !== null) {
      onPressHighlight(null);
      return;
    }
    if (tapHit) {
      setTapHit(null);
      return;
    }
    const ne = e.nativeEvent as unknown as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number };
    const lx = typeof ne.locationX === "number" ? ne.locationX : typeof ne.offsetX === "number" ? ne.offsetX : -1;
    const ly = typeof ne.locationY === "number" ? ne.locationY : typeof ne.offsetY === "number" ? ne.offsetY : -1;
    if (lx >= 0 && ly >= 0 && page.items.length > 0) {
      const hit = findTappedText(page.items, lx / Math.max(1, width), ly / Math.max(1, height));
      if (hit) {
        setTapScope(hit.line.length <= 160 ? "line" : "word");
        setTapHit(hit);
        return;
      }
    }
    onPressPage?.();
  }

  const activeBox = active !== null ? boxes[active]?.[boxes[active].length - 1] : undefined;
  const cardW = Math.min(316, width - space.lg * 2);
  const below = activeBox ? activeBox.y + activeBox.h < 0.72 : true;
  const tapBelow = activeTapRect ? activeTapRect.y + activeTapRect.h < 0.68 : true;

  const tintColor = tint === "sepia" ? "rgba(218, 184, 122, 0.24)" : tint === "dim" ? "rgba(18, 18, 24, 0.26)" : null;
  const webScrollHint = Platform.OS === "web" && drawTool === "off" ? ({ touchAction: "pan-x pan-y", userSelect: "none" } as object) : null;

  return (
    <View style={[styles.page, elevation(c, 2), { width, height }, webScrollHint]}>
      <Pressable
        onPress={handleCanvasPress}
        disabled={drawTool !== "off"}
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

      {/* Active tapped word / line selection halo */}
      {drawTool === "off" && activeTapRect && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: Math.max(0, activeTapRect.x * width - 3),
            top: Math.max(0, activeTapRect.y * height - 2),
            width: Math.min(width, activeTapRect.w * width + 6),
            height: Math.max(18, activeTapRect.h * height + 4),
            borderRadius: 4,
            backgroundColor: "rgba(0, 122, 255, 0.18)",
            borderWidth: 1.5,
            borderColor: c.brand,
            zIndex: 7,
          }}
        />
      )}

      {/* AI key-phrase highlight boxes */}
      {boxes.map((rects, i) =>
        rects.map((r, j) => (
          <Pressable
            key={`${i}-${j}`}
            onPress={(e) => {
              e.stopPropagation?.();
              if (drawTool === "off") {
                setTapHit(null);
                onPressHighlight(active === i ? null : i);
              }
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

      {/* Direct Apple Pencil Vector Ink, Stroke Eraser, Palm Rejection & Snip-to-Ask Overlay */}
      {(strokes.length > 0 || drawTool !== "off") && (
        <AnnotationOverlay
          width={width}
          height={height}
          strokes={strokes}
          tool={drawTool}
          color={drawColor}
          pencilOnly={pencilOnly}
          items={page.items}
          onAddStroke={(s) => onAddStroke?.(s)}
          onRemoveStroke={(sid) => onRemoveStroke?.(sid)}
          onSnip={(r) => onSnip?.(r)}
        />
      )}

      {/* Moonlight-style Instant Tap-to-Define Popover */}
      {drawTool === "off" && tapHit && activeTapRect && (
        <View
          style={[
            styles.note,
            elevation(c, 3),
            glassSurface(c),
            {
              width: cardW,
              borderColor: c.brandBorder,
              borderWidth: 1.5,
              left: Math.max(space.sm, Math.min(activeTapRect.x * width, width - cardW - space.sm)),
              ...(tapBelow
                ? { top: Math.min(height - 155, (activeTapRect.y + activeTapRect.h) * height + 10) }
                : { top: Math.max(space.sm, activeTapRect.y * height - 150) }),
            },
          ]}
        >
          <View style={styles.noteTop}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Pressable
                onPress={() => setTapScope(tapScope === "word" ? "line" : "word")}
                style={[styles.scopeBtn, cursorPointer, { backgroundColor: c.brandSoft }]}
              >
                <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 11 }}>
                  {tapScope === "word" ? "단어 → 문장" : "문장 → 단어"}
                </T>
              </Pressable>
            </View>
            <Pressable
              onPress={() => setTapHit(null)}
              hitSlop={8}
              style={({ pressed }) => [styles.closeBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="close" size={13} color={c.muted} />
            </Pressable>
          </View>

          <T v="caption" color={c.muted} numberOfLines={2} style={{ marginTop: 6 }}>
            “{activeTapText}”
          </T>

          {tapTr.loading ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
              <ActivityIndicator size="small" color={c.brand} />
              <T v="caption" color={c.muted}>
                한국어 뜻 불러오는 중…
              </T>
            </View>
          ) : (
            <T v="small" color={c.ink} selectable style={{ marginTop: 5, lineHeight: 21, fontFamily: font.medium }}>
              {tapTr.text}
            </T>
          )}

          <View style={styles.lookupActions}>
            {onAddStroke && (
              <Pressable
                onPress={() => {
                  const midY = activeTapRect.y + activeTapRect.h / 2;
                  onAddStroke({
                    id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    tool: "highlighter",
                    color: "#FDE047",
                    width: Math.max(0.018, activeTapRect.h * 1.15),
                    points: [
                      { x: activeTapRect.x, y: midY },
                      { x: activeTapRect.x + activeTapRect.w, y: midY },
                    ],
                  });
                  setTapHit(null);
                }}
                style={({ pressed }) => [styles.lookupBtn, cursorPointer, { backgroundColor: "rgba(253, 224, 71, 0.35)", opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="color-wand-outline" size={12} color={c.ink} />
                <T v="caption" color={c.ink} style={{ fontSize: 11, fontFamily: font.semibold }}>
                  형광펜
                </T>
              </Pressable>
            )}
            {onSaveTextCard && (
              <Pressable
                onPress={() => {
                  onSaveTextCard(activeTapText, tapTr.text || activeTapText, activeTapText);
                  setTapHit(null);
                }}
                style={({ pressed }) => [styles.lookupBtn, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="albums-outline" size={12} color={c.brandInk} />
                <T v="caption" color={c.brandInk} style={{ fontSize: 11, fontFamily: font.semibold }}>
                  + 카드
                </T>
              </Pressable>
            )}
            {onAskText && (
              <Pressable
                onPress={() => {
                  onAskText(activeTapText);
                  setTapHit(null);
                }}
                style={({ pressed }) => [styles.lookupBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
              >
                <Icon name="chatbubble-outline" size={12} color={c.ink} />
                <T v="caption" color={c.ink} style={{ fontSize: 11, fontFamily: font.semibold }}>
                  AI 질문
                </T>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Interactive Note Card for Active AI Highlight */}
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
  scopeBtn: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  lookupActions: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  lookupBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill },
  saveBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  closeBtn: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
