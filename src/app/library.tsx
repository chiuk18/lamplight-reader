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

type FilterKind = "all" | "slide" | "paper" | "reading" | "done";

function stepText(s: UploadState): { line: string; value: number } {
  switch (s.step) {
    case "reading":
      return { line: "PDF를 여는 중", value: 0.08 };
    case "checking":
      return { line: "문서 준비 중", value: 0.14 };
    case "pages":
      return {
        line: s.explaining ? `해설 생성 중 · 페이지 ${s.done}/${s.total}` : `페이지 분석 중 · ${s.done}/${s.total}`,
        value: 0.18 + 0.76 * (s.done / Math.max(1, s.total)),
      };
    case "finishing":
      return { line: "거의 완료됐어요", value: 0.96 };
    default:
      return { line: "", value: 0 };
  }
}

/**
 * Clean, calm, Apple Books × Craft editorial Library.
 * Zero duplicate cards: each paper appears ONCE with crisp cover, progress, and clear actions.
 */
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
  const [showSearch, setShowSearch] = useState(false);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [dragging, setDragging] = useState(false);

  const [menuDoc, setMenuDoc] = useState<DocSummary | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  }, []);

  const open = useCallback((id: string, openMode?: "bilingual") => {
    tap();
    router.push({ pathname: "/reader/[id]", params: openMode ? { id, mode: openMode } : { id } });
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

  useEffect(() => {
    if (Platform.OS !== "web" || !menuDoc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuDoc(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuDoc]);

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
      if (mode === "server" && !consented) {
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
  }, [mode, consented, up, requestUploadAfterConsent]);

  function startUpload() {
    tap();
    if (mode === "server" && !consented) {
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
    flash(next === "light" ? "라이트 테마" : next === "sepia" ? "세피아 테마" : "다크 테마");
  }

  async function handleRename() {
    if (!menuDoc || !backend || !renameText.trim()) return;
    try {
      await backend.renameDocument(menuDoc.id, renameText.trim());
      setMenuDoc(null);
      setRenaming(false);
      await load();
      flash("문서 이름을 바꿨어요");
    } catch {
      flash("이름을 바꾸지 못했어요");
    }
  }

  async function handleDelete(doc: DocSummary) {
    if (!backend) return;
    if (doc.demo) {
      flash("예시 논문은 삭제할 수 없어요");
      setMenuDoc(null);
      return;
    }
    const ok =
      Platform.OS === "web"
        ? window.confirm(`"${doc.title}" 문서를 삭제할까요?`)
        : await new Promise<boolean>((resolve) =>
            Alert.alert("문서 삭제", `"${doc.title}" 문서를 삭제할까요?`, [
              { text: "취소", style: "cancel", onPress: () => resolve(false) },
              { text: "삭제", style: "destructive", onPress: () => resolve(true) },
            ]),
          );
    if (!ok) return;
    try {
      await backend.deleteDocument(doc.id);
      setMenuDoc(null);
      await load();
      flash("문서를 삭제했어요");
    } catch {
      flash("문서를 삭제하지 못했어요");
    }
  }

  const busy = up.state.step !== "idle" && up.state.step !== "error";
  const wide = width >= 760;
  const cols = width >= 1060 ? 2 : 1;
  const maxW = 980;
  const itemW = cols > 1 ? (Math.min(width, maxW) - space.xl * 2 - space.md * (cols - 1)) / cols : undefined;
  const step = stepText(up.state);
  const uploadName = "name" in up.state ? up.state.name : "";

  const filteredDocs = useMemo(() => {
    if (!docs) return [];
    const q = query.trim().toLowerCase();
    let list = docs.filter((d) => !q || d.title.toLowerCase().includes(q));
    if (filter === "slide") list = list.filter((d) => d.docKind === "slide");
    else if (filter === "paper") list = list.filter((d) => d.docKind !== "slide");
    else if (filter === "reading") list = list.filter((d) => getProgress(d.id) < d.pageCount);
    else if (filter === "done") list = list.filter((d) => getProgress(d.id) >= d.pageCount && d.pageCount > 0);
    return [...list].sort((a, b) => (lastRead[b.id] ?? b.createdAt).localeCompare(lastRead[a.id] ?? a.createdAt));
  }, [docs, query, filter, lastRead]);

  const showToolbar = showSearch || (docs?.length ?? 0) >= 4;

  const header = (
    <View style={{ gap: space.md, marginBottom: space.sm }}>
      {/* Clean Minimal Editorial Header */}
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.brandRow}>
            <View style={[styles.logoDot, { backgroundColor: c.brand }]}>
              <Icon name="book" size={12} color="#1A1200" />
            </View>
            <T v="caption" color={c.muted} style={{ letterSpacing: 0.4 }}>
              LAMPLIGHT
            </T>
          </View>
          <T v="display" style={{ fontSize: wide ? 32 : 28 }}>
            {lang === "ko" ? "내 서재" : "Library"}
          </T>
        </View>

        <View style={styles.topActions}>
          {(docs?.length ?? 0) > 0 && (
            <IconButton name="search-outline" label="검색" active={showSearch} onPress={() => setShowSearch((v) => !v)} />
          )}
          <IconButton name={c.isDark ? "sunny-outline" : "moon-outline"} label="테마 전환" onPress={cycleTheme} />
          <IconButton name="settings-outline" label="설정" onPress={() => router.push("/settings")} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="PDF 올리기"
            onPress={busy ? undefined : startUpload}
            style={({ pressed }) => [
              wide ? styles.addPill : styles.addCircle,
              cursorPointer,
              { backgroundColor: c.brand, opacity: busy ? 0.4 : pressed ? 0.85 : 1 },
            ]}
          >
            <Icon name="add" size={20} color="#1A1200" />
            {wide && (
              <T v="caption" color="#1A1200" style={{ fontFamily: font.semibold, fontSize: 13.5 }}>
                {lang === "ko" ? "PDF 추가" : "Add PDF"}
              </T>
            )}
          </Pressable>
        </View>
      </View>

      {/* Compact Single-Line Study & Pro Strip (Zero bloat!) */}
      <View style={[styles.strip, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Pressable
          onPress={() => {
            tap();
            router.push("/cards");
          }}
          style={({ pressed }) => [styles.stripLeft, cursorPointer, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={[styles.stripIcon, { backgroundColor: dueCards > 0 ? c.brandSoft : c.surface2 }]}>
            <Icon name="albums-outline" size={16} color={dueCards > 0 ? c.brandInk : c.ink2} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="medium" style={{ fontSize: 14.5 }}>
              {dueCards > 0
                ? lang === "ko"
                  ? `오늘 복습할 플래시카드 ${dueCards}장`
                  : `${dueCards} flashcards due today`
                : totalCards > 0
                  ? lang === "ko"
                    ? `플래시카드 ${totalCards}장 · 복습 완료`
                    : `${totalCards} flashcards · All done`
                  : lang === "ko"
                    ? "플래시카드 보관함"
                    : "Flashcards"}
            </T>
          </View>
          {streak > 0 && (
            <View style={[styles.streakTag, { backgroundColor: c.brandSoft }]}>
              <Icon name="flame" size={12} color={c.brandInk} />
              <T v="caption" color={c.brandInk}>
                {streak}일
              </T>
            </View>
          )}
          <Icon name="chevron-forward" size={16} color={c.muted} />
        </Pressable>

        <View style={[styles.stripDivider, { backgroundColor: c.line }]} />

        <Pressable
          onPress={() => {
            tap();
            router.push("/paywall");
          }}
          style={({ pressed }) => [styles.proChip, cursorPointer, { backgroundColor: usage?.plan === "pro" ? c.brandSoft : c.surface2, opacity: pressed ? 0.75 : 1 }]}
        >
          <Icon name="sparkles" size={12} color={usage?.plan === "pro" ? c.brandInk : c.ink2} />
          <T v="caption" color={usage?.plan === "pro" ? c.brandInk : c.ink2}>
            {usage?.plan === "pro" ? "Pro" : "Pro 보기"}
          </T>
        </Pressable>
      </View>

      {/* Active Upload Progress */}
      {busy && (
        <View style={[styles.statusCard, { backgroundColor: c.surface, borderColor: c.brandBorder }, elevation(c, 1)]}>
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

      {/* Upload Error */}
      {up.state.step === "error" && (
        <View style={[styles.statusCard, { backgroundColor: c.dangerSoft, borderColor: c.dangerSoft }]}>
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

      {/* Search & Filter (shown cleanly only when needed or 2+ papers exist) */}
      {showToolbar && (
        <View style={{ gap: space.sm }}>
          <SearchInput value={query} onChangeText={setQuery} placeholder={lang === "ko" ? "논문 제목 검색…" : "Search papers…"} />
          {(docs?.length ?? 0) > 1 && (
            <View style={styles.filterRow}>
              {(
                [
                  ["all", lang === "ko" ? "전체" : "All"],
                  ["slide", lang === "ko" ? "강의 슬라이드" : "Slides"],
                  ["paper", lang === "ko" ? "논문" : "Papers"],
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
                    style={[styles.filterChip, cursorPointer, { backgroundColor: on ? c.brand : c.surface2 }]}
                  >
                    <T v="caption" color={on ? "#1A1200" : c.ink2}>
                      {label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
    </View>
  );

  const empty =
    docs === null ? (
      <View style={{ gap: space.md }}>
        {[0, 1].map((i) => (
          <View key={i} style={[styles.paperCard, { backgroundColor: c.surface, borderColor: c.line }]}>
            <View style={[styles.cover, { backgroundColor: c.surface2 }]} />
            <View style={{ flex: 1 }}>
              <Skeleton lines={3} widths={["75%", "45%", "90%"]} />
            </View>
          </View>
        ))}
      </View>
    ) : docs.length > 0 && filteredDocs.length === 0 ? (
      <View style={[styles.empty, { borderColor: c.line }]}>
        <Icon name="search-outline" size={26} color={c.muted} />
        <T v="h2">검색 결과가 없어요</T>
        <Button
          title="필터 초기화"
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
          <Icon name="document-text" size={28} color={c.brandInk} />
        </View>
        <T v="title" style={{ textAlign: "center" }}>
          읽고 싶은 영어 PDF를 추가해 보세요
        </T>
        <T color={c.ink2} style={{ textAlign: "center", maxWidth: 360 }}>
          문단별 전문 번역, 쉬운 과외 해설, 핵심 형광펜, 4단계 백지복습까지 한 번에 만들어 드려요.
        </T>
        <Button title="PDF 고르기" kind="brand" icon="add" onPress={startUpload} style={{ marginTop: space.sm }} />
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
          paddingHorizontal: space.lg,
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
          docs && docs.length > 0 ? (
            <Pressable
              onPress={busy ? undefined : startUpload}
              style={({ pressed }) => [
                styles.addFooter,
                cursorPointer,
                { borderColor: c.lineStrong, backgroundColor: pressed ? c.surface2 : "transparent" },
              ]}
            >
              <Icon name="cloud-upload-outline" size={18} color={c.muted} />
              <T v="small" color={c.muted}>
                {Platform.OS === "web"
                  ? "새 PDF 파일 추가하기 (또는 이 창에 끌어다 놓기)"
                  : "새 영어 PDF 파일 추가하기"}
              </T>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item }) => {
          const at = getProgress(item.id);
          const frac = item.pageCount ? at / item.pageCount : 0;
          const pct = Math.round(frac * 100);
          const finished = at >= item.pageCount && item.pageCount > 0;
          return (
            <Pressable
              onPress={() => open(item.id)}
              style={({ pressed }) => [
                styles.paperCard,
                cursorPointer,
                {
                  width: itemW,
                  flex: itemW ? undefined : 1,
                  backgroundColor: c.surface,
                  borderColor: c.line,
                  transform: [{ scale: pressed ? 0.99 : 1 }],
                },
                elevation(c, 2),
              ]}
            >
              {/* Crisp Paper / Slide Cover */}
              <View
                style={[
                  styles.cover,
                  {
                    backgroundColor: item.docKind === "slide" ? "#FFFFFF" : c.surface2,
                    borderColor: c.lineStrong,
                  },
                  elevation(c, 1),
                ]}
              >
                {item.thumb ? (
                  <Image
                    source={item.thumb}
                    style={StyleSheet.absoluteFill}
                    contentFit={item.docKind === "slide" ? "contain" : "cover"}
                    contentPosition={item.docKind === "slide" ? "center" : "top"}
                    transition={180}
                  />
                ) : (
                  <Icon name={item.docKind === "slide" ? "easel-outline" : "document-text-outline"} size={26} color={c.muted} />
                )}
              </View>

              {/* Paper Info & Clear Intuitive Actions */}
              <View style={{ flex: 1, justifyContent: "space-between", gap: 10 }}>
                <View style={{ gap: 4 }}>
                  <View style={styles.docTopRow}>
                    <T v="h2" numberOfLines={2} style={{ fontSize: 16.5, lineHeight: 23, flex: 1 }}>
                      {item.title}
                    </T>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="문서 메뉴"
                      hitSlop={10}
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

                  <View style={[styles.row, { gap: 6, flexWrap: "wrap" }]}>
                    <Chip
                      text={item.docKind === "slide" ? "강의 슬라이드" : "논문·리포트"}
                      color={item.docKind === "slide" ? (c.isDark ? "#A5B4FC" : "#4338CA") : c.brandInk}
                      bg={item.docKind === "slide" ? (c.isDark ? "#1E1B4B" : "#EEF2FF") : c.brandSoft}
                    />
                    <T v="caption" color={c.muted}>
                      {!item.demo ? `${relativeDate(item.createdAt)} · ` : ""}
                      {item.pageCount}쪽 · {pct}%
                    </T>
                    {finished && <Chip text="완독" color={c.good} bg={c.goodSoft} />}
                    {item.status !== "ready" && (
                      <Chip
                        text={item.status === "error" ? "오류" : "준비 중"}
                        color={item.status === "error" ? c.danger : c.brandInk}
                        bg={item.status === "error" ? c.dangerSoft : c.brandSoft}
                      />
                    )}
                  </View>
                </View>

                <ProgressBar value={frac} color={finished ? c.good : c.brand} track={c.surface2} height={4} />

                {/* Clean 3-Action Bar: 번역·해설 / 원문 / 복습 */}
                {item.status === "ready" && (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        open(item.id, "bilingual");
                      }}
                      style={({ pressed }) => [styles.primaryPill, cursorPointer, { backgroundColor: c.brand, opacity: pressed ? 0.85 : 1 }]}
                    >
                      <Icon name={item.docKind === "slide" ? "easel-outline" : "language-outline"} size={14} color="#1A1200" />
                      <T v="caption" color="#1A1200" style={{ fontFamily: font.semibold }}>
                        {item.docKind === "slide" ? "그림·행간 풀이" : "번역·해설"}
                      </T>
                    </Pressable>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        open(item.id);
                      }}
                      style={({ pressed }) => [styles.subPill, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.75 : 1 }]}
                    >
                      <Icon name="document-outline" size={13} color={c.ink} />
                      <T v="caption" color={c.ink}>
                        원문
                      </T>
                    </Pressable>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        tap();
                        router.push({ pathname: "/review/[id]", params: { id: item.id } });
                      }}
                      style={({ pressed }) => [styles.subPill, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.75 : 1 }]}
                    >
                      <Icon name="create-outline" size={13} color={c.ink} />
                      <T v="caption" color={c.ink}>
                        복습
                      </T>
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
            <Icon name="cloud-upload" size={38} color={c.brand} />
            <T v="title">여기에 PDF를 놓으세요</T>
            <T v="small" color={c.muted}>
              바로 열어서 번역·해설과 백지복습을 시작할 수 있어요
            </T>
          </View>
        </View>
      )}

      {/* Document Action Modal */}
      <Modal visible={!!menuDoc} transparent animationType="fade" onRequestClose={() => setMenuDoc(null)}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setMenuDoc(null)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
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
                  <Button title="저장" kind="brand" small style={{ flex: 1 }} onPress={handleRename} disabled={!renameText.trim()} />
                </View>
              </View>
            ) : (
              <View style={{ gap: 2 }}>
                <MenuRow
                  icon="language-outline"
                  label="전체 번역·해설로 열기"
                  onPress={() => {
                    const id = menuDoc!.id;
                    setMenuDoc(null);
                    open(id, "bilingual");
                  }}
                />
                <MenuRow
                  icon="document-outline"
                  label="원문 PDF로 열기"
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
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuRow, cursorPointer, { backgroundColor: pressed ? c.surface2 : "transparent" }]}>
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
  logoDot: { width: 20, height: 20, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  topActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  addCircle: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginLeft: 4 },
  addPill: { flexDirection: "row", alignItems: "center", gap: 5, height: 38, paddingHorizontal: 14, borderRadius: 19, marginLeft: 4 },
  strip: { flexDirection: "row", alignItems: "center", borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: 8, gap: 8 },
  stripLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4, paddingVertical: 4 },
  stripIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  streakTag: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  stripDivider: { width: 1, height: 22 },
  proChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 32, borderRadius: radius.pill },
  statusCard: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  mini: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  filterRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  filterChip: { paddingHorizontal: 12, height: 32, borderRadius: radius.pill, justifyContent: "center" },
  paperCard: { flexDirection: "row", alignItems: "stretch", gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  cover: { width: 78, height: 112, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: StyleSheet.hairlineWidth },
  docTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  moreBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  primaryPill: { flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 12, borderRadius: radius.pill },
  subPill: { flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingHorizontal: 11, borderRadius: radius.pill },
  addFooter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.lg, borderWidth: 1, borderStyle: "dashed", paddingVertical: 14, marginTop: space.xs },
  empty: { alignItems: "center", gap: space.md, paddingVertical: space.xxl, paddingHorizontal: space.xl, borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", marginTop: space.sm },
  emptyIcon: { width: 60, height: 60, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  dragOverlay: { alignItems: "center", justifyContent: "center", zIndex: 40 },
  dragCard: { alignItems: "center", gap: space.sm, padding: space.xxl, borderRadius: radius.xl, borderWidth: 2, maxWidth: 360 },
  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  modalSheet: { width: "100%", maxWidth: 380, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  menuRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 12, paddingHorizontal: space.sm, borderRadius: radius.md },
  renameInput: { height: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md, fontSize: 16 },
});
