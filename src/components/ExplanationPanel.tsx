import { Pressable, StyleSheet, View } from "react-native";
import { paragraphs } from "../../supabase/functions/_shared/explanation.ts";
import type { Highlight, Lang, PageExplanation, Term } from "../../supabase/functions/_shared/types.ts";
import { font, HL, radius, space, useColors } from "../theme";
import { MarkdownText } from "./MarkdownText";
import { Button, cursorPointer, Icon, Skeleton, T, type IconName } from "./ui";

export const PANEL_TEXT = {
  ko: {
    tutor: "튜터 해설",
    simple: "쉽게 풀면",
    context: "앞뒤 연결",
    example: "예를 들면",
    terms: "핵심 용어",
    keys: "꼭 읽을 문장",
    wait: "이 페이지를 읽고 있어요",
    fail: "설명을 아직 못 만들었어요. 연결을 확인하고 다시 시도해 주세요.",
    retry: "다시 시도",
    ai: "AI가 만든 설명이라 틀릴 수 있어요. 중요한 내용은 원문으로 확인해 주세요.",
    ask: "이 페이지에 대해 질문하기",
    addCard: "+ 카드",
    imp: ["가볍게 훑어도 돼요", "가볍게 훑어도 돼요", "알아 두면 좋아요", "중요한 페이지", "핵심 페이지", "핵심 페이지"],
  },
  en: {
    tutor: "Tutor notes",
    simple: "In plain words",
    context: "How it connects",
    example: "For example",
    terms: "Key terms",
    keys: "Sentences to read closely",
    wait: "Reading this page",
    fail: "The explanation is not ready yet. Check the connection and try again.",
    retry: "Try again",
    ai: "Made by AI and can be wrong. Check important points in the original.",
    ask: "Ask about this page",
    addCard: "+ Card",
    imp: ["Skim", "Skim", "Good to know", "Important page", "Core page", "Core page"],
  },
};

export function importanceTone(n: number) {
  return n >= 4 ? "high" : n === 3 ? "mid" : "low";
}

function Section({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name={icon} size={15} color={c.muted} />
        <T v="caption" color={c.muted}>
          {title}
        </T>
      </View>
      {children}
    </View>
  );
}

/** The scrolling part of the tutor sheet. The gist sits in the sheet header. */
export function ExplanationBody({
  lang,
  data,
  error,
  onRetry,
  active,
  onPressHighlight,
  onAsk,
  onJump,
  onSaveHighlightCard,
  onSaveTermCard,
  pageCount,
}: {
  lang: Lang;
  data: PageExplanation | null;
  error: boolean;
  onRetry: () => void;
  active: number | null;
  onPressHighlight: (i: number) => void;
  onAsk: () => void;
  onJump: (page: number) => void;
  onSaveHighlightCard?: (h: Highlight) => void;
  onSaveTermCard?: (t: Term) => void;
  pageCount: number;
}) {
  const c = useColors();
  const l = PANEL_TEXT[lang];
  if (!data) {
    return (
      <View style={styles.wrap}>
        {error ? (
          <View style={{ gap: space.md, alignItems: "flex-start" }}>
            <T color={c.ink2}>{l.fail}</T>
            <Button title={l.retry} icon="refresh" kind="secondary" small onPress={onRetry} />
          </View>
        ) : (
          <View style={{ gap: space.xl }}>
            <Skeleton lines={3} widths={["40%", "100%", "86%"]} />
            <Skeleton lines={4} />
            <Skeleton lines={2} widths={["100%", "50%"]} />
          </View>
        )}
      </View>
    );
  }
  const refs = Array.from(new Set((data.context.match(/(\d+)\s*(?:쪽|페이지)|p\.?\s?(\d+)|page (\d+)/gi) ?? []).map((m) => Number(m.match(/\d+/)![0])))).filter((n) => n >= 1 && n <= pageCount);
  return (
    <View style={styles.wrap}>
      {data.highlights.length > 0 && (
        <Section icon="color-wand-outline" title={l.keys}>
          <View style={{ gap: space.sm }}>
            {data.highlights.map((h, i) => (
              <Pressable
                key={i}
                onPress={() => onPressHighlight(i)}
                style={({ pressed }) => [
                  styles.key,
                  cursorPointer,
                  { backgroundColor: active === i ? HL[h.kind].fill + (c.isDark ? "28" : "40") : c.surface2, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <View style={[styles.keyBar, { backgroundColor: HL[h.kind].fill }]} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <T v="caption" color={c.isDark ? HL[h.kind].darkInk : HL[h.kind].ink}>
                      {HL[h.kind][lang]}
                    </T>
                    {onSaveHighlightCard && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          onSaveHighlightCard(h);
                        }}
                        hitSlop={8}
                        style={({ pressed }) => [styles.miniChip, cursorPointer, { backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Icon name="albums-outline" size={11} color={c.ink2} />
                        <T v="caption" color={c.ink2} style={{ fontSize: 11 }}>
                          {l.addCard}
                        </T>
                      </Pressable>
                    )}
                  </View>
                  <T v="serif" style={{ fontSize: 15, lineHeight: 22, fontFamily: font.serifItalic }} color={c.ink}>
                    “{h.phrase}”
                  </T>
                  <T v="small" color={c.ink2}>
                    {h.note}
                  </T>
                </View>
              </Pressable>
            ))}
          </View>
        </Section>
      )}

      <Section icon="bulb-outline" title={l.simple}>
        <View style={{ gap: space.md }}>
          {paragraphs(data.simple).map((p, i) => (
            <MarkdownText key={i} text={p} />
          ))}
        </View>
      </Section>

      {!!data.context && (
        <Section icon="git-compare-outline" title={l.context}>
          <MarkdownText text={data.context} color={c.ink2} />
          {refs.length > 0 && (
            <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
              {refs.map((n) => (
                <Pressable key={n} onPress={() => onJump(n)} style={({ pressed }) => [styles.pageChip, cursorPointer, { borderColor: c.lineStrong, opacity: pressed ? 0.7 : 1 }]}>
                  <T v="caption">{lang === "ko" ? `${n}쪽으로` : `Go to p.${n}`}</T>
                  <Icon name="arrow-forward" size={12} color={c.ink2} />
                </Pressable>
              ))}
            </View>
          )}
        </Section>
      )}

      {!!data.example && (
        <Section icon="sparkles-outline" title={l.example}>
          <View style={[styles.example, { backgroundColor: c.brandSoft }]}>
            <MarkdownText text={data.example} />
          </View>
        </Section>
      )}

      {data.terms.length > 0 && (
        <Section icon="book-outline" title={l.terms}>
          <View style={[styles.terms, { borderColor: c.line }]}>
            {data.terms.map((t, i) => (
              <View key={i} style={[styles.term, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                <View style={styles.rowBetween}>
                  <T v="h2" style={{ fontSize: 15, flex: 1 }}>
                    {t.term}
                  </T>
                  {onSaveTermCard && (
                    <Pressable
                      onPress={() => onSaveTermCard(t)}
                      hitSlop={8}
                      style={({ pressed }) => [styles.miniChip, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Icon name="albums-outline" size={11} color={c.ink2} />
                      <T v="caption" color={c.ink2} style={{ fontSize: 11 }}>
                        {l.addCard}
                      </T>
                    </Pressable>
                  )}
                </View>
                <T v="small" color={c.ink2}>
                  {t.meaning}
                </T>
              </View>
            ))}
          </View>
        </Section>
      )}

      <Button title={l.ask} icon="chatbubble-ellipses-outline" kind="secondary" onPress={onAsk} />
      <T v="caption" color={c.muted} style={{ textAlign: "center" }}>
        {l.ai}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xl, paddingTop: space.md, paddingBottom: space.xxl },
  key: { flexDirection: "row", gap: space.md, padding: space.md, borderRadius: radius.md },
  keyBar: { width: 4, borderRadius: 2 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  miniChip: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill },
  example: { borderRadius: radius.md, padding: space.lg },
  terms: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space.md },
  term: { paddingVertical: space.md, gap: 4 },
  pageChip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
});
