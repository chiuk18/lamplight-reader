import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import type { ScrollViewInstance, TextInputInstance } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ClozeCard, LevelMeter, LevelTabs, ResultItem, ScoreRing, scoreTone } from "../../components/Recall";
import { Button, Icon, IconButton, noOutline, ProgressBar, Skeleton, T } from "../../components/ui";
import { BackendError } from "../../lib/backend";
import { recordStudyDay } from "../../lib/annotations";
import { select, tap } from "../../lib/haptics";
import { clearDraft, loadDraft, saveDraft } from "../../lib/recallDraft";
import { useApp } from "../../lib/store";
import { itemTarget, LEVEL_TEXT, LEVELS, type GradedItem, type RecallGrade, type RecallLevel, type RecallPlan, type SectionProgress } from "../../../supabase/functions/_shared/recall.ts";
import type { Lang } from "../../../supabase/functions/_shared/types.ts";
import { elevation, font, radius, space, useColors } from "../../theme";

type Phase = "overview" | "answer" | "result" | "done";
interface Outcome {
  grade: RecallGrade;
  nextLevel: RecallLevel;
  cardsAdded: number;
  from: RecallLevel;
}

const COPY = {
  ko: {
    kicker: "백지복습",
    intro: "보지 않고 떠올려 보는 게 다시 읽는 것보다 훨씬 오래 남아요. 섹션마다 실력에 맞춰 힌트를 줄여 가요.",
    ladder: "레벨이 오를수록 힌트가 줄어요",
    sections: "섹션",
    notYet: "아직 안 함",
    start: (n: number) => `복습 시작 · 섹션 ${n}개`,
    avg: "평균 기억률",
    cards: "저장한 카드",
    rounds: "복습 횟수",
    hint: "힌트",
    hinted: "이 섹션 레벨보다 쉽게 하는 중이에요. 점수는 이 레벨로 매겨요",
    startAt: "시작 레벨",
    autoNote: "섹션마다 지난 점수에 맞는 레벨로 나와요. 문제 화면 위쪽 탭으로 언제든 바꿀 수 있어요.",
    fixedNote: (n: string) => `모든 섹션을 ${n}로 시작해요. 문제 화면 위쪽 탭으로 언제든 바꿀 수 있어요.`,
    dontKnow: "모르겠어요",
    grade: "채점하기",
    grading: "채점하는 중",
    gradingSub: "원문과 하나씩 비교하고 있어요",
    sectionN: (i: number, n: number) => `섹션 ${i} / ${n}`,
    blankTitle: "제목도 떠올려 보세요",
    write: "기억나는 대로 써 보세요. 키워드만 적어도 괜찮아요.",
    scaffold: ["문제·질문", "핵심 주장·정의", "방법", "결과·숫자", "한계"],
    answerPh: "기억나는 대로 짧게",
    rate: "기억률",
    up: (l: string) => `다음엔 ${l}로 올라가요`,
    down: (l: string) => `다음엔 ${l}로 조금 쉽게 해요`,
    stay: (l: string) => `다음에도 ${l}로 해요`,
    saved: (n: number) => `빠진 내용 ${n}개를 플래시카드로 저장했어요`,
    seeCards: "카드 보기",
    next: "다음 섹션",
    finish: "결과 보기",
    retry: "다시 하기",
    doneTitle: "복습을 마쳤어요",
    doneSub: (n: number) => `섹션 ${n}개를 떠올려 봤어요. 빠진 부분은 카드로 다시 볼 수 있어요.`,
    reviewCards: (n: number) => `플래시카드 복습하기 · ${n}장`,
    reread: "원문 다시 읽기",
    library: "서재로",
    loading: "복습지를 만드는 중",
    loadingSub: "문서를 섹션으로 나누고 핵심을 고르고 있어요",
    fail: "복습지를 만들지 못했어요. 잠시 뒤 다시 열어 주세요.",
    quota: "오늘 AI 채점을 다 썼어요. 빈칸 채우기는 계속 할 수 있어요.",
    gradeFail: "채점하지 못했어요. 다시 눌러 주세요.",
  },
  en: {
    kicker: "Recall review",
    intro: "Recalling without looking lasts far longer than rereading. Each section gets less help as you improve.",
    ladder: "Higher levels give less help",
    sections: "Sections",
    notYet: "Not yet",
    start: (n: number) => `Start · ${n} sections`,
    avg: "Average",
    cards: "Cards saved",
    rounds: "Rounds",
    hint: "Hint",
    hinted: "Easier than this section's level. The score counts at this level",
    startAt: "Start level",
    autoNote: "Each section opens at the level its last score earned. Switch anytime with the tabs on the question screen.",
    fixedNote: (n: string) => `Every section starts at ${n}. Switch anytime with the tabs on the question screen.`,
    dontKnow: "I don't know",
    grade: "Check",
    grading: "Checking",
    gradingSub: "Comparing with the text, point by point",
    sectionN: (i: number, n: number) => `Section ${i} of ${n}`,
    blankTitle: "Try to recall the heading too",
    write: "Write what you remember. Keywords are fine.",
    scaffold: ["Question", "Main claim", "Method", "Result", "Limits"],
    answerPh: "Short answer from memory",
    rate: "recalled",
    up: (l: string) => `Next time: ${l}`,
    down: (l: string) => `Next time a bit easier: ${l}`,
    stay: (l: string) => `Next time: ${l} again`,
    saved: (n: number) => `${n} missed points saved as flashcards`,
    seeCards: "See cards",
    next: "Next section",
    finish: "See results",
    retry: "Try again",
    doneTitle: "Review done",
    doneSub: (n: number) => `You recalled ${n} sections. Missed points are waiting as cards.`,
    reviewCards: (n: number) => `Review flashcards · ${n}`,
    reread: "Read again",
    library: "Library",
    loading: "Making your review",
    loadingSub: "Splitting the document and picking key points",
    fail: "Could not make the review. Please try again in a moment.",
    quota: "You have used today's AI checks. Fill-the-blanks still works.",
    gradeFail: "Could not check it. Please tap again.",
  },
};

export default function Review() {
  const { id, section } = useLocalSearchParams<{ id: string; section?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { backend, lang } = useApp();
  const L = COPY[lang];
  const [plan, setPlan] = useState<RecallPlan | null>(null);
  const [progress, setProgress] = useState<SectionProgress[]>([]);
  const [cardCount, setCardCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState<Phase>("overview");
  const [queue, setQueue] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [level, setLevel] = useState<RecallLevel>(1);
  const [hinted, setHinted] = useState(false);
  /** null = each section's own level */
  const [startLevel, setStartLevel] = useState<RecallLevel | null>(null);
  const [blanks, setBlanks] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [session, setSession] = useState<Array<{ idx: number } & Outcome>>([]);
  const inputs = useRef<Array<TextInputInstance | null>>([]);
  const scroll = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    if (!backend || !id) return;
    try {
      const [r, cards] = await Promise.all([backend.recallPlan(id, lang), backend.cards(id)]);
      setPlan(r.plan);
      setProgress(r.progress);
      setCardCount(cards.length);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [backend, id, lang]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const idx = queue[pos] ?? 0;
  const sec = plan?.sections[idx];

  function begin(order: number[]) {
    if (!plan) return;
    tap();
    setQueue(order);
    setPos(0);
    setSession([]);
    open(order[0]);
  }

  const [draftRestored, setDraftRestored] = useState(false);

  function open(i: number, at?: RecallLevel) {
    if (!plan) return;
    const s = plan.sections[i];
    let lv = at ?? startLevel ?? progress[i]?.level ?? 1;
    if (lv === 1 && !s.cloze.length) lv = 2;
    const saved = id ? loadDraft(id, i, lv) : null;
    setLevel(lv);
    setHinted(false);
    setBlanks(saved?.blanks?.length === s.cloze.length ? saved.blanks : s.cloze.map(() => ""));
    setAnswers(saved?.answers?.length === s.points.length ? saved.answers : s.points.map(() => ""));
    setText(saved?.text ?? "");
    setDraftRestored(Boolean(saved));
    setError("");
    setOutcome(null);
    setPhase("answer");
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  /** switch this section's format; going easier than its level counts as a hint */
  function switchLevel(to: RecallLevel) {
    if (!sec || to === level) return;
    select();
    setLevel(to);
    setHinted(to < (progress[idx]?.level ?? 1));
    const saved = id ? loadDraft(id, idx, to) : null;
    if (saved) {
      if (saved.blanks.length === sec.cloze.length) setBlanks(saved.blanks);
      if (saved.answers.length === sec.points.length) setAnswers(saved.answers);
      if (saved.text) setText(saved.text);
      setDraftRestored(true);
    } else {
      setDraftRestored(false);
    }
    setError("");
  }

  // Auto-save recall draft so work is never lost on accidental navigation or app switch
  useEffect(() => {
    if (phase !== "answer" || !id || !sec) return;
    const t = setTimeout(() => {
      saveDraft(id, idx, level, { blanks, answers, text });
    }, 350);
    return () => clearTimeout(t);
  }, [phase, id, sec, idx, level, blanks, answers, text]);

  async function grade() {
    if (!backend || !id || !sec) return;
    tap();
    setGrading(true);
    setError("");
    try {
      const r = await backend.gradeRecall(id, lang, idx, level, { blanks, answers, text });
      clearDraft(id, idx, level);
      setDraftRestored(false);
      recordStudyDay();
      const o = { ...r, from: level };
      setOutcome(o);
      setSession((s) => [...s.filter((x) => x.idx !== idx), { idx, ...o }]);
      setProgress((p) => p.map((x, i) => (i === idx ? { level: r.nextLevel, lastScore: r.grade.score, attempts: x.attempts + 1, at: new Date().toISOString() } : x)));
      setCardCount((n) => n + r.cardsAdded);
      setPhase("result");
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e) {
      setError(e instanceof BackendError && e.code === "recall_quota" ? L.quota : L.gradeFail);
    } finally {
      setGrading(false);
    }
  }

  // Mac / iPad external keyboard shortcut: Cmd/Ctrl + Enter to submit grade
  useEffect(() => {
    if (Platform.OS !== "web" || phase !== "answer") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !grading) {
        e.preventDefault();
        grade();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, grading, blanks, answers, text, level, idx]);

  function next() {
    tap();
    if (pos + 1 < queue.length) {
      setPos(pos + 1);
      open(queue[pos + 1]);
    } else {
      setPhase("done");
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  }

  function jump(item: GradedItem) {
    if (!sec || !id) return;
    const t = itemTarget(sec, item.id);
    if (!t) return;
    tap();
    router.push({ pathname: "/reader/[id]", params: { id, page: String(t.page), quote: t.quote } });
  }

  const empty = level === 1 ? blanks.every((b) => !b.trim()) : level === 2 ? answers.every((a) => !a.trim()) : !text.trim();

  // ---------- loading / failure ----------
  if (!plan) {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]}>
        <View style={styles.topbar}>
          <IconButton name="chevron-back" label="뒤로" onPress={() => router.back()} />
        </View>
        <View style={styles.center}>
          {failed ? (
            <>
              <Icon name="cloud-offline-outline" size={30} color={c.muted} />
              <T color={c.ink2} style={{ textAlign: "center" }}>
                {L.fail}
              </T>
              <Button title={lang === "ko" ? "다시 시도" : "Try again"} kind="secondary" small onPress={load} />
            </>
          ) : (
            <>
              <ActivityIndicator color={c.muted} />
              <T v="h2">{L.loading}</T>
              <T v="small" color={c.muted}>
                {L.loadingSub}
              </T>
              <View style={{ width: "80%", marginTop: space.lg }}>
                <Skeleton lines={4} />
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const total = plan.sections.length;
  const tried = progress.filter((p) => p.lastScore !== null);
  const avg = tried.length ? Math.round(tried.reduce((a, p) => a + (p.lastScore ?? 0), 0) / tried.length) : null;
  const order = section !== undefined ? [Number(section)] : plan.sections.map((_, i) => i);

  // ---------- overview ----------
  if (phase === "overview") {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]} edges={["top", "left", "right"]}>
        <View style={styles.topbar}>
          <IconButton name="chevron-back" label="뒤로" onPress={() => router.back()} />
          <View style={{ flex: 1 }} />
          <CardsButton count={cardCount} onPress={() => router.push({ pathname: "/cards", params: { doc: id } })} lang={lang} />
        </View>
        <ScrollView ref={scroll} contentContainerStyle={[styles.page, { paddingBottom: 120 + insets.bottom }]}>
          <T v="caption" color={c.brandInk}>
            {L.kicker}
          </T>
          <T v="display" style={{ fontSize: 26, lineHeight: 33 }}>
            {plan.title}
          </T>
          <T color={c.ink2}>{L.intro}</T>

          <View style={{ gap: space.sm, marginTop: space.xs }}>
            <T v="caption" color={c.muted}>
              {L.startAt}
            </T>
            <LevelTabs value={startLevel} onChange={(l) => { select(); setStartLevel(l); }} lang={lang} withAuto />
            <T v="small" color={c.muted}>
              {startLevel === null ? L.autoNote : L.fixedNote(LEVEL_TEXT[lang][startLevel].name)}
            </T>
          </View>


          {avg !== null ? (
            <View style={[styles.stats, { backgroundColor: c.surface, borderColor: c.line }]}>
              <Stat label={L.avg} value={`${avg}%`} color={scoreTone(c, avg).fg} />
              <View style={[styles.vline, { backgroundColor: c.line }]} />
              <Stat label={L.cards} value={String(cardCount)} />
              <View style={[styles.vline, { backgroundColor: c.line }]} />
              <Stat label={L.rounds} value={String(progress.reduce((a, p) => a + p.attempts, 0))} />
            </View>
          ) : (
            <View style={[styles.ladder, { backgroundColor: c.surface, borderColor: c.line }]}>
              <T v="caption" color={c.muted}>
                {L.ladder}
              </T>
              {LEVELS.map((lv) => (
                <View key={lv} style={styles.ladderRow}>
                  <View style={{ width: 150 }}>
                    <LevelMeter level={lv} lang={lang} size="sm" />
                  </View>
                  <T v="small" color={c.ink2} style={{ flex: 1 }}>
                    {LEVEL_TEXT[lang][lv].hint}
                  </T>
                </View>
              ))}
            </View>
          )}

          <T v="caption" color={c.muted} style={{ marginTop: space.md }}>
            {L.sections}
          </T>
          <View style={{ gap: space.sm }}>
            {plan.sections.map((s, i) => {
              const p = progress[i];
              const tone = p?.lastScore != null ? scoreTone(c, p.lastScore) : null;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  onPress={() => begin([i])}
                  style={({ pressed }) => [styles.secRow, { backgroundColor: c.surface, borderColor: c.line, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
                >
                  <View style={[styles.secNum, { backgroundColor: c.surface2 }]}>
                    <T v="h2" style={{ fontSize: 14 }}>
                      {i + 1}
                    </T>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <T v="h2" numberOfLines={2} style={{ fontSize: 15, lineHeight: 21 }}>
                      {s.title}
                    </T>
                    <LevelMeter level={startLevel ?? p?.level ?? 1} lang={lang} size="sm" />
                  </View>
                  {tone ? (
                    <View style={[styles.score, { backgroundColor: tone.bg }]}>
                      <T v="h2" color={tone.fg} style={{ fontSize: 14 }}>
                        {p!.lastScore}
                      </T>
                    </View>
                  ) : (
                    <T v="caption" color={c.muted}>
                      {L.notYet}
                    </T>
                  )}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <BottomBar>
          <Button title={L.start(order.length)} onPress={() => begin(order)} />
        </BottomBar>
      </SafeAreaView>
    );
  }

  // ---------- done ----------
  if (phase === "done") {
    const avgNow = session.length ? Math.round(session.reduce((a, s) => a + s.grade.score, 0) / session.length) : 0;
    const added = session.reduce((a, s) => a + s.cardsAdded, 0);
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]} edges={["top", "left", "right"]}>
        <View style={styles.topbar}>
          <IconButton name="close" label="닫기" onPress={() => setPhase("overview")} />
        </View>
        <ScrollView ref={scroll} contentContainerStyle={[styles.page, { alignItems: "stretch", paddingBottom: 200 + insets.bottom }]}>
          <View style={{ alignItems: "center", gap: space.md }}>
            <ScoreRing score={avgNow} caption={L.rate} />
            <T v="title" style={{ textAlign: "center" }}>
              {L.doneTitle}
            </T>
            <T color={c.ink2} style={{ textAlign: "center" }}>
              {L.doneSub(session.length)}
            </T>
          </View>
          <View style={[styles.doneList, { backgroundColor: c.surface, borderColor: c.line }]}>
            {session.map((s, i) => {
              const tone = scoreTone(c, s.grade.score);
              return (
                <View key={s.idx} style={[styles.doneRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T v="medium" numberOfLines={1}>
                      {plan.sections[s.idx].title}
                    </T>
                    <View style={styles.row}>
                      <T v="caption" color={c.muted}>
                        Lv.{s.from}
                      </T>
                      <Icon name="arrow-forward" size={12} color={c.muted} />
                      <T v="caption" color={s.nextLevel > s.from ? c.good : s.nextLevel < s.from ? c.brandInk : c.muted}>
                        Lv.{s.nextLevel} {LEVEL_TEXT[lang][s.nextLevel].name}
                      </T>
                    </View>
                  </View>
                  <View style={[styles.score, { backgroundColor: tone.bg }]}>
                    <T v="h2" color={tone.fg} style={{ fontSize: 14 }}>
                      {s.grade.score}
                    </T>
                  </View>
                </View>
              );
            })}
          </View>
          {added > 0 && <CardsBanner n={added} lang={lang} onPress={() => router.push({ pathname: "/cards", params: { doc: id } })} />}
        </ScrollView>
        <BottomBar>
          {cardCount > 0 && <Button title={L.reviewCards(cardCount)} icon="albums-outline" onPress={() => router.push({ pathname: "/cards", params: { doc: id } })} />}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button title={L.reread} kind="secondary" style={{ flex: 1 }} onPress={() => router.replace({ pathname: "/reader/[id]", params: { id } })} />
            <Button title={L.library} kind="secondary" style={{ flex: 1 }} onPress={() => router.dismissTo("/library")} />
          </View>
        </BottomBar>
      </SafeAreaView>
    );
  }

  // ---------- answer / result ----------
  const headerBar = (
    <View style={styles.topbar}>
      <IconButton name="close" label="닫기" onPress={() => setPhase("overview")} />
      <View style={{ flex: 1, gap: 6, paddingHorizontal: space.sm }}>
        <T v="caption" color={c.muted} style={{ textAlign: "center" }}>
          {L.sectionN(pos + 1, queue.length)}
        </T>
        <ProgressBar value={(pos + (phase === "result" ? 1 : 0.15)) / queue.length} color={c.ink} />
      </View>
      <View style={{ width: 40 }} />
    </View>
  );

  if (phase === "result" && outcome && sec) {
    const g = outcome.grade;
    const order2 = ["wrong", "missed", "recalled"] as const;
    const items = [...g.items].sort((a, b) => order2.indexOf(a.status) - order2.indexOf(b.status));
    const count = (s: GradedItem["status"]) => g.items.filter((x) => x.status === s).length;
    const change = outcome.nextLevel > outcome.from ? "up" : outcome.nextLevel < outcome.from ? "down" : "same";
    const nextName = `Lv.${outcome.nextLevel} ${LEVEL_TEXT[lang][outcome.nextLevel].name}`;
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]} edges={["top", "left", "right"]}>
        {headerBar}
        <ScrollView ref={scroll} contentContainerStyle={[styles.page, { paddingBottom: 150 + insets.bottom }]}>
          <View style={{ alignItems: "center", gap: space.md, paddingTop: space.sm }}>
            <T v="caption" color={c.muted} style={{ textAlign: "center" }}>
              {sec.title}
            </T>
            <ScoreRing score={g.score} caption={L.rate} />
            <View style={[styles.change, { backgroundColor: change === "up" ? c.goodSoft : change === "down" ? c.brandSoft : c.surface2 }]}>
              <Icon name={change === "up" ? "trending-up" : change === "down" ? "trending-down" : "remove"} size={15} color={change === "up" ? c.good : change === "down" ? c.brandInk : c.ink2} />
              <T v="caption" color={change === "up" ? c.good : change === "down" ? c.brandInk : c.ink2}>
                {change === "up" ? L.up(nextName) : change === "down" ? L.down(nextName) : L.stay(nextName)}
              </T>
            </View>
            <T color={c.ink2} style={{ textAlign: "center", paddingHorizontal: space.sm }}>
              {g.summary}
            </T>
          </View>
          <View style={styles.tiles}>
            <Tile n={count("recalled")} label={lang === "ko" ? "기억함" : "Recalled"} fg={c.good} bg={c.goodSoft} />
            <Tile n={count("missed")} label={lang === "ko" ? "빠뜨림" : "Missed"} fg={c.brandInk} bg={c.brandSoft} />
            <Tile n={count("wrong")} label={lang === "ko" ? "잘못 기억" : "Wrong"} fg={c.danger} bg={c.dangerSoft} />
          </View>
          {outcome.cardsAdded > 0 && <CardsBanner n={outcome.cardsAdded} lang={lang} onPress={() => router.push({ pathname: "/cards", params: { doc: id } })} />}
          <View style={{ gap: space.sm }}>
            {items.map((it) => {
              if (it.id.startsWith("c")) {
                const cz = sec.cloze[Number(it.id.slice(1))];
                return <ResultItem key={it.id} item={it} lang={lang} title={cz?.answer ?? it.feedback} detail={cz?.sentence} onJump={() => jump(it)} />;
              }
              const p = sec.points.find((x) => x.id === it.id);
              return <ResultItem key={it.id} item={it} lang={lang} title={p?.cue ?? ""} detail={it.feedback} onJump={() => jump(it)} />;
            })}
          </View>
        </ScrollView>
        <BottomBar>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button title={L.retry} kind="secondary" style={{ flex: 1 }} onPress={() => open(idx, outcome.from)} />
            <Button title={pos + 1 < queue.length ? L.next : L.finish} style={{ flex: 1.4 }} onPress={next} />
          </View>
        </BottomBar>
      </SafeAreaView>
    );
  }

  if (!sec) return null;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: c.bg }]} edges={["top", "left", "right"]}>
      {headerBar}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.fill} keyboardVerticalOffset={0}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingBottom: 140 + insets.bottom }]}>
          <LevelTabs value={level} onChange={(l) => l && switchLevel(l)} lang={lang} disabled={sec.cloze.length ? [] : [1]} />
          {(hinted || draftRestored) ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {hinted && (
                <View style={[styles.hintNote, { backgroundColor: c.brandSoft }]}>
                  <Icon name="bulb" size={14} color={c.brandInk} />
                  <T v="caption" color={c.brandInk}>
                    {L.hinted}
                  </T>
                </View>
              )}
              {draftRestored && (
                <View style={[styles.hintNote, { backgroundColor: c.surface2 }]}>
                  <Icon name="cloud-done-outline" size={14} color={c.ink2} />
                  <T v="caption" color={c.ink2}>
                    {lang === "ko" ? "임시 저장된 답을 불러왔어요" : "Draft restored"}
                  </T>
                </View>
              )}
            </View>
          ) : null}
          {level === 4 ? (
            <View style={{ gap: 4 }}>
              <T v="title">{L.sectionN(idx + 1, total)}</T>
              <T v="small" color={c.muted}>
                {(lang === "ko" ? `${sec.pages.join(", ")}쪽 · ` : `Page ${sec.pages.join(", ")} · `) + L.blankTitle}
              </T>
            </View>
          ) : (
            <View style={{ gap: 4 }}>
              <T v="title">{sec.title}</T>
              <T v="small" color={c.muted}>
                {LEVEL_TEXT[lang][level].hint}
              </T>
            </View>
          )}

          {level === 1 &&
            sec.cloze.map((cz, i) => (
              <ClozeCard
                key={i}
                item={cz}
                index={i}
                lang={lang}
                value={blanks[i] ?? ""}
                onChange={(v) => setBlanks((b) => b.map((x, j) => (j === i ? v : x)))}
                inputRef={(r) => {
                  inputs.current[i] = r;
                }}
                onSubmit={() => inputs.current[i + 1]?.focus()}
              />
            ))}

          {level === 2 &&
            sec.points.map((p, i) => (
              <View key={p.id} style={[styles.qCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                <View style={styles.row}>
                  <View style={[styles.qNum, { backgroundColor: answers[i]?.trim() ? c.primary : c.surface2 }]}>
                    <T v="caption" color={answers[i]?.trim() ? c.onPrimary : c.muted}>
                      Q{i + 1}
                    </T>
                  </View>
                </View>
                <T v="h2" style={{ fontSize: 16, lineHeight: 24 }}>
                  {p.cue}
                </T>
                <TextInput
                  value={answers[i] ?? ""}
                  onChangeText={(v) => setAnswers((a) => a.map((x, j) => (j === i ? v : x)))}
                  placeholder={L.answerPh}
                  placeholderTextColor={c.muted}
                  multiline
                  style={[styles.qInput, noOutline, { color: c.ink, backgroundColor: c.surface2, fontFamily: font.regular }]}
                />
              </View>
            ))}

          {level >= 3 && (
            <View style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
                {L.scaffold.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => {
                      select();
                      setText((t) => (t && !t.endsWith("\n") ? t + "\n" : t) + `• ${s}: `);
                    }}
                    style={({ pressed }) => [styles.scaffold, { borderColor: c.line, backgroundColor: pressed ? c.surface2 : c.surface }]}
                  >
                    <Icon name="add" size={13} color={c.ink2} />
                    <T v="caption" color={c.ink2}>
                      {s}
                    </T>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={L.write}
                placeholderTextColor={c.muted}
                multiline
                textAlignVertical="top"
                style={[styles.bigInput, noOutline, { color: c.ink, fontFamily: font.regular }]}
              />
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <T v="caption" color={c.muted}>
                  {Platform.OS === "web" ? "⌘/Ctrl + Enter로 바로 채점" : "자동 임시 저장 중"}
                </T>
                <T v="caption" color={c.muted}>
                  {text.trim().length}
                </T>
              </View>
            </View>
          )}
          {!!error && (
            <View style={{ gap: space.sm }}>
              <T v="small" color={c.danger}>
                {error}
              </T>
              {error === L.quota && (
                <Button title="Pro로 하루 200회 채점 열기" kind="brand" small onPress={() => router.push("/paywall")} style={{ alignSelf: "flex-start" }} />
              )}
            </View>
          )}
        </ScrollView>
        <BottomBar>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button title={L.dontKnow} kind="ghost" style={{ flex: 1 }} onPress={grade} disabled={grading} />
            <Button title={L.grade} style={{ flex: 1.4 }} onPress={grade} disabled={empty} loading={grading} />
          </View>
        </BottomBar>
      </KeyboardAvoidingView>
      {grading && <GradingOverlay title={L.grading} sub={L.gradingSub} />}
    </SafeAreaView>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bottom, { backgroundColor: c.bg, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, space.lg) }]}>
      <View style={{ maxWidth: 680, width: "100%", alignSelf: "center", gap: space.sm }}>{children}</View>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 2 }}>
      <T v="title" color={color ?? c.ink} style={{ fontSize: 20 }}>
        {value}
      </T>
      <T v="caption" color={c.muted}>
        {label}
      </T>
    </View>
  );
}

function Tile({ n, label, fg, bg }: { n: number; label: string; fg: string; bg: string }) {
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      <T v="title" color={fg} style={{ fontSize: 22 }}>
        {n}
      </T>
      <T v="caption" color={fg}>
        {label}
      </T>
    </View>
  );
}

function CardsButton({ count, onPress, lang }: { count: number; onPress: () => void; lang: Lang }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={lang === "ko" ? "플래시카드" : "Flashcards"} onPress={onPress} style={({ pressed }) => [styles.cardsBtn, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}>
      <Icon name="albums-outline" size={16} color={c.ink} />
      <T v="caption">{lang === "ko" ? `카드 ${count}` : `Cards ${count}`}</T>
    </Pressable>
  );
}

function CardsBanner({ n, lang, onPress }: { n: number; lang: Lang; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.banner, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.8 : 1 }]}>
      <View style={[styles.bannerIcon, { backgroundColor: c.brandSoft }]}>
        <Icon name="albums" size={16} color={c.brandInk} />
      </View>
      <T v="small" style={{ flex: 1 }}>
        {COPY[lang].saved(n)}
      </T>
      <T v="caption" color={c.ink}>
        {COPY[lang].seeCards}
      </T>
      <Icon name="chevron-forward" size={14} color={c.ink} />
    </Pressable>
  );
}

function GradingOverlay({ title, sub }: { title: string; sub: string }) {
  const c = useColors();
  const dots = useMemo(() => [0, 1, 2].map(() => new Animated.Value(0.3)), []);
  useEffect(() => {
    const a = Animated.loop(Animated.stagger(160, dots.map((d) => Animated.sequence([Animated.timing(d, { toValue: 1, duration: 300, useNativeDriver: true }), Animated.timing(d, { toValue: 0.3, duration: 300, useNativeDriver: true })]))));
    a.start();
    return () => a.stop();
  }, [dots]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: c.scrim }]}>
      <View style={[styles.overlayCard, { backgroundColor: c.surface }, elevation(c, 3)]}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {dots.map((d, i) => (
            <Animated.View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.brand, opacity: d }} />
          ))}
        </View>
        <T v="h2">{title}</T>
        <T v="small" color={c.muted} style={{ textAlign: "center" }}>
          {sub}
        </T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  topbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, paddingVertical: space.xs, minHeight: 52 },
  page: { padding: space.xl, paddingTop: space.md, gap: space.lg, maxWidth: 680, width: "100%", alignSelf: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  stats: { flexDirection: "row", alignItems: "center", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingVertical: space.lg },
  vline: { width: StyleSheet.hairlineWidth, alignSelf: "stretch" },
  ladder: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  ladderRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  secRow: { flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, paddingRight: space.lg },
  secNum: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  score: { minWidth: 42, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  hint: { flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 17, minWidth: 64, justifyContent: "center" },
  hintNote: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  qCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  qNum: { height: 22, paddingHorizontal: 8, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  qInput: { minHeight: 76, borderRadius: radius.md, padding: space.md, paddingTop: space.md, fontSize: 16, lineHeight: 24, textAlignVertical: "top" },
  sheet: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  scaffold: { flexDirection: "row", alignItems: "center", gap: 3, height: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1 },
  bigInput: { minHeight: 260, fontSize: 16, lineHeight: 26 },
  change: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  tiles: { flexDirection: "row", gap: space.sm },
  tile: { flex: 1, alignItems: "center", paddingVertical: space.md, borderRadius: radius.md, gap: 2 },
  cardsBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, marginRight: space.sm },
  banner: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  bannerIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  doneList: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.lg },
  doneRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  overlay: { alignItems: "center", justifyContent: "center", zIndex: 20 },
  overlayCard: { alignItems: "center", gap: space.sm, paddingHorizontal: space.xxl, paddingVertical: space.xl, borderRadius: radius.xl, maxWidth: 300 },
});
