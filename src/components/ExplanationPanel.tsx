import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { paragraphs } from "../../supabase/functions/_shared/explanation.ts";
import type { DocKind, Highlight, Lang, PageExplanation, Term } from "../../supabase/functions/_shared/types.ts";
import type { TranscriptCue } from "../lib/transcript";
import { buildBriefingScript, isTtsSupported, speakText, stopSpeaking } from "../lib/tts";
import { elevation, font, HL, radius, space, useColors } from "../theme";
import { MarkdownText } from "./MarkdownText";
import { Button, Chip, cursorPointer, Icon, Segmented, Skeleton, T } from "./ui";

export const PANEL_TEXT = {
  ko: {
    tutor: "튜터 해설",
    slideTutor: "슬라이드 해설",
    visual: "그림·도표 쉽게 읽기",
    logic: "생략된 행간 · 유추 포인트",
    formula: "수식·계산 단계별 풀이",
    exam: "시험·복습 핵심 포인트",
    simple: "쉬운 핵심 풀이",
    context: "앞뒤 흐름 연결",
    example: "쉬운 일상 비유",
    terms: "핵심 용어 사전",
    keys: "꼭 읽을 핵심 문장",
    wait: "이 페이지를 분석하고 있어요",
    fail: "설명을 아직 못 만들었어요. 연결을 확인하고 다시 시도해 주세요.",
    retry: "다시 시도",
    ai: "AI 해설은 핵심 이해를 돕는 참고 자료예요. 정확한 인용은 원문을 확인해 주세요.",
    ask: "이 페이지에 대해 질문하기",
    askSlide: "이 슬라이드 그래프·논리 질문하기",
    addCard: "카드 저장",
    imp: ["참고 페이지", "참고 페이지", "알아두면 좋아요", "중요한 페이지", "핵심 페이지", "핵심 페이지"],
  },
  en: {
    tutor: "Tutor notes",
    slideTutor: "Slide tutor",
    visual: "How to read the figure/chart",
    logic: "Omitted logic & intuition",
    formula: "Formula & calculation steps",
    exam: "Exam & review takeaway",
    simple: "Plain explanation",
    context: "How it connects",
    example: "Everyday analogy",
    terms: "Key vocabulary",
    keys: "Key sentences",
    wait: "Analyzing this page",
    fail: "The explanation is not ready yet. Check your connection and try again.",
    retry: "Try again",
    ai: "AI notes help comprehension. Verify exact citations in the original.",
    ask: "Ask about this page",
    askSlide: "Ask about this slide's visual or logic",
    addCard: "Save card",
    imp: ["Skim", "Skim", "Good to know", "Important", "Core page", "Core page"],
  },
};

export function importanceTone(n: number) {
  return n >= 4 ? "high" : n === 3 ? "mid" : "low";
}

type PanelTab = "guide" | "quotes" | "terms";

/**
 * Editorial, high-readability Tutor Explanation Panel.
 * Optimized for BOTH university lecture slides (Audio Briefing + Professor Transcript Exam Signals + Visual Guide + Hidden Logic + Formula Steps + Exam Point)
 * and academic papers (Numbered points + Analogy + Context + Quotes + Terms).
 */
export function ExplanationBody({
  lang,
  pageNo = 1,
  docKind = "paper",
  data,
  transcriptCues = [],
  error,
  onRetry,
  active,
  onPressHighlight,
  onAsk,
  onJump,
  onOpenTranscript,
  onSaveCueCard,
  onSaveHighlightCard,
  onSaveTermCard,
  pageCount,
}: {
  lang: Lang;
  pageNo?: number;
  docKind?: DocKind;
  data: PageExplanation | null;
  transcriptCues?: TranscriptCue[];
  error: boolean;
  onRetry: () => void;
  active: number | null;
  onPressHighlight: (i: number) => void;
  onAsk: () => void;
  onJump: (page: number) => void;
  onOpenTranscript?: () => void;
  onSaveCueCard?: (cue: TranscriptCue) => void;
  onSaveHighlightCard?: (h: Highlight) => void;
  onSaveTermCard?: (t: Term) => void;
  pageCount: number;
}) {
  const c = useColors();
  const l = PANEL_TEXT[lang];
  const [tab, setTab] = useState<PanelTab>("guide");
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState<1 | 1.25 | 1.5>(1.0);

  useEffect(() => {
    stopSpeaking();
    setSpeaking(false);
    return () => stopSpeaking();
  }, [pageNo, lang]);

  function toggleAudio() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const script = buildBriefingScript(pageNo, lang, data, transcriptCues, docKind === "slide");
    if (!script) return;
    const ok = speakText(script, lang, rate, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  }

  function cycleRate() {
    const next: 1 | 1.25 | 1.5 = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 1;
    setRate(next);
    if (speaking) {
      const script = buildBriefingScript(pageNo, lang, data, transcriptCues, docKind === "slide");
      if (script) speakText(script, lang, next, () => setSpeaking(false));
    }
  }

  if (!data) {
    return (
      <View style={styles.wrap}>
        {error ? (
          <View style={[styles.card, { backgroundColor: c.surface2, borderColor: c.line }]}>
            <T color={c.ink2}>{l.fail}</T>
            <Button title={l.retry} icon="refresh" kind="secondary" small onPress={onRetry} style={{ alignSelf: "flex-start" }} />
          </View>
        ) : (
          <View style={{ gap: space.lg }}>
            <Skeleton lines={3} widths={["40%", "100%", "86%"]} />
            <Skeleton lines={4} />
            <Skeleton lines={2} widths={["100%", "55%"]} />
          </View>
        )}
      </View>
    );
  }

  const refs = Array.from(
    new Set(
      (data.context.match(/(\d+)\s*(?:쪽|페이지)|p\.?\s?(\d+)|page (\d+)/gi) ?? []).map((m) => Number(m.match(/\d+/)![0])),
    ),
  ).filter((n) => n >= 1 && n <= pageCount);

  const simplePoints = paragraphs(data.simple);

  // Calm Apple HIG semantic accents: neutral grouped surfaces with crisp semantic icons & left accent bars;
  // soft crimson tint reserved exclusively for high-priority Exam signals so they stand out cleanly.
  const visualInk = c.isDark ? "#30D158" : "#1D8348";
  const logicInk = c.isDark ? "#5E5CE6" : "#4A48C7";
  const formulaInk = c.isDark ? "#0A84FF" : "#0066D6";
  const examBg = c.isDark ? "rgba(255, 69, 58, 0.14)" : "rgba(255, 59, 48, 0.06)";
  const examBorder = c.isDark ? "rgba(255, 69, 58, 0.34)" : "rgba(255, 59, 48, 0.22)";
  const examInk = c.isDark ? "#FF6961" : "#D70015";
  const keyCueInk = c.isDark ? "#FF9F0A" : "#C96A00";

  const importantCues = transcriptCues.filter((x) => x.level === "exam" || x.level === "key");

  return (
    <View style={styles.wrap}>
      {/* Compact Audio Briefing Bar + Transcript Quick Entry */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {isTtsSupported() && (
          <View style={[styles.audioBar, { backgroundColor: speaking ? c.brandSoft : c.surface2, borderColor: speaking ? c.brandBorder : c.line }]}>
            <Pressable onPress={toggleAudio} style={[{ flexDirection: "row", alignItems: "center", gap: 6 }, cursorPointer]}>
              <Icon name={speaking ? "stop-circle" : "headset-outline"} size={15} color={speaking ? c.brand : c.ink} />
              <T v="caption" color={speaking ? c.brandInk : c.ink} style={{ fontFamily: font.semibold }}>
                {speaking ? "재생 중지" : lang === "ko" ? "음성 요약 듣기" : "Listen"}
              </T>
            </Pressable>
            <Pressable onPress={cycleRate} hitSlop={6} style={[styles.rateChip, cursorPointer, { backgroundColor: c.surface }]}>
              <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                {rate}×
              </T>
            </Pressable>
          </View>
        )}
        {onOpenTranscript && (
          <Pressable
            onPress={onOpenTranscript}
            style={({ pressed }) => [
              styles.audioBar,
              cursorPointer,
              {
                backgroundColor: importantCues.some((x) => x.level === "exam") ? examBg : c.surface2,
                borderColor: importantCues.some((x) => x.level === "exam") ? examBorder : c.line,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Icon name="mic-outline" size={14} color={importantCues.some((x) => x.level === "exam") ? examInk : c.ink} />
            <T v="caption" color={importantCues.some((x) => x.level === "exam") ? examInk : c.ink} style={{ fontFamily: font.semibold }}>
              {transcriptCues.length > 0 ? `대본 분석 (${transcriptCues.length})` : "강의 대본 연결"}
            </T>
          </Pressable>
        )}
      </View>

      {/* Clean Sub-Tab Switcher for Zero Wall-of-Text */}
      <Segmented<PanelTab>
        fullWidth
        value={tab}
        onChange={setTab}
        options={[
          { key: "guide", label: lang === "ko" ? (docKind === "slide" ? "슬라이드 풀이" : "쉬운 해설") : "Guide" },
          { key: "quotes", label: lang === "ko" ? `핵심 문장 ${data.highlights.length}` : `Quotes ${data.highlights.length}` },
          { key: "terms", label: lang === "ko" ? `용어 ${data.terms.length}` : `Terms ${data.terms.length}` },
        ]}
      />

      {tab === "guide" && (
        <View style={{ gap: space.md }}>
          {/* Professor Lecture Transcript Matched Signals (Crimson Exam-Likely vs Clean Accent Key Emphasis) */}
          {importantCues.map((cue) => {
            const isExam = cue.level === "exam";
            const bg = isExam ? examBg : c.surface2;
            const border = isExam ? examBorder : c.line;
            const ink = isExam ? examInk : keyCueInk;
            return (
              <View
                key={cue.id}
                style={[
                  styles.calloutCard,
                  {
                    backgroundColor: bg,
                    borderColor: border,
                    borderLeftWidth: 3,
                    borderLeftColor: ink,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.secHead}>
                    <Icon name={isExam ? "flame" : "mic"} size={14} color={ink} />
                    <T v="caption" color={ink} style={{ fontFamily: font.semibold }}>
                      {isExam ? "강의 대본 · 시험 출제 유력" : "강의 대본 · 교수님 강조 핵심"}
                    </T>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {!!cue.timestamp && (
                      <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                        {cue.timestamp}
                      </T>
                    )}
                    {onSaveCueCard && (
                      <Pressable
                        onPress={() => onSaveCueCard(cue)}
                        hitSlop={6}
                        style={[styles.miniChip, cursorPointer, { backgroundColor: c.surface }]}
                      >
                        <Icon name="albums-outline" size={11} color={c.brandInk} />
                        <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                          + 카드
                        </T>
                      </Pressable>
                    )}
                  </View>
                </View>
                <T v="caption" color={ink} style={{ fontFamily: font.medium }}>
                  {cue.reason}
                </T>
                <T v="small" color={c.ink} style={{ lineHeight: 22 }} selectable>
                  “{cue.quote}”
                </T>
              </View>
            );
          })}

          {/* Visual / Chart / Diagram Breakdown Card */}
          {!!data.visualGuide && (
            <View style={[styles.calloutCard, { backgroundColor: c.surface2, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: visualInk }]}>
              <View style={styles.secHead}>
                <Icon name="analytics-outline" size={14} color={visualInk} />
                <T v="caption" color={visualInk} style={{ fontFamily: font.semibold }}>
                  {l.visual}
                </T>
              </View>
              <MarkdownText text={data.visualGuide} />
            </View>
          )}

          {/* Hidden Logic & Inference Card */}
          {!!data.hiddenLogic && (
            <View style={[styles.calloutCard, { backgroundColor: c.surface2, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: logicInk }]}>
              <View style={styles.secHead}>
                <Icon name="git-network-outline" size={14} color={logicInk} />
                <T v="caption" color={logicInk} style={{ fontFamily: font.semibold }}>
                  {l.logic}
                </T>
              </View>
              <MarkdownText text={data.hiddenLogic} />
            </View>
          )}

          {/* Formula & Calculation Steps Card */}
          {!!data.formulaSteps && (
            <View style={[styles.calloutCard, { backgroundColor: c.surface2, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: formulaInk }]}>
              <View style={styles.secHead}>
                <Icon name="calculator-outline" size={14} color={formulaInk} />
                <T v="caption" color={formulaInk} style={{ fontFamily: font.semibold }}>
                  {l.formula}
                </T>
              </View>
              <MarkdownText text={data.formulaSteps} />
            </View>
          )}

          {/* Exam / High-Yield Takeaway Banner */}
          {!!data.examPoint && (
            <View style={[styles.calloutCard, { backgroundColor: examBg, borderColor: examBorder, borderLeftWidth: 3, borderLeftColor: examInk }]}>
              <View style={styles.secHead}>
                <Icon name="flag-outline" size={14} color={examInk} />
                <T v="caption" color={examInk} style={{ fontFamily: font.semibold }}>
                  {l.exam}
                </T>
              </View>
              <MarkdownText text={data.examPoint} />
            </View>
          )}

          {/* Numbered Easy Explanation Points */}
          <View style={{ gap: space.sm }}>
            <View style={styles.secHead}>
              <Icon name="bulb-outline" size={14} color={c.brand} />
              <T v="caption" color={c.muted} style={{ fontFamily: font.semibold }}>
                {l.simple}
              </T>
            </View>
            {simplePoints.map((p, i) => (
              <View key={i} style={[styles.pointCard, { backgroundColor: c.surface2, borderColor: c.line }]}>
                <View style={[styles.numBadge, { backgroundColor: c.brandSoft }]}>
                  <T v="caption" color={c.brandInk} style={{ fontFamily: font.bold, fontSize: 11 }}>
                    {String(i + 1).padStart(2, "0")}
                  </T>
                </View>
                <View style={{ flex: 1 }}>
                  <MarkdownText text={p} />
                </View>
              </View>
            ))}
          </View>

          {/* Everyday Analogy Card */}
          {!!data.example && (
            <View style={[styles.calloutCard, { backgroundColor: c.surface2, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: c.brand }]}>
              <View style={styles.secHead}>
                <Icon name="sparkles" size={14} color={c.brand} />
                <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                  {l.example}
                </T>
              </View>
              <MarkdownText text={data.example} />
            </View>
          )}

          {/* Context & Page Links Card */}
          {!!data.context && (
            <View style={[styles.card, { backgroundColor: c.surface2, borderColor: c.line }]}>
              <View style={styles.secHead}>
                <Icon name="git-compare-outline" size={14} color={c.muted} />
                <T v="caption" color={c.muted}>
                  {l.context}
                </T>
              </View>
              <MarkdownText text={data.context} color={c.ink} />
              {refs.length > 0 && (
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  {refs.map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => onJump(n)}
                      style={({ pressed }) => [
                        styles.pageChip,
                        cursorPointer,
                        { backgroundColor: c.surface, borderColor: c.lineStrong, opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      <T v="caption" color={c.ink}>
                        {lang === "ko" ? `${n}쪽으로 이동` : `Jump to p.${n}`}
                      </T>
                      <Icon name="arrow-forward" size={12} color={c.brandInk} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {tab === "quotes" && (
        <View style={{ gap: space.md }}>
          {data.highlights.length === 0 ? (
            <T v="small" color={c.muted} style={{ textAlign: "center", paddingVertical: space.lg }}>
              {lang === "ko" ? "이 페이지에 표시된 핵심 문장이 없어요." : "No highlighted sentences on this page."}
            </T>
          ) : (
            data.highlights.map((h, i) => {
              const selected = active === i;
              return (
                <Pressable
                  key={i}
                  onPress={() => onPressHighlight(i)}
                  style={({ pressed }) => [
                    styles.quoteCard,
                    cursorPointer,
                    {
                      backgroundColor: selected ? HL[h.kind].fill + (c.isDark ? "22" : "30") : c.surface2,
                      borderColor: selected ? HL[h.kind].fill : c.line,
                      opacity: pressed ? 0.86 : 1,
                    },
                    selected && elevation(c, 1),
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <Chip
                      text={HL[h.kind][lang]}
                      color={c.isDark ? HL[h.kind].darkInk : HL[h.kind].ink}
                      bg={HL[h.kind].fill + (c.isDark ? "2A" : "55")}
                    />
                    {onSaveHighlightCard && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          onSaveHighlightCard(h);
                        }}
                        hitSlop={8}
                        style={({ pressed }) => [styles.miniChip, cursorPointer, { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Icon name="albums-outline" size={12} color={c.brandInk} />
                        <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                          {l.addCard}
                        </T>
                      </Pressable>
                    )}
                  </View>
                  <T v="serif" style={{ fontSize: 15.5, lineHeight: 24, fontFamily: font.serifItalic }} color={c.ink}>
                    “{h.phrase}”
                  </T>
                  <View style={[styles.quoteNote, { borderLeftColor: HL[h.kind].fill }]}>
                    <T v="small" color={c.ink}>
                      {h.note}
                    </T>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      )}

      {tab === "terms" && (
        <View style={{ gap: space.sm }}>
          {data.terms.length === 0 ? (
            <T v="small" color={c.muted} style={{ textAlign: "center", paddingVertical: space.lg }}>
              {lang === "ko" ? "이 페이지에 정리된 핵심 용어가 없어요." : "No key terms listed for this page."}
            </T>
          ) : (
            data.terms.map((t, i) => (
              <View key={i} style={[styles.termCard, { backgroundColor: c.surface2, borderColor: c.line }]}>
                <View style={styles.rowBetween}>
                  <View style={[styles.termBadge, { backgroundColor: c.surface, borderColor: c.lineStrong }]}>
                    <T v="h2" style={{ fontSize: 14.5 }}>
                      {t.term}
                    </T>
                  </View>
                  {onSaveTermCard && (
                    <Pressable
                      onPress={() => onSaveTermCard(t)}
                      hitSlop={8}
                      style={({ pressed }) => [styles.miniChip, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Icon name="albums-outline" size={12} color={c.brandInk} />
                      <T v="caption" color={c.brandInk} style={{ fontSize: 11 }}>
                        {l.addCard}
                      </T>
                    </Pressable>
                  )}
                </View>
                <T v="body" style={{ fontSize: 15, lineHeight: 24 }} color={c.ink}>
                  {t.meaning}
                </T>
              </View>
            ))
          )}
        </View>
      )}

      <Button title={docKind === "slide" ? l.askSlide : l.ask} icon="chatbubble-ellipses-outline" kind="secondary" onPress={onAsk} />
      <T v="caption" color={c.muted} style={{ textAlign: "center", lineHeight: 18 }}>
        {l.ai}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg, paddingTop: space.sm, paddingBottom: space.xxl },
  secHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  calloutCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  pointCard: { flexDirection: "row", alignItems: "flex-start", gap: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  numBadge: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", marginTop: 2, flexShrink: 0 },
  quoteCard: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.sm },
  quoteNote: { borderLeftWidth: 3, paddingLeft: space.md, marginTop: 2 },
  termCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  termBadge: { borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  miniChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  audioBar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 11, paddingVertical: 6, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  rateChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill },
  pageChip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
});
