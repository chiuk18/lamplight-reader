import { memo, useMemo } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { findPhrase } from "../../supabase/functions/_shared/highlights.ts";
import type { Paragraph } from "../../supabase/functions/_shared/paragraphs.ts";
import type { Highlight, Lang } from "../../supabase/functions/_shared/types.ts";
import type { ReaderPrefs } from "../lib/readerPrefs";
import { elevation, font, HL, radius, space, type as typo, useColors } from "../theme";
import { MarkdownText } from "./MarkdownText";
import { cursorPointer, Icon, T } from "./ui";

export type PassageMode = "explain" | "translate";
export interface PassageResult {
  mode: PassageMode;
  text?: string;
  loading?: boolean;
  error?: boolean;
}

const L = {
  ko: {
    explain: "쉽게 풀기",
    translate: "번역",
    ask: "질문",
    card: "카드 저장",
    note: "메모",
    page: (n: number) => `${n}쪽`,
    explainT: "쉽게 풀면",
    translateT: "번역",
    fail: "답을 받지 못했어요. 다시 눌러 주세요.",
  },
  en: {
    explain: "Explain",
    translate: "Plain English",
    ask: "Ask",
    card: "Save Card",
    note: "Note",
    page: (n: number) => `Page ${n}`,
    explainT: "In plain words",
    translateT: "Plain English",
    fail: "No answer came back. Tap again.",
  },
};

/** Paragraph text with the page's key phrases & search query marked inline. */
function Marked({
  text,
  highlights,
  heading,
  prefs,
  searchQuery,
}: {
  text: string;
  highlights: Highlight[];
  heading: boolean;
  prefs: ReaderPrefs;
  searchQuery?: string;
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

  const bodySize = prefs.fontSize;
  const bodyLine = Math.round(prefs.fontSize * prefs.lineScale);
  const bodyFamily = prefs.fontFamily === "sans" ? font.regular : font.serif;
  const base = heading
    ? [typo.h2, { fontSize: Math.max(18, bodySize + 2), lineHeight: Math.round((bodySize + 2) * 1.45), color: c.ink }]
    : [{ fontFamily: bodyFamily, fontSize: bodySize, lineHeight: bodyLine, color: c.ink }];

  return (
    <Text style={base} selectable>
      {parts.map((p, i) =>
        p.search ? (
          <Text key={i} style={{ backgroundColor: c.brand + "77", color: c.ink }}>
            {p.s}
          </Text>
        ) : p.h ? (
          <Text key={i} style={{ backgroundColor: HL[p.h.kind].fill + (c.isDark ? "44" : "88") }}>
            {p.s}
          </Text>
        ) : (
          <Text key={i}>{p.s}</Text>
        ),
      )}
    </Text>
  );
}

export const ReadingPage = memo(function ReadingPage({
  pageNo,
  paras,
  highlights,
  lang,
  prefs,
  searchQuery,
  bookmarked,
  selected,
  results,
  onSelect,
  onAction,
  onAsk,
  onSaveCard,
  onAddNote,
  floating,
  onReveal,
}: {
  floating?: boolean;
  onReveal?: (y: number) => void;
  pageNo: number;
  paras: Paragraph[];
  highlights: Highlight[];
  lang: Lang;
  prefs: ReaderPrefs;
  searchQuery?: string;
  bookmarked?: boolean;
  selected: number | null;
  results: Record<string, PassageResult | undefined>;
  onSelect: (i: number | null) => void;
  onAction: (i: number, mode: PassageMode) => void;
  onAsk: (i: number) => void;
  onSaveCard?: (i: number, text: string) => void;
  onAddNote?: (i: number, text: string) => void;
}) {
  const c = useColors();
  const l = L[lang];
  return (
    <View style={styles.page}>
      <View style={styles.divider}>
        <View style={[styles.rule, { backgroundColor: c.line }]} />
        <View style={styles.pageBadge}>
          {bookmarked && <Icon name="bookmark" size={12} color={c.brand} />}
          <T v="caption" color={c.muted}>
            {l.page(pageNo)}
          </T>
        </View>
        <View style={[styles.rule, { backgroundColor: c.line }]} />
      </View>
      {paras.length === 0 && (
        <T v="small" color={c.muted}>
          {lang === "ko" ? "이 페이지에는 읽을 수 있는 글자가 없어요. 원문 보기로 그림을 확인해 주세요." : "No text on this page. Switch to the original view to see it."}
        </T>
      )}
      {paras.map((p, i) => {
        const on = selected === i;
        const res = floating && on ? [] : ((["explain", "translate"] as PassageMode[]).map((m) => results[`${i}:${m}`]).filter(Boolean) as PassageResult[]);
        return (
          <View key={i} style={{ marginBottom: p.heading ? space.sm : space.lg }} onLayout={on && onReveal ? (e) => onReveal(e.nativeEvent.layout.y) : undefined}>
            <Pressable
              testID={`para-${pageNo}-${i}`}
              onPress={() => (p.heading ? null : onSelect(on ? null : i))}
              style={[styles.para, !p.heading && cursorPointer, on && { backgroundColor: c.surface, borderColor: c.brand }]}
              accessibilityRole={p.heading ? "header" : "button"}
            >
              <Marked text={p.text} highlights={highlights} heading={p.heading} prefs={prefs} searchQuery={searchQuery} />
            </Pressable>
            {on && !floating && (
              <View style={styles.actions}>
                {(
                  [
                    ["explain", "bulb-outline", l.explain],
                    ["translate", "language-outline", l.translate],
                  ] as const
                ).map(([m, icon, label]) => (
                  <Pressable key={m} onPress={() => onAction(i, m)} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.primary, opacity: pressed ? 0.8 : 1 }]}>
                    <Icon name={icon} size={14} color={c.onPrimary} />
                    <Text style={[typo.caption, { color: c.onPrimary, fontSize: 13 }]}>{label}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => onAsk(i)} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.8 : 1 }]}>
                  <Icon name="chatbubble-outline" size={14} color={c.ink} />
                  <Text style={[typo.caption, { color: c.ink, fontSize: 13 }]}>{l.ask}</Text>
                </Pressable>
                {onAddNote && (
                  <Pressable onPress={() => onAddNote(i, p.text)} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.8 : 1 }]}>
                    <Icon name="document-text-outline" size={14} color={c.ink} />
                    <Text style={[typo.caption, { color: c.ink, fontSize: 13 }]}>{l.note}</Text>
                  </Pressable>
                )}
                {onSaveCard && (
                  <Pressable onPress={() => onSaveCard(i, p.text)} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.8 : 1 }]}>
                    <Icon name="albums-outline" size={14} color={c.brandInk} />
                    <Text style={[typo.caption, { color: c.brandInk, fontSize: 13 }]}>{l.card}</Text>
                  </Pressable>
                )}
              </View>
            )}
            {res.map((r) => (
              <ResultCard key={r.mode} r={r} lang={lang} />
            ))}
          </View>
        );
      })}
    </View>
  );
});

function ResultCard({ r, lang }: { r: PassageResult; lang: Lang }) {
  const c = useColors();
  const l = L[lang];
  const tr = r.mode === "translate";
  return (
    <View style={[styles.result, { backgroundColor: tr ? c.surface : c.brandSoft, borderColor: c.line }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <Icon name={tr ? "language-outline" : "bulb-outline"} size={14} color={tr ? c.muted : c.brandInk} />
        <T v="caption" color={tr ? c.muted : c.brandInk}>
          {tr ? l.translateT : l.explainT}
        </T>
        {r.loading && <ActivityIndicator size="small" color={c.muted} style={{ marginLeft: 4 }} />}
      </View>
      {r.loading ? (
        <T v="small" color={c.muted}>
          {lang === "ko" ? "쓰는 중…" : "Writing…"}
        </T>
      ) : r.error ? (
        <T v="small" color={c.danger}>
          {l.fail}
        </T>
      ) : (
        <MarkdownText text={r.text ?? ""} />
      )}
    </View>
  );
}

/** Floating card for the selected paragraph (phone): actions on top, answers below. */
export function PassagePanel({
  lang,
  results,
  maxHeight,
  onAction,
  onAsk,
  onSaveCard,
  onClose,
}: {
  lang: Lang;
  results: PassageResult[];
  maxHeight: number;
  onAction: (mode: PassageMode) => void;
  onAsk: () => void;
  onSaveCard?: () => void;
  onClose: () => void;
}) {
  const c = useColors();
  const l = L[lang];
  return (
    <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.lineStrong, maxHeight }, elevation(c, 3)]}>
      <View style={styles.panelBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ gap: 6, alignItems: "center", paddingRight: 4 }}>
          {(
            [
              ["explain", "bulb-outline", l.explain],
              ["translate", "language-outline", l.translate],
            ] as const
          ).map(([m, icon, label]) => (
            <Pressable key={m} accessibilityRole="button" accessibilityLabel={label} onPress={() => onAction(m)} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.primary, opacity: pressed ? 0.8 : 1 }]}>
              <Icon name={icon} size={14} color={c.onPrimary} />
              <Text style={[typo.caption, { color: c.onPrimary, fontSize: 12.5 }]}>{label}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel={l.ask} onPress={onAsk} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.8 : 1 }]}>
            <Icon name="chatbubble-outline" size={14} color={c.ink} />
            <Text style={[typo.caption, { color: c.ink, fontSize: 12.5 }]}>{l.ask}</Text>
          </Pressable>
          {onSaveCard && (
            <Pressable accessibilityRole="button" accessibilityLabel={l.card} onPress={onSaveCard} style={({ pressed }) => [styles.action, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.8 : 1 }]}>
              <Icon name="albums-outline" size={14} color={c.brandInk} />
              <Text style={[typo.caption, { color: c.brandInk, fontSize: 12.5 }]}>{lang === "ko" ? "카드" : "Card"}</Text>
            </Pressable>
          )}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel={lang === "ko" ? "닫기" : "Close"} onPress={onClose} hitSlop={10} style={[styles.close, cursorPointer, { backgroundColor: c.surface2 }]}>
          <Icon name="close" size={16} color={c.ink2} />
        </Pressable>
      </View>
      {results.length > 0 && (
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }}>
          {results.map((r) => (
            <ResultCard key={r.mode} r={r} lang={lang} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  panelBar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  page: { paddingHorizontal: space.xl, paddingBottom: space.md },
  divider: { flexDirection: "row", alignItems: "center", gap: space.md, marginVertical: space.lg },
  pageBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  para: { borderRadius: radius.md, borderWidth: 1, borderColor: "transparent", marginHorizontal: -space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  actions: { flexDirection: "row", gap: 6, marginTop: space.sm, flexWrap: "wrap" },
  action: { flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 11, borderRadius: radius.pill },
  result: { marginTop: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
});
