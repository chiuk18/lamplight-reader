import { BlurView } from "expo-blur";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheet, type BottomSheetHandle, type SheetSnap } from "../../components/BottomSheet";
import { ChatContent, ChatSheet } from "../../components/ChatSheet";
import { ExplanationBody, importanceTone, PANEL_TEXT } from "../../components/ExplanationPanel";
import { PageCanvas } from "../../components/PageCanvas";
import { AppearanceModal, OutlinePanel, type OutlineTab } from "../../components/ReaderPanels";
import { PassagePanel, ReadingPage, type PassageMode, type PassageResult } from "../../components/ReadingView";
import { Button, Chip, cursorPointer, Icon, IconButton, Segmented, Skeleton, T, ToastBanner } from "../../components/ui";
import { addNote, getBookmarks, getNotes, removeNote, toggleBookmark, touchLastRead, type UserNote } from "../../lib/annotations";
import type { DocSummary, PageData } from "../../lib/backend";
import { select, tap } from "../../lib/haptics";
import { getProgress, setProgress } from "../../lib/progress";
import { useApp } from "../../lib/store";
import { paragraphsOf } from "../../../supabase/functions/_shared/paragraphs.ts";
import { findPhrase } from "../../../supabase/functions/_shared/highlights.ts";
import type { DocMap, Highlight, Lang, PageExplanation, Term } from "../../../supabase/functions/_shared/types.ts";
import { elevation, radius, space, useColors } from "../../theme";

type Entry = { data: PageExplanation | null; loading: boolean; error: boolean };
type View_ = "original" | "reading";
type SideTab = "tutor" | "chat";
const GAP = 18;
const PEEK = 144;
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 35 };

export default function Reader() {
  const { id, page: atPage, quote } = useLocalSearchParams<{ id: string; page?: string; quote?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { backend, lang: defaultLang, prefs, updatePrefs } = useApp();

  const [doc, setDoc] = useState<DocSummary | null>(null);
  const [docMap, setDocMap] = useState<DocMap | null>(null);
  const [pages, setPages] = useState<PageData[]>([]);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [view, setView] = useState<View_>("original");
  const [cache, setCache] = useState<Record<string, Entry>>({});
  const [active, setActive] = useState<number | null>(null);
  const [chat, setChat] = useState<{ open: boolean; quote?: string }>({ open: false });
  const [sideTab, setSideTab] = useState<SideTab>("tutor");
  const [sel, setSel] = useState<{ page: number; i: number } | null>(null);
  const [passages, setPassages] = useState<Record<string, PassageResult | undefined>>({});
  const [snap, setSnap] = useState<SheetSnap>("peek");
  const [immersed, setImmersed] = useState(false);

  // Zoom (cross-platform: iOS, Android, iPad, Mac/Web)
  const [zoom, setZoom] = useState(1);
  // Outline/Search/Notes & Appearance
  const [outlineModal, setOutlineModal] = useState<{ open: boolean; tab: OutlineTab }>({ open: false, tab: "toc" });
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const sheet = useRef<BottomSheetHandle>(null);
  const origList = useRef<FlatList<PageData>>(null);
  const readList = useRef<FlatList<PageData>>(null);
  const inflight = useRef(new Set<string>());
  const restored = useRef(false);
  const [reveal, setReveal] = useState(false);

  const wide = width >= 860;
  const ultraWide = width >= 1160;
  const showLeftRail = ultraWide && prefs.showOutline;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const headerH = insets.top + 52;
  const centerAvailW = useMemo(() => {
    if (!wide) return width;
    const leftW = showLeftRail ? 276 : 0;
    const rightW = Math.min(430, Math.max(330, Math.round(width * 0.34)));
    return Math.max(340, width - leftW - rightW);
  }, [wide, width, showLeftRail]);

  const basePageWidth = wide ? Math.min(centerAvailW - space.xl * 2, 760) : width - space.md * 2;
  const pageWidth = Math.round(basePageWidth * zoom);

  const paras = useMemo(() => pages.map((p) => paragraphsOf(p.items)), [pages]);

  useEffect(() => {
    if (!backend || !id) return;
    setBookmarks(getBookmarks(id));
    setNotes(getNotes(id));
    touchLastRead(id);
    backend
      .getDocument(id)
      .then((r) => {
        setDoc(r.doc);
        setDocMap(r.docMap ?? null);
        setPages(r.pages);
        const target = Number(atPage);
        if (target >= 1 && target <= r.pages.length) {
          setPage(target);
          if (quote) {
            const ps = paragraphsOf(r.pages[target - 1].items);
            const i = ps.findIndex((p) => !!findPhrase(p.text, quote));
            if (i >= 0) {
              setView("reading");
              setSel({ page: target, i });
              setReveal(true);
            }
          }
        } else {
          setPage(Math.min(getProgress(id), r.pages.length || 1));
        }
      })
      .catch(() => setFailed(true));
  }, [backend, id, atPage, quote]);

  const key = (p: number, l: Lang) => `${p}:${l}`;
  const load = useCallback(
    async (p: number, l: Lang, make: boolean) => {
      if (!backend || !id) return;
      const k = key(p, l);
      if (inflight.current.has(k)) return;
      inflight.current.add(k);
      setCache((m) => (m[k]?.data ? m : { ...m, [k]: { data: null, loading: true, error: false } }));
      try {
        const data = make ? await backend.getExplanation(id, p, l) : await backend.peekExplanation(id, p, l);
        setCache((m) => ({ ...m, [k]: { data, loading: false, error: false } }));
      } catch {
        setCache((m) => ({ ...m, [k]: { data: null, loading: false, error: true } }));
      } finally {
        inflight.current.delete(k);
      }
    },
    [backend, id],
  );

  useEffect(() => {
    if (!pages.length || !id) return;
    if (!cache[key(page, lang)]?.data) load(page, lang, true);
    for (const n of [page + 1, page - 1, page + 2]) if (n >= 1 && n <= pages.length && !cache[key(n, lang)]) load(n, lang, false);
    setActive(null);
    setProgress(id, page);
    touchLastRead(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, lang, pages.length]);

  // Prevent PassagePanel from overlapping BottomSheet on mobile
  useEffect(() => {
    if (wide) return;
    if (sel) sheet.current?.snap("closed");
    else if (!immersed) sheet.current?.snap("peek");
  }, [sel, wide, immersed]);

  const scrollToPageIndex = useCallback(
    (p: number, animated: boolean) => {
      const idx = Math.max(0, Math.min(pages.length - 1, p - 1));
      const target = view === "original" ? origList.current : readList.current;
      target?.scrollToIndex({ index: idx, animated, viewOffset: headerH + space.md });
    },
    [pages.length, view, headerH],
  );

  // Restore last-read page on initial mount
  useEffect(() => {
    if (restored.current || !pages.length || page <= 1) return;
    restored.current = true;
    const t = setTimeout(() => scrollToPageIndex(page, false), 90);
    return () => clearTimeout(t);
  }, [pages.length, page, scrollToPageIndex]);

  const goTo = useCallback(
    (p: number) => {
      if (p < 1 || p > pages.length) return;
      select();
      setPage(p);
      scrollToPageIndex(p, true);
      setOutlineModal((m) => (m.open ? { ...m, open: false } : m));
      if (!wide && !sel) sheet.current?.snap("peek");
    },
    [pages.length, scrollToPageIndex, wide, sel],
  );

  const handleToggleBookmark = useCallback(
    (targetPage = page) => {
      if (!id) return;
      tap();
      const next = toggleBookmark(id, targetPage);
      setBookmarks(next);
      const added = next.includes(targetPage);
      flash(added ? `${targetPage}쪽 북마크 저장` : `${targetPage}쪽 북마크 해제`);
    },
    [id, page, flash],
  );

  // Mac / iPad external keyboard shortcuts (Web)
  useEffect(() => {
    if (Platform.OS !== "web" || !pages.length) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const editing = tag === "INPUT" || tag === "TEXTAREA";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (ultraWide) updatePrefs({ showOutline: true });
        else setOutlineModal({ open: true, tab: "search" });
        return;
      }
      if (editing) return;
      if (e.key === "ArrowRight" || e.key === "j") {
        e.preventDefault();
        goTo(Math.min(pages.length, page + 1));
      } else if (e.key === "ArrowLeft" || e.key === "k") {
        e.preventDefault();
        goTo(Math.max(1, page - 1));
      } else if (e.key === "1") {
        setView("original");
      } else if (e.key === "2") {
        setView("reading");
      } else if (e.key.toLowerCase() === "m") {
        if (ultraWide) updatePrefs({ showOutline: !prefs.showOutline });
        else setOutlineModal((m) => ({ open: !m.open, tab: "toc" }));
      } else if (e.key.toLowerCase() === "b") {
        handleToggleBookmark(page);
      } else if (e.key === "=" || e.key === "+") {
        if (view === "original") setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)));
        else updatePrefs({ fontSize: Math.min(24, prefs.fontSize + 1) });
      } else if (e.key === "-") {
        if (view === "original") setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)));
        else updatePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) });
      } else if (e.key === "Escape") {
        setActive(null);
        setSel(null);
        setAppearanceOpen(false);
        setOutlineModal((m) => ({ ...m, open: false }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages.length, page, goTo, ultraWide, prefs.showOutline, prefs.fontSize, updatePrefs, view, handleToggleBookmark]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: PageData; isViewable: boolean }[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.item) setPage(first.item.pageNo);
  }).current;

  // Language-scoped passage cache key fixes stale language bug!
  const passageKey = (p: number, i: number, m: PassageMode, l: Lang) => `${p}:${i}:${m}:${l}`;

  async function runPassage(p: number, i: number, mode: PassageMode) {
    if (!backend?.passage || !id) return;
    tap();
    const k = passageKey(p, i, mode, lang);
    if (passages[k]?.text) return;
    setPassages((m) => ({ ...m, [k]: { mode, loading: true } }));
    try {
      const text = await backend.passage(id, p, lang, paras[p - 1][i].text, mode);
      setPassages((m) => ({ ...m, [k]: { mode, text } }));
    } catch {
      setPassages((m) => ({ ...m, [k]: { mode, error: true } }));
    }
  }

  async function saveCard(front: string, back: string, pNo: number, qText: string) {
    if (!backend || !id) return;
    tap();
    try {
      await backend.addCard(id, { front, back, page: pNo, quote: qText });
      flash(lang === "ko" ? "플래시카드에 저장했어요" : "Saved to flashcards");
    } catch {
      flash(lang === "ko" ? "카드를 저장하지 못했어요" : "Could not save card");
    }
  }

  function handleSaveHighlightCard(h: Highlight) {
    saveCard(lang === "ko" ? `“${h.phrase}”의 의미는?` : `Why does “${h.phrase}” matter?`, h.note, page, h.phrase);
  }

  function handleSaveTermCard(t: Term) {
    saveCard(t.term, t.meaning, page, t.term);
  }

  function openAsk(quoteText?: string) {
    tap();
    if (wide) {
      setChat({ open: true, quote: quoteText });
      setSideTab("chat");
    } else {
      setChat({ open: true, quote: quoteText });
    }
  }

  function toggleImmersion() {
    if (wide) return;
    const next = !immersed;
    setImmersed(next);
    sheet.current?.snap(next ? "closed" : "peek");
  }

  if (failed)
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: c.bg }]}>
        <T>문서를 열지 못했어요.</T>
        <Button title="서재로 돌아가기" kind="secondary" onPress={() => router.back()} />
      </SafeAreaView>
    );
  if (!doc || !pages.length)
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.muted} />
        <T v="small" color={c.muted}>
          문서를 여는 중
        </T>
      </View>
    );

  const entry = cache[key(page, lang)] ?? { data: null, loading: true, error: false };
  const hlFor = (p: number) => cache[key(p, lang)]?.data?.highlights ?? [];
  const l = PANEL_TEXT[lang];
  const tone = entry.data ? importanceTone(entry.data.importance) : null;
  const toneChip = tone && (
    <Chip
      text={l.imp[entry.data!.importance]}
      color={tone === "high" ? c.brandInk : c.ink2}
      bg={tone === "high" ? c.brandSoft : c.surface2}
      icon={tone === "high" ? "star" : undefined}
    />
  );
  const isBookmarked = bookmarks.includes(page);

  const sheetHeader = (
    <View style={styles.sheetHead}>
      <View style={styles.sheetRow}>
        <T v="caption" color={c.muted}>
          {lang === "ko" ? `${page}쪽 · ${l.tutor}` : `Page ${page} · ${l.tutor}`}
        </T>
        {toneChip}
        <View style={{ flex: 1 }} />
        <Segmented<Lang>
          value={lang}
          onChange={(v) => {
            select();
            setLang(v);
          }}
          options={[
            { key: "ko", label: "한국어" },
            { key: "en", label: "EN" },
          ]}
        />
      </View>
      {entry.data ? (
        <T v="h2" style={{ fontSize: 16.5, lineHeight: 24 }} numberOfLines={!wide && snap === "peek" ? 2 : undefined} selectable>
          {entry.data.gist}
        </T>
      ) : entry.error ? (
        <T v="small" color={c.ink2}>
          {l.fail}
        </T>
      ) : (
        <View style={{ gap: 6 }}>
          <T v="small" color={c.muted}>
            {l.wait}…
          </T>
          <Skeleton lines={1} widths={["80%"]} />
        </View>
      )}
    </View>
  );

  const body = (
    <ExplanationBody
      lang={lang}
      data={entry.data}
      error={entry.error}
      onRetry={() => load(page, lang, true)}
      active={active}
      onPressHighlight={(i) => {
        tap();
        setActive(active === i ? null : i);
        if (view === "reading") setView("original");
        if (!wide) sheet.current?.snap("peek");
      }}
      onAsk={() => openAsk()}
      onJump={goTo}
      onSaveHighlightCard={handleSaveHighlightCard}
      onSaveTermCard={handleSaveTermCard}
      pageCount={pages.length}
    />
  );

  const reviewCard = (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        router.push({ pathname: "/review/[id]", params: { id: doc.id } });
      }}
      style={({ pressed }) => [
        styles.reviewCard,
        cursorPointer,
        { backgroundColor: c.surface, borderColor: c.line, transform: [{ scale: pressed ? 0.988 : 1 }] },
      ]}
    >
      <View style={[styles.reviewIcon, { backgroundColor: c.brandSoft }]}>
        <Icon name="create-outline" size={20} color={c.brandInk} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="h2">{lang === "ko" ? "다 읽었으면 백지복습" : "Done? Try recall review"}</T>
        <T v="small" color={c.muted}>
          {lang === "ko" ? "보지 않고 떠올려 보면 훨씬 오래 남아요" : "Recalling without looking makes it stick"}
        </T>
      </View>
      <Icon name="chevron-forward" size={18} color={c.muted} />
    </Pressable>
  );

  // Virtualized Original PDF View (no nested ScrollView at 100% zoom so iOS Safari vertical scroll is native 60fps!)
  const original = (
    <FlatList
      key="original-list"
      ref={origList}
      style={{ flex: 1 }}
      data={pages}
      keyExtractor={(p) => String(p.pageNo)}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={VIEWABILITY_CONFIG}
      windowSize={5}
      maxToRenderPerBatch={3}
      initialNumToRender={3}
      nestedScrollEnabled
      keyboardDismissMode="on-drag"
      removeClippedSubviews={Platform.OS === "android"}
      onScrollToIndexFailed={(info) => {
        setTimeout(() => {
          origList.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
        }, 120);
      }}
      contentContainerStyle={{
        paddingTop: (immersed && !wide ? insets.top + space.md : headerH + space.md),
        paddingBottom: wide ? 86 : PEEK + insets.bottom + 90,
        alignItems: "center",
        gap: GAP,
      }}
      ListFooterComponent={<View style={{ width: Math.min(pageWidth, centerAvailW - space.xl) }}>{reviewCard}</View>}
      renderItem={({ item }) => {
        const canvas = (
          <PageCanvas
            page={item}
            width={pageWidth}
            lang={lang}
            tint={prefs.pdfTint}
            bookmarked={bookmarks.includes(item.pageNo)}
            searchQuery={searchQuery}
            highlights={hlFor(item.pageNo)}
            active={item.pageNo === page ? active : null}
            onPressHighlight={(i) => {
              tap();
              if (item.pageNo !== page) setPage(item.pageNo);
              setActive(i);
            }}
            onSaveCard={handleSaveHighlightCard}
          />
        );
        if (zoom <= 1) return canvas;
        return (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator
            contentContainerStyle={{ paddingHorizontal: space.md, alignItems: "center" }}
          >
            {canvas}
          </ScrollView>
        );
      }}
    />
  );

  // Reading View (reflowed paragraphs with typography prefs)
  const reading = (
    <FlatList
      key="reading-list"
      ref={readList}
      style={{ flex: 1 }}
      data={pages}
      keyExtractor={(p) => String(p.pageNo)}
      onViewableItemsChanged={onViewable}
      viewabilityConfig={VIEWABILITY_CONFIG}
      windowSize={5}
      nestedScrollEnabled
      keyboardDismissMode="on-drag"
      onScrollToIndexFailed={(info) => {
        setTimeout(() => {
          readList.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
        }, 120);
      }}
      contentContainerStyle={{
        paddingTop: (immersed && !wide ? insets.top + space.md : headerH),
        paddingBottom: wide ? 86 : PEEK + insets.bottom + 90,
        maxWidth: 700,
        alignSelf: "center",
        width: "100%",
      }}
      ListFooterComponent={<View style={{ paddingHorizontal: space.xl }}>{reviewCard}</View>}
      renderItem={({ item }) => {
        const pageResults: Record<string, PassageResult | undefined> = {};
        for (const [k, v] of Object.entries(passages)) {
          const prefix = `${item.pageNo}:`;
          const suffix = `:${lang}`;
          if (k.startsWith(prefix) && k.endsWith(suffix)) {
            pageResults[k.slice(prefix.length, -suffix.length)] = v;
          }
        }
        return (
          <ReadingPage
            pageNo={item.pageNo}
            paras={paras[item.pageNo - 1]}
            highlights={hlFor(item.pageNo)}
            lang={lang}
            prefs={prefs}
            searchQuery={searchQuery}
            bookmarked={bookmarks.includes(item.pageNo)}
            selected={sel?.page === item.pageNo ? sel.i : null}
            results={pageResults}
            onSelect={(i) => {
              select();
              setSel(i === null ? null : { page: item.pageNo, i });
            }}
            onAction={(i, m) => runPassage(item.pageNo, i, m)}
            onAsk={(i) => openAsk(paras[item.pageNo - 1][i].text)}
            onSaveCard={(i, txt) => {
              const ex = passages[passageKey(item.pageNo, i, "explain", lang)]?.text ?? passages[passageKey(item.pageNo, i, "translate", lang)]?.text;
              saveCard(txt.slice(0, 180) + (txt.length > 180 ? "…" : ""), ex || `${item.pageNo}쪽 핵심 문단`, item.pageNo, txt.slice(0, 200));
            }}
            onAddNote={(_i, txt) => {
              if (!id) return;
              const next = addNote(id, { page: item.pageNo, quote: txt.slice(0, 240), note: lang === "ko" ? "중요 문단 저장" : "Saved paragraph", color: "amber" });
              setNotes(next);
              flash(lang === "ko" ? "노트에 저장했어요" : "Saved to notes");
            }}
            floating={!wide}
            onReveal={
              reveal && sel?.page === item.pageNo
                ? (y) => {
                    setReveal(false);
                    setTimeout(() => readList.current?.scrollToIndex({ index: item.pageNo - 1, viewOffset: headerH + space.xl - y, animated: true }), 80);
                  }
                : undefined
            }
          />
        );
      }}
    />
  );

  // Floating Zoom & Quick Page Navigation Bar (hidden on mobile whenever tutor sheet is expanded!)
  const navPill = (wide || snap === "peek" || snap === "closed") && (
    <View
      style={[
        styles.navPill,
        elevation(c, 2),
        {
          backgroundColor: c.surface,
          borderColor: c.lineStrong,
          bottom: wide ? 18 : snap === "closed" ? Math.max(insets.bottom, 16) : PEEK + insets.bottom + 10,
        },
      ]}
    >
      <IconButton name="chevron-back" label="이전 쪽" size={17} onPress={() => goTo(page - 1)} />
      <Pressable
        onPress={() => {
          tap();
          if (ultraWide) updatePrefs({ showOutline: true });
          else setOutlineModal({ open: true, tab: "toc" });
        }}
        style={[styles.pageJumpBtn, cursorPointer]}
      >
        <T v="caption" style={{ fontSize: 13 }}>
          {page} / {pages.length}
        </T>
      </Pressable>
      <IconButton name="chevron-forward" label="다음 쪽" size={17} onPress={() => goTo(page + 1)} />

      {view === "original" && (
        <>
          <View style={[styles.vSep, { backgroundColor: c.line }]} />
          <IconButton name="remove-outline" label="축소" size={17} onPress={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))} />
          <Pressable onPress={() => setZoom(1)} style={cursorPointer}>
            <T v="caption" color={c.muted} style={{ minWidth: 38, textAlign: "center" }}>
              {Math.round(zoom * 100)}%
            </T>
          </Pressable>
          <IconButton name="add-outline" label="확대" size={17} onPress={() => setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))} />
        </>
      )}

      {!wide && !sel && (
        <>
          <View style={[styles.vSep, { backgroundColor: c.line }]} />
          {snap === "closed" ? (
            <Pressable
              onPress={() => {
                setImmersed(false);
                sheet.current?.snap("peek");
              }}
              style={[styles.openTutorBtn, cursorPointer, { backgroundColor: c.brandSoft }]}
            >
              <Icon name="sparkles" size={13} color={c.brandInk} />
              <T v="caption" color={c.brandInk}>
                해설
              </T>
            </Pressable>
          ) : (
            <IconButton name={immersed ? "contract-outline" : "expand-outline"} label="전체 화면 전환" size={16} onPress={toggleImmersion} />
          )}
        </>
      )}
    </View>
  );

  // Header
  const header = (!immersed || wide) && (
    <View style={[styles.header, { paddingTop: insets.top, height: headerH, borderBottomColor: c.line }]}>
      {Platform.OS === "ios" ? <BlurView intensity={60} tint={c.isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: c.glass }]} />}
      <IconButton name="chevron-back" label="서재" onPress={() => router.back()} />
      <IconButton
        name="list-outline"
        label="목차 및 검색"
        active={showLeftRail || outlineModal.open}
        onPress={() => {
          tap();
          if (ultraWide) updatePrefs({ showOutline: !prefs.showOutline });
          else setOutlineModal({ open: true, tab: "toc" });
        }}
      />
      <View style={{ flex: 1, alignItems: wide ? "flex-start" : "center", paddingHorizontal: 4 }}>
        <T v="h2" numberOfLines={1} style={{ fontSize: 15 }}>
          {doc.title}
        </T>
        <T v="caption" color={c.muted}>
          {page} / {pages.length}
          {searchQuery.trim().length >= 2 ? ` · "${searchQuery.trim()}"` : ""}
        </T>
      </View>

      {wide && (
        <IconButton
          name="search-outline"
          label="문서 내 검색"
          active={searchQuery.length >= 2}
          onPress={() => {
            tap();
            if (ultraWide) updatePrefs({ showOutline: true });
            else setOutlineModal({ open: true, tab: "search" });
          }}
        />
      )}
      <IconButton name={isBookmarked ? "bookmark" : "bookmark-outline"} label="북마크" active={isBookmarked} onPress={() => handleToggleBookmark(page)} />
      <IconButton name="text-outline" label="화면 설정" onPress={() => setAppearanceOpen(true)} />
      <Segmented<View_>
        value={view}
        compact={!wide}
        onChange={(v) => {
          select();
          setView(v);
          setActive(null);
          setSel(null);
        }}
        options={[
          { key: "original", label: lang === "ko" ? "원문" : "Original", icon: "document-outline" },
          { key: "reading", label: lang === "ko" ? "읽기" : "Reading", icon: "reader-outline" },
        ]}
      />
    </View>
  );

  const outlinePanelNode = (
    <OutlinePanel
      lang={lang}
      docMap={docMap}
      pages={pages}
      currentPage={page}
      bookmarks={bookmarks}
      notes={notes}
      searchQuery={searchQuery}
      initialTab={outlineModal.tab}
      onSearchChange={setSearchQuery}
      onJumpPage={goTo}
      onToggleBookmark={handleToggleBookmark}
      onAddNote={(n) => {
        if (!id) return;
        setNotes(addNote(id, n));
        flash(lang === "ko" ? "메모를 저장했어요" : "Note saved");
      }}
      onRemoveNote={(nid) => {
        if (!id) return;
        setNotes(removeNote(id, nid));
      }}
      onClose={ultraWide ? undefined : () => setOutlineModal((m) => ({ ...m, open: false }))}
    />
  );

  const appearanceModalNode = <AppearanceModal visible={appearanceOpen} onClose={() => setAppearanceOpen(false)} prefs={prefs} onUpdate={updatePrefs} lang={lang} />;

  const outlineDrawerModal = !ultraWide && (
    <Modal visible={outlineModal.open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOutlineModal((m) => ({ ...m, open: false }))}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>{outlinePanelNode}</SafeAreaView>
    </Modal>
  );

  // ---------- iPad / Mac Split-Pane Workspace ----------
  if (wide) {
    const rightW = Math.min(430, Math.max(330, Math.round(width * 0.34)));
    return (
      <View style={{ flex: 1, minHeight: 0, backgroundColor: c.bg, flexDirection: "row" }}>
        {showLeftRail && (
          <View style={[styles.leftRail, { minHeight: 0, paddingTop: insets.top, borderRightColor: c.line, backgroundColor: c.surface }]}>
            {outlinePanelNode}
          </View>
        )}

        <View style={{ flex: 1, minHeight: 0 }}>
          {view === "original" ? original : reading}
          {header}
          {navPill}
        </View>

        <View style={[styles.side, { width: rightW, minHeight: 0, borderLeftColor: c.line, backgroundColor: c.surface, paddingTop: insets.top }]}>
          <View style={[styles.sideTop, { borderBottomColor: c.line }]}>
            <Segmented<SideTab>
              value={sideTab}
              onChange={(t) => {
                select();
                setSideTab(t);
              }}
              options={[
                { key: "tutor", label: lang === "ko" ? "튜터 해설" : "Tutor", icon: "sparkles-outline" },
                { key: "chat", label: lang === "ko" ? "AI 질문" : "Ask AI", icon: "chatbubbles-outline" },
              ]}
            />
            <Pressable
              onPress={() => {
                tap();
                router.push({ pathname: "/review/[id]", params: { id: doc.id } });
              }}
              style={({ pressed }) => [styles.recallShortcut, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.75 : 1 }]}
            >
              <Icon name="create-outline" size={14} color={c.brandInk} />
              <T v="caption" color={c.brandInk}>
                {lang === "ko" ? "백지복습" : "Recall"}
              </T>
            </Pressable>
          </View>

          {sideTab === "tutor" ? (
            <>
              <View style={{ paddingTop: space.md }}>{sheetHeader}</View>
              <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.xxl }}>{body}</ScrollView>
            </>
          ) : (
            backend && (
              <ChatContent
                embedded
                backend={backend}
                docId={doc.id}
                page={page}
                pageCount={pages.length}
                lang={lang}
                quote={chat.quote}
                onClearQuote={() => setChat((s) => ({ ...s, quote: undefined }))}
                onJumpPage={goTo}
                onSaveCard={(q, a, pNo) => saveCard(q.slice(0, 200), a.slice(0, 450), pNo, q.slice(0, 200))}
              />
            )
          )}
        </View>

        {outlineDrawerModal}
        {appearanceModalNode}
        <ToastBanner message={toast} />
      </View>
    );
  }

  // ---------- Phone Layout ----------
  const selResults = sel
    ? (["explain", "translate"] as PassageMode[]).map((m) => passages[passageKey(sel.page, sel.i, m, lang)]).filter((r): r is PassageResult => !!r)
    : [];

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: c.bg }}>
      {view === "original" ? original : reading}
      {header}
      {!sel && navPill}
      {view === "reading" && sel && (
        <View style={[styles.floating, { bottom: Math.max(insets.bottom, space.md) }]}>
          <PassagePanel
            lang={lang}
            maxHeight={height * 0.48}
            results={selResults}
            onAction={(m) => runPassage(sel.page, sel.i, m)}
            onAsk={() => openAsk(paras[sel.page - 1][sel.i].text)}
            onSaveCard={() => {
              const txt = paras[sel.page - 1][sel.i].text;
              const ex = selResults.find((r) => r.text)?.text;
              saveCard(txt.slice(0, 180) + (txt.length > 180 ? "…" : ""), ex || `${sel.page}쪽 핵심 문단`, sel.page, txt.slice(0, 200));
            }}
            onClose={() => setSel(null)}
          />
        </View>
      )}
      <BottomSheet ref={sheet} peek={PEEK} header={sheetHeader} onSnap={setSnap}>
        <ScrollView
          style={{ flex: 1 }}
          nestedScrollEnabled
          contentContainerStyle={{
            paddingHorizontal: space.xl,
            paddingBottom: (snap === "half" ? Math.round(height * 0.42) : 0) + insets.bottom + space.xxl + 32,
          }}
        >
          {body}
        </ScrollView>
      </BottomSheet>
      {backend && (
        <ChatSheet
          visible={chat.open}
          onClose={() => setChat({ open: false })}
          backend={backend}
          docId={doc.id}
          page={page}
          pageCount={pages.length}
          lang={lang}
          quote={chat.quote}
          onClearQuote={() => setChat((s) => ({ ...s, quote: undefined }))}
          onJumpPage={(p) => {
            setChat({ open: false });
            goTo(p);
          }}
          onSaveCard={(q, a, pNo) => saveCard(q.slice(0, 200), a.slice(0, 450), pNo, q.slice(0, 200))}
        />
      )}
      {outlineDrawerModal}
      {appearanceModalNode}
      <ToastBanner message={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  header: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, overflow: "hidden", zIndex: 10 },
  leftRail: { width: 276, borderRightWidth: StyleSheet.hairlineWidth },
  side: { borderLeftWidth: StyleSheet.hairlineWidth },
  sideTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.sm },
  recallShortcut: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, height: 34, borderRadius: radius.pill },
  reviewCard: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, marginTop: space.lg, marginBottom: space.lg },
  reviewIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  floating: { position: "absolute", left: space.md, right: space.md, zIndex: 12 },
  sheetHead: { paddingHorizontal: space.xl, paddingBottom: space.md, gap: space.sm },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  navPill: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 6, paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, zIndex: 8 },
  pageJumpBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  vSep: { width: 1, height: 18, marginHorizontal: 4 },
  openTutorBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 30, borderRadius: radius.pill, marginRight: 2 },
});
