import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable, RefreshControl, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { PdfProcessor } from "../components/PdfProcessor";
import { Button, Chip, cursorPointer, Icon, IconButton, noOutline, ProgressBar, SearchInput, Skeleton, T, ToastBanner } from "../components/ui";
import { getLastReadMap, getStudyStreak } from "../lib/annotations";
import type { DocSummary, UsageInfo } from "../lib/backend";
import { relativeDate } from "../lib/bytes";
import { select, tap } from "../lib/haptics";
import { getProgress } from "../lib/progress";
import type { ThemeMode } from "../lib/readerPrefs";
import { useApp } from "../lib/store";
import { useUploader, type UploadState } from "../lib/useUploader";
import { elevation, font, radius, space, useColors } from "../theme";

type FilterKind = "all" | "reading" | "done";
type SortKind = "recent" | "newest" | "title";

function stepText(s: UploadState): { line: string; value: number } {
  switch (s.step) {
    case "reading":
      return { line: "PDF를 여는 중", value: 0.06 };
    case "checking":
      return { line: "남은 사용량을 확인하는 중", value: 0.12 };
    case "pages":
      return {
        line: s.explaining ? `첫 페이지 설명을 만드는 중 · 이미지 ${s.done}/${s.total}` : `페이지 준비 중 · ${s.done}/${s.total}`,
        value: 0.16 + 0.78 * (s.done / Math.max(1, s.total)),
      };
    case "finishing":
      return { line: "거의 다 됐어요", value: 0.96 };
    default:
      return { line: "", value: 0 };
  }
}

export default function Library() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { backend, mode, lang, consented, pendingUpload, requestUploadAfterConsent, clearPendingUpload, prefs, updatePrefs } = useApp();
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [dueCards, setDueCards] = useState(0);
  const [totalCards, setTotalCards] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lastRead, setLastRead] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [sort, setSort] = useState<SortKind>("recent");
  const [dragging, setDragging] = useState(false);

  // Document action modal (rename / delete / recall)
  const [menuDoc, setMenuDoc] = useState<DocSummary | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  }, []);

  const open = useCallback((id: string) => {
    tap();
    router.push({ pathname: "/reader/[id]", params: { id } });
  }, []);

  const load = useCallback(async () => {
    if (!backend) return;
    try {
      const [d, u, allCards] = await Promise.all([backend.listDocuments(), backend.usage(), backend.cards(null).catch(() => [])]);
      setDocs(d);
      setUsage(u);
      const now = Date.now();
      setTotalCards(allCards.length);
      setDueCards(allCards.filter((x) => new Date(x.dueAt).getTime() <= now).length);
      setLastRead(getLastReadMap());
      setStreak(getStudyStreak());
    } catch {
      setDocs((x) => x ?? []);
    }
  }, [backend]);

  const up = useUploader(backend, (id) => {
    load();
    open(id);
  });

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Close document action modal on Escape (Mac/Web)
  useEffect(() => {
    if (Platform.OS !== "web" || !menuDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuDoc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuDoc]);

  // Auto-open PDF picker right after returning from first-time AI consent screen
  useEffect(() => {
    if (pendingUpload && consented && mode === "server") {
      clearPendingUpload();
      up.pick();
    }
  }, [pendingUpload, consented, mode, clearPendingUpload, up]);

  // Web / Mac drag-and-drop PDF upload
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes("Files")) {
        e.preventDefault();
        setDragging(true);
      }
    };
    const onLeave = (e: DragEvent) => {
      if (e.relatedTarget === null) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = Array.from(e.dataTransfer?.files ?? []).find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
      if (!file) return;
      if (mode === "demo") {
        flash(lang === "ko" ? "체험 모드예요. 서버를 연결하면 드래그로 PDF를 바로 올릴 수 있어요." : "Demo mode: connect a server to upload PDFs.");
        return;
      }
      if (!consented) {
        requestUploadAfterConsent();
        router.push("/consent");
        return;
      }
      up.processBlob(file);
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [mode, consented, lang, up, flash, requestUploadAfterConsent]);

  function startUpload() {
    tap();
    if (mode === "demo") {
      const msg =
        lang === "ko"
          ? "체험 모드에서는 예시 문서로 모든 기능을 체험할 수 있어요. 서버를 연결하면 내 PDF를 올릴 수 있어요."
          : "In demo mode you can try every feature with the sample paper. Connect your server to upload your own PDFs.";
      if (Platform.OS === "web") flash(msg);
      else Alert.alert(lang === "ko" ? "체험 모드" : "Demo mode", msg);
      return;
    }
    if (!consented) {
      requestUploadAfterConsent();
      router.push("/consent");
      return;
    }
    up.pick();
  }

  function cycleTheme() {
    select();
    const order: ThemeMode[] = ["light", "sepia", "dark"];
    const cur = prefs.themeMode === "system" ? (c.isDark ? "dark" : "light") : prefs.themeMode;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updatePrefs({ themeMode: next });
    flash(next === "light" ? "라이트 테마" : next === "sepia" ? "세피아 종이 테마" : "다크 테마");
  }

  async function handleRename() {
    if (!menuDoc || !backend || !renameText.trim()) return;
    try {
      await backend.renameDocument(menuDoc.id, renameText.trim());
      setMenuDoc(null);
      setRenaming(false);
      await load();
      flash(lang === "ko" ? "문서 이름을 바꿨어요" : "Document renamed");
    } catch {
      flash(lang === "ko" ? "이름을 바꾸지 못했어요" : "Could not rename");
    }
  }

  async function handleDelete(doc: DocSummary) {
    if (!backend) return;
    if (doc.demo) {
      flash(lang === "ko" ? "예시 문서는 삭제할 수 없어요" : "Sample paper cannot be deleted");
      setMenuDoc(null);
      return;
    }
    const ok =
      Platform.OS === "web"
        ? window.confirm(`"${doc.title}" 문서를 삭제할까요?\n설명, 질문 기록, 복습 기록이 함께 지워집니다.`)
        : await new Promise<boolean>((resolve) =>
            Alert.alert("문서 삭제", `"${doc.title}" 문서를 삭제할까요? 설명과 복습 기록이 모두 지워져요.`, [
              { text: "취소", style: "cancel", onPress: () => resolve(false) },
              { text: "삭제", style: "destructive", onPress: () => resolve(true) },
            ]),
          );
    if (!ok) return;
    try {
      await backend.deleteDocument(doc.id);
      setMenuDoc(null);
      await load();
      flash(lang === "ko" ? "문서를 삭제했어요" : "Document deleted");
    } catch {
      flash(lang === "ko" ? "문서를 삭제하지 못했어요" : "Could not delete");
    }
  }

  const busy = up.state.step !== "idle" && up.state.step !== "error";
  const wide = width >= 820;
  const cols = width >= 1040 ? 3 : width >= 660 ? 2 : 1;
  const step = stepText(up.state);
  const maxW = 1140;
  const itemW = cols > 1 ? (Math.min(width, maxW) - space.xl * 2 - space.md * (cols - 1)) / cols : undefined;
  const uploadName = "name" in up.state ? up.state.name : "";

  const featuredDoc = useMemo(() => {
    if (!docs || !docs.length) return null;
    const readyDocs = docs.filter((d) => d.status === "ready");
    if (!readyDocs.length) return docs[0];
    return [...readyDocs].sort((a, b) => (lastRead[b.id] ?? b.createdAt).localeCompare(lastRead[a.id] ?? a.createdAt))[0];
  }, [docs, lastRead]);

  const filteredDocs = useMemo(() => {
    if (!docs) return [];
    const q = query.trim().toLowerCase();
    let list = docs.filter((d) => !q || d.title.toLowerCase().includes(q));
    if (filter === "reading") {
      list = list.filter((d) => {
        const at = getProgress(d.id);
        return at < d.pageCount;
      });
    } else if (filter === "done") {
      list = list.filter((d) => getProgress(d.id) >= d.pageCount && d.pageCount > 0);
    }
    return [...list].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "newest") return b.createdAt.localeCompare(a.createdAt);
      return (lastRead[b.id] ?? b.createdAt).localeCompare(lastRead[a.id] ?? a.createdAt);
    });
  }, [docs, query, filter, sort, lastRead]);

  const sortLabel = sort === "recent" ? (lang === "ko" ? "최근 읽은 순" : "Recent") : sort === "newest" ? (lang === "ko" ? "추가순" : "Newest") : lang === "ko" ? "제목순" : "Title";
  const nextSort = () => {
    select();
    setSort((s) => (s === "recent" ? "newest" : s === "newest" ? "title" : "recent"));
  };

  const featuredAt = featuredDoc ? getProgress(featuredDoc.id) : 1;
  const featuredFrac = featuredDoc && featuredDoc.pageCount ? featuredAt / featuredDoc.pageCount : 0;

  const header = (
    <View style={{ gap: space.lg, marginBottom: space.sm }}>
      {/* Top Bar */}
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.brandRow}>
            <View style={[styles.logoDot, { backgroundColor: c.brand }]}>
              <Icon name="book" size={13} color="#1A1200" />
            </View>
            <T v="caption" color={c.muted}>
              Lamplight
            </T>
            <Pressable
              onPress={() => {
                tap();
                router.push("/paywall");
              }}
              style={({ pressed }) => [
                styles.planPill,
                cursorPointer,
                { backgroundColor: usage?.plan === "pro" ? c.brandSoft : c.surface2, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name={usage?.plan === "pro" ? "sparkles" : "flash-outline"} size={11} color={usage?.plan === "pro" ? c.brandInk : c.ink2} />
              <T v="caption" color={usage?.plan === "pro" ? c.brandInk : c.ink2} style={{ fontSize: 11 }}>
                {usage?.plan === "pro"
                  ? "Pro"
                  : mode === "demo"
                    ? lang === "ko"
                      ? "체험 · Pro 보기"
                      : "Demo · Pro"
                    : usage
                      ? `${usage.docsUsed}/${usage.docsLimit} · Pro`
                      : "Free"}
              </T>
            </Pressable>
          </View>
          <T v="display" style={{ fontSize: wide ? 32 : 28 }}>
            {lang === "ko" ? "서재" : "Library"}
          </T>
        </View>

        <View style={styles.topActions}>
          <IconButton name={c.isDark ? "sunny-outline" : "moon-outline"} label="테마 전환" onPress={cycleTheme} />
          <IconButton name="albums-outline" label="플래시카드" onPress={() => router.push("/cards")} badge={dueCards} />
          <IconButton name="settings-outline" label="설정" onPress={() => router.push("/settings")} />
          {wide ? (
            <Button title={lang === "ko" ? "PDF 올리기" : "Upload PDF"} icon="add" small onPress={busy ? undefined : startUpload} disabled={busy} style={{ marginLeft: 4 }} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="PDF 올리기"
              onPress={busy ? undefined : startUpload}
              style={({ pressed }) => [styles.add, cursorPointer, { backgroundColor: c.primary, opacity: busy ? 0.4 : pressed ? 0.85 : 1 }]}
            >
              <Icon name="add" size={23} color={c.onPrimary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Active Upload Progress */}
      {busy && (
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
          <View style={styles.row}>
            <View style={[styles.mini, { backgroundColor: c.brandSoft }]}>
              <ActivityIndicator size="small" color={c.brandInk} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="h2" numberOfLines={1}>
                {uploadName}
              </T>
              <T v="small" color={c.muted}>
                {step.line}
              </T>
            </View>
            <Button title="취소" kind="ghost" small onPress={up.cancel} />
          </View>
          <ProgressBar value={step.value} color={c.brand} track={c.surface2} />
        </View>
      )}

      {/* Upload Error with Upgrade CTA when quota hit */}
      {up.state.step === "error" && (
        <View style={[styles.card, { backgroundColor: c.dangerSoft, borderColor: c.dangerSoft }]}>
          <View style={styles.row}>
            <Icon name="alert-circle" size={20} color={c.danger} />
            <T style={{ flex: 1 }} color={c.danger}>
              {up.state.message}
            </T>
            <IconButton name="close" label="닫기" onPress={up.reset} tint={c.danger} />
          </View>
          {(up.state.code === "doc_quota" || up.state.code === "too_many_pages") && (
            <Button title="Pro로 한도 늘리기" kind="brand" small onPress={() => router.push("/paywall")} style={{ alignSelf: "flex-start" }} />
          )}
        </View>
      )}

      {/* Hero Dashboard Row: Continue Reading + Study Hub */}
      {featuredDoc && (
        <View style={[styles.heroGrid, { flexDirection: wide ? "row" : "column" }]}>
          {/* Continue Reading Card */}
          <Pressable
            onPress={() => open(featuredDoc.id)}
            style={({ pressed }) => [
              styles.heroCard,
              cursorPointer,
              { flex: 1.45, backgroundColor: c.surface, borderColor: c.line, transform: [{ scale: pressed ? 0.992 : 1 }] },
              elevation(c, 2),
            ]}
          >
            <View style={[styles.heroThumb, { backgroundColor: c.surface2, borderColor: c.line }]}>
              {featuredDoc.thumb ? (
                <Image source={featuredDoc.thumb} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={200} />
              ) : (
                <Icon name="document-text-outline" size={28} color={c.muted} />
              )}
            </View>
            <View style={{ flex: 1, justifyContent: "space-between", gap: space.sm }}>
              <View style={{ gap: 4 }}>
                <View style={styles.row}>
                  <Chip text={lang === "ko" ? "이어 읽기" : "Continue"} color={c.brandInk} bg={c.brandSoft} icon="bookmark" />
                  <T v="caption" color={c.muted}>
                    {featuredAt} / {featuredDoc.pageCount}쪽 · {Math.round(featuredFrac * 100)}%
                  </T>
                </View>
                <T v="title" numberOfLines={2} style={{ fontSize: wide ? 20 : 18, lineHeight: wide ? 27 : 24 }}>
                  {featuredDoc.title}
                </T>
              </View>
              <View style={{ gap: space.sm }}>
                <ProgressBar value={featuredFrac} color={c.brand} track={c.surface2} height={5} />
                <View style={styles.heroBtns}>
                  <Button
                    title={lang === "ko" ? "계속 읽기" : "Resume"}
                    icon="book-outline"
                    small
                    onPress={() => open(featuredDoc.id)}
                  />
                  {featuredDoc.status === "ready" && (
                    <Button
                      title={lang === "ko" ? "백지복습" : "Recall"}
                      icon="create-outline"
                      kind="secondary"
                      small
                      onPress={() => {
                        tap();
                        router.push({ pathname: "/review/[id]", params: { id: featuredDoc.id } });
                      }}
                    />
                  )}
                </View>
              </View>
            </View>
          </Pressable>

          {/* Today's Review & Streak Hub */}
          <View style={[styles.hubCard, { flex: 1, backgroundColor: c.surface, borderColor: c.line }, elevation(c, 1)]}>
            <View style={styles.hubTop}>
              <View style={{ gap: 2 }}>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? "오늘의 학습" : "Today's study"}
                </T>
                <T v="title" style={{ fontSize: 19 }}>
                  {dueCards > 0
                    ? lang === "ko"
                      ? `복습할 카드 ${dueCards}장`
                      : `${dueCards} cards due`
                    : totalCards > 0
                      ? lang === "ko"
                        ? "오늘 복습 완료!"
                        : "All caught up!"
                      : lang === "ko"
                        ? "백지복습을 시작해 보세요"
                        : "Try Active Recall"}
                </T>
              </View>
              <View style={[styles.streakPill, { backgroundColor: streak > 0 ? c.brandSoft : c.surface2 }]}>
                <Icon name="flame" size={14} color={streak > 0 ? c.brandInk : c.muted} />
                <T v="caption" color={streak > 0 ? c.brandInk : c.muted}>
                  {streak}일
                </T>
              </View>
            </View>

            <View style={styles.hubStats}>
              <View style={[styles.miniStat, { backgroundColor: c.surface2 }]}>
                <T v="h2" style={{ fontSize: 17 }}>
                  {docs?.length ?? 0}
                </T>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? "문서" : "Papers"}
                </T>
              </View>
              <View style={[styles.miniStat, { backgroundColor: c.surface2 }]}>
                <T v="h2" style={{ fontSize: 17, color: dueCards > 0 ? c.brandInk : c.ink }}>
                  {dueCards}
                </T>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? "오늘 복습" : "Due"}
                </T>
              </View>
              <View style={[styles.miniStat, { backgroundColor: c.surface2 }]}>
                <T v="h2" style={{ fontSize: 17 }}>
                  {totalCards}
                </T>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? "전체 카드" : "Cards"}
                </T>
              </View>
            </View>

            <Button
              title={totalCards > 0 ? (lang === "ko" ? "플래시카드 열기" : "Open Flashcards") : lang === "ko" ? "백지복습으로 카드 만들기" : "Start Recall Review"}
              icon={totalCards > 0 ? "albums-outline" : "create-outline"}
              kind={dueCards > 0 ? "brand" : "secondary"}
              small
              onPress={() => {
                tap();
                if (totalCards > 0) router.push("/cards");
                else router.push({ pathname: "/review/[id]", params: { id: featuredDoc.id } });
              }}
            />
          </View>
        </View>
      )}

      {/* Search, Filter & Sort Toolbar */}
      {docs && docs.length > 0 && (
        <View style={[styles.toolbar, { flexDirection: wide ? "row" : "column" }]}>
          <View style={{ flex: 1 }}>
            <SearchInput value={query} onChangeText={setQuery} placeholder={lang === "ko" ? "문서 제목 검색…" : "Search papers…"} />
          </View>
          <View style={styles.filterRow}>
            {(
              [
                ["all", lang === "ko" ? "전체" : "All"],
                ["reading", lang === "ko" ? "읽는 중" : "Reading"],
                ["done", lang === "ko" ? "완독" : "Done"],
              ] as const
            ).map(([k, label]) => {
              const on = filter === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    select();
                    setFilter(k);
                  }}
                  style={[
                    styles.filterChip,
                    cursorPointer,
                    { backgroundColor: on ? c.primary : c.surface2 },
                  ]}
                >
                  <T v="caption" color={on ? c.onPrimary : c.ink2}>
                    {label}
                  </T>
                </Pressable>
              );
            })}
            <View style={{ flex: 1 }} />
            <Pressable onPress={nextSort} style={({ pressed }) => [styles.sortBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}>
              <Icon name="swap-vertical-outline" size={14} color={c.ink2} />
              <T v="caption" color={c.ink2}>
                {sortLabel}
              </T>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );

  const empty =
    docs === null ? (
      <View style={{ gap: space.md }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.doc, { backgroundColor: c.surface, borderColor: c.line }]}>
            <View style={[styles.thumb, { backgroundColor: c.surface2 }]} />
            <View style={{ flex: 1 }}>
              <Skeleton lines={2} widths={["70%", "40%"]} />
            </View>
          </View>
        ))}
      </View>
    ) : docs.length > 0 && filteredDocs.length === 0 ? (
      <View style={[styles.empty, { borderColor: c.line }]}>
        <Icon name="search-outline" size={28} color={c.muted} />
        <T v="h2">{lang === "ko" ? "조건에 맞는 문서가 없어요" : "No matching papers"}</T>
        <Button
          title={lang === "ko" ? "필터 초기화" : "Reset filters"}
          kind="secondary"
          small
          onPress={() => {
            setQuery("");
            setFilter("all");
          }}
        />
      </View>
    ) : (
      <View style={[styles.empty, { borderColor: c.line }]}>
        <View style={[styles.emptyIcon, { backgroundColor: c.brandSoft }]}>
          <Icon name="document-text" size={30} color={c.brandInk} />
        </View>
        <T v="title" style={{ textAlign: "center" }}>
          읽고 싶은 영어 PDF를 올려 보세요
        </T>
        <T color={c.ink2} style={{ textAlign: "center", maxWidth: 400 }}>
          페이지마다 쉬운 설명과 핵심 문장 형광펜이 붙어요. 문단을 누르면 바로 번역도 되고, 다 읽으면 백지복습까지 이어져요.
        </T>
        <Button title="PDF 고르기" icon="add" onPress={startUpload} style={{ marginTop: space.sm }} />
      </View>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      <FlatList
        key={cols}
        numColumns={cols}
        data={filteredDocs}
        keyExtractor={(d) => d.id}
        columnWrapperStyle={cols > 1 ? { gap: space.md } : undefined}
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingTop: space.md,
          gap: space.md,
          paddingBottom: insets.bottom + space.xxl,
          maxWidth: maxW,
          width: "100%",
          alignSelf: "center",
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          Platform.OS === "web" && docs && docs.length > 0 ? (
            <View style={[styles.dropHint, { borderColor: c.line, backgroundColor: c.surface }]}>
              <Icon name="cloud-upload-outline" size={18} color={c.muted} />
              <T v="small" color={c.muted}>
                {lang === "ko"
                  ? "Mac / iPad 팁: PDF 파일을 이 창에 끌어다 놓아도 바로 업로드할 수 있어요"
                  : "Mac / iPad tip: Drag & drop any PDF anywhere on this window to upload"}
              </T>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const at = getProgress(item.id);
          const frac = item.pageCount ? at / item.pageCount : 0;
          const finished = at >= item.pageCount && item.pageCount > 0;
          return (
            <Pressable
              onPress={() => open(item.id)}
              style={({ pressed }) => [
                styles.doc,
                cursorPointer,
                {
                  width: itemW,
                  flex: itemW ? undefined : 1,
                  backgroundColor: c.surface,
                  borderColor: c.line,
                  transform: [{ scale: pressed ? 0.988 : 1 }],
                },
                elevation(c, 1),
              ]}
            >
              <View style={[styles.thumb, { backgroundColor: c.surface2, borderColor: c.line }]}>
                {item.thumb ? <Image source={item.thumb} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={200} /> : <Icon name="document-text-outline" size={22} color={c.muted} />}
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.docTopRow}>
                  <T v="h2" numberOfLines={2} style={{ fontSize: 15.5, flex: 1 }}>
                    {item.title}
                  </T>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="문서 메뉴"
                    hitSlop={8}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      tap();
                      setRenaming(false);
                      setRenameText(item.title);
                      setMenuDoc(item);
                    }}
                    style={({ pressed }) => [styles.moreBtn, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <Icon name="ellipsis-horizontal" size={18} color={c.muted} />
                  </Pressable>
                </View>

                <View style={[styles.row, { gap: 8, flexWrap: "wrap" }]}>
                  <T v="caption" color={c.muted}>
                    {item.demo ? (lang === "ko" ? "예시 문서" : "Sample") : relativeDate(item.createdAt)} · {item.pageCount}쪽
                  </T>
                  {finished && <Chip text={lang === "ko" ? "완독" : "Done"} color={c.good} bg={c.goodSoft} />}
                  {item.status !== "ready" && (
                    <Chip
                      text={item.status === "error" ? "오류" : "준비 중"}
                      color={item.status === "error" ? c.danger : c.brandInk}
                      bg={item.status === "error" ? c.dangerSoft : c.brandSoft}
                    />
                  )}
                </View>

                <View style={[styles.row, { gap: space.sm }]}>
                  <View style={{ flex: 1 }}>
                    <ProgressBar value={frac} color={finished ? c.good : c.brand} track={c.surface2} height={3} />
                  </View>
                  <T v="caption" color={c.muted}>
                    {at}/{item.pageCount}
                  </T>
                </View>

                {item.status === "ready" && (
                  <View style={[styles.row, { gap: 6, marginTop: 2 }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="백지복습"
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        tap();
                        router.push({ pathname: "/review/[id]", params: { id: item.id } });
                      }}
                      style={({ pressed }) => [styles.reviewBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Icon name="create-outline" size={13} color={c.ink} />
                      <T v="caption">{lang === "ko" ? "백지복습" : "Recall"}</T>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="카드"
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        tap();
                        router.push({ pathname: "/cards", params: { doc: item.id } });
                      }}
                      style={({ pressed }) => [styles.reviewBtn, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Icon name="albums-outline" size={13} color={c.ink} />
                      <T v="caption">{lang === "ko" ? "카드" : "Cards"}</T>
                    </Pressable>
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
      />

      {/* Web Drag Overlay */}
      {dragging && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dragOverlay, { backgroundColor: c.scrim }]}>
          <View style={[styles.dragCard, { backgroundColor: c.surface, borderColor: c.brand }, elevation(c, 3)]}>
            <Icon name="cloud-upload" size={40} color={c.brand} />
            <T v="title">여기에 PDF를 놓으세요</T>
            <T v="small" color={c.muted}>
              페이지별 AI 해설과 형광펜을 자동으로 만들어 드려요
            </T>
          </View>
        </View>
      )}

      {/* Document Action / Rename / Delete Modal */}
      <Modal visible={!!menuDoc} transparent animationType="fade" onRequestClose={() => setMenuDoc(null)}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setMenuDoc(null)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: c.surface, borderColor: c.line }, elevation(c, 3)]} onPress={() => {}}>
            <View style={styles.row}>
              <T v="h2" numberOfLines={2} style={{ flex: 1 }}>
                {menuDoc?.title}
              </T>
              <IconButton name="close" label="닫기" onPress={() => setMenuDoc(null)} size={18} />
            </View>

            {renaming ? (
              <View style={{ gap: space.md }}>
                <TextInput
                  value={renameText}
                  onChangeText={setRenameText}
                  autoFocus
                  placeholder="새 문서 제목"
                  placeholderTextColor={c.muted}
                  onSubmitEditing={handleRename}
                  style={[styles.renameInput, noOutline, { color: c.ink, backgroundColor: c.surface2, borderColor: c.lineStrong, fontFamily: font.regular }]}
                />
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <Button title="취소" kind="secondary" small style={{ flex: 1 }} onPress={() => setRenaming(false)} />
                  <Button title="저장" small style={{ flex: 1 }} onPress={handleRename} disabled={!renameText.trim()} />
                </View>
              </View>
            ) : (
              <View style={{ gap: 4 }}>
                <MenuRow
                  icon="book-outline"
                  label="문서 열기"
                  onPress={() => {
                    const id = menuDoc!.id;
                    setMenuDoc(null);
                    open(id);
                  }}
                />
                <MenuRow
                  icon="create-outline"
                  label="백지복습 시작"
                  onPress={() => {
                    const id = menuDoc!.id;
                    setMenuDoc(null);
                    router.push({ pathname: "/review/[id]", params: { id } });
                  }}
                />
                <MenuRow
                  icon="albums-outline"
                  label="이 문서의 플래시카드"
                  onPress={() => {
                    const id = menuDoc!.id;
                    setMenuDoc(null);
                    router.push({ pathname: "/cards", params: { doc: id } });
                  }}
                />
                <MenuRow icon="pencil-outline" label="이름 변경" onPress={() => setRenaming(true)} />
                <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: 4 }} />
                <MenuRow icon="trash-outline" label="문서 삭제" danger onPress={() => menuDoc && handleDelete(menuDoc)} />
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {up.mounted && <PdfProcessor ref={up.proc} onMessage={up.onMessage} />}
      <ToastBanner message={toast} />
    </SafeAreaView>
  );
}

function MenuRow({ icon, label, danger, onPress }: { icon: React.ComponentProps<typeof Icon>["name"]; label: string; danger?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        cursorPointer,
        { backgroundColor: pressed ? c.surface2 : "transparent" },
      ]}
    >
      <Icon name={icon} size={18} color={danger ? c.danger : c.ink} />
      <T v="medium" color={danger ? c.danger : c.ink}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: space.sm, paddingTop: space.xs },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  logoDot: { width: 22, height: 22, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  planPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, marginLeft: 4 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  add: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", marginLeft: 4 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  mini: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  heroGrid: { gap: space.md },
  heroCard: { flexDirection: "row", gap: space.lg, padding: space.lg, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  heroThumb: { width: 92, height: 126, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  heroBtns: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  hubCard: { justifyContent: "space-between", gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  hubTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space.sm },
  streakPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  hubStats: { flexDirection: "row", gap: space.sm },
  miniStat: { flex: 1, borderRadius: radius.md, paddingVertical: 10, alignItems: "center", gap: 2 },
  toolbar: { gap: space.sm },
  filterRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  filterChip: { paddingHorizontal: 12, height: 34, borderRadius: radius.pill, justifyContent: "center" },
  sortBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 11, height: 34, borderRadius: radius.pill },
  doc: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  docTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  moreBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  thumb: { width: 64, height: 86, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  reviewBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", height: 28, paddingHorizontal: 10, borderRadius: 14 },
  empty: { alignItems: "center", gap: space.md, paddingVertical: space.xxl, paddingHorizontal: space.xl, borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", marginTop: space.md },
  emptyIcon: { width: 64, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", marginBottom: space.sm },
  dropHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", padding: space.md, marginTop: space.sm },
  dragOverlay: { alignItems: "center", justifyContent: "center", zIndex: 40 },
  dragCard: { alignItems: "center", gap: space.sm, padding: space.xxl, borderRadius: radius.xl, borderWidth: 2, maxWidth: 360 },
  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  modalSheet: { width: "100%", maxWidth: 380, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  menuRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 12, paddingHorizontal: space.sm, borderRadius: radius.md },
  renameInput: { height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md, fontSize: 16 },
});
