import { Image } from "expo-image";
import { memo, useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { findPhrase, rectsForPhrase } from "../../supabase/functions/_shared/highlights.ts";
import type { Paragraph } from "../../supabase/functions/_shared/paragraphs.ts";
import type { DocKind, Highlight, Lang, PageExplanation, PageTranslation, TextItem } from "../../supabase/functions/_shared/types.ts";
import type { InkStroke } from "../lib/annotations";
import type { ReaderPrefs } from "../lib/readerPrefs";
import type { TranscriptCue } from "../lib/transcript";
import { elevation, font, HL, radius, space, useColors } from "../theme";
import { MarkdownText } from "./MarkdownText";
import { Chip, cursorPointer, Icon, Skeleton, T } from "./ui";

const blend = Platform.OS === "web" ? ({ mixBlendMode: "multiply" } as object) : null;

export type BilingualDisplay = "both" | "ko" | "en";

/** Highlights AI key phrases (tappable!) and search matches inline in the English original text. */
function MarkedEnglish({
  text,
  highlights,
  heading,
  fontSize,
  searchQuery,
  activeHighlight,
  onSelectHighlight,
}: {
  text: string;
  highlights: Highlight[];
  heading: boolean;
  fontSize: number;
  searchQuery?: string;
  activeHighlight: Highlight | null;
  onSelectHighlight: (h: Highlight) => void;
}) {
  const c = useColors();
  const parts = useMemo(() => {
    const ranges: Array<{ h?: Highlight; search?: boolean; r: [number, number] }> = highlights
      .map((h) => ({ h, r: findPhrase(text, h.phrase) }))
      .filter((x): x is { h: Highlight; r: [number, number] } => !!x.r);

    const q = (searchQuery ?? "").trim();
    if (q.length >= 2) {
      const hit = findPhrase(text, q);
      if (hit) ranges.push({ search: true, r: hit });
    }
    ranges.sort((a, b) => a.r[0] - b.r[0]);

    const out: Array<{ s: string; h?: Highlight; search?: boolean }> = [];
    let at = 0;
    for (const item of ranges) {
      if (item.r[0] < at) continue;
      if (item.r[0] > at) out.push({ s: text.slice(at, item.r[0]) });
      out.push({ s: text.slice(item.r[0], item.r[1]), h: item.h, search: item.search });
      at = item.r[1];
    }
    if (at < text.length) out.push({ s: text.slice(at) });
    return out;
  }, [text, highlights, searchQuery]);

  const style = heading
    ? { fontFamily: font.semibold, fontSize: Math.max(16, fontSize), lineHeight: Math.round(fontSize * 1.45), color: c.ink }
    : { fontFamily: font.serif, fontSize: Math.max(14.5, fontSize - 1), lineHeight: Math.round((fontSize - 1) * 1.62), color: c.ink2 };

  return (
    <Text style={style} selectable>
      {parts.map((p, i) =>
        p.search ? (
          <Text key={i} style={{ backgroundColor: c.brand + "66", color: c.ink }}>
            {p.s}
          </Text>
        ) : p.h ? (
          <Text
            key={i}
            onPress={() => onSelectHighlight(p.h!)}
            style={[
              cursorPointer,
              {
                backgroundColor: HL[p.h.kind].fill + (activeHighlight?.phrase === p.h.phrase ? (c.isDark ? "66" : "B8") : c.isDark ? "3A" : "7A"),
                color: c.ink,
                textDecorationLine: "underline",
                textDecorationColor: HL[p.h.kind].ink,
              },
            ]}
          >
            {p.s}
          </Text>
        ) : (
          <Text key={i}>{p.s}</Text>
        ),
      )}
    </Text>
  );
}

/**
 * Full-document bilingual translation + visual tutor view.
 * - Lecture Slides: renders the crisp Slide Visual Canvas first + Visual Guide + Hidden Logic + Formula Steps + Exam Point + Professor Transcript Cues, followed by bullet-by-bullet bilingual translation.
 * - Academic Papers: clean continuous paragraph-by-paragraph bilingual editorial cards (2-column on iPad/Mac, stacked on Mobile) with tappable highlight popovers.
 */
export const BilingualPage = memo(function BilingualPage({
  pageNo,
  totalPages = 1,
  slideTitle,
  docKind = "paper",
  image,
  pageItems = [],
  strokes = [],
  aspectRatio = 1.333,
  explanation,
  transcriptCues = [],
  paras,
  translation,
  loading,
  highlights,
  lang,
  prefs,
  display,
  showExplain,
  sideBySide,
  bookmarked,
  searchQuery,
  onOpenOriginal,
  onOpenTranscript,
  onAsk,
  onSaveCard,
  onAddNote,
  onReveal,
  highlightIndex,
}: {
  pageNo: number;
  totalPages?: number;
  slideTitle?: string;
  docKind?: DocKind;
  image?: number | { uri: string };
  pageItems?: TextItem[];
  strokes?: InkStroke[];
  aspectRatio?: number;
  explanation?: PageExplanation | null;
  transcriptCues?: TranscriptCue[];
  paras: Paragraph[];
  translation: PageTranslation | null;
  loading: boolean;
  highlights: Highlight[];
  lang: Lang;
  prefs: ReaderPrefs;
  display: BilingualDisplay;
  showExplain: boolean;
  sideBySide: boolean;
  bookmarked?: boolean;
  searchQuery?: string;
  onOpenOriginal?: () => void;
  onOpenTranscript?: () => void;
  onAsk: (i: number) => void;
  onSaveCard: (i: number, original: string, translated: string) => void;
  onAddNote: (i: number, original: string) => void;
  onReveal?: (y: number) => void;
  highlightIndex?: number | null;
}) {
  const c = useColors();
  const [selectedHl, setSelectedHl] = useState<{ paraIdx: number; hl: Highlight } | null>(null);
  const [slideActiveHl, setSlideActiveHl] = useState<number | null>(null);
  const koSize = prefs.fontSize;
  const koLine = Math.round(prefs.fontSize * Math.max(1.68, prefs.lineScale));
  const koFamily = font.regular;
  const isSlide = docKind === "slide";

  const visualInk = c.isDark ? "#30D158" : "#1D8348";
  const logicInk = c.isDark ? "#5E5CE6" : "#4A48C7";
  const formulaInk = c.isDark ? "#0A84FF" : "#0066D6";
  const examBg = c.isDark ? "rgba(255, 69, 58, 0.14)" : "rgba(255, 59, 48, 0.06)";
  const examBorder = c.isDark ? "rgba(255, 69, 58, 0.34)" : "rgba(255, 59, 48, 0.22)";
  const examInk = c.isDark ? "#FF6961" : "#D70015";
  const keyCueInk = c.isDark ? "#FF9F0A" : "#C96A00";

  const importantCues = transcriptCues.filter((x) => x.level === "exam" || x.level === "key");
  const hasExamCue = importantCues.some((x) => x.level === "exam");
  const headingTitle = slideTitle || paras.find((p) => p.heading)?.text || "";
  const slideBoxes = useMemo(
    () => (isSlide && pageItems.length ? highlights.map((h) => rectsForPhrase(pageItems, h.phrase)) : []),
    [isSlide, pageItems, highlights],
  );
  const activeSlideHighlight = slideActiveHl !== null ? highlights[slideActiveHl] ?? null : null;

  return (
    <View style={[styles.page, pageNo > 1 && { paddingTop: space.md }]}>
      {/* Unmistakable Apple Slide / Page Section Header Banner */}
      <View style={[styles.slideBanner, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
        <View style={styles.slideBannerTop}>
          <View style={[styles.slideNumBadge, { backgroundColor: c.brand }]}>
            <Icon name={isSlide ? "easel" : "document-text"} size={11} color="#FFFFFF" />
            <T v="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 11.5 }}>
              {isSlide ? `SLIDE ${pageNo}` : `PAGE ${pageNo}`}
              {totalPages > 1 ? ` / ${totalPages}` : ""}
            </T>
          </View>
          {hasExamCue && (
            <Pressable
              onPress={onOpenTranscript}
              style={[styles.slideExamBadge, cursorPointer, { backgroundColor: examBg, borderColor: examBorder }]}
            >
              <Icon name="flame" size={11} color={examInk} />
              <T v="caption" color={examInk} style={{ fontFamily: font.semibold, fontSize: 11 }}>
                시험 출제 유력
              </T>
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          {bookmarked && <Icon name="bookmark" size={14} color={c.brand} />}
        </View>
        {!!headingTitle && (
          <T v="h2" numberOfLines={2} style={{ fontSize: 17, lineHeight: 23 }}>
            {headingTitle}
          </T>
        )}
      </View>

      {/* Slide Visual Card (Crisp Slide Image + Tappable AI Highlights + Saved Ink Strokes + 1-Line Takeaway) */}
      {isSlide && !!image && (
        <View style={[styles.slideVisualCard, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
          <View style={[styles.slideImgFrame, { aspectRatio: Math.max(1.1, Math.min(2.1, aspectRatio)) }]}>
            <Pressable
              onPress={slideActiveHl !== null ? () => setSlideActiveHl(null) : onOpenOriginal}
              style={[StyleSheet.absoluteFill, cursorPointer]}
            >
              {typeof image === "object" && !image.uri ? (
                <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: c.surface2 }}>
                  <T v="caption" color={c.muted}>
                    슬라이드 {pageNo} 불러오는 중…
                  </T>
                </View>
              ) : (
                <Image source={image} style={StyleSheet.absoluteFill} contentFit="contain" pointerEvents="none" />
              )}
            </Pressable>

            {/* Saved user SVG Pen / Highlighter strokes */}
            {strokes.length > 0 && (
              <Svg viewBox="0 0 1000 1000" preserveAspectRatio="none" style={[StyleSheet.absoluteFill, { zIndex: 4 }]} pointerEvents="none">
                {strokes.map((st) => (
                  <Polyline
                    key={st.id}
                    points={st.points.map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`).join(" ")}
                    fill="none"
                    stroke={st.color}
                    strokeWidth={st.tool === "highlighter" ? Math.max(14, st.width * 1000) : Math.max(3, st.width * 1000)}
                    strokeOpacity={st.tool === "highlighter" ? 0.42 : 0.92}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </Svg>
            )}

            {/* Tappable AI Key-Phrase Highlight Overlays (synced 1:1 with Original PDF!) */}
            {slideBoxes.map((rects, i) =>
              rects.map((r, j) => (
                <Pressable
                  key={`shl-${i}-${j}`}
                  onPress={(e) => {
                    e.stopPropagation?.();
                    setSlideActiveHl((cur) => (cur === i ? null : i));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={highlights[i].phrase}
                  hitSlop={8}
                  style={[
                    blend,
                    cursorPointer,
                    {
                      position: "absolute",
                      zIndex: 6,
                      left: `${Math.max(0, r.x * 100 - 0.5)}%`,
                      top: `${Math.max(0, r.y * 100 - 0.4)}%`,
                      width: `${Math.min(100, r.w * 100 + 1)}%`,
                      height: `${Math.max(3.4, r.h * 100 + 0.8)}%`,
                      borderRadius: 4,
                      backgroundColor: HL[highlights[i].kind].fill + (slideActiveHl === i ? "C8" : "80"),
                      borderBottomWidth: 1.5,
                      borderBottomColor: HL[highlights[i].kind].ink,
                    },
                  ]}
                />
              )),
            )}

            {onOpenOriginal && (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation?.();
                  onOpenOriginal();
                }}
                style={[styles.zoomBadge, cursorPointer, { backgroundColor: "rgba(29,29,31,0.74)", zIndex: 8 }]}
              >
                <Icon name="expand-outline" size={12} color="#FFF" />
                <T v="caption" color="#FFF" style={{ fontSize: 11 }}>
                  {lang === "ko" ? "원문 확대·필기" : "Zoom & Draw"}
                </T>
              </Pressable>
            )}
          </View>

          {/* Tapped Slide Image Highlight Explanation Card */}
          {activeSlideHighlight && (
            <View
              style={[
                styles.hlNoteBox,
                {
                  marginTop: 0,
                  backgroundColor: c.surface2,
                  borderColor: HL[activeSlideHighlight.kind].fill,
                },
              ]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <Chip
                  text={`형광펜 · ${HL[activeSlideHighlight.kind][lang]}`}
                  color={c.isDark ? HL[activeSlideHighlight.kind].darkInk : HL[activeSlideHighlight.kind].ink}
                  bg={HL[activeSlideHighlight.kind].fill + (c.isDark ? "28" : "55")}
                />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Pressable
                    onPress={() => onSaveCard(0, activeSlideHighlight.phrase, activeSlideHighlight.note)}
                    hitSlop={6}
                    style={[styles.miniPill, cursorPointer, { backgroundColor: c.brandSoft }]}
                  >
                    <Icon name="albums-outline" size={11} color={c.brandInk} />
                    <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                      + 카드
                    </T>
                  </Pressable>
                  <Pressable onPress={() => setSlideActiveHl(null)} hitSlop={8} style={cursorPointer}>
                    <Icon name="close" size={14} color={c.muted} />
                  </Pressable>
                </View>
              </View>
              <T v="caption" color={c.muted} style={{ fontFamily: font.serifItalic }}>
                “{activeSlideHighlight.phrase}”
              </T>
              <T v="small" color={c.ink} style={{ lineHeight: 21 }}>
                {activeSlideHighlight.note}
              </T>
            </View>
          )}

          {/* Headline Gist (switches immediately between KO & EN when toggling 영·한 / 한국어 / 영어!) */}
          {!!explanation?.gist && (
            <View style={{ gap: 4 }}>
              <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, letterSpacing: 0.3 }}>
                {lang === "ko" ? "핵심 한 줄 결론" : "SLIDE TAKEAWAY"}
              </T>
              <T v="h2" style={{ fontSize: 16, lineHeight: 24 }}>
                {explanation.gist}
              </T>
            </View>
          )}
        </View>
      )}

      {paras.length === 0 && !isSlide && (
        <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.line }]}>
          <T v="small" color={c.muted}>
            {lang === "ko" ? "이 페이지는 그림·도표 위주입니다. 상단 '원문'에서 확인해 주세요." : "Mostly figures or images on this page. Switch to Original."}
          </T>
        </View>
      )}

      {paras.map((p, i) => {
        const tr = translation?.items.find((x) => x.index === i);
        const focused = highlightIndex === i;

        // Clean Section Heading Block
        if (p.heading) {
          const hasDiffTitle = !!tr?.translation && tr.translation.trim() !== p.text.trim();
          return (
            <View
              key={i}
              style={styles.headingWrap}
              onLayout={focused && onReveal ? (e) => onReveal(e.nativeEvent.layout.y) : undefined}
            >
              {display !== "ko" && hasDiffTitle && (
                <T v="caption" color={c.muted} style={{ letterSpacing: 0.4 }}>
                  {p.text}
                </T>
              )}
              <T v="title" style={{ fontSize: Math.max(20, koSize + 3), lineHeight: Math.round((koSize + 3) * 1.38) }}>
                {display === "en" || !hasDiffTitle ? p.text : tr!.translation}
              </T>
              {showExplain && !!tr?.explanation && (
                <T v="small" color={c.ink2}>
                  {tr.explanation}
                </T>
              )}
            </View>
          );
        }

        const hasDistinctTranslation = !!tr?.translation && tr.translation.trim() !== p.text.trim();
        const showBothCols = display === "both" && (loading || hasDistinctTranslation);

        // Body Paragraph Card
        return (
          <View
            key={i}
            onLayout={focused && onReveal ? (e) => onReveal(e.nativeEvent.layout.y) : undefined}
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: focused ? c.brand : c.line,
                borderWidth: focused ? 1.5 : StyleSheet.hairlineWidth,
              },
              elevation(c, 1),
            ]}
          >
            {/* Bilingual Content Body */}
            <View style={showBothCols && sideBySide ? styles.splitCols : styles.stackCols}>
              {/* English Original */}
              {(display !== "ko" || !hasDistinctTranslation) && (
                <View
                  style={[
                    showBothCols && sideBySide
                      ? [styles.enColWide, { borderRightColor: c.line }]
                      : showBothCols
                        ? [styles.enBoxMobile, { backgroundColor: c.surface2, borderColor: c.line }]
                        : undefined,
                  ]}
                >
                  {showBothCols && (
                    <T v="caption" color={c.muted} style={{ fontSize: 10.5, letterSpacing: 0.8, marginBottom: 5 }}>
                      ORIGINAL
                    </T>
                  )}
                  <MarkedEnglish
                    text={p.text}
                    highlights={highlights}
                    heading={false}
                    fontSize={koSize}
                    searchQuery={searchQuery}
                    activeHighlight={selectedHl?.paraIdx === i ? selectedHl.hl : null}
                    onSelectHighlight={(hl) =>
                      setSelectedHl((cur) => (cur?.paraIdx === i && cur.hl.phrase === hl.phrase ? null : { paraIdx: i, hl }))
                    }
                  />
                  {/* Tappable Highlight Note Popover directly inside the card! */}
                  {selectedHl?.paraIdx === i && (
                    <View
                      style={[
                        styles.hlNoteBox,
                        {
                          backgroundColor: c.surface,
                          borderColor: HL[selectedHl.hl.kind].fill,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                        <Chip
                          text={`형광펜 · ${HL[selectedHl.hl.kind][lang]}`}
                          color={c.isDark ? HL[selectedHl.hl.kind].darkInk : HL[selectedHl.hl.kind].ink}
                          bg={HL[selectedHl.hl.kind].fill + (c.isDark ? "28" : "55")}
                        />
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <Pressable
                            onPress={() => onSaveCard(i, selectedHl.hl.phrase, selectedHl.hl.note)}
                            hitSlop={6}
                            style={[styles.miniPill, cursorPointer, { backgroundColor: c.brandSoft }]}
                          >
                            <Icon name="albums-outline" size={11} color={c.brandInk} />
                            <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                              + 카드
                            </T>
                          </Pressable>
                          <Pressable onPress={() => setSelectedHl(null)} hitSlop={8} style={cursorPointer}>
                            <Icon name="close" size={14} color={c.muted} />
                          </Pressable>
                        </View>
                      </View>
                      <T v="small" color={c.ink} style={{ lineHeight: 21 }}>
                        {selectedHl.hl.note}
                      </T>
                    </View>
                  )}
                </View>
              )}

              {/* Korean Translation (only shown when distinct from original or loading) */}
              {display !== "en" && (loading || hasDistinctTranslation) && (
                <View style={showBothCols && sideBySide ? styles.koColWide : undefined}>
                  {showBothCols && (
                    <T v="caption" color={c.brandInk} style={{ fontSize: 10.5, letterSpacing: 0.8, marginBottom: 5 }}>
                      한국어 번역
                    </T>
                  )}
                  {loading && !tr ? (
                    <Skeleton lines={3} widths={["100%", "94%", "70%"]} />
                  ) : (
                    <Text
                      selectable
                      style={{
                        fontFamily: koFamily,
                        fontSize: koSize,
                        lineHeight: koLine,
                        letterSpacing: -0.15,
                        color: c.ink,
                      }}
                    >
                      {tr?.translation || p.text}
                    </Text>
                  )}
                </View>
              )}
            </View>

            {/* Tutor Insight Box (과외 해설) */}
            {showExplain && (loading && !tr ? null : !!tr?.explanation) && (
              <View style={[styles.tutorBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                <View style={styles.tutorHead}>
                  <Icon name="bulb-outline" size={14} color={c.brand} />
                  <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                    {lang === "ko" ? "과외 해설" : "Tutor insight"}
                  </T>
                </View>
                <T v="small" color={c.ink} style={{ lineHeight: 23 }} selectable>
                  {tr?.explanation}
                </T>
              </View>
            )}

            {/* Subtle Action Footer */}
            <View style={[styles.cardFoot, { borderTopColor: c.line }]}>
              <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                p.{pageNo} · ¶{i + 1}
              </T>
              <View style={{ flex: 1 }} />
              <Pressable
                onPress={() => onAsk(i)}
                hitSlop={8}
                style={({ pressed }) => [styles.footBtn, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="chatbubble-outline" size={13} color={c.muted} />
                <T v="caption" color={c.muted}>
                  질문
                </T>
              </Pressable>
              <Pressable
                onPress={() => onAddNote(i, p.text)}
                hitSlop={8}
                style={({ pressed }) => [styles.footBtn, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="bookmark-outline" size={13} color={c.muted} />
                <T v="caption" color={c.muted}>
                  메모
                </T>
              </Pressable>
              <Pressable
                onPress={() => onSaveCard(i, p.text, tr?.translation || tr?.explanation || "")}
                hitSlop={8}
                style={({ pressed }) => [styles.footBtn, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="albums-outline" size={13} color={c.brandInk} />
                <T v="caption" color={c.brandInk}>
                  카드
                </T>
              </Pressable>
            </View>
          </View>
        );
      })}

      {/* Deep Slide Analysis Card (Professor Transcript Exam Signals + Visual / Logic / Formula / Exam Point) */}
      {isSlide && showExplain && (importantCues.length > 0 || explanation?.visualGuide || explanation?.hiddenLogic || explanation?.formulaSteps || explanation?.examPoint) && (
        <View style={[styles.slideVisualCard, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
          <View style={styles.tutorHead}>
            <Icon name="sparkles" size={14} color={c.brand} />
            <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
              {lang === "ko" ? "슬라이드 심화 풀이 · 강의 대본" : "Deep Slide Guide & Lecture Transcript"}
            </T>
          </View>

          {importantCues.length > 0 && (
            <View style={{ gap: space.sm }}>
              {importantCues.map((cue) => {
                const isExam = cue.level === "exam";
                const bg = isExam ? examBg : c.surface2;
                const border = isExam ? examBorder : c.line;
                const ink = isExam ? examInk : keyCueInk;
                return (
                  <Pressable
                    key={cue.id}
                    onPress={onOpenTranscript}
                    style={[styles.insightBox, cursorPointer, { backgroundColor: bg, borderColor: border }]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <View style={styles.tutorHead}>
                        <Icon name={isExam ? "flame" : "mic"} size={14} color={ink} />
                        <T v="caption" color={ink} style={{ fontFamily: font.semibold }}>
                          {isExam ? "강의 대본 · 시험 출제 유력" : "강의 대본 · 교수님 강조 핵심"}
                        </T>
                      </View>
                      {!!cue.timestamp && (
                        <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                          {cue.timestamp}
                        </T>
                      )}
                    </View>
                    <T v="caption" color={ink} style={{ fontFamily: font.medium }}>
                      {cue.reason}
                    </T>
                    <T v="small" color={c.ink} style={{ lineHeight: 22 }} selectable>
                      “{cue.quote}”
                    </T>
                  </Pressable>
                );
              })}
            </View>
          )}

          {explanation && (
            <View style={{ gap: space.sm }}>
              {!!explanation.visualGuide && (
                <View style={[styles.insightBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                  <View style={styles.tutorHead}>
                    <Icon name="analytics-outline" size={14} color={visualInk} />
                    <T v="caption" color={visualInk} style={{ fontFamily: font.semibold }}>
                      {lang === "ko" ? "그림·도표 쉽게 읽기" : "How to read this visual"}
                    </T>
                  </View>
                  <MarkdownText text={explanation.visualGuide} />
                </View>
              )}

              {!!explanation.hiddenLogic && (
                <View style={[styles.insightBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                  <View style={styles.tutorHead}>
                    <Icon name="git-network-outline" size={14} color={logicInk} />
                    <T v="caption" color={logicInk} style={{ fontFamily: font.semibold }}>
                      {lang === "ko" ? "생략된 행간 · 유추 포인트" : "Omitted logic & intuition"}
                    </T>
                  </View>
                  <MarkdownText text={explanation.hiddenLogic} />
                </View>
              )}

              {!!explanation.formulaSteps && (
                <View style={[styles.insightBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                  <View style={styles.tutorHead}>
                    <Icon name="calculator-outline" size={14} color={formulaInk} />
                    <T v="caption" color={formulaInk} style={{ fontFamily: font.semibold }}>
                      {lang === "ko" ? "수식·계산 단계별 풀이" : "Formula & calculation"}
                    </T>
                  </View>
                  <MarkdownText text={explanation.formulaSteps} />
                </View>
              )}

              {!!explanation.examPoint && (
                <View style={[styles.insightBox, { backgroundColor: examBg, borderColor: examBorder }]}>
                  <View style={styles.tutorHead}>
                    <Icon name="flag-outline" size={14} color={examInk} />
                    <T v="caption" color={examInk} style={{ fontFamily: font.semibold }}>
                      {lang === "ko" ? "시험·복습 핵심 포인트" : "Exam & review point"}
                    </T>
                  </View>
                  <MarkdownText text={explanation.examPoint} />
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md },
  slideBanner: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    gap: 6,
  },
  slideBannerTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  slideNumBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  slideExamBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  emptyCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, alignItems: "center" },
  headingWrap: { paddingHorizontal: 4, paddingTop: space.md, paddingBottom: space.xs, gap: 4 },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  stackCols: { gap: space.md },
  splitCols: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  enColWide: { flex: 0.92, paddingRight: space.lg, borderRightWidth: StyleSheet.hairlineWidth },
  koColWide: { flex: 1.08 },
  enBoxMobile: { borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.md, paddingVertical: 10 },
  tutorBox: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 6 },
  hlNoteBox: { marginTop: 10, borderRadius: radius.md, borderWidth: 1.5, padding: space.sm, gap: 6 },
  miniPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  insightBox: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 6 },
  slideVisualCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.md },
  slideImgFrame: { width: "100%", borderRadius: radius.md, overflow: "hidden", backgroundColor: "#FFFFFF", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(0,0,0,0.08)" },
  zoomBadge: { position: "absolute", right: 10, bottom: 10, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  tutorHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  footBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 },
});
