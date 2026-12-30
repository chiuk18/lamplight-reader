import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Chip, cursorPointer, Icon, IconButton, Kbd, noOutline, ProgressBar, SearchInput, Segmented, T, ToastBanner } from "../components/ui";
import { recordStudyDay } from "../lib/annotations";
import { select, tap } from "../lib/haptics";
import { useApp } from "../lib/store";
import {
  intervalPreviews,
  reviewScheduleByRating,
  type Flashcard,
  type ReviewRating,
} from "../../supabase/functions/_shared/recall.ts";
import { elevation, font, radius, space, useColors } from "../theme";

type ModeTab = "study" | "manage";

const COPY = {
  ko: {
    title: "플래시카드",
    study: "복습",
    manage: "전체 관리",
    due: (n: number) => `오늘 볼 카드 ${n}장`,
    all: (n: number) => `전체 ${n}장`,
    tap: "카드를 누르거나 Space로 답 보기",
    source: (p: number) => `원문 ${p}쪽`,
    emptyT: "아직 카드가 없어요",
    emptyB: "백지복습에서 빠뜨린 내용이나, 읽기 화면에서 '+ 카드'를 누른 문장이 여기 쌓여요.",
    addFirst: "직접 카드 만들기",
    doneT: "오늘 카드를 다 봤어요",
    doneB: (k: number, n: number) => `${n}장 중 ${k}장을 기억했어요. 어려운 카드는 곧 다시 나와요.`,
    again: "전체 다시 보기",
    back: "돌아가기",
    ratings: { 1: "다시", 2: "어려움", 3: "알았어요", 4: "쉬움" } as Record<ReviewRating, string>,
  },
  en: {
    title: "Flashcards",
    study: "Study",
    manage: "Manage",
    due: (n: number) => `${n} due today`,
    all: (n: number) => `${n} total`,
    tap: "Tap card or press Space to reveal",
    source: (p: number) => `Page ${p}`,
    emptyT: "No cards yet",
    emptyB: "Missed points from Recall Review or anything you save with '+ Card' while reading appear here.",
    addFirst: "Create a card",
    doneT: "All done for today",
    doneB: (k: number, n: number) => `You recalled ${k} of ${n}. Tricky cards will come back soon.`,
    again: "Review all again",
    back: "Back",
    ratings: { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" } as Record<ReviewRating, string>,
  },
};

export default function Cards() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { backend, lang } = useApp();
  const L = COPY[lang];

  const [tab, setTab] = useState<ModeTab>("study");
  const [all, setAll] = useState<Flashcard[] | null>(null);
  const [deck, setDeck] = useState<Flashcard[]>([]);
  const [at, setAt] = useState(0);
  const [known, setKnown] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit Card Modal
  const [editor, setEditor] = useState<{ open: boolean; card?: Flashcard; front: string; back: string }>({
    open: false,
    front: "",
    back: "",
  });
  const [defaultDocId, setDefaultDocId] = useState<string | null>(doc ?? null);
  const [saving, setSaving] = useState(false);

  const flip = useRef(new Animated.Value(0)).current;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      const [list, docs] = await Promise.all([backend.cards(doc ?? null), !doc ? backend.listDocuments().catch(() => []) : Promise.resolve([])]);
      setAll(list);
      if (!doc && docs.length) setDefaultDocId(docs[0].id);
      const now = Date.now();
      const due = list.filter((x) => new Date(x.dueAt).getTime() <= now);
      setDeck(due.length ? due : list);
      setAt(0);
      setKnown(0);
      setFlipped(false);
      flip.setValue(0);
    } catch {
      setAll([]);
    }
  }, [backend, doc, flip]);

  useEffect(() => {
    load();
  }, [load]);

  const card = deck[at];
  const dueCount = useMemo(() => (all ?? []).filter((x) => new Date(x.dueAt).getTime() <= Date.now()).length, [all]);

  const filteredAll = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all ?? []).filter((x) => !q || x.front.toLowerCase().includes(q) || x.back.toLowerCase().includes(q));
  }, [all, search]);

  const turn = useCallback(() => {
    select();
    const to = flipped ? 0 : 1;
    setFlipped((f) => !f);
    Animated.timing(flip, { toValue: to, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [flipped, flip]);

  const rate = useCallback(
    (rating: ReviewRating) => {
      if (!card || !backend) return;
      tap();
      const isKnown = rating >= 2;
      const nextSched = reviewScheduleByRating(card.box, rating, new Date());
      backend.reviewCard(card.id, isKnown, rating).catch(() => {});
      recordStudyDay();
      if (rating >= 3) setKnown((n) => n + 1);
      // Keep `all` synchronized in real time!
      setAll((prev) => (prev ? prev.map((x) => (x.id === card.id ? { ...x, box: nextSched.box, dueAt: nextSched.dueAt } : x)) : prev));
      flip.setValue(0);
      setFlipped(false);
      setAt((i) => i + 1);
    },
    [card, backend, flip],
  );

  // Mac / iPad keyboard shortcuts in Study mode (Space = flip, 1-4 = rate)
  useEffect(() => {
    if (Platform.OS !== "web" || tab !== "study" || editor.open || !card) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        turn();
      } else if (flipped && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        e.preventDefault();
        rate(Number(e.key) as ReviewRating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, editor.open, card, flipped, turn, rate]);

  async function handleDelete(target: Flashcard) {
    if (!backend) return;
    const ok =
      Platform.OS === "web"
        ? window.confirm("이 플래시카드를 삭제할까요?")
        : await new Promise<boolean>((r) =>
            Alert.alert("카드 삭제", "이 플래시카드를 삭제할까요?", [
              { text: "취소", style: "cancel", onPress: () => r(false) },
              { text: "삭제", style: "destructive", onPress: () => r(true) },
            ]),
          );
    if (!ok) return;
    try {
      await backend.removeCard(target.id);
      setAll((prev) => (prev ? prev.filter((x) => x.id !== target.id) : prev));
      setDeck((prev) => {
        const next = prev.filter((x) => x.id !== target.id);
        return next;
      });
      flip.setValue(0);
      setFlipped(false);
      flash(lang === "ko" ? "카드를 삭제했어요" : "Card deleted");
    } catch {
      flash(lang === "ko" ? "삭제하지 못했어요" : "Could not delete");
    }
  }

  async function handleSaveEditor() {
    if (!backend || !editor.front.trim() || !editor.back.trim()) return;
    setSaving(true);
    try {
      if (editor.card) {
        await backend.updateCard(editor.card.id, { front: editor.front.trim(), back: editor.back.trim() });
        setAll((prev) =>
          prev ? prev.map((x) => (x.id === editor.card!.id ? { ...x, front: editor.front.trim(), back: editor.back.trim() } : x)) : prev,
        );
        setDeck((prev) =>
          prev.map((x) => (x.id === editor.card!.id ? { ...x, front: editor.front.trim(), back: editor.back.trim() } : x)),
        );
        flash(lang === "ko" ? "카드를 수정했어요" : "Card updated");
      } else {
        const targetDoc = doc ?? defaultDocId;
        if (!targetDoc) {
          flash(lang === "ko" ? "먼저 서재에 문서가 하나 이상 필요해요" : "Add a document first");
          setSaving(false);
          return;
        }
        const created = await backend.addCard(targetDoc, {
          front: editor.front.trim(),
          back: editor.back.trim(),
          page: 1,
          quote: "",
        });
        if (created) {
          setAll((prev) => (prev ? [created, ...prev] : [created]));
          setDeck((prev) => [created, ...prev]);
        } else {
          await load();
        }
        flash(lang === "ko" ? "새 카드를 추가했어요" : "Card added");
      }
      setEditor({ open: false, front: "", back: "" });
    } catch {
      flash(lang === "ko" ? "저장하지 못했어요" : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const frontDeg = flip.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] });
  const backDeg = flip.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "360deg"] });
  const previews = card ? intervalPreviews(card.box, lang) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      {/* Top Bar */}
      <View style={styles.top}>
        <IconButton name="chevron-back" label={L.back} onPress={() => router.back()} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <T v="h2">{L.title}</T>
          {all && all.length > 0 && (
            <T v="caption" color={c.muted}>
              {dueCount ? L.due(dueCount) : L.all(all.length)}
            </T>
          )}
        </View>
        <IconButton
          name="add-outline"
          label="새 카드"
          filled
          onPress={() => {
            tap();
            setEditor({ open: true, front: "", back: "" });
          }}
        />
      </View>

      {/* Study / Manage Tabs */}
      {all && all.length > 0 && (
        <View style={styles.tabWrap}>
          <Segmented<ModeTab>
            value={tab}
            onChange={(t) => {
              select();
              setTab(t);
            }}
            options={[
              { key: "study", label: `${L.study} (${dueCount || all.length})`, icon: "play-outline" },
              { key: "manage", label: `${L.manage} (${all.length})`, icon: "list-outline" },
            ]}
          />
        </View>
      )}

      {!all ? (
        <View style={styles.center}>
          <ActivityIndicator color={c.muted} />
        </View>
      ) : all.length === 0 ? (
        <View style={styles.center}>
          <View style={[styles.emptyIcon, { backgroundColor: c.brandSoft }]}>
            <Icon name="albums-outline" size={28} color={c.brandInk} />
          </View>
          <T v="title">{L.emptyT}</T>
          <T color={c.ink2} style={{ textAlign: "center", maxWidth: 340 }}>
            {L.emptyB}
          </T>
          <Button
            title={L.addFirst}
            icon="add"
            onPress={() => setEditor({ open: true, front: "", back: "" })}
            style={{ marginTop: space.sm }}
          />
        </View>
      ) : tab === "manage" ? (
        <View style={styles.manageWrap}>
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder={lang === "ko" ? "앞면·뒷면 내용 검색…" : "Search cards…"}
          />
          <FlatList
            data={filteredAll}
            keyExtractor={(x) => x.id}
            contentContainerStyle={{ gap: space.sm, paddingBottom: insets.bottom + space.xxl }}
            renderItem={({ item }) => {
              const isDue = new Date(item.dueAt).getTime() <= Date.now();
              return (
                <View style={[styles.manageCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <View style={styles.manageTop}>
                    <Chip
                      text={isDue ? (lang === "ko" ? "복습 필요" : "Due") : `Box ${item.box}`}
                      color={isDue ? c.brandInk : c.ink2}
                      bg={isDue ? c.brandSoft : c.surface2}
                    />
                    {item.documentId ? (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/reader/[id]",
                            params: { id: item.documentId, page: String(item.page), quote: item.quote },
                          })
                        }
                        style={[styles.inlineLink, cursorPointer]}
                      >
                        <Icon name="document-text-outline" size={13} color={c.muted} />
                        <T v="caption" color={c.muted}>
                          {L.source(item.page)}
                        </T>
                      </Pressable>
                    ) : null}
                    <View style={{ flex: 1 }} />
                    <IconButton
                      name="pencil-outline"
                      label="수정"
                      size={16}
                      onPress={() => setEditor({ open: true, card: item, front: item.front, back: item.back })}
                    />
                    <IconButton name="trash-outline" label="삭제" size={16} tint={c.danger} onPress={() => handleDelete(item)} />
                  </View>
                  <T v="h2" style={{ fontSize: 15 }}>
                    {item.front}
                  </T>
                  <T v="small" color={c.ink2}>
                    {item.back}
                  </T>
                </View>
              );
            }}
          />
        </View>
      ) : !card ? (
        <View style={styles.center}>
          <View style={[styles.emptyIcon, { backgroundColor: c.goodSoft }]}>
            <Icon name="checkmark" size={30} color={c.good} />
          </View>
          <T v="title">{L.doneT}</T>
          <T color={c.ink2} style={{ textAlign: "center" }}>
            {L.doneB(known, deck.length)}
          </T>
          <View style={{ gap: space.sm, width: "100%", maxWidth: 360, marginTop: space.lg }}>
            <Button
              title={L.again}
              kind="secondary"
              onPress={() => {
                setDeck(all);
                setAt(0);
                setKnown(0);
                setFlipped(false);
                flip.setValue(0);
              }}
            />
            <Button title={L.back} kind="ghost" onPress={() => router.back()} />
          </View>
        </View>
      ) : (
        <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, space.lg), justifyContent: "center" }]}>
          <View style={{ gap: 6 }}>
            <ProgressBar value={at / Math.max(1, deck.length)} color={c.brand} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <T v="caption" color={c.muted}>
                Box {card.box} / 5
              </T>
              <T v="caption" color={c.muted}>
                {at + 1} / {deck.length}
              </T>
            </View>
          </View>

          <Pressable accessibilityRole="button" accessibilityLabel={L.tap} onPress={turn} style={[styles.stage, cursorPointer]}>
            {/* Front */}
            <Animated.View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.line, transform: [{ perspective: 1200 }, { rotateY: frontDeg }] },
                elevation(c, 2),
              ]}
            >
              <View style={[styles.badge, { backgroundColor: c.surface2 }]}>
                <Icon name="help" size={14} color={c.ink2} />
              </View>
              <Pressable
                hitSlop={10}
                onPress={(e) => {
                  e.stopPropagation?.();
                  handleDelete(card);
                }}
                style={styles.cardTrash}
              >
                <Icon name="trash-outline" size={16} color={c.muted} />
              </Pressable>
              <T
                v="title"
                style={{
                  textAlign: "center",
                  fontSize: 20,
                  lineHeight: 30,
                  fontFamily: card.front.includes("_____") ? font.serif : font.bold,
                }}
              >
                {card.front}
              </T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T v="caption" color={c.muted}>
                  {L.tap}
                </T>
                <Kbd keys="Space" />
              </View>
            </Animated.View>

            {/* Back */}
            <Animated.View
              style={[
                styles.card,
                { backgroundColor: c.surface, borderColor: c.lineStrong, transform: [{ perspective: 1200 }, { rotateY: backDeg }] },
                elevation(c, 2),
              ]}
            >
              <View style={[styles.badge, { backgroundColor: c.brandSoft }]}>
                <Icon name="bulb" size={14} color={c.brandInk} />
              </View>
              <Pressable
                hitSlop={10}
                onPress={(e) => {
                  e.stopPropagation?.();
                  setEditor({ open: true, card, front: card.front, back: card.back });
                }}
                style={styles.cardTrash}
              >
                <Icon name="pencil-outline" size={16} color={c.muted} />
              </Pressable>
              <T v="small" color={c.muted} style={{ textAlign: "center" }} numberOfLines={3}>
                {card.front}
              </T>
              <View style={[styles.rule, { backgroundColor: c.line }]} />
              <T v="title" style={{ textAlign: "center", fontSize: 19, lineHeight: 29 }}>
                {card.back}
              </T>
              {/* Fixed: Always allow jumping to source page from both per-doc & global cards! */}
              {card.documentId ? (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    router.push({
                      pathname: "/reader/[id]",
                      params: { id: card.documentId, page: String(card.page), quote: card.quote },
                    });
                  }}
                  hitSlop={8}
                  style={[styles.source, cursorPointer, { backgroundColor: c.surface2 }]}
                >
                  <Icon name="document-text-outline" size={13} color={c.ink2} />
                  <T v="caption" color={c.ink2}>
                    {L.source(card.page)}
                  </T>
                </Pressable>
              ) : null}
            </Animated.View>
          </Pressable>

          {/* 4-Level Anki-Style SRS Rating Controls */}
          <View style={{ gap: 8, opacity: flipped ? 1 : 0.35 }} pointerEvents={flipped ? "auto" : "none"}>
            <View style={styles.ratingRow}>
              {(
                [
                  [1, c.danger, c.dangerSoft],
                  [2, c.brandInk, c.brandSoft],
                  [3, c.good, c.goodSoft],
                  [4, c.info, c.infoSoft],
                ] as Array<[ReviewRating, string, string]>
              ).map(([r, fg, bg]) => (
                <Pressable
                  key={r}
                  accessibilityRole="button"
                  onPress={() => rate(r)}
                  style={({ pressed }) => [
                    styles.rateBtn,
                    cursorPointer,
                    { backgroundColor: bg, opacity: pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
                  ]}
                >
                  <T v="h2" color={fg} style={{ fontSize: 14 }}>
                    {L.ratings[r]}
                  </T>
                  <T v="caption" color={fg} style={{ opacity: 0.85, fontSize: 11 }}>
                    {previews?.[r]}
                  </T>
                </Pressable>
              ))}
            </View>
            {Platform.OS === "web" && (
              <T v="caption" color={c.muted} style={{ textAlign: "center" }}>
                키보드 단축키: Space 뒤집기 · 1 다시 · 2 어려움 · 3 알았어요 · 4 쉬움
              </T>
            )}
          </View>
        </View>
      )}

      {/* Add / Edit Flashcard Modal */}
      <Modal visible={editor.open} transparent animationType="fade" onRequestClose={() => setEditor({ open: false, front: "", back: "" })}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setEditor({ open: false, front: "", back: "" })}>
          <Pressable style={[styles.modalCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T v="h2">{editor.card ? "카드 수정" : "새 플래시카드 추가"}</T>
              <IconButton name="close" label="닫기" onPress={() => setEditor({ open: false, front: "", back: "" })} size={18} />
            </View>
            <View style={{ gap: 6 }}>
              <T v="caption" color={c.muted}>
                앞면 (질문 / 용어)
              </T>
              <TextInput
                value={editor.front}
                onChangeText={(front) => setEditor((e) => ({ ...e, front }))}
                placeholder="예: Spacing effect가 효과가 큰 이유는?"
                placeholderTextColor={c.muted}
                multiline
                style={[styles.modalInput, noOutline, { color: c.ink, backgroundColor: c.surface2, fontFamily: font.regular }]}
              />
            </View>
            <View style={{ gap: 6 }}>
              <T v="caption" color={c.muted}>
                뒷면 (정답 / 쉬운 풀이)
              </T>
              <TextInput
                value={editor.back}
                onChangeText={(back) => setEditor((e) => ({ ...e, back }))}
                placeholder="기억이 살짝 희미해졌을 때 다시 떠올리는 노력이 장기 기억을 강화하기 때문"
                placeholderTextColor={c.muted}
                multiline
                style={[styles.modalInput, noOutline, { color: c.ink, backgroundColor: c.surface2, fontFamily: font.regular }]}
              />
            </View>
            <Button
              title={editor.card ? "수정 저장" : "카드 추가"}
              onPress={handleSaveEditor}
              loading={saving}
              disabled={!editor.front.trim() || !editor.back.trim()}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <ToastBanner message={toast} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, minHeight: 56 },
  tabWrap: { alignItems: "center", paddingBottom: space.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  emptyIcon: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, padding: space.xl, gap: space.lg, maxWidth: 580, width: "100%", alignSelf: "center" },
  manageWrap: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.sm, gap: space.md, maxWidth: 720, width: "100%", alignSelf: "center" },
  manageCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: 6 },
  manageTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  inlineLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  stage: { flex: 1, minHeight: 300, maxHeight: 460, width: "100%", alignSelf: "center" },
  card: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, alignItems: "center", justifyContent: "center", gap: space.lg, backfaceVisibility: "hidden" },
  rule: { width: 40, height: 2, borderRadius: 1 },
  badge: { position: "absolute", top: space.lg, left: space.lg, width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  cardTrash: { position: "absolute", top: space.lg, right: space.lg, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  source: { flexDirection: "row", alignItems: "center", gap: 4, position: "absolute", bottom: space.lg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  ratingRow: { flexDirection: "row", gap: 8 },
  rateBtn: { flex: 1, borderRadius: radius.md, paddingVertical: 12, alignItems: "center", gap: 2 },
  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  modalCard: { width: "100%", maxWidth: 440, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.md },
  modalInput: { minHeight: 84, borderRadius: radius.md, padding: space.md, fontSize: 15, lineHeight: 22, textAlignVertical: "top" },
});
