import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TextInputInstance } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { clozeParts, type ClozeItem, type GradedItem, LEVEL_TEXT, type RecallLevel } from "../../supabase/functions/_shared/recall.ts";
import type { Lang } from "../../supabase/functions/_shared/types.ts";
import { font, radius, space, type as typo, useColors, type Colors } from "../theme";
import { Icon, noOutline, T } from "./ui";

/** Four short bars, filled up to the level, with the level's name. */
export function LevelMeter({ level, lang, size = "md", color }: { level: RecallLevel; lang: Lang; size?: "sm" | "md"; color?: string }) {
  const c = useColors();
  const tint = color ?? c.brand;
  const w = size === "sm" ? 10 : 14;
  return (
    <View style={styles.meter}>
      <View style={{ flexDirection: "row", gap: 3, alignItems: "flex-end" }}>
        {[1, 2, 3, 4].map((n) => (
          <View key={n} style={{ width: w * 0.45, height: (size === "sm" ? 6 : 8) + n * (size === "sm" ? 2 : 3), borderRadius: 2, backgroundColor: n <= level ? tint : c.line }} />
        ))}
      </View>
      <Text style={[typo.caption, { color: c.ink2, fontSize: size === "sm" ? 12 : 13 }]}>
        Lv.{level} {LEVEL_TEXT[lang][level].name}
      </Text>
    </View>
  );
}

const SHORT: Record<Lang, string[]> = { ko: ["빈칸", "질문", "제목만", "백지"], en: ["Blanks", "Questions", "Heading", "Blank"] };

/** Four level tabs. With withAuto, a first "추천" tab means "each section's own level". */
export function LevelTabs({ value, onChange, lang, disabled = [], withAuto }: { value: RecallLevel | null; onChange: (l: RecallLevel | null) => void; lang: Lang; disabled?: RecallLevel[]; withAuto?: boolean }) {
  const c = useColors();
  const opts: Array<RecallLevel | null> = withAuto ? [null, 1, 2, 3, 4] : [1, 2, 3, 4];
  return (
    <View style={[styles.tabs, { backgroundColor: c.surface2 }]}>
      {opts.map((o) => {
        const on = o === value;
        const off = o !== null && disabled.includes(o);
        const label = o === null ? (lang === "ko" ? "추천" : "Auto") : SHORT[lang][o - 1];
        return (
          <Pressable
            key={String(o)}
            accessibilityRole="button"
            accessibilityLabel={o === null ? label : `Lv.${o} ${LEVEL_TEXT[lang][o].name}`}
            accessibilityState={{ selected: on, disabled: off }}
            onPress={off ? undefined : () => onChange(o)}
            style={[styles.tab, noOutline, on && [{ backgroundColor: c.surface }, { shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 }], off && { opacity: 0.35 }]}
          >
            {o === null ? (
              <Icon name="sparkles" size={12} color={on ? c.brandInk : c.muted} />
            ) : (
              <View style={{ flexDirection: "row", gap: 2, alignItems: "flex-end", height: 12 }}>
                {[1, 2, 3, 4].map((n) => (
                  <View key={n} style={{ width: 3, height: 4 + n * 2, borderRadius: 1, backgroundColor: n <= o ? (on ? c.brand : c.muted) : c.line }} />
                ))}
              </View>
            )}
            <Text style={[typo.caption, { color: on ? c.ink : c.muted, fontSize: 12 }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function scoreTone(c: Colors, score: number) {
  return score >= 80 ? { fg: c.good, bg: c.goodSoft } : score >= 50 ? { fg: c.brandInk, bg: c.brandSoft } : { fg: c.danger, bg: c.dangerSoft };
}

const ACircle = Animated.createAnimatedComponent(Circle);

/** Animated ring that fills to the score. */
export function ScoreRing({ score, size = 132, stroke = 11, caption }: { score: number; size?: number; stroke?: number; caption?: string }) {
  const c = useColors();
  const tone = scoreTone(c, score);
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const v = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    v.setValue(0);
    const id = v.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(v, { toValue: score, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [score, v]);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surface2} strokeWidth={stroke} fill="none" />
        <ACircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={score >= 80 ? c.good : score >= 50 ? c.brand : c.danger}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len} ${len}`}
          strokeDashoffset={v.interpolate({ inputRange: [0, 100], outputRange: [len, 0] })}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontFamily: font.bold, fontSize: size * 0.3, color: c.ink, letterSpacing: -1 }}>{shown}</Text>
      {caption ? <T v="caption" color={c.muted}>{caption}</T> : null}
    </View>
  );
}

/** A key sentence with its blank. The blank shows what is typed below it. */
export function ClozeCard({ item, index, value, onChange, onSubmit, lang, inputRef }: { item: ClozeItem; index: number; value: string; onChange: (v: string) => void; onSubmit?: () => void; lang: Lang; inputRef?: (r: TextInputInstance | null) => void }) {
  const c = useColors();
  const [before, answer, after] = clozeParts(item);
  const [focus, setFocus] = useState(false);
  const filled = value.trim().length > 0;
  const blank = filled ? ` ${value.trim()} ` : ` ${"\u2002".repeat(Math.max(4, Math.min(12, answer.length)))} `;
  return (
    <View style={[styles.cloze, { backgroundColor: c.surface, borderColor: focus ? c.ink : c.line }]}>
      <View style={styles.clozeHead}>
        <View style={[styles.num, { backgroundColor: filled ? c.primary : c.surface2 }]}>
          <Text style={[typo.caption, { color: filled ? c.onPrimary : c.muted }]}>{index + 1}</Text>
        </View>
        <T v="caption" color={c.muted}>
          {lang === "ko" ? `${item.page}쪽` : `Page ${item.page}`}
        </T>
      </View>
      <Text style={[typo.serif, { color: c.ink }]}>
        {before}
        <Text style={{ backgroundColor: filled ? c.brandSoft : c.surface2, color: filled ? c.brandInk : c.muted, fontFamily: font.semibold, textDecorationLine: filled ? "none" : "underline" }}>{blank}</Text>
        {after}
      </Text>
      <View style={[styles.inputLine, { borderColor: focus ? c.ink : c.line, backgroundColor: c.surface2 }]}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onSubmitEditing={onSubmit}
          returnKeyType="next"
          blurOnSubmit={false}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={lang === "ko" ? `빈칸 ${index + 1}에 들어갈 key term` : `Key term for blank ${index + 1}`}
          placeholderTextColor={c.muted}
          style={[styles.input, noOutline, { color: c.ink }]}
        />
      </View>
    </View>
  );
}

const STATUS = {
  recalled: { icon: "checkmark-circle", ko: "기억함", en: "Recalled" },
  missed: { icon: "ellipse-outline", ko: "빠뜨림", en: "Missed" },
  wrong: { icon: "close-circle", ko: "잘못 기억", en: "Misremembered" },
} as const;

export function statusColors(c: Colors, s: GradedItem["status"]) {
  return s === "recalled" ? { fg: c.good, bg: c.goodSoft } : s === "wrong" ? { fg: c.danger, bg: c.dangerSoft } : { fg: c.brandInk, bg: c.brandSoft };
}

export function statusLabel(s: GradedItem["status"], lang: Lang) {
  return STATUS[s][lang];
}

/** One graded point: what it was, what you wrote, and a jump to the page. */
export function ResultItem({ item, title, detail, lang, onJump }: { item: GradedItem; title: string; detail?: string; lang: Lang; onJump?: () => void }) {
  const c = useColors();
  const tone = statusColors(c, item.status);
  return (
    <View style={[styles.result, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={[styles.resultBar, { backgroundColor: tone.fg }]} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={styles.row}>
          <Icon name={STATUS[item.status].icon} size={16} color={tone.fg} />
          <T v="caption" color={tone.fg}>
            {STATUS[item.status][lang]}
          </T>
        </View>
        <T v="h2" style={{ fontSize: 15, lineHeight: 22 }}>
          {title}
        </T>
        {detail ? (
          <T v="small" color={c.ink2}>
            {detail}
          </T>
        ) : null}
        {item.status === "wrong" && item.said ? (
          <View style={[styles.said, { backgroundColor: c.surface2 }]}>
            <T v="caption" color={c.muted}>
              {lang === "ko" ? "내가 쓴 것" : "You wrote"}
            </T>
            <T v="small" color={c.ink2} style={{ textDecorationLine: "line-through" }}>
              {item.said}
            </T>
          </View>
        ) : null}
        {item.status !== "recalled" && onJump ? (
          <Pressable accessibilityRole="button" accessibilityLabel={lang === "ko" ? "원문에서 보기" : "See in the text"} onPress={onJump} hitSlop={8} style={({ pressed }) => [styles.jump, { opacity: pressed ? 0.6 : 1 }]}>
            <T v="caption" color={c.ink}>
              {lang === "ko" ? "원문에서 보기" : "See in the text"}
            </T>
            <Icon name="arrow-forward" size={13} color={c.ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", borderRadius: radius.md, padding: 3, gap: 2 },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, borderRadius: radius.sm },
  meter: { flexDirection: "row", alignItems: "center", gap: 8 },
  cloze: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.md },
  clozeHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  inputLine: { borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md },
  input: { height: 46, fontSize: 16, fontFamily: font.medium },
  result: { flexDirection: "row", gap: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, overflow: "hidden" },
  resultBar: { width: 3, borderRadius: 2, alignSelf: "stretch" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  said: { borderRadius: radius.sm, padding: space.sm, gap: 2 },
  jump: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginTop: 2 },
});
