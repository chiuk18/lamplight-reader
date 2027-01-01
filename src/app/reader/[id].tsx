import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { HIGHLIGHTER_COLORS, PEN_COLORS, type DrawTool, type SnipResult } from "../../components/AnnotationOverlay";
import { BilingualPage, type BilingualDisplay } from "../../components/BilingualView";
import { BottomSheet, type BottomSheetHandle, type SheetSnap } from "../../components/BottomSheet";
import { ChatContent, ChatSheet } from "../../components/ChatSheet";
import { ExplanationBody, importanceTone, PANEL_TEXT } from "../../components/ExplanationPanel";
import { PageCanvas } from "../../components/PageCanvas";
import { PageScrubber } from "../../components/PageScrubber";
import { MAX_ZOOM, MIN_ZOOM, PinchZoomContainer } from "../../components/PinchZoomContainer";
import { AppearanceModal, OutlinePanel, type OutlineTab } from "../../components/ReaderPanels";
import { TranscriptModal } from "../../components/TranscriptModal";
import { Button, Chip, cursorPointer, Icon, IconButton, Segmented, Skeleton, T, ToastBanner } from "../../components/ui";
import {
  addNote,
  addPageStroke,
  clearPageStrokes,
  getAllStrokes,
  getBookmarks,
  getNotes,
  removeNote,
  removePageStroke,
  toggleBookmark,
  touchLastRead,
  undoPageStroke,
  type InkStroke,
  type UserNote,
} from "../../lib/annotations";
import type { DocSummary, PageData } from "../../lib/backend";
import { cropPageRegion } from "../../lib/cropImage";
import { exportStudyHandoutPdf } from "../../lib/exportPdf";
import { select, tap } from "../../lib/haptics";
import { subscribeLocalDoc } from "../../lib/demoBackend";
import { formatClock, startLectureRecorder, type RecordedLine, type RecorderSession } from "../../lib/lectureRecorder";
import { getProgress, setProgress } from "../../lib/progress";
import { useApp } from "../../lib/store";
import { prioritizeWebPdfPage } from "../../lib/webPdfEngine";
import {
  clearTranscript,
  getStoredTranscript,
  matchTranscriptToPages,
  restoreDemoTranscript,
  saveTranscript,
  type StoredTranscript,
  type TranscriptCue,
} from "../../lib/transcript";
import { paragraphsOf } from "../../../supabase/functions/_shared/paragraphs.ts";
import { findPhrase } from "../../../supabase/functions/_shared/highlights.ts";
import { detectDocKind } from "../../../supabase/functions/_shared/prompts.ts";
import type { DocKind, DocMap, Highlight, Lang, PageExplanation, PageTranslation, Term } from "../../../supabase/functions/_shared/types.ts";
import { elevation, font, glassSurface, radius, space, useColors } from "../../theme";

type Entry = { data: PageExplanation | null; loading: boolean; error: boolean };
type TransEntry = { data: PageTranslation | null; loading: boolean };
type View_ = "original" | "bilingual";
type SideTab = "tutor" | "translate" | "chat";

const GAP = 18;
const PEEK = 134;
const VIEWABILITY_CONFIG = { viewAreaCoveragePercentThreshold: 25 };

export default function Reader() {
  const { id, page: atPage, quote, mode: initialMode } = useLocalSearchParams<{ id: string; page?: string; quote?: string; mode?: string }>();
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
  const [view, setView] = useState<View_>(initialMode === "bilingual" ? "bilingual" : "original");
  const [bilingualDisplay, setBilingualDisplay] = useState<BilingualDisplay>("both");
  const [showTutorInBilingual, setShowTutorInBilingual] = useState(true);
  const [biPaged, setBiPaged] = useState(true);

  const [cache, setCache] = useState<Record<string, Entry>>({});
  const [transCache, setTransCache] = useState<Record<string, TransEntry>>({});
  const [active, setActive] = useState<number | null>(null);
  const [chat, setChat] = useState<{ open: boolean; quote?: string; quoteImage?: string }>({ open: false });
  const [sideTab, setSideTab] = useState<SideTab>("tutor");
  const [showSide, setShowSide] = useState(true);
  const [sideShowOrig, setSideShowOrig] = useState(false);
  const [sel, setSel] = useState<{ page: number; i: number } | null>(null);
  const [snap, setSnap] = useState<SheetSnap>("closed");

  const [zoom, setZoom] = useState(1);
  const [outlineModal, setOutlineModal] = useState<{ open: boolean; tab: OutlineTab }>({ open: false, tab: "toc" });
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Direct Apple Pencil Pen/Highlighter/Eraser + Palm Rejection + Snip-to-Ask + Filmstrip + Live Lecture Recorder
  const [drawBarOpen, setDrawBarOpen] = useState(false);
  const [drawTool, setDrawTool] = useState<DrawTool>("off");
  const [drawColor, setDrawColor] = useState<string>(HIGHLIGHTER_COLORS[0].color);
  const [pencilOnly, setPencilOnly] = useState(false);
  const [strokesByPage, setStrokesByPage] = useState<Record<number, InkStroke[]>>({});
  const [filmstripOpen, setFilmstripOpen] = useState(false);
  const [singleSlide, setSingleSlide] = useState(false);
  const [storedTranscript, setStoredTranscript] = useState<StoredTranscript | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  // Live Classroom Recording state (persists seamlessly as user flips slides!)
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recLines, setRecLines] = useState<RecordedLine[]>([]);
  const [recInterim, setRecInterim] = useState("");
  const [recAudioUrl, setRecAudioUrl] = useState<string | undefined>(undefined);
  const [recSpeechLang, setRecSpeechLang] = useState<"en-US" | "ko-KR">("en-US");
  const recSessionRef = useRef<RecorderSession | null>(null);

  const sheet = useRef<BottomSheetHandle>(null);
  const origList = useRef<FlatList<PageData>>(null);
  const biScroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const biPageY = useRef<Record<number, number>>({});
  const inflight = useRef(new Set<string>());
  const transInflight = useRef(new Set<string>());
  const restored = useRef(false);
  const [reveal, setReveal] = useState(false);

  const wide = width >= 880;
  const ultraWide = width >= 1180;
  const showLeftRail = ultraWide && prefs.showOutline;
  // Serene Apple 2-Pane rule: in Full Bilingual mode hide the right panel automatically (unless AI Chat is open) so content is NEVER duplicated!
  const showRightPane = wide && showSide && (view === "original" || sideTab === "chat");

  const docKind: DocKind = useMemo(() => doc?.docKind ?? detectDocKind(pages), [doc?.docKind, pages]);
  const matchedTranscript = useMemo(
    () => (storedTranscript && pages.length ? matchTranscriptToPages(storedTranscript.rawText, storedTranscript.fileName, pages, storedTranscript.updatedAt) : null),
    [storedTranscript, pages],
  );

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  const headerH = insets.top + 54;
  const rightPaneW = showRightPane ? Math.min(420, Math.max(330, Math.round(width * 0.36))) : 0;
  const centerAvailW = useMemo(() => {
    if (!wide) return width;
    const leftW = showLeftRail ? 276 : 0;
    return Math.max(360, width - leftW - rightPaneW);
  }, [wide, width, showLeftRail, rightPaneW]);

  const basePageWidth = wide ? Math.min(centerAvailW - space.xl * 2, docKind === "slide" ? 960 : 760) : width - space.md * 2;
  const pageWidth = Math.round(basePageWidth * zoom);

  const paras = useMemo(() => pages.map((p) => paragraphsOf(p.items)), [pages]);

  useEffect(() => {
    if (!backend || !id) return;
    setBookmarks(getBookmarks(id));
    setNotes(getNotes(id));
    setStrokesByPage(getAllStrokes(id));
    setStoredTranscript(getStoredTranscript(id));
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
              setView("bilingual");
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

  // Stream background-rendered slide images into the open Reader live (zero wait for 50+ page decks!)
  useEffect(() => {
    if (!backend || backend.kind !== "demo" || !id) return;
    return subscribeLocalDoc(id, () => {
      backend
        .getDocument(id)
        .then((r) => {
          setPages(r.pages.map((p) => ({ ...p })));
          if (r.docMap) setDocMap(r.docMap);
        })
        .catch(() => {});
    });
  }, [backend, id]);

  // Prioritize rendering the slide the user jumped to (and its immediate neighbor)
  useEffect(() => {
    if (!id || Platform.OS !== "web") return;
    prioritizeWebPdfPage(id, page + 1);
    prioritizeWebPdfPage(id, page);
  }, [id, page]);

  const key = (p: number, l: Lang) => `${p}:${l}`;

  // Load page tutor explanation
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

  // Load full paragraph-by-paragraph translation for Bilingual view
  const loadTranslation = useCallback(
    async (p: number, l: Lang) => {
      if (!backend?.getPageTranslation || !id) return;
      const pList = paras[p - 1];
      if (!pList || !pList.length) return;
      const k = key(p, l);
      if (transInflight.current.has(k)) return;
      transInflight.current.add(k);
      setTransCache((m) => (m[k]?.data ? m : { ...m, [k]: { data: null, loading: true } }));
      try {
        const data = await backend.getPageTranslation(
          id,
          p,
          l,
          pList.map((x) => x.text),
        );
        setTransCache((m) => ({ ...m, [k]: { data, loading: false } }));
      } catch {
        setTransCache((m) => ({ ...m, [k]: { data: null, loading: false } }));
      } finally {
        transInflight.current.delete(k);
      }
    },
    [backend, id, paras],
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

  // Auto-load translations when Bilingual view OR iPad right-panel Translation tab is active
  useEffect(() => {
    if (!pages.length || !id) return;
    const needBi = view === "bilingual";
    const needSideTr = wide && view === "original" && showSide && sideTab === "translate";
    if (!needBi && !needSideTr) return;
    const targets =
      needBi && backend?.kind === "demo" && pages.length <= 6
        ? pages.map((p) => p.pageNo)
        : [page, page + 1, page - 1].filter((n) => n >= 1 && n <= pages.length);
    for (const n of targets) {
      if (!transCache[key(n, lang)]?.data) loadTranslation(n, lang);
      if (needBi && docKind === "slide" && !cache[key(n, lang)]?.data) load(n, lang, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, wide, showSide, sideTab, page, lang, pages.length, docKind]);

  const isBiPaged = docKind === "slide" && biPaged;

  // Exact cumulative offsets for every PDF page so jumping to slide 25 or 50 lands pixel-exact on first try!
  const itemLayouts = useMemo(() => {
    const LABEL_H = 30;
    const out: Array<{ length: number; offset: number; index: number }> = [];
    let offset = 0;
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      const aspect = p.width > 0 && p.height > 0 ? p.height / p.width : 0.75;
      const length = Math.round(pageWidth * aspect) + LABEL_H;
      out.push({ length, offset, index: i });
      offset += length + GAP;
    }
    return out;
  }, [pages, pageWidth]);

  const scrollToPageIndex = useCallback(
    (p: number, animated: boolean) => {
      const idx = Math.max(0, Math.min(pages.length - 1, p - 1));
      if (view === "original") {
        if (!singleSlide) {
          const lay = itemLayouts[idx];
          if (lay) origList.current?.scrollToOffset({ offset: lay.offset, animated });
          else origList.current?.scrollToIndex({ index: idx, animated, viewOffset: headerH + space.md });
        }
      } else if (isBiPaged) {
        biScroll.current?.scrollTo({ y: 0, animated: false });
      } else {
        const y = biPageY.current[p];
        if (typeof y === "number") {
          biScroll.current?.scrollTo({ y: Math.max(0, y - headerH - 8), animated });
        }
      }
    },
    [pages.length, view, singleSlide, itemLayouts, headerH, isBiPaged],
  );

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
    },
    [pages.length, scrollToPageIndex],
  );

  // Natural 1-finger left/right swipe to flip slides (automatically disabled while zoomed or drawing!)
  const swipeRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const swipeHandlers = useMemo(
    () => ({
      onTouchStart: (e: { nativeEvent: { touches?: ReadonlyArray<unknown>; pageX: number; pageY: number } }) => {
        if (drawTool !== "off" || zoom > 1.05 || (e.nativeEvent.touches && e.nativeEvent.touches.length > 1)) {
          swipeRef.current = null;
          return;
        }
        swipeRef.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t: Date.now() };
      },
      onTouchEnd: (e: { nativeEvent: { pageX: number; pageY: number } }) => {
        const st = swipeRef.current;
        swipeRef.current = null;
        if (!st || drawTool !== "off" || zoom > 1.05) return;
        const dx = e.nativeEvent.pageX - st.x;
        const dy = e.nativeEvent.pageY - st.y;
        const dt = Date.now() - st.t;
        if (dt < 650 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.45) {
          if (dx < 0 && page < pages.length) goTo(page + 1);
          else if (dx > 0 && page > 1) goTo(page - 1);
        }
      },
    }),
    [drawTool, zoom, page, pages.length, goTo],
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

  // Mac / iPad external keyboard shortcuts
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
        setView("bilingual");
      } else if (e.key.toLowerCase() === "m") {
        if (ultraWide) updatePrefs({ showOutline: !prefs.showOutline });
        else setOutlineModal((m) => ({ open: !m.open, tab: "toc" }));
      } else if (e.key.toLowerCase() === "b") {
        handleToggleBookmark(page);
      } else if (e.key === "=" || e.key === "+") {
        if (view === "original") setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.2).toFixed(2)));
        else updatePrefs({ fontSize: Math.min(24, prefs.fontSize + 1) });
      } else if (e.key === "-") {
        if (view === "original") setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.2).toFixed(2)));
        else updatePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) });
      } else if (e.key === "0" && view === "original") {
        setZoom(1);
      } else if (e.key === "Escape") {
        setActive(null);
        setAppearanceOpen(false);
        setToolsOpen(false);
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

  function handleSaveCueCard(cue: TranscriptCue) {
    saveCard(
      `[${cue.level === "exam" ? "시험 출제 유력" : "교수님 강조"} · ${cue.pageNo}쪽] ${cue.reason}`,
      cue.quote.slice(0, 420),
      cue.pageNo,
      cue.headline,
    );
  }

  // Keep live lecture recorder synced to whichever slide the user flips to!
  useEffect(() => {
    recSessionRef.current?.setPage(page);
  }, [page]);

  useEffect(() => {
    return () => {
      void recSessionRef.current?.stop();
    };
  }, []);

  async function handleStartRecord() {
    if (recording) return;
    tap();
    setRecLines([]);
    setRecInterim("");
    setRecSeconds(0);
    setRecAudioUrl(undefined);
    setRecording(true);
    const session = await startLectureRecorder({
      initialPage: page,
      speechLang: recSpeechLang,
      onLines: setRecLines,
      onInterim: setRecInterim,
      onTick: setRecSeconds,
      onStatus: flash,
    });
    recSessionRef.current = session;
    flash("수업 녹음을 시작했어요 · 슬라이드와 자동 동기화됩니다");
  }

  function handleMarkExamNow(note?: string) {
    if (!recSessionRef.current) return;
    tap();
    recSessionRef.current.markExamNow(note);
    flash(`SLIDE ${page} 시험 강조 마커를 기록했어요 ⭐`);
  }

  async function handleStopRecord() {
    const sess = recSessionRef.current;
    recSessionRef.current = null;
    setRecording(false);
    if (!sess) return;
    const res = await sess.stop();
    if (res.audioUrl) setRecAudioUrl(res.audioUrl);
    if (res.transcriptText.trim() && doc) {
      const combined = storedTranscript?.rawText ? `${storedTranscript.rawText}\n\n${res.transcriptText}` : res.transcriptText;
      const saved = saveTranscript(doc.id, `실시간 녹음 (${new Date().toLocaleDateString("ko-KR")})`, combined);
      setStoredTranscript(saved);
      flash("녹음 대본을 슬라이드와 자동 매칭했어요");
    } else {
      flash("녹음을 종료했어요");
    }
  }

  function handleExportPdf() {
    if (!doc || !pages.length) return;
    tap();
    const explanations: Record<number, PageExplanation | null | undefined> = {};
    const translations: Record<number, PageTranslation | null | undefined> = {};
    for (const p of pages) {
      explanations[p.pageNo] = cache[key(p.pageNo, lang)]?.data;
      translations[p.pageNo] = transCache[key(p.pageNo, lang)]?.data;
    }
    const ok = exportStudyHandoutPdf({ title: doc.title, pages, explanations, translations });
    if (!ok) flash("PDF 내보내기는 웹·iPad Safari에서 지원해요");
  }

  async function handleSnip(pageNo: number, res: SnipResult) {
    tap();
    setPage(pageNo);
    const targetPage = pages.find((x) => x.pageNo === pageNo);
    const cropped = targetPage ? await cropPageRegion(targetPage.image, res.rect) : undefined;
    const posLabel = res.rect.y < 0.35 ? "상단" : res.rect.y > 0.65 ? "하단" : "중앙";
    const snippet = res.extractedText
      ? `[${docKind === "slide" ? "슬라이드" : "페이지"} ${pageNo} 선택 영역(${posLabel})]\n"${res.extractedText}"`
      : `[${docKind === "slide" ? "슬라이드" : "페이지"} ${pageNo} 그래프·도표 ${posLabel} 영역 캡처] 이 그림·수식 부분을 쉽게 해석해 줘`;
    setDrawTool("off");
    openAsk(snippet, cropped);
    flash(lang === "ko" ? (cropped ? "그래프 이미지를 크롭해 AI 튜터에 첨부했어요" : "선택한 영역을 AI 튜터에게 보냈어요") : "Sent cropped region to AI Tutor");
  }

  function openAsk(quoteText?: string, quoteImg?: string) {
    tap();
    if (wide) {
      setChat({ open: true, quote: quoteText, quoteImage: quoteImg });
      setShowSide(true);
      setSideTab("chat");
    } else {
      setChat({ open: true, quote: quoteText, quoteImage: quoteImg });
    }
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

  // Clean, scannable Sheet Header (TL;DR Hero)
  const sheetHeader = (
    <View style={styles.sheetHead}>
      <View style={styles.sheetRow}>
        <View style={[styles.pageTag, { backgroundColor: c.brandSoft }]}>
          <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
            {lang === "ko" ? `${page}쪽 핵심` : `Page ${page}`}
          </T>
        </View>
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
        <T
          v="h2"
          style={{ fontSize: 16, lineHeight: 24, fontFamily: font.semibold }}
          selectable
        >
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
      pageNo={page}
      docKind={docKind}
      data={entry.data}
      transcriptCues={matchedTranscript?.byPage[page] ?? []}
      error={entry.error}
      onRetry={() => load(page, lang, true)}
      active={active}
      onPressHighlight={(i) => {
        tap();
        setActive(active === i ? null : i);
        if (view === "bilingual") setView("original");
        if (!wide) sheet.current?.snap("closed");
      }}
      onAsk={() => openAsk()}
      onJump={goTo}
      onOpenTranscript={() => setTranscriptOpen(true)}
      onSaveCueCard={handleSaveCueCard}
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
        { backgroundColor: c.surface, borderColor: c.brandBorder, transform: [{ scale: pressed ? 0.99 : 1 }] },
        elevation(c, 1),
      ]}
    >
      <View style={[styles.reviewIcon, { backgroundColor: c.brandSoft }]}>
        <Icon name="create-outline" size={20} color={c.brandInk} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="h2">{lang === "ko" ? "다 읽었다면 4단계 백지복습" : "Done? Try 4-level recall review"}</T>
        <T v="small" color={c.muted}>
          {lang === "ko" ? "보지 않고 떠올려 보고, 빠뜨린 내용은 자동 플래시카드로 남겨요" : "Test your memory and turn gaps into flashcards"}
        </T>
      </View>
      <Icon name="chevron-forward" size={18} color={c.brandInk} />
    </Pressable>
  );

  const slideTitleFor = (pNo: number) => {
    const sec = docMap?.outline.find((s) => s.page === pNo)?.heading;
    if (sec) return sec;
    return paras[pNo - 1]?.find((p) => p.heading)?.text ?? "";
  };

  const renderPageCanvas = (item: PageData) => {
    const sTitle = slideTitleFor(item.pageNo);
    const hasExam = (matchedTranscript?.byPage[item.pageNo] ?? []).some((x) => x.level === "exam");
    const canvas = (
      <View style={{ alignItems: "center", gap: 6 }}>
        <View style={[styles.origSlideLabel, { width: Math.min(pageWidth, centerAvailW - space.md * 2) }]}>
          <View style={[styles.origSlideBadge, { backgroundColor: c.brandSoft }]}>
            <T v="caption" color={c.brandInk} style={{ fontFamily: font.bold, fontSize: 11 }}>
              {docKind === "slide" ? `SLIDE ${item.pageNo}` : `PAGE ${item.pageNo}`} / {pages.length}
            </T>
          </View>
          {!!sTitle && (
            <T v="caption" color={c.ink2} numberOfLines={1} style={{ flex: 1, fontFamily: font.medium }}>
              {sTitle}
            </T>
          )}
          {hasExam && (
            <View style={[styles.origExamDotPill, { backgroundColor: c.dangerSoft }]}>
              <Icon name="flame" size={10} color={c.danger} />
              <T v="caption" color={c.danger} style={{ fontSize: 10.5, fontFamily: font.semibold }}>
                시험 유력
              </T>
            </View>
          )}
        </View>
        <PageCanvas
          page={item}
          width={pageWidth}
          lang={lang}
          tint={prefs.pdfTint}
          bookmarked={bookmarks.includes(item.pageNo)}
          searchQuery={searchQuery}
          highlights={hlFor(item.pageNo)}
          active={item.pageNo === page ? active : null}
          strokes={strokesByPage[item.pageNo] ?? []}
          drawTool={drawTool}
          drawColor={drawColor}
          pencilOnly={pencilOnly}
          onAddStroke={(stroke) => {
            if (!id) return;
            setStrokesByPage(addPageStroke(id, item.pageNo, stroke));
          }}
          onRemoveStroke={(sid) => {
            if (!id) return;
            setStrokesByPage(removePageStroke(id, item.pageNo, sid));
          }}
          onSnip={(res) => handleSnip(item.pageNo, res)}
          onPressHighlight={(i) => {
            tap();
            if (item.pageNo !== page) setPage(item.pageNo);
            setActive(i);
          }}
          onSaveCard={handleSaveHighlightCard}
          onSaveTextCard={(front, back, q) => saveCard(front, back, item.pageNo, q)}
          onAskText={(txt) => openAsk(txt)}
        />
      </View>
    );
    // On Web, the outer FlatList/ScrollView scrolls natively in 2D (both X & Y) for true diagonal panning.
    if (Platform.OS === "web" || zoom <= 1) return canvas;
    return (
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator
        style={{ width: centerAvailW }}
        contentContainerStyle={{ paddingHorizontal: space.md, alignItems: "center" }}
      >
        {canvas}
      </ScrollView>
    );
  };

  // 1) Original PDF View (Vertical Continuous OR Horizontal Keynote Single-Slide Mode) with 2-Finger Pinch & Double-Tap Zoom!
  const curPageData = pages[page - 1];
  const webPanStyle =
    Platform.OS === "web" && zoom > 1 ? ({ overflowX: "auto", overflowY: "auto", WebkitOverflowScrolling: "touch" } as object) : null;
  const zoomedMinWidth = Platform.OS === "web" && zoom > 1 ? Math.max(centerAvailW, pageWidth + space.md * 2) : undefined;
  const topOffset = headerH;
  const allowTouchScroll = drawTool === "off" || (pencilOnly && drawTool !== "snip");

  const original = (
    <PinchZoomContainer
      zoom={zoom}
      onZoomChange={setZoom}
      enabled={view === "original"}
      allowDoubleTap={drawTool === "off"}
      topPad={topOffset}
    >
      {singleSlide && curPageData ? (
        <ScrollView
          key="single-slide-view"
          style={[{ flex: 1 }, webPanStyle]}
          scrollEnabled={allowTouchScroll}
          {...swipeHandlers}
          contentContainerStyle={{
            paddingTop: topOffset + (drawBarOpen ? 58 : space.md),
            paddingBottom: wide ? 110 : space.xxl,
            paddingHorizontal: space.md,
            alignItems: "center",
            gap: space.md,
            minHeight: "100%",
            minWidth: zoomedMinWidth,
          }}
        >
          {renderPageCanvas(curPageData)}
          <View style={styles.singleSlideArrows}>
            <Button title="이전 슬라이드" icon="chevron-back" kind="secondary" small disabled={page <= 1} onPress={() => goTo(page - 1)} />
            <T v="caption" color={c.muted}>
              {page} / {pages.length}
            </T>
            <Button title="다음 슬라이드" icon="chevron-forward" kind="secondary" small disabled={page >= pages.length} onPress={() => goTo(page + 1)} />
          </View>
        </ScrollView>
      ) : (
        <FlatList
          key="original-list"
          ref={origList}
          style={[{ flex: 1 }, webPanStyle]}
          scrollEnabled={allowTouchScroll}
          {...swipeHandlers}
          data={pages}
          keyExtractor={(p) => String(p.pageNo)}
          getItemLayout={(_data, index) =>
            itemLayouts[index] ?? {
              length: Math.round(pageWidth * 0.75) + 30,
              offset: (Math.round(pageWidth * 0.75) + 30 + GAP) * index,
              index,
            }
          }
          onViewableItemsChanged={onViewable}
          viewabilityConfig={VIEWABILITY_CONFIG}
          windowSize={7}
          maxToRenderPerBatch={4}
          initialNumToRender={4}
          nestedScrollEnabled
          keyboardDismissMode="on-drag"
          removeClippedSubviews={Platform.OS === "android"}
          onScrollToIndexFailed={(info) => {
            const lay = itemLayouts[info.index];
            setTimeout(() => {
              origList.current?.scrollToOffset({ offset: lay ? lay.offset : info.averageItemLength * info.index, animated: true });
            }, 80);
          }}
          contentContainerStyle={{
            paddingTop: topOffset + (drawBarOpen ? 58 : space.md),
            paddingBottom: wide ? 110 : space.xxl,
            paddingHorizontal: space.md,
            alignItems: "center",
            gap: GAP,
            minWidth: zoomedMinWidth,
          }}
          ListFooterComponent={<View style={{ width: Math.min(pageWidth, centerAvailW - space.xl) }}>{reviewCard}</View>}
          renderItem={({ item }) => renderPageCanvas(item)}
        />
      )}
    </PinchZoomContainer>
  );

  // Floating GoodNotes Apple Pencil Pen/Highlighter/Eraser + Palm Rejection + Moonlight Snip-to-Ask Toolbar
  const drawToolbar = view === "original" && drawBarOpen && (
    <View style={[styles.drawBar, elevation(c, 2), glassSurface(c), { top: headerH + 8, borderColor: c.line }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.drawBarInner}>
        {(
          [
            { key: "off" as DrawTool, label: "보기", icon: "hand-left-outline" as const },
            { key: "snip" as DrawTool, label: "영역 AI", icon: "scan-outline" as const },
            { key: "highlighter" as DrawTool, label: "형광펜", icon: "color-wand-outline" as const },
            { key: "pen" as DrawTool, label: "펜", icon: "pencil-outline" as const },
            { key: "eraser" as DrawTool, label: "지우개", icon: "bandage-outline" as const },
          ]
        ).map((t) => {
          const on = drawTool === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                select();
                setDrawTool(t.key);
                if (t.key === "highlighter") setDrawColor(HIGHLIGHTER_COLORS[0].color);
                else if (t.key === "pen") setDrawColor(PEN_COLORS[0].color);
              }}
              style={[
                styles.drawChip,
                cursorPointer,
                { backgroundColor: on ? c.brand : c.surface2 },
              ]}
            >
              <Icon name={t.icon} size={14} color={on ? "#FFFFFF" : c.ink} />
              <T v="caption" color={on ? "#FFFFFF" : c.ink} style={{ fontFamily: on ? font.semibold : font.medium }}>
                {t.label}
              </T>
            </Pressable>
          );
        })}

        {(drawTool === "highlighter" || drawTool === "pen") && (
          <View style={styles.swatchRow}>
            {(drawTool === "highlighter" ? HIGHLIGHTER_COLORS : PEN_COLORS).map((sw) => (
              <Pressable
                key={sw.id}
                onPress={() => setDrawColor(sw.color)}
                style={[
                  styles.swatch,
                  cursorPointer,
                  { backgroundColor: sw.color, borderWidth: drawColor === sw.color ? 2.5 : 1, borderColor: drawColor === sw.color ? c.ink : "rgba(0,0,0,0.2)" },
                ]}
              />
            ))}
          </View>
        )}

        {/* Apple Pencil Palm Rejection Toggle */}
        <Pressable
          onPress={() => {
            select();
            setPencilOnly((v) => !v);
            flash(!pencilOnly ? "팜 리젝션 켜짐 · 애플 펜슬로만 필기" : "손가락·펜슬 모두 필기 허용");
          }}
          style={[
            styles.drawChip,
            cursorPointer,
            { backgroundColor: pencilOnly ? c.brandSoft : c.surface2, borderWidth: pencilOnly ? 1 : 0, borderColor: c.brandBorder },
          ]}
        >
          <Icon name="brush-outline" size={13} color={pencilOnly ? c.brandInk : c.muted} />
          <T v="caption" color={pencilOnly ? c.brandInk : c.muted} style={{ fontFamily: pencilOnly ? font.semibold : font.medium }}>
            펜슬만
          </T>
        </Pressable>

        {(strokesByPage[page]?.length ?? 0) > 0 && (
          <>
            <IconButton
              name="arrow-undo-outline"
              label="되돌리기"
              size={16}
              onPress={() => {
                if (!id) return;
                setStrokesByPage(undoPageStroke(id, page));
              }}
            />
            <IconButton
              name="trash-outline"
              label="필기 지우기"
              size={16}
              onPress={() => {
                if (!id) return;
                setStrokesByPage(clearPageStrokes(id, page));
                flash("이 페이지 필기를 지웠어요");
              }}
            />
          </>
        )}

        <IconButton
          name="close"
          label="필기 도구 닫기"
          size={16}
          onPress={() => {
            setDrawTool("off");
            setDrawBarOpen(false);
          }}
        />
      </ScrollView>
      {drawTool === "snip" && (
        <View style={[styles.snipHint, { backgroundColor: c.brandSoft }]}>
          <Icon name="scan-outline" size={12} color={c.brandInk} />
          <T v="caption" color={c.brandInk} style={{ fontSize: 11.5 }}>
            그래프·도표·수식 위를 네모 드래그하면 해당 그림을 고해상도로 크롭해 AI 튜터에게 바로 보냅니다
          </T>
        </View>
      )}
      {drawTool === "eraser" && (
        <View style={[styles.snipHint, { backgroundColor: c.surface2 }]}>
          <Icon name="bandage-outline" size={12} color={c.ink2} />
          <T v="caption" color={c.ink2} style={{ fontSize: 11.5 }}>
            지울 필기 선 위를 쓱 문지르면 해당 획만 깔끔하게 지워집니다
          </T>
        </View>
      )}
    </View>
  );

  // Compact Live Classroom Recording Pill (persists while flipping slides!)
  const liveRecPill = recording && (
    <View
      style={[
        styles.liveRecPill,
        elevation(c, 3),
        glassSurface(c),
        { top: headerH + (drawBarOpen && view === "original" ? 64 : 10), borderColor: c.danger },
      ]}
    >
      <Pressable onPress={() => setTranscriptOpen(true)} style={[{ flexDirection: "row", alignItems: "center", gap: 6 }, cursorPointer]}>
        <View style={styles.recDot} />
        <T v="caption" color={c.danger} style={{ fontFamily: font.bold, fontSize: 12 }}>
          {formatClock(recSeconds)}
        </T>
        <T v="caption" color={c.ink2} style={{ fontSize: 11.5 }}>
          SLIDE {page}
        </T>
      </Pressable>
      <Pressable
        onPress={() => handleMarkExamNow()}
        style={({ pressed }) => [styles.recStarBtn, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.72 : 1 }]}
      >
        <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
          ⭐ 시험 강조
        </T>
      </Pressable>
      <Pressable
        onPress={() => {
          void handleStopRecord();
          setTranscriptOpen(true);
        }}
        style={({ pressed }) => [styles.recStopBtn, cursorPointer, { backgroundColor: c.danger, opacity: pressed ? 0.78 : 1 }]}
      >
        <T v="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 11.5 }}>
          완료
        </T>
      </Pressable>
    </View>
  );

  // 2) Full-Paper / Full-Slide Bilingual Translation & Tutor Commentary View
  const bilingualHeaderBar = (
    <View style={[styles.biToolbar, { backgroundColor: c.surface, borderColor: c.line }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}
      >
        <Segmented<BilingualDisplay>
          value={bilingualDisplay}
          onChange={(v) => {
            select();
            setBilingualDisplay(v);
            if (v === "en") setLang("en");
            else if (lang !== "ko") setLang("ko");
          }}
          options={[
            { key: "both", label: "영·한" },
            { key: "ko", label: "한국어" },
            { key: "en", label: "영어" },
          ]}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            onPress={() => {
              tap();
              setTranscriptOpen(true);
            }}
            style={({ pressed }) => [
              styles.explainToggle,
              cursorPointer,
              {
                backgroundColor: (matchedTranscript?.examCount ?? 0) > 0 ? c.dangerSoft : c.surface2,
                borderColor: (matchedTranscript?.examCount ?? 0) > 0 ? "rgba(255,59,48,0.24)" : c.line,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Icon
              name="mic-outline"
              size={13}
              color={(matchedTranscript?.examCount ?? 0) > 0 ? c.danger : c.muted}
            />
            <T
              v="caption"
              color={(matchedTranscript?.examCount ?? 0) > 0 ? c.danger : c.muted}
              style={{ fontFamily: font.semibold }}
            >
              {matchedTranscript ? `시험 ${matchedTranscript.examCount}` : "대본"}
            </T>
          </Pressable>
          <Pressable
            onPress={() => {
              select();
              setShowTutorInBilingual((v) => !v);
            }}
            style={({ pressed }) => [
              styles.explainToggle,
              cursorPointer,
              {
                backgroundColor: showTutorInBilingual ? c.brandSoft : c.surface2,
                borderColor: showTutorInBilingual ? c.brandBorder : c.line,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Icon name={showTutorInBilingual ? "bulb" : "bulb-outline"} size={13} color={showTutorInBilingual ? c.brandInk : c.muted} />
            <T v="caption" color={showTutorInBilingual ? c.brandInk : c.muted} style={{ fontFamily: font.semibold }}>
              {lang === "ko" ? "해설" : "Notes"}
            </T>
          </Pressable>
          {Platform.OS === "web" && (
            <Pressable
              onPress={handleExportPdf}
              style={({ pressed }) => [
                styles.explainToggle,
                cursorPointer,
                { backgroundColor: c.surface2, borderColor: c.line, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name="share-outline" size={13} color={c.muted} />
              <T v="caption" color={c.muted} style={{ fontFamily: font.semibold }}>
                PDF
              </T>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );

  const slideSwitcherStrip = pages.length > 1 && (
    <View style={[styles.slideStripBar, { backgroundColor: c.surface, borderColor: c.line }]}>
      <PageScrubber
        pages={pages}
        currentPage={page}
        slideTitleFor={slideTitleFor}
        onJump={goTo}
        onPressCounter={() => setFilmstripOpen((v) => !v)}
        compact={!wide}
        trailing={
          docKind === "slide" ? (
            <Pressable
              onPress={() => {
                select();
                setBiPaged((v) => !v);
              }}
              style={[
                styles.pagedModeBtn,
                cursorPointer,
                { backgroundColor: c.surface2, borderColor: c.line },
              ]}
            >
              <Icon name={biPaged ? "albums-outline" : "list-outline"} size={13} color={c.brandInk} />
              <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                {biPaged ? "한 장씩" : "전체"}
              </T>
            </Pressable>
          ) : undefined
        }
      />
    </View>
  );

  const visibleBiPages = isBiPaged ? [pages[Math.max(0, Math.min(pages.length - 1, page - 1))]] : pages;
  const nextSlideTitle = page < pages.length ? slideTitleFor(page + 1) : "";

  const bilingual = (
    <ScrollView
      key={isBiPaged ? `bilingual-slide-${page}` : "bilingual-scroll"}
      ref={biScroll}
      style={{ flex: 1 }}
      {...(isBiPaged ? swipeHandlers : {})}
      scrollEventThrottle={120}
      keyboardDismissMode="on-drag"
      onScroll={
        isBiPaged
          ? undefined
          : (e) => {
              const sy = e.nativeEvent.contentOffset.y + headerH + 140;
              let current = 1;
              for (const p of pages) {
                const y = biPageY.current[p.pageNo];
                if (typeof y === "number" && y <= sy) current = p.pageNo;
              }
              if (current !== page) setPage(current);
            }
      }
      contentContainerStyle={{
        paddingTop: headerH + space.md,
        paddingBottom: wide ? 110 : space.xxl,
        maxWidth: wide ? 900 : 680,
        alignSelf: "center",
        width: "100%",
      }}
    >
      <View style={{ paddingHorizontal: space.lg, gap: space.sm, marginBottom: space.xs }}>
        {bilingualHeaderBar}
        {slideSwitcherStrip}
      </View>
      {visibleBiPages.map((item) => {
        const te = transCache[key(item.pageNo, lang)];
        const ex = cache[key(item.pageNo, lang)]?.data ?? null;
        return (
          <View
            key={item.pageNo}
            onLayout={(e) => {
              biPageY.current[item.pageNo] = e.nativeEvent.layout.y;
            }}
          >
            <BilingualPage
              pageNo={item.pageNo}
              totalPages={pages.length}
              slideTitle={slideTitleFor(item.pageNo)}
              docKind={docKind}
              image={item.image}
              pageItems={item.items}
              strokes={strokesByPage[item.pageNo] ?? []}
              aspectRatio={item.height ? item.width / item.height : 1.333}
              explanation={ex}
              transcriptCues={matchedTranscript?.byPage[item.pageNo] ?? []}
              paras={paras[item.pageNo - 1]}
              translation={te?.data ?? null}
              loading={te?.loading ?? false}
              highlights={hlFor(item.pageNo)}
              lang={lang}
              prefs={prefs}
              display={bilingualDisplay}
              showExplain={showTutorInBilingual}
              sideBySide={centerAvailW >= 680}
              bookmarked={bookmarks.includes(item.pageNo)}
              searchQuery={searchQuery}
              highlightIndex={sel?.page === item.pageNo ? sel.i : null}
              onOpenOriginal={() => {
                select();
                setPage(item.pageNo);
                setView("original");
              }}
              onOpenTranscript={() => setTranscriptOpen(true)}
              onAsk={(i) => openAsk(paras[item.pageNo - 1][i].text)}
              onSaveCard={(_i, orig, trText) => {
                saveCard(orig.slice(0, 180) + (orig.length > 180 ? "…" : ""), trText || `${item.pageNo}쪽 핵심 문단`, item.pageNo, orig.slice(0, 200));
              }}
              onAddNote={(_i, orig) => {
                if (!id) return;
                setNotes(addNote(id, { page: item.pageNo, quote: orig.slice(0, 240), note: lang === "ko" ? "중요 문단 저장" : "Saved paragraph", color: "amber" }));
                flash(lang === "ko" ? "노트에 저장했어요" : "Saved to notes");
              }}
              onReveal={
                reveal && sel?.page === item.pageNo
                  ? (y) => {
                      setReveal(false);
                      const base = biPageY.current[item.pageNo] ?? 0;
                      setTimeout(() => biScroll.current?.scrollTo({ y: Math.max(0, base + y - headerH - space.md), animated: true }), 80);
                    }
                  : undefined
              }
            />
          </View>
        );
      })}

      {/* Prev / Next Slide Navigation Footer in Single-Slide Mode */}
      {isBiPaged && pages.length > 1 && (
        <View style={styles.biSlideFooter}>
          <Pressable
            disabled={page <= 1}
            onPress={() => goTo(page - 1)}
            style={({ pressed }) => [
              styles.biSlideNavBtn,
              cursorPointer,
              {
                backgroundColor: c.surface,
                borderColor: c.line,
                opacity: page <= 1 ? 0.38 : pressed ? 0.78 : 1,
              },
            ]}
          >
            <Icon name="chevron-back" size={16} color={c.ink} />
            <T v="caption" color={c.ink} style={{ fontFamily: font.semibold }}>
              이전 슬라이드
            </T>
          </Pressable>

          <Pressable
            disabled={page >= pages.length}
            onPress={() => goTo(page + 1)}
            style={({ pressed }) => [
              styles.biSlideNavBtn,
              styles.biSlideNextBtn,
              cursorPointer,
              {
                backgroundColor: page >= pages.length ? c.surface2 : c.brand,
                borderColor: page >= pages.length ? c.line : c.brand,
                opacity: page >= pages.length ? 0.45 : pressed ? 0.84 : 1,
              },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="caption" color={page >= pages.length ? c.muted : "#FFFFFF"} style={{ fontFamily: font.bold, fontSize: 12.5 }} numberOfLines={1}>
                {page >= pages.length ? "마지막 슬라이드예요" : `다음: 슬라이드 ${page + 1}`}
              </T>
              {!!nextSlideTitle && (
                <T v="caption" color="rgba(255,255,255,0.85)" style={{ fontSize: 11 }} numberOfLines={1}>
                  {nextSlideTitle}
                </T>
              )}
            </View>
            <Icon name="chevron-forward" size={16} color={page >= pages.length ? c.muted : "#FFFFFF"} />
          </Pressable>
        </View>
      )}

      {(!isBiPaged || page === pages.length) && <View style={{ paddingHorizontal: space.lg }}>{reviewCard}</View>}
    </ScrollView>
  );

  // Slide / Page Thumbnail Filmstrip (GoodNotes / Keynote quick-jump!)
  const filmstrip = filmstripOpen && (
    <View
      style={[
        styles.filmstrip,
        elevation(c, 3),
        glassSurface(c),
        {
          borderColor: c.line,
          bottom: wide ? 68 : 10,
        },
      ]}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 10, alignItems: "center" }}>
        {pages.map((p) => {
          const activeSlide = p.pageNo === page;
          const hasExam = (matchedTranscript?.byPage[p.pageNo] ?? []).some((x) => x.level === "exam");
          const isLandscape = p.width > p.height;
          return (
            <Pressable
              key={p.pageNo}
              onPress={() => {
                goTo(p.pageNo);
                if (!wide) setFilmstripOpen(false);
              }}
              style={[
                styles.thumbItem,
                cursorPointer,
                {
                  width: isLandscape ? 88 : 58,
                  height: 66,
                  borderColor: activeSlide ? c.brand : c.lineStrong,
                  borderWidth: activeSlide ? 2.5 : 1,
                },
              ]}
            >
              <Image source={p.image} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={styles.thumbNo}>
                <T v="caption" color="#FFF" style={{ fontSize: 10, fontFamily: font.bold }}>
                  {p.pageNo}
                </T>
              </View>
              {hasExam && <View style={styles.thumbExamDot} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  // Desktop / iPad Floating Apple Glass Scrubber Pill (effortless 1-drag glide across 50+ slides!)
  const navPill = wide && (
    <View
      style={[
        styles.navPill,
        elevation(c, 2),
        glassSurface(c),
        {
          borderColor: c.line,
          bottom: 18,
          width: Math.min(view === "original" ? 560 : 460, Math.max(300, centerAvailW - space.xl)),
        },
      ]}
    >
      <PageScrubber
        pages={pages}
        currentPage={page}
        slideTitleFor={slideTitleFor}
        onJump={goTo}
        onPressCounter={() => setFilmstripOpen((v) => !v)}
        trailing={
          view === "original" ? (
            <>
              <View style={[styles.vSep, { backgroundColor: c.line }]} />
              <IconButton
                name="pencil-outline"
                label="필기 및 영역 AI 질문"
                size={16}
                active={drawBarOpen}
                onPress={() => {
                  tap();
                  setDrawBarOpen((v) => {
                    if (v) setDrawTool("off");
                    return !v;
                  });
                }}
              />
              <IconButton
                name={singleSlide ? "albums-outline" : "swap-horizontal-outline"}
                label={singleSlide ? "세로 스크롤로 전환" : "가로 한 장씩 보기"}
                size={16}
                active={singleSlide}
                onPress={() => {
                  select();
                  setSingleSlide((v) => !v);
                  flash(!singleSlide ? "가로 한 장씩 보기" : "세로 스크롤 보기");
                }}
              />
              {Math.abs(zoom - 1) > 0.01 && (
                <Pressable
                  onPress={() => {
                    tap();
                    setZoom(1);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="화면 맞춤 (100%)"
                  style={({ pressed }) => [
                    styles.zoomResetPill,
                    cursorPointer,
                    { backgroundColor: c.brandSoft, opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 12 }}>
                    {Math.round(zoom * 100)}%
                  </T>
                  <Icon name="close-circle" size={14} color={c.brandInk} />
                </Pressable>
              )}
            </>
          ) : undefined
        }
      />
    </View>
  );

  // Mobile Fixed Docked iOS Bottom Toolbar — NEVER covers reading text, includes smooth page scrubber!
  const mobileSafePad =
    Platform.OS === "web"
      ? ({ paddingBottom: "max(10px, env(safe-area-inset-bottom))" } as object)
      : { paddingBottom: Math.max(insets.bottom, 10) };

  const mobileDockBar = !wide && (
    <View
      style={[
        styles.mobileDockWrap,
        glassSurface(c),
        mobileSafePad,
        { borderTopColor: c.line },
      ]}
    >
      {view === "original" && pages.length > 2 && (
        <View style={styles.mobileScrubRow}>
          <PageScrubber
            pages={pages}
            currentPage={page}
            slideTitleFor={slideTitleFor}
            onJump={goTo}
            onPressCounter={() => setFilmstripOpen((v) => !v)}
            compact
          />
        </View>
      )}
      <View style={styles.mobileDock}>
        {/* Left: Page Pager + Thumbnail Filmstrip Toggle */}
        <View style={styles.dockGroup}>
          <IconButton name="chevron-back" label="이전 쪽" size={18} onPress={() => goTo(page - 1)} />
          <Pressable
            onPress={() => {
              tap();
              setFilmstripOpen((v) => !v);
            }}
            style={[
              styles.dockPagePill,
              cursorPointer,
              { backgroundColor: filmstripOpen ? c.brandSoft : c.surface2 },
            ]}
          >
            <Icon name="grid-outline" size={12} color={filmstripOpen ? c.brandInk : c.muted} />
            <T v="caption" color={filmstripOpen ? c.brandInk : c.ink} style={{ fontFamily: font.semibold, fontSize: 12.5 }}>
              {page}/{pages.length}
            </T>
          </Pressable>
          <IconButton name="chevron-forward" label="다음 쪽" size={18} onPress={() => goTo(page + 1)} />
        </View>

        {/* Right: Mode-Specific Clean Actions */}
        <View style={styles.dockGroup}>
        {view === "original" ? (
          <>
            {Math.abs(zoom - 1) > 0.01 && (
              <Pressable
                onPress={() => {
                  tap();
                  setZoom(1);
                }}
                accessibilityRole="button"
                accessibilityLabel="화면 맞춤 (100%)"
                style={[styles.zoomResetPill, cursorPointer, { backgroundColor: c.brandSoft }]}
              >
                <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                  {Math.round(zoom * 100)}%
                </T>
                <Icon name="close-circle" size={13} color={c.brandInk} />
              </Pressable>
            )}
            <IconButton
              name="pencil-outline"
              label="필기 및 영역 AI 질문"
              size={18}
              active={drawBarOpen}
              onPress={() => {
                tap();
                setDrawBarOpen((v) => {
                  if (v) setDrawTool("off");
                  return !v;
                });
              }}
            />
            <IconButton
              name={singleSlide ? "albums-outline" : "swap-horizontal-outline"}
              label={singleSlide ? "세로 스크롤로 전환" : "가로 한 장씩 보기"}
              size={18}
              active={singleSlide}
              onPress={() => {
                select();
                setSingleSlide((v) => !v);
                flash(!singleSlide ? "가로 한 장씩 보기" : "세로 스크롤 보기");
              }}
            />
            <Pressable
              onPress={() => {
                tap();
                sheet.current?.snap(snap === "closed" ? "half" : "closed");
              }}
              style={({ pressed }) => [
                styles.dockPrimaryBtn,
                cursorPointer,
                {
                  backgroundColor: snap === "closed" ? c.brand : c.surface2,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Icon name={snap === "closed" ? "sparkles" : "chevron-down"} size={13} color={snap === "closed" ? "#FFFFFF" : c.ink} />
              <T v="caption" color={snap === "closed" ? "#FFFFFF" : c.ink} style={{ fontFamily: font.semibold, fontSize: 12.5 }}>
                {snap === "closed" ? (lang === "ko" ? "해설" : "Guide") : "닫기"}
              </T>
            </Pressable>
          </>
        ) : (
          <>
            <IconButton
              name="mic-outline"
              label="강의 대본 · 시험 분석"
              size={18}
              active={(matchedTranscript?.examCount ?? 0) > 0}
              onPress={() => {
                tap();
                setTranscriptOpen(true);
              }}
            />
            <IconButton
              name="chatbubble-ellipses-outline"
              label="AI 질문"
              size={18}
              onPress={() => openAsk()}
            />
            <Pressable
              onPress={() => {
                tap();
                router.push({ pathname: "/review/[id]", params: { id: doc.id } });
              }}
              style={({ pressed }) => [
                styles.dockPrimaryBtn,
                cursorPointer,
                { backgroundColor: c.brandSoft, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Icon name="create-outline" size={13} color={c.brandInk} />
              <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold, fontSize: 12.5 }}>
                {lang === "ko" ? "백지복습" : "Recall"}
              </T>
            </Pressable>
          </>
        )}
        </View>
      </View>
    </View>
  );

  // Ultra-clean Header (Always visible & predictable — never disappears randomly!)
  const header = (
    <View style={[styles.header, { paddingTop: insets.top, height: headerH, borderBottomColor: c.line }]}>
      {Platform.OS === "ios" ? <BlurView intensity={70} tint={c.isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} /> : <View style={[StyleSheet.absoluteFill, glassSurface(c)]} />}
      <IconButton name="chevron-back" label="서재" onPress={() => router.back()} />

      {wide ? (
        <>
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
          <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 6 }}>
            <T v="h2" numberOfLines={1} style={{ fontSize: 15 }}>
              {doc.title}
            </T>
            <T v="caption" color={c.muted} numberOfLines={1}>
              {page} / {pages.length}쪽
              {matchedTranscript ? ` · 시험 유력 ${matchedTranscript.examCount}` : ""}
              {searchQuery.trim().length >= 2 ? ` · "${searchQuery.trim()}"` : ""}
            </T>
          </View>
          <Segmented<View_>
            value={view}
            onChange={(v) => {
              select();
              setView(v);
              setActive(null);
              if (v === "bilingual" && sideTab !== "chat") {
                // Keep full bilingual view serene and single-column (no duplicate panel)
                setSideTab("tutor");
              }
            }}
            options={[
              { key: "original", label: lang === "ko" ? "원문 PDF" : "Original", icon: "document-outline" },
              { key: "bilingual", label: lang === "ko" ? "전체 번역·해설" : "Bilingual", icon: "language-outline" },
            ]}
          />
          <IconButton
            name="mic-outline"
            label="강의 대본 · 시험 분석"
            active={(matchedTranscript?.examCount ?? 0) > 0}
            onPress={() => {
              tap();
              setTranscriptOpen(true);
            }}
          />
          <IconButton name="text-outline" label="화면 설정" onPress={() => setAppearanceOpen(true)} />
          <IconButton
            name={view === "original" ? "browsers-outline" : "chatbubbles-outline"}
            label={view === "original" ? (showRightPane ? "해설 패널 접기" : "해설 패널 열기") : showRightPane ? "AI 질문 닫기" : "AI 질문 열기"}
            active={showRightPane}
            onPress={() => {
              tap();
              if (view === "original") {
                setShowSide((s) => !s);
              } else if (showRightPane && sideTab === "chat") {
                setShowSide(false);
                setSideTab("tutor");
              } else {
                setShowSide(true);
                setSideTab("chat");
              }
            }}
          />
        </>
      ) : (
        <>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Segmented<View_>
              value={view}
              onChange={(v) => {
                select();
                setView(v);
                setActive(null);
                setFilmstripOpen(false);
                if (v === "bilingual" && snap !== "closed") sheet.current?.snap("closed");
              }}
              options={[
                { key: "original", label: lang === "ko" ? "원문" : "PDF", icon: "document-outline" },
                { key: "bilingual", label: lang === "ko" ? "번역·해설" : "Bilingual", icon: "language-outline" },
              ]}
            />
          </View>
          <IconButton name="ellipsis-horizontal" label="도구 메뉴" onPress={() => setToolsOpen(true)} />
        </>
      )}
    </View>
  );

  // Mobile Tools Action Sheet Modal (includes Lecture Transcript & Drawing/Snip!)
  const mobileToolsModal = !wide && (
    <Modal visible={toolsOpen} transparent animationType="fade" onRequestClose={() => setToolsOpen(false)}>
      <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={() => setToolsOpen(false)}>
        <Pressable style={[styles.toolsCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
          <View style={styles.toolsHead}>
            <View style={{ flex: 1 }}>
              <T v="h2" numberOfLines={1}>
                {doc.title}
              </T>
              <T v="caption" color={c.muted}>
                {page} / {pages.length}쪽
              </T>
            </View>
            <IconButton name="close" label="닫기" onPress={() => setToolsOpen(false)} size={18} />
          </View>
          <View style={styles.toolsGrid}>
            <ToolTile
              icon="mic-outline"
              label={matchedTranscript ? `대본·시험 (${matchedTranscript.examCount})` : "강의 대본"}
              active={!!matchedTranscript}
              onPress={() => {
                setToolsOpen(false);
                setTranscriptOpen(true);
              }}
            />
            <ToolTile
              icon="scan-outline"
              label="필기·영역질문"
              active={drawBarOpen}
              onPress={() => {
                setToolsOpen(false);
                setView("original");
                setDrawBarOpen(true);
                setDrawTool("snip");
              }}
            />
            <ToolTile
              icon="grid-outline"
              label="썸네일 바"
              active={filmstripOpen}
              onPress={() => {
                setToolsOpen(false);
                setFilmstripOpen((v) => !v);
              }}
            />
            <ToolTile
              icon="list-outline"
              label="목차·검색"
              onPress={() => {
                setToolsOpen(false);
                setOutlineModal({ open: true, tab: "toc" });
              }}
            />
            <ToolTile
              icon="chatbubbles-outline"
              label="AI 질문"
              onPress={() => {
                setToolsOpen(false);
                openAsk();
              }}
            />
            <ToolTile
              icon="text-outline"
              label="화면·글꼴 Aa"
              onPress={() => {
                setToolsOpen(false);
                setAppearanceOpen(true);
              }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const transcriptModalNode = (
    <TranscriptModal
      visible={transcriptOpen}
      docId={doc.id}
      lang={lang}
      currentPage={page}
      matched={matchedTranscript}
      rawText={storedTranscript?.rawText ?? ""}
      recording={recording}
      recSeconds={recSeconds}
      recLines={recLines}
      recInterim={recInterim}
      recAudioUrl={recAudioUrl}
      recSpeechLang={recSpeechLang}
      onChangeSpeechLang={setRecSpeechLang}
      onStartRecord={handleStartRecord}
      onStopRecord={handleStopRecord}
      onMarkExamNow={handleMarkExamNow}
      onSave={(fn, txt) => {
        const saved = saveTranscript(doc.id, fn, txt);
        setStoredTranscript(saved);
        flash("강의 대본을 슬라이드와 자동 매칭했어요");
      }}
      onClear={() => {
        clearTranscript(doc.id);
        setStoredTranscript(null);
        flash("연결된 강의 대본을 비웠어요");
      }}
      onRestoreDemo={() => {
        const restoredDemo = restoreDemoTranscript(doc.id);
        setStoredTranscript(restoredDemo);
        flash("예시 강의 대본을 복원했어요");
      }}
      onJumpSlide={goTo}
      onSaveCard={handleSaveCueCard}
      onClose={() => setTranscriptOpen(false)}
    />
  );

  const outlinePanelNode = (
    <OutlinePanel
      lang={lang}
      docMap={docMap}
      pages={pages}
      currentPage={page}
      bookmarks={bookmarks}
      examPages={
        matchedTranscript
          ? Object.entries(matchedTranscript.byPage)
              .filter(([, cues]) => cues.some((x) => x.level === "exam"))
              .map(([pNo]) => Number(pNo))
          : []
      }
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

  // ---------- iPad / Mac Serene Apple 2-Pane Workspace ----------
  if (wide) {
    const pageParas = paras[page - 1] ?? [];
    const sideTrEntry = transCache[key(page, lang)];
    const sideTrItems = sideTrEntry?.data?.items ?? [];

    return (
      <View style={{ flex: 1, minHeight: 0, backgroundColor: c.bg, flexDirection: "row" }}>
        {showLeftRail && (
          <View style={[styles.leftRail, { minHeight: 0, paddingTop: insets.top, borderRightColor: c.line, backgroundColor: c.surface }]}>
            {outlinePanelNode}
          </View>
        )}

        <View style={{ flex: 1, minHeight: 0 }}>
          {view === "original" ? original : bilingual}
          {header}
          {drawToolbar}
          {liveRecPill}
          {filmstrip}
          {navPill}
        </View>

        {showRightPane && (
          <View style={[styles.side, { width: rightPaneW, minHeight: 0, borderLeftColor: c.line, backgroundColor: c.surface, paddingTop: insets.top }]}>
            <View style={[styles.sideTop, { borderBottomColor: c.line }]}>
              {view === "original" ? (
                <View style={{ flex: 1 }}>
                  <Segmented<SideTab>
                    fullWidth
                    value={sideTab}
                    onChange={(t) => {
                      select();
                      setSideTab(t);
                    }}
                    options={[
                      { key: "tutor", label: lang === "ko" ? "해설" : "Guide" },
                      { key: "translate", label: lang === "ko" ? "번역" : "Trans." },
                      { key: "chat", label: lang === "ko" ? "AI 질문" : "Ask AI" },
                    ]}
                  />
                </View>
              ) : (
                <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Icon name="chatbubbles-outline" size={16} color={c.brandInk} />
                  <T v="h2" style={{ fontSize: 15 }}>
                    {lang === "ko" ? "AI 질문" : "Ask AI"}
                  </T>
                </View>
              )}
              <IconButton
                name="create-outline"
                label={lang === "ko" ? "4단계 백지복습" : "Recall review"}
                size={18}
                onPress={() => {
                  tap();
                  router.push({ pathname: "/review/[id]", params: { id: doc.id } });
                }}
              />
              {view === "bilingual" && (
                <IconButton
                  name="close"
                  label="AI 질문 닫기"
                  size={18}
                  onPress={() => {
                    tap();
                    setShowSide(false);
                    setSideTab("tutor");
                  }}
                />
              )}
            </View>

            {sideTab === "tutor" && view === "original" ? (
              <>
                <View style={{ paddingTop: space.md }}>{sheetHeader}</View>
                <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }}>
                  {body}
                </ScrollView>
              </>
            ) : sideTab === "translate" && view === "original" ? (
              <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl }}>
                <View style={styles.sideTrHead}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                      {lang === "ko" ? `${docKind === "slide" ? "슬라이드" : "페이지"} ${page} 한국어 번역` : `Page ${page} Translation`}
                    </T>
                    {!!slideTitleFor(page) && (
                      <T v="caption" color={c.muted} numberOfLines={1}>
                        {slideTitleFor(page)}
                      </T>
                    )}
                  </View>
                  <Pressable
                    onPress={() => {
                      select();
                      setSideShowOrig((v) => !v);
                    }}
                    style={({ pressed }) => [
                      styles.sideTrToggle,
                      cursorPointer,
                      {
                        backgroundColor: sideShowOrig ? c.brandSoft : c.surface2,
                        borderColor: sideShowOrig ? c.brandBorder : c.line,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <T v="caption" color={sideShowOrig ? c.brandInk : c.muted} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                      {sideShowOrig ? "원문 숨기기" : "원문 함께"}
                    </T>
                  </Pressable>
                </View>

                {!pageParas.length ? (
                  <View style={[styles.sideTrCard, { backgroundColor: c.surface2, borderColor: c.line }]}>
                    <T v="small" color={c.muted}>
                      {lang === "ko"
                        ? "이 슬라이드는 이미지·그래프 위주여서 추출된 영문 텍스트가 없어요. 왼쪽 원문을 보거나 ‘AI 질문’ 탭에서 그림 해석을 물어보세요."
                        : "This slide is mostly visual/diagrams with no extractable text."}
                    </T>
                  </View>
                ) : sideTrEntry?.loading || (!sideTrItems.length && lang === "ko") ? (
                  <View style={{ gap: space.md, paddingVertical: space.sm }}>
                    <T v="caption" color={c.muted}>
                      {lang === "ko" ? "자연스러운 한국어로 번역하는 중…" : "Translating…"}
                    </T>
                    <Skeleton lines={4} widths={["92%", "86%", "95%", "72%"]} />
                  </View>
                ) : (
                  pageParas.map((para, idx) => {
                    const trItem = sideTrItems.find((x) => x.index === idx);
                    const trText = (trItem?.translation || para.text).trim();
                    const sameAsOrig = trText.toLowerCase() === para.text.trim().toLowerCase();
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.sideTrCard,
                          {
                            backgroundColor: para.heading ? c.surface2 : c.bg,
                            borderColor: c.line,
                          },
                        ]}
                      >
                        <T
                          selectable
                          style={{
                            fontSize: para.heading ? 16 : 15,
                            lineHeight: para.heading ? 23 : 24,
                            fontFamily: para.heading ? font.semibold : font.regular,
                            color: c.ink,
                          }}
                        >
                          {trText}
                        </T>
                        {sideShowOrig && !sameAsOrig && (
                          <T v="small" color={c.muted} selectable style={{ fontSize: 13, lineHeight: 19, marginTop: 6 }}>
                            {para.text}
                          </T>
                        )}
                        {!para.heading && (
                          <View style={styles.sideTrActions}>
                            <Pressable
                              onPress={() => openAsk(para.text)}
                              style={({ pressed }) => [styles.sideTrChip, cursorPointer, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.72 : 1 }]}
                            >
                              <Icon name="chatbubble-outline" size={11} color={c.muted} />
                              <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                                질문
                              </T>
                            </Pressable>
                            <Pressable
                              onPress={() => saveCard(para.text.slice(0, 180), trText, page, para.text.slice(0, 200))}
                              style={({ pressed }) => [styles.sideTrChip, cursorPointer, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.72 : 1 }]}
                            >
                              <Icon name="add-outline" size={12} color={c.muted} />
                              <T v="caption" color={c.muted} style={{ fontSize: 11 }}>
                                카드
                              </T>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            ) : (
              backend && (
                <ChatContent
                  embedded
                  backend={backend}
                  docId={doc.id}
                  docKind={docKind}
                  page={page}
                  pageCount={pages.length}
                  lang={lang}
                  quote={chat.quote}
                  quoteImage={chat.quoteImage}
                  onClearQuote={() => setChat((s) => ({ ...s, quote: undefined, quoteImage: undefined }))}
                  onJumpPage={goTo}
                  onSaveCard={(q, a, pNo) => saveCard(q.slice(0, 200), a.slice(0, 450), pNo, q.slice(0, 200))}
                />
              )
            )}
          </View>
        )}

        {outlineDrawerModal}
        {appearanceModalNode}
        {transcriptModalNode}
        <ToastBanner message={toast} />
      </View>
    );
  }

  // ---------- Mobile Layout (Rock-solid iOS Column: ScrollArea + Fixed Docked Bottom Toolbar) ----------
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: c.bg }}>
      <View style={{ flex: 1, minHeight: 0, position: "relative" }}>
        {view === "original" ? original : bilingual}
        {header}
        {drawToolbar}
        {liveRecPill}
        {filmstrip}
      </View>
      {mobileDockBar}
      <BottomSheet ref={sheet} initialSnap="closed" peek={PEEK} header={sheetHeader} onSnap={setSnap}>
        <ScrollView
          style={{ flex: 1 }}
          nestedScrollEnabled
          contentContainerStyle={{
            paddingHorizontal: space.lg,
            paddingBottom: (snap === "half" ? Math.round(height * 0.36) : 0) + insets.bottom + space.xxl + 32,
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
          docKind={docKind}
          page={page}
          pageCount={pages.length}
          lang={lang}
          quote={chat.quote}
          quoteImage={chat.quoteImage}
          onClearQuote={() => setChat((s) => ({ ...s, quote: undefined, quoteImage: undefined }))}
          onJumpPage={(p) => {
            setChat({ open: false });
            goTo(p);
          }}
          onSaveCard={(q, a, pNo) => saveCard(q.slice(0, 200), a.slice(0, 450), pNo, q.slice(0, 200))}
        />
      )}
      {mobileToolsModal}
      {outlineDrawerModal}
      {appearanceModalNode}
      {transcriptModalNode}
      <ToastBanner message={toast} />
    </View>
  );
}

function ToolTile({ icon, label, active, onPress }: { icon: React.ComponentProps<typeof Icon>["name"]; label: string; active?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolTile,
        cursorPointer,
        { backgroundColor: active ? c.brandSoft : c.surface2, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <Icon name={icon} size={20} color={active ? c.brandInk : c.ink} />
      <T v="caption" color={active ? c.brandInk : c.ink}>
        {label}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md },
  header: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, overflow: "hidden", zIndex: 10 },
  leftRail: { width: 276, borderRightWidth: StyleSheet.hairlineWidth },
  side: { borderLeftWidth: StyleSheet.hairlineWidth },
  sideTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: space.sm },
  recallShortcut: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, height: 34, borderRadius: radius.pill },
  biToolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, padding: 8, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  explainToggle: { flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  reviewCard: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, marginTop: space.md, marginBottom: space.lg },
  reviewIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sheetHead: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pageTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  navPill: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, zIndex: 8 },
  vSep: { width: 1, height: 18, marginHorizontal: 4 },
  mobileDockWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    zIndex: 12,
  },
  mobileScrubRow: {
    paddingHorizontal: 10,
    paddingTop: 4,
  },
  mobileDock: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingTop: 5,
  },
  dockGroup: { flexDirection: "row", alignItems: "center", gap: 2 },
  dockPagePill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, height: 30, borderRadius: 9 },
  dockPrimaryBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 11, height: 32, borderRadius: 10, marginLeft: 3 },
  zoomResetPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, height: 28, borderRadius: radius.pill, marginHorizontal: 2 },
  drawBar: {
    position: "absolute",
    left: space.md,
    right: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 11,
    overflow: "hidden",
    maxWidth: 680,
    alignSelf: "center",
  },
  drawBarInner: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  drawChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  swatchRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  swatch: { width: 20, height: 20, borderRadius: 10 },
  snipHint: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  singleSlideArrows: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.xs },
  filmstrip: {
    position: "absolute",
    left: space.md,
    right: space.md,
    maxWidth: 580,
    alignSelf: "center",
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    zIndex: 11,
  },
  thumbItem: { borderRadius: 6, overflow: "hidden", backgroundColor: "#FFF", position: "relative" },
  thumbNo: { position: "absolute", left: 4, bottom: 4, backgroundColor: "rgba(15,17,24,0.72)", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  thumbExamDot: { position: "absolute", top: 4, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: "#F43F5E", borderWidth: 1.5, borderColor: "#FFF" },
  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  toolsCard: { width: "100%", maxWidth: 360, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  toolsHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  toolsGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  toolTile: { width: "31%", flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 14, borderRadius: radius.md },
  origSlideLabel: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2 },
  origSlideBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  origExamDotPill: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: radius.pill },
  slideStripBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  slideStripChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    position: "relative",
  },
  stripExamDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#FF3B30" },
  pagedModeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  biSlideFooter: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    paddingBottom: space.md,
  },
  biSlideNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  biSlideNextBtn: { flex: 1, justifyContent: "space-between" },
  sideTrHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  sideTrToggle: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  sideTrCard: { padding: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  sideTrActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6, marginTop: 8 },
  sideTrChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  liveRecPill: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    zIndex: 12,
  },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#FF3B30" },
  recStarBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  recStopBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
});
