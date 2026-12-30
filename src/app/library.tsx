import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { PdfProcessor } from "../components/PdfProcessor";
import { Button, cursorPointer, Icon, IconButton, noOutline, ProgressBar, SearchInput, Skeleton, T, ToastBanner } from "../components/ui";
import { getLastReadMap } from "../lib/annotations";
import type { DocSummary } from "../lib/backend";
import { relativeDate } from "../lib/bytes";
import {
  createFolder,
  deleteFolder,
  FOLDER_COLOR_LIST,
  FOLDER_COLORS,
  getFavorites,
  getFolderAssignments,
  getFolders,
  setDocFolder,
  toggleFavorite,
  updateFolder,
  type Folder,
  type FolderColor,
} from "../lib/folders";
import { select, tap } from "../lib/haptics";
import { getProgress } from "../lib/progress";
import type { ThemeMode } from "../lib/readerPrefs";
import { useApp } from "../lib/store";
import { useUploader, type UploadState } from "../lib/useUploader";
import { elevation, font, radius, space, useColors } from "../theme";

type ShelfTab = "all" | "favorites";
type ViewStyle = "grid" | "list";

function stepText(s: UploadState): { line: string; value: number } {
  switch (s.step) {
    case "reading":
      return { line: "PDF를 여는 중", value: 0.08 };
    case "checking":
      return { line: "문서 준비 중", value: 0.14 };
    case "pages":
      return {
        line: s.explaining ? `해설 생성 중 · ${s.done}/${s.total}` : `페이지 분석 중 · ${s.done}/${s.total}`,
        value: 0.18 + 0.76 * (s.done / Math.max(1, s.total)),
      };
    case "finishing":
      return { line: "거의 완료됐어요", value: 0.96 };
    default:
      return { line: "", value: 0 };
  }
}

/** Iconic GoodNotes-style Folder Icon with top tab & soft depth */
function GoodNotesFolderTile({
  folder,
  count,
  width,
  onPress,
  onMore,
}: {
  folder: Folder;
  count: number;
  width: number;
  onPress: () => void;
  onMore: () => void;
}) {
  const c = useColors();
  const pal = FOLDER_COLORS[folder.color] ?? FOLDER_COLORS.blue;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ width, gap: 8, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }, cursorPointer]}
    >
      {/* Folder Visual Graphic */}
      <View style={styles.folderGraphic}>
        {/* Top Folder Tab */}
        <View style={[styles.folderTab, { backgroundColor: pal.tab }]} />
        {/* Folder Main Body */}
        <View style={[styles.folderBody, { backgroundColor: c.isDark ? pal.bodyDark : pal.body }, elevation(c, 2)]}>
          <View style={[styles.folderHighlight, { backgroundColor: "rgba(255,255,255,0.16)" }]} />
          <View style={styles.folderInner}>
            <View style={[styles.folderCountPill, { backgroundColor: "rgba(0,0,0,0.18)" }]}>
              <T v="caption" color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 11 }}>
                {count}개
              </T>
            </View>
          </View>
        </View>
      </View>

      {/* Clean Label Row */}
      <View style={styles.tileMetaRow}>
        <T v="h2" numberOfLines={1} style={{ fontSize: 14.5, flex: 1 }}>
          {folder.name}
        </T>
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onMore();
          }}
          hitSlop={10}
          style={({ pressed }) => [styles.dotBtn, cursorPointer, { opacity: pressed ? 0.5 : 1 }]}
        >
          <Icon name="ellipsis-horizontal" size={16} color={c.muted} />
        </Pressable>
      </View>
    </Pressable>
  );
}

/** GoodNotes-style Clean Notebook Cover Tile — zero button clutter, instant subject color spine */
function NotebookCoverTile({
  doc,
  folder,
  favorite,
  progressPage,
  width,
  onOpen,
  onToggleFavorite,
  onMore,
}: {
  doc: DocSummary;
  folder: Folder | null;
  favorite: boolean;
  progressPage: number;
  width: number;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onMore: () => void;
}) {
  const c = useColors();
  const isSlide = doc.docKind === "slide";
  const spineColor = folder ? FOLDER_COLORS[folder.color].body : isSlide ? "#4F46E5" : c.brand;
  const frac = doc.pageCount ? Math.min(1, progressPage / doc.pageCount) : 0;
  const finished = progressPage >= doc.pageCount && doc.pageCount > 0;

  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [{ width, gap: 9, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, cursorPointer]}
    >
      {/* Crisp Notebook Cover */}
      <View
        style={[
          styles.notebookCover,
          {
            backgroundColor: isSlide ? (c.isDark ? "#1B1E28" : "#F1F3F8") : c.surface,
            borderColor: c.lineStrong,
          },
          elevation(c, 2),
        ]}
      >
        {/* Left Color-Coded Subject Spine (GoodNotes signature!) */}
        <View style={[styles.spine, { backgroundColor: spineColor }]} />

        {/* Cover Artwork */}
        <View style={styles.coverContent}>
          {doc.thumb ? (
            isSlide ? (
              <View style={styles.slideCoverWrap}>
                <View style={[styles.slideSheet, elevation(c, 1)]}>
                  <Image source={doc.thumb} style={StyleSheet.absoluteFill} contentFit="contain" transition={160} />
                </View>
                <View style={[styles.kindPill, { backgroundColor: c.isDark ? "rgba(99,102,241,0.22)" : "#E0E7FF" }]}>
                  <Icon name="easel-outline" size={11} color={c.isDark ? "#A5B4FC" : "#4338CA"} />
                  <T v="caption" color={c.isDark ? "#A5B4FC" : "#4338CA"} style={{ fontSize: 10.5, fontFamily: font.semibold }}>
                    강의 슬라이드
                  </T>
                </View>
              </View>
            ) : (
              <Image source={doc.thumb} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={160} />
            )
          ) : (
            <View style={styles.emptyCover}>
              <Icon name={isSlide ? "easel-outline" : "document-text-outline"} size={30} color={c.muted} />
            </View>
          )}
        </View>

        {/* Top-Right Subtle Favorite Star */}
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onToggleFavorite();
          }}
          hitSlop={10}
          style={[
            styles.favBtn,
            cursorPointer,
            { backgroundColor: favorite ? "rgba(245,158,11,0.92)" : "rgba(15,17,24,0.42)" },
          ]}
        >
          <Icon name={favorite ? "star" : "star-outline"} size={13} color="#FFFFFF" />
        </Pressable>

        {/* Bottom Progress Strip inside cover */}
        <View style={styles.coverFooterBar}>
          <View style={[styles.pageTag, { backgroundColor: finished ? "rgba(16,185,129,0.9)" : "rgba(15,17,24,0.68)" }]}>
            <T v="caption" color="#FFFFFF" style={{ fontSize: 10.5, fontFamily: font.semibold }}>
              {finished ? "완독" : `${progressPage}/${doc.pageCount}쪽`}
            </T>
          </View>
        </View>
        <View style={[styles.coverTrack, { backgroundColor: "rgba(0,0,0,0.08)" }]}>
          <View style={[styles.coverFill, { width: `${Math.round(frac * 100)}%`, backgroundColor: finished ? c.good : spineColor }]} />
        </View>
      </View>

      {/* Clean Minimal Metadata Below Cover (Exactly like GoodNotes!) */}
      <View style={{ gap: 3, paddingHorizontal: 2 }}>
        <View style={styles.tileMetaRow}>
          <T v="h2" numberOfLines={2} style={{ fontSize: 14.5, lineHeight: 20, flex: 1 }}>
            {doc.title}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="노트 메뉴"
            onPress={(e) => {
              e.stopPropagation?.();
              onMore();
            }}
            hitSlop={10}
            style={({ pressed }) => [styles.dotBtn, cursorPointer, { opacity: pressed ? 0.5 : 1 }]}
          >
            <Icon name="ellipsis-horizontal" size={16} color={c.muted} />
          </Pressable>
        </View>
        <View style={styles.subMetaRow}>
          <View style={[styles.subjectDot, { backgroundColor: spineColor }]} />
          <T v="caption" color={c.muted} numberOfLines={1} style={{ fontSize: 12, flex: 1 }}>
            {folder ? folder.name : isSlide ? "강의 슬라이드" : "논문·리포트"}
            {!doc.demo ? ` · ${relativeDate(doc.createdAt)}` : ""}
          </T>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Calm, GoodNotes-inspired Library Shelf:
 * - Color-coded Subject Folders (과목별 폴더)
 * - Clean Visual Notebook Cover Grid (2 cols phone / 3 cols iPad / 4 cols Mac) with subject color spines
 * - Compact List toggle (☰) for large decks
 * - Zero visual noise, zero duplicate cards, zero button clutter
 */
export default function Library() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { backend, mode, lang, consented, pendingUpload, requestUploadAfterConsent, clearPendingUpload, prefs, updatePrefs } = useApp();

  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [dueCards, setDueCards] = useState(0);
  const [lastRead, setLastRead] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [shelfTab, setShelfTab] = useState<ShelfTab>("all");
  const [viewStyle, setViewStyle] = useState<ViewStyle>("grid");
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const [gridW, setGridW] = useState(0);

  // Modals
  const [newSheetOpen, setNewSheetOpen] = useState(false);
  const [folderModal, setFolderModal] = useState<{ open: boolean; editing: Folder | null; name: string; color: FolderColor }>({
    open: false,
    editing: null,
    name: "",
    color: "blue",
  });
  const [menuDoc, setMenuDoc] = useState<DocSummary | null>(null);
  const [menuSub, setMenuSub] = useState<"main" | "rename" | "move">("main");
  const [renameText, setRenameText] = useState("");
  const [menuFolder, setMenuFolder] = useState<Folder | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const openDoc = useCallback((id: string, openMode: "bilingual" | "original" = "bilingual") => {
    tap();
    router.push({ pathname: "/reader/[id]", params: openMode === "bilingual" ? { id, mode: "bilingual" } : { id } });
  }, []);

  const load = useCallback(async () => {
    if (!backend) return;
    setFolders(getFolders());
    setAssign(getFolderAssignments());
    setFavorites(getFavorites());
    setLastRead(getLastReadMap());
    try {
      const [d, allCards] = await Promise.all([backend.listDocuments(), backend.cards(null).catch(() => [])]);
      setDocs(d);
      const now = Date.now();
      setDueCards(allCards.filter((x) => new Date(x.dueAt).getTime() <= now).length);
    } catch {
      setDocs((x) => x ?? []);
    }
  }, [backend]);

  const up = useUploader(backend, (id) => {
    if (activeFolderId) {
      setAssign(setDocFolder(id, activeFolderId));
    }
    load();
    openDoc(id, "bilingual");
  });

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (pendingUpload && consented && mode === "server") {
      clearPendingUpload();
      up.pick();
    }
  }, [pendingUpload, consented, mode, clearPendingUpload, up]);

  // Web / Mac drag-and-drop PDF upload directly into current folder!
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
    setNewSheetOpen(false);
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

  function handleSaveFolder() {
    const clean = folderModal.name.trim();
    if (!clean) return;
    if (folderModal.editing) {
      setFolders(updateFolder(folderModal.editing.id, { name: clean, color: folderModal.color }));
      flash("폴더를 수정했어요");
    } else {
      createFolder(clean, folderModal.color);
      setFolders(getFolders());
      flash(`'${clean}' 폴더를 만들었어요`);
    }
    setFolderModal({ open: false, editing: null, name: "", color: "blue" });
  }

  function handleDeleteFolder(f: Folder) {
    const ok =
      Platform.OS === "web"
        ? window.confirm(`"${f.name}" 폴더를 삭제할까요? 안의 파일은 삭제되지 않아요.`)
        : true;
    if (!ok) return;
    setFolders(deleteFolder(f.id));
    setAssign(getFolderAssignments());
    if (activeFolderId === f.id) setActiveFolderId(null);
    setMenuFolder(null);
    flash("폴더를 삭제했어요");
  }

  async function handleRenameDoc() {
    if (!menuDoc || !backend || !renameText.trim()) return;
    try {
      await backend.renameDocument(menuDoc.id, renameText.trim());
      setMenuDoc(null);
      setMenuSub("main");
      await load();
      flash("이름을 바꿨어요");
    } catch {
      flash("이름을 바꾸지 못했어요");
    }
  }

  async function handleDeleteDoc(doc: DocSummary) {
    if (!backend) return;
    if (doc.demo) {
      flash("기본 예시 노트는 삭제할 수 없어요");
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
  const step = stepText(up.state);
  const uploadName = "name" in up.state ? up.state.name : "";

  const activeFolder = useMemo(() => folders.find((f) => f.id === activeFolderId) ?? null, [folders, activeFolderId]);
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  // Responsive GoodNotes grid geometry: 2 cols Phone, 3 cols iPad, 4 cols Mac
  // Uses actual onLayout width inside ScrollView so web scrollbars never cause premature wrapping.
  const maxW = 1080;
  const padX = width >= 760 ? space.xl : space.lg;
  const gap = width >= 760 ? 22 : 14;
  const cols = width >= 1024 ? 4 : width >= 640 ? 3 : 2;
  const fallbackW = Math.min(width, maxW) - padX * 2 - (Platform.OS === "web" ? 16 : 0);
  const usableW = gridW > 0 ? gridW : fallbackW;
  const tileW = Math.max(120, Math.floor((usableW - gap * (cols - 1)) / cols) - 1);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of docs ?? []) {
      const fid = assign[d.id];
      if (fid) counts[fid] = (counts[fid] ?? 0) + 1;
    }
    return counts;
  }, [docs, assign]);

  const visibleDocs = useMemo(() => {
    if (!docs) return [];
    const q = query.trim().toLowerCase();
    let list = docs.filter((d) => !q || d.title.toLowerCase().includes(q));
    if (activeFolderId) {
      list = list.filter((d) => assign[d.id] === activeFolderId);
    } else if (shelfTab === "favorites") {
      list = list.filter((d) => favorites.includes(d.id));
    }
    return [...list].sort((a, b) => (lastRead[b.id] ?? b.createdAt).localeCompare(lastRead[a.id] ?? a.createdAt));
  }, [docs, query, activeFolderId, shelfTab, assign, favorites, lastRead]);

  const showFoldersSection = !activeFolderId && shelfTab === "all" && query.trim().length === 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: padX,
          paddingTop: space.md,
          paddingBottom: insets.bottom + 80,
          maxWidth: maxW,
          width: "100%",
          alignSelf: "center",
          gap: space.lg,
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
      >
        {/* 1. Calm GoodNotes Header */}
        <View
          style={styles.topHeader}
          onLayout={(e) => {
            const w = Math.floor(e.nativeEvent.layout.width);
            if (w > 0 && Math.abs(w - gridW) >= 2) setGridW(w);
          }}
        >
          {activeFolder ? (
            <View style={{ flex: 1, gap: 4 }}>
              <Pressable
                onPress={() => {
                  tap();
                  setActiveFolderId(null);
                }}
                style={({ pressed }) => [styles.backBreadcrumb, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="chevron-back" size={18} color={c.brandInk} />
                <T v="small" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                  서재
                </T>
              </Pressable>
              <View style={styles.folderTitleRow}>
                <View style={[styles.folderDotLg, { backgroundColor: FOLDER_COLORS[activeFolder.color].body }]} />
                <T v="display" numberOfLines={1} style={{ fontSize: width >= 760 ? 30 : 26, flex: 1 }}>
                  {activeFolder.name}
                </T>
              </View>
            </View>
          ) : (
            <T v="display" style={{ fontSize: width >= 760 ? 32 : 28, flex: 1 }}>
              {lang === "ko" ? "서재" : "Documents"}
            </T>
          )}

          <View style={styles.topIcons}>
            <IconButton name="search-outline" label="검색" active={showSearch} onPress={() => setShowSearch((v) => !v)} />
            <IconButton
              name={viewStyle === "grid" ? "list-outline" : "grid-outline"}
              label={viewStyle === "grid" ? "목록 보기" : "노트 표지 보기"}
              onPress={() => {
                select();
                setViewStyle((v) => (v === "grid" ? "list" : "grid"));
              }}
            />
            <IconButton name={c.isDark ? "sunny-outline" : "moon-outline"} label="테마 전환" onPress={cycleTheme} />
            <IconButton name="settings-outline" label="설정" onPress={() => router.push("/settings")} />
          </View>
        </View>

        {/* 2. Clean 1-Line GoodNotes Pill Bar (Documents / Favorites / Flashcards + Add) */}
        <View style={styles.tabBarRow}>
          <View style={styles.tabPills}>
            {activeFolder ? (
              <Pressable
                onPress={() => {
                  tap();
                  router.push({ pathname: "/folder-study/[id]", params: { id: activeFolder.id } });
                }}
                style={({ pressed }) => [
                  styles.navPill,
                  cursorPointer,
                  { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Icon name="sparkles" size={13} color={c.brand} />
                <T v="caption" color={c.bg} style={{ fontFamily: font.bold }}>
                  과목 통합 · 시험장 1장 요약
                </T>
              </Pressable>
            ) : (
              <>
                <Pressable
                  onPress={() => {
                    select();
                    setShelfTab("all");
                  }}
                  style={[
                    styles.navPill,
                    cursorPointer,
                    { backgroundColor: shelfTab === "all" ? c.ink : c.surface, borderColor: shelfTab === "all" ? c.ink : c.line },
                  ]}
                >
                  <T v="caption" color={shelfTab === "all" ? c.bg : c.ink2} style={{ fontFamily: font.semibold }}>
                    문서
                  </T>
                </Pressable>
                <Pressable
                  onPress={() => {
                    select();
                    setShelfTab("favorites");
                  }}
                  style={[
                    styles.navPill,
                    cursorPointer,
                    { backgroundColor: shelfTab === "favorites" ? c.ink : c.surface, borderColor: shelfTab === "favorites" ? c.ink : c.line },
                  ]}
                >
                  <Icon name="star" size={12} color={shelfTab === "favorites" ? c.bg : c.brand} />
                  <T v="caption" color={shelfTab === "favorites" ? c.bg : c.ink2} style={{ fontFamily: font.semibold }}>
                    즐겨찾기
                  </T>
                </Pressable>
              </>
            )}
            <Pressable
              onPress={() => {
                tap();
                router.push("/cards");
              }}
              style={[styles.navPill, cursorPointer, { backgroundColor: c.surface, borderColor: c.line }]}
            >
              <Icon name="albums-outline" size={13} color={c.ink2} />
              <T v="caption" color={c.ink2} style={{ fontFamily: font.semibold }}>
                카드
              </T>
              {dueCards > 0 && (
                <View style={[styles.dueBadge, { backgroundColor: c.brand }]}>
                  <T v="caption" color="#1A1200" style={{ fontSize: 10, fontFamily: font.bold }}>
                    {dueCards}
                  </T>
                </View>
              )}
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              tap();
              if (activeFolder) startUpload();
              else setNewSheetOpen(true);
            }}
            style={({ pressed }) => [styles.newBtn, cursorPointer, { backgroundColor: c.brand, opacity: pressed ? 0.85 : 1 }]}
          >
            <Icon name="add" size={17} color="#1A1200" />
            <T v="caption" color="#1A1200" style={{ fontFamily: font.bold, fontSize: 13 }}>
              {activeFolder ? "PDF 추가" : "신규"}
            </T>
          </Pressable>
        </View>

        {/* Collapsible Search Input */}
        {showSearch && (
          <SearchInput
            value={query}
            onChangeText={setQuery}
            placeholder={activeFolder ? `'${activeFolder.name}' 안에서 검색…` : "과목·파일 제목 검색…"}
          />
        )}

        {/* Upload Progress / Error */}
        {busy && (
          <View style={[styles.statusCard, { backgroundColor: c.surface, borderColor: c.brandBorder }, elevation(c, 1)]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
              <ActivityIndicator size="small" color={c.brandInk} />
              <View style={{ flex: 1 }}>
                <T v="h2" numberOfLines={1} style={{ fontSize: 14.5 }}>
                  {uploadName}
                </T>
                <T v="caption" color={c.muted}>
                  {step.line}
                </T>
              </View>
              <Button title="취소" kind="ghost" small onPress={up.cancel} />
            </View>
            <ProgressBar value={step.value} color={c.brand} track={c.surface2} />
          </View>
        )}

        {up.state.step === "error" && (
          <View style={[styles.statusCard, { backgroundColor: c.dangerSoft, borderColor: c.dangerSoft }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <Icon name="alert-circle" size={18} color={c.danger} />
              <T style={{ flex: 1 }} color={c.danger} v="small">
                {up.state.message}
              </T>
              <IconButton name="close" label="닫기" onPress={up.reset} tint={c.danger} />
            </View>
          </View>
        )}

        {/* 3. Subject Folders Shelf (GoodNotes signature!) */}
        {showFoldersSection && (
          <View style={{ gap: space.md }}>
            <View style={styles.sectionHead}>
              <T v="caption" color={c.muted} style={{ fontFamily: font.semibold, letterSpacing: 0.4 }}>
                과목 폴더 ({folders.length})
              </T>
              <Pressable
                onPress={() => {
                  tap();
                  setFolderModal({ open: true, editing: null, name: "", color: "blue" });
                }}
                style={({ pressed }) => [styles.sectionLink, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Icon name="folder-open-outline" size={13} color={c.brandInk} />
                <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                  + 새 폴더
                </T>
              </Pressable>
            </View>

            <View style={[styles.gridWrap, { gap }]}>
              {folders.map((f) => (
                <GoodNotesFolderTile
                  key={f.id}
                  folder={f}
                  count={folderCounts[f.id] ?? 0}
                  width={tileW}
                  onPress={() => {
                    tap();
                    setActiveFolderId(f.id);
                  }}
                  onMore={() => {
                    tap();
                    setMenuFolder(f);
                  }}
                />
              ))}
            </View>
          </View>
        )}

        {/* 4. Notebooks / Files Section (GoodNotes Visual Cover Grid OR Clean Compact List) */}
        <View style={{ gap: space.md }}>
          <View style={styles.sectionHead}>
            <T v="caption" color={c.muted} style={{ fontFamily: font.semibold, letterSpacing: 0.4 }}>
              {activeFolder
                ? `노트 (${visibleDocs.length})`
                : shelfTab === "favorites"
                  ? `즐겨찾기 노트 (${visibleDocs.length})`
                  : `내 노트 (${visibleDocs.length})`}
            </T>
            {activeFolder && (
              <T v="caption" color={c.muted}>
                탭하면 바로 풀이·번역이 열려요
              </T>
            )}
          </View>

          {docs === null ? (
            <View style={[styles.gridWrap, { gap }]}>
              {[0, 1].map((i) => (
                <View key={i} style={{ width: tileW, gap: 8 }}>
                  <View style={[styles.notebookCover, { backgroundColor: c.surface2, borderColor: c.line }]} />
                  <Skeleton lines={2} widths={["80%", "50%"]} />
                </View>
              ))}
            </View>
          ) : visibleDocs.length === 0 ? (
            <View style={[styles.emptyBox, { borderColor: c.lineStrong, backgroundColor: c.surface }]}>
              <Icon
                name={shelfTab === "favorites" ? "star-outline" : "folder-open-outline"}
                size={28}
                color={c.muted}
              />
              <T v="h2" style={{ textAlign: "center" }}>
                {shelfTab === "favorites"
                  ? "즐겨찾기한 노트가 없어요"
                  : query.trim()
                    ? "검색 결과가 없어요"
                    : "이 폴더에 아직 파일이 없어요"}
              </T>
              <T v="small" color={c.muted} style={{ textAlign: "center" }}>
                {shelfTab === "favorites"
                  ? "노트 표지 오른쪽 위 ★ 버튼을 눌러 자주 보는 파일을 고정하세요."
                  : "PDF 강의 슬라이드나 논문을 올리면 바로 정리해 드려요."}
              </T>
              {shelfTab !== "favorites" && !query.trim() && (
                <Button title="PDF 가져오기" icon="add" kind="brand" small onPress={startUpload} style={{ marginTop: 4 }} />
              )}
            </View>
          ) : viewStyle === "grid" ? (
            <View style={[styles.gridWrap, { gap }]}>
              {/* GoodNotes Signature "+ 신규" Dashed Cover Tile */}
              {!query.trim() && shelfTab === "all" && (
                <Pressable
                  onPress={() => {
                    tap();
                    if (activeFolder) startUpload();
                    else setNewSheetOpen(true);
                  }}
                  style={({ pressed }) => [{ width: tileW, gap: 9, opacity: pressed ? 0.75 : 1 }, cursorPointer]}
                >
                  <View style={[styles.addCoverTile, { borderColor: c.lineStrong, backgroundColor: c.surface }]}>
                    <View style={[styles.addPlusCircle, { backgroundColor: c.brandSoft }]}>
                      <Icon name="add" size={26} color={c.brandInk} />
                    </View>
                    <T v="small" color={c.ink2} style={{ fontFamily: font.semibold }}>
                      {activeFolder ? "PDF 가져오기" : "신규 추가…"}
                    </T>
                    <T v="caption" color={c.muted} style={{ textAlign: "center", fontSize: 11 }}>
                      {Platform.OS === "web" ? "클릭 또는 드래그" : "PDF · 폴더"}
                    </T>
                  </View>
                </Pressable>
              )}

              {visibleDocs.map((doc) => (
                <NotebookCoverTile
                  key={doc.id}
                  doc={doc}
                  folder={assign[doc.id] ? folderById.get(assign[doc.id]) ?? null : null}
                  favorite={favorites.includes(doc.id)}
                  progressPage={getProgress(doc.id)}
                  width={tileW}
                  onOpen={() => openDoc(doc.id, "bilingual")}
                  onToggleFavorite={() => {
                    select();
                    setFavorites(toggleFavorite(doc.id));
                  }}
                  onMore={() => {
                    tap();
                    setMenuSub("main");
                    setRenameText(doc.title);
                    setMenuDoc(doc);
                  }}
                />
              ))}
            </View>
          ) : (
            /* Clean GoodNotes Compact List View */
            <View style={{ gap: space.sm }}>
              {visibleDocs.map((doc) => {
                const folder = assign[doc.id] ? folderById.get(assign[doc.id]) ?? null : null;
                const isSlide = doc.docKind === "slide";
                const spineColor = folder ? FOLDER_COLORS[folder.color].body : isSlide ? "#4F46E5" : c.brand;
                const p = getProgress(doc.id);
                const fav = favorites.includes(doc.id);
                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => openDoc(doc.id, "bilingual")}
                    style={({ pressed }) => [
                      styles.listRow,
                      cursorPointer,
                      { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <View style={[styles.listThumb, { borderColor: c.lineStrong, backgroundColor: isSlide ? "#FFFFFF" : c.surface2 }]}>
                      <View style={[styles.listSpine, { backgroundColor: spineColor }]} />
                      {doc.thumb && (
                        <Image
                          source={doc.thumb}
                          style={{ flex: 1 }}
                          contentFit={isSlide ? "contain" : "cover"}
                          contentPosition={isSlide ? "center" : "top"}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <T v="h2" numberOfLines={1} style={{ fontSize: 15 }}>
                        {doc.title}
                      </T>
                      <View style={styles.subMetaRow}>
                        <View style={[styles.subjectDot, { backgroundColor: spineColor }]} />
                        <T v="caption" color={c.muted}>
                          {folder ? folder.name : isSlide ? "강의 슬라이드" : "논문·리포트"} · {p}/{doc.pageCount}쪽
                        </T>
                      </View>
                    </View>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        select();
                        setFavorites(toggleFavorite(doc.id));
                      }}
                      hitSlop={8}
                      style={cursorPointer}
                    >
                      <Icon name={fav ? "star" : "star-outline"} size={17} color={fav ? c.brand : c.muted} />
                    </Pressable>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        tap();
                        setMenuSub("main");
                        setRenameText(doc.title);
                        setMenuDoc(doc);
                      }}
                      hitSlop={8}
                      style={cursorPointer}
                    >
                      <Icon name="ellipsis-horizontal" size={18} color={c.muted} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Drag & Drop Overlay */}
      {dragging && (
        <View style={[styles.dropOverlay, { backgroundColor: c.scrim }]} pointerEvents="none">
          <View style={[styles.dropBox, { backgroundColor: c.surface, borderColor: c.brand }]}>
            <Icon name="cloud-upload-outline" size={40} color={c.brandInk} />
            <T v="title">{activeFolder ? `'${activeFolder.name}' 폴더에 PDF 놓기` : "여기에 PDF를 놓으세요"}</T>
            <T v="small" color={c.muted}>
              강의 슬라이드·논문을 자동 감지해 번역과 그림 풀이를 준비해요
            </T>
          </View>
        </View>
      )}

      {/* "+ 신규" Action Sheet Modal (GoodNotes style!) */}
      <Modal visible={newSheetOpen} transparent animationType="fade" onRequestClose={() => setNewSheetOpen(false)}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setNewSheetOpen(false)}>
          <Pressable style={[styles.sheetCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
            <T v="h2" style={{ marginBottom: 4 }}>
              새로 추가하기
            </T>
            <MenuItem
              icon="document-attach-outline"
              label="PDF 파일 가져오기"
              sub="대학강의 슬라이드 · 영어 논문 자동 최적화"
              onPress={startUpload}
            />
            <MenuItem
              icon="folder-outline"
              label="새 과목 폴더 만들기"
              sub="과목·주차별로 노트를 깔끔하게 분류"
              onPress={() => {
                setNewSheetOpen(false);
                setFolderModal({ open: true, editing: null, name: "", color: "indigo" });
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Create / Edit Folder Modal */}
      <Modal visible={folderModal.open} transparent animationType="fade" onRequestClose={() => setFolderModal((m) => ({ ...m, open: false }))}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setFolderModal((m) => ({ ...m, open: false }))}>
          <Pressable style={[styles.sheetCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
            <T v="h2">{folderModal.editing ? "폴더 수정" : "새 과목 폴더"}</T>
            <TextInput
              value={folderModal.name}
              onChangeText={(name) => setFolderModal((m) => ({ ...m, name }))}
              placeholder="예: 재무관리, 경영법률, 통계학"
              placeholderTextColor={c.muted}
              autoFocus
              onSubmitEditing={handleSaveFolder}
              style={[styles.input, noOutline, { backgroundColor: c.surface2, borderColor: c.lineStrong, color: c.ink }]}
            />
            <View style={{ gap: 8 }}>
              <T v="caption" color={c.muted}>
                폴더 색상 (노트 표지 띠에도 함께 표시돼요)
              </T>
              <View style={styles.colorRow}>
                {FOLDER_COLOR_LIST.map((col) => {
                  const selected = folderModal.color === col;
                  return (
                    <Pressable
                      key={col}
                      onPress={() => {
                        select();
                        setFolderModal((m) => ({ ...m, color: col }));
                      }}
                      style={[
                        styles.colorDot,
                        cursorPointer,
                        {
                          backgroundColor: FOLDER_COLORS[col].body,
                          borderWidth: selected ? 3 : 0,
                          borderColor: c.ink,
                        },
                      ]}
                    >
                      {selected && <Icon name="checkmark" size={14} color="#FFF" />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: space.sm, marginTop: 4 }}>
              <Button title="취소" kind="ghost" small onPress={() => setFolderModal((m) => ({ ...m, open: false }))} />
              <Button title="저장" kind="brand" small onPress={handleSaveFolder} disabled={!folderModal.name.trim()} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Folder Context Menu Modal */}
      <Modal visible={!!menuFolder} transparent animationType="fade" onRequestClose={() => setMenuFolder(null)}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setMenuFolder(null)}>
          <Pressable style={[styles.sheetCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
            {menuFolder && (
              <>
                <View style={styles.folderTitleRow}>
                  <View style={[styles.subjectDot, { backgroundColor: FOLDER_COLORS[menuFolder.color].body, width: 12, height: 12 }]} />
                  <T v="h2" style={{ flex: 1 }}>
                    {menuFolder.name}
                  </T>
                </View>
                <MenuItem
                  icon="pencil-outline"
                  label="폴더 이름 · 색상 변경"
                  onPress={() => {
                    const target = menuFolder;
                    setMenuFolder(null);
                    setFolderModal({ open: true, editing: target, name: target.name, color: target.color });
                  }}
                />
                <MenuItem
                  icon="trash-outline"
                  label="폴더 삭제"
                  danger
                  onPress={() => handleDeleteFolder(menuFolder)}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Notebook Context Menu Modal (Open / Move Folder / Rename / Favorite / Recall / Delete) */}
      <Modal visible={!!menuDoc} transparent animationType="fade" onRequestClose={() => setMenuDoc(null)}>
        <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setMenuDoc(null)}>
          <Pressable style={[styles.sheetCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
            {menuDoc && menuSub === "main" && (
              <>
                <T v="h2" numberOfLines={2} style={{ marginBottom: 4 }}>
                  {menuDoc.title}
                </T>
                <MenuItem
                  icon={menuDoc.docKind === "slide" ? "easel-outline" : "language-outline"}
                  label={menuDoc.docKind === "slide" ? "슬라이드 그림·행간 풀이로 열기" : "전체 번역·해설로 열기"}
                  onPress={() => {
                    const id = menuDoc.id;
                    setMenuDoc(null);
                    openDoc(id, "bilingual");
                  }}
                />
                <MenuItem
                  icon="document-outline"
                  label="원문 PDF로 열기"
                  onPress={() => {
                    const id = menuDoc.id;
                    setMenuDoc(null);
                    openDoc(id, "original");
                  }}
                />
                <MenuItem
                  icon="create-outline"
                  label="4단계 백지복습"
                  onPress={() => {
                    const id = menuDoc.id;
                    setMenuDoc(null);
                    router.push({ pathname: "/review/[id]", params: { id } });
                  }}
                />
                <MenuItem
                  icon="folder-open-outline"
                  label="과목 폴더 이동"
                  sub={assign[menuDoc.id] ? folderById.get(assign[menuDoc.id])?.name : "폴더 없음"}
                  onPress={() => setMenuSub("move")}
                />
                <MenuItem
                  icon={favorites.includes(menuDoc.id) ? "star" : "star-outline"}
                  label={favorites.includes(menuDoc.id) ? "즐겨찾기 해제" : "즐겨찾기에 추가"}
                  onPress={() => {
                    setFavorites(toggleFavorite(menuDoc.id));
                    setMenuDoc(null);
                  }}
                />
                <MenuItem
                  icon="pencil-outline"
                  label="이름 바꾸기"
                  onPress={() => setMenuSub("rename")}
                />
                {!menuDoc.demo && (
                  <MenuItem icon="trash-outline" label="문서 삭제" danger onPress={() => handleDeleteDoc(menuDoc)} />
                )}
              </>
            )}

            {menuDoc && menuSub === "move" && (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <IconButton name="chevron-back" label="뒤로" size={18} onPress={() => setMenuSub("main")} />
                  <T v="h2">과목 폴더 선택</T>
                </View>
                <MenuItem
                  icon="albums-outline"
                  label="폴더 없음 (서재 기본)"
                  active={!assign[menuDoc.id]}
                  onPress={() => {
                    setAssign(setDocFolder(menuDoc.id, null));
                    setMenuDoc(null);
                    flash("폴더에서 꺼냈어요");
                  }}
                />
                {folders.map((f) => (
                  <MenuItem
                    key={f.id}
                    icon="folder"
                    iconColor={FOLDER_COLORS[f.color].body}
                    label={f.name}
                    active={assign[menuDoc.id] === f.id}
                    onPress={() => {
                      setAssign(setDocFolder(menuDoc.id, f.id));
                      setMenuDoc(null);
                      flash(`'${f.name}' 폴더로 옮겼어요`);
                    }}
                  />
                ))}
              </>
            )}

            {menuDoc && menuSub === "rename" && (
              <>
                <T v="h2">노트 이름 바꾸기</T>
                <TextInput
                  value={renameText}
                  onChangeText={setRenameText}
                  autoFocus
                  onSubmitEditing={handleRenameDoc}
                  style={[styles.input, noOutline, { backgroundColor: c.surface2, borderColor: c.lineStrong, color: c.ink }]}
                />
                <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: space.sm }}>
                  <Button title="취소" kind="ghost" small onPress={() => setMenuSub("main")} />
                  <Button title="저장" kind="brand" small onPress={handleRenameDoc} />
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {up.mounted && <PdfProcessor ref={up.proc} onMessage={up.onMessage} />}
      <ToastBanner message={toast} />
    </SafeAreaView>
  );
}

function MenuItem({
  icon,
  iconColor,
  label,
  sub,
  active,
  danger,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>["name"];
  iconColor?: string;
  label: string;
  sub?: string;
  active?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const tint = danger ? c.danger : iconColor ?? c.ink;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        cursorPointer,
        { backgroundColor: active ? c.brandSoft : pressed ? c.surface2 : "transparent" },
      ]}
    >
      <Icon name={icon} size={18} color={tint} />
      <View style={{ flex: 1 }}>
        <T v="medium" color={danger ? c.danger : c.ink} style={{ fontSize: 15 }}>
          {label}
        </T>
        {!!sub && (
          <T v="caption" color={c.muted}>
            {sub}
          </T>
        )}
      </View>
      {active && <Icon name="checkmark" size={16} color={c.brandInk} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  topIcons: { flexDirection: "row", alignItems: "center", gap: 4 },
  backBreadcrumb: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start" },
  folderTitleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  folderDotLg: { width: 14, height: 14, borderRadius: 4 },

  tabBarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, flexWrap: "wrap" },
  tabPills: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  navPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dueBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, marginLeft: 2 },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },

  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 2 },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start" },

  // Iconic GoodNotes Folder
  folderGraphic: { width: "100%", aspectRatio: 1.24, justifyContent: "flex-end" },
  folderTab: { width: "42%", height: 14, borderTopLeftRadius: 8, borderTopRightRadius: 8, marginBottom: -4, marginLeft: 2 },
  folderBody: { width: "100%", flex: 1, borderRadius: 14, overflow: "hidden", justifyContent: "flex-end" },
  folderHighlight: { position: "absolute", top: 0, left: 0, right: 0, height: "38%" },
  folderInner: { padding: 12, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  folderCountPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },

  // Iconic GoodNotes Notebook Cover
  notebookCover: {
    width: "100%",
    aspectRatio: 0.78,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    flexDirection: "row",
  },
  spine: { width: 10, height: "100%" },
  coverContent: { flex: 1, position: "relative" },
  slideCoverWrap: { flex: 1, padding: 10, justifyContent: "center", alignItems: "center", gap: 10 },
  slideSheet: {
    width: "100%",
    aspectRatio: 1.33,
    backgroundColor: "#FFFFFF",
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.08)",
  },
  kindPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  emptyCover: { flex: 1, alignItems: "center", justifyContent: "center" },
  favBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  coverFooterBar: { position: "absolute", left: 16, bottom: 10 },
  pageTag: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: radius.pill },
  coverTrack: { position: "absolute", left: 10, right: 0, bottom: 0, height: 3.5 },
  coverFill: { height: "100%" },

  addCoverTile: {
    width: "100%",
    aspectRatio: 0.78,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: space.md,
  },
  addPlusCircle: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },

  tileMetaRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  subMetaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  subjectDot: { width: 7, height: 7, borderRadius: 4 },
  dotBtn: { padding: 2, marginTop: 1 },

  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  listThumb: {
    width: 42,
    height: 54,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    flexDirection: "row",
  },
  listSpine: { width: 5, height: "100%" },

  statusCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.sm },
  emptyBox: { borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", padding: space.xl, alignItems: "center", gap: space.sm },

  dropOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", zIndex: 40, padding: space.xl },
  dropBox: { borderRadius: radius.xl, borderWidth: 2, borderStyle: "dashed", padding: space.xxl, alignItems: "center", gap: space.sm, maxWidth: 420 },

  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.lg },
  sheetCard: { width: "100%", maxWidth: 400, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.sm },
  menuRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, paddingVertical: 12, borderRadius: radius.md },
  input: { borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontFamily: font.regular, fontSize: 15 },
  colorRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  colorDot: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
