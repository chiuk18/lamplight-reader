// Works with no server: built-in sample document + full local PDF upload & study in-browser/on-device.
import "expo-sqlite/localStorage/install";
import type { Backend, ChatMessage, DocSummary, PageData, PageText } from "./backend";
import { DEMO_EXPLANATIONS } from "./demo/explanations";
import { demoRecallPlan } from "./demo/recall";
import { demoPassage } from "./demo/passages";
import { DEMO_SLIDES_ID, SLIDE_DOC_MAP, SLIDE_EXPLANATIONS, SLIDE_PAGES, SLIDE_PASSAGES, SLIDE_RECALL } from "./demo/slides";
import pagesJson from "./demo/pages.json";
import { getDemoProOverride } from "./subscription";
import { chatWithGemini, explainPageWithGemini, getStoredGeminiKey, translateBatch, translateText } from "./liveTranslate";
import {
  deletePersistedDoc,
  loadAllPersistedDocs,
  loadAllPersistedExplanations,
  savePersistedDoc,
  savePersistedExplanation,
} from "./localPdfStore";
import { paragraphsOf } from "../../supabase/functions/_shared/paragraphs.ts";
import { detectDocKind } from "../../supabase/functions/_shared/prompts.ts";
import { joinItems } from "../../supabase/functions/_shared/text.ts";
import {
  cardsFromGrade,
  DEFAULT_PROGRESS,
  type Flashcard,
  gradeByKeywords,
  gradeCloze,
  nextLevel,
  reviewSchedule,
  reviewScheduleByRating,
  type RecallLevel,
  type RecallPlan,
  type RecallSection,
  type ReviewRating,
  type SectionProgress,
} from "../../supabase/functions/_shared/recall.ts";
import { PLAN_LIMITS } from "../../supabase/functions/_shared/limits.ts";
import type { DocMap, Highlight, Lang, PageExplanation, Term, TextItem } from "../../supabase/functions/_shared/types.ts";

const PROGRESS_KEY = "demo.recall.progress.v2";
const DEMO_START: RecallLevel[] = [1, 2, 3, 4];
const CARDS_KEY = "demo.recall.cards";
const TITLE_KEY = "demo.doc.title";
const SLIDES_TITLE_KEY = "demo.slides.title";
const CHAT_KEY = "demo.chat.history";

function readJSON<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // best effort
  }
}

const IMAGES = [
  require("../../assets/demo/page-1.jpg"),
  require("../../assets/demo/page-2.jpg"),
  require("../../assets/demo/page-3.jpg"),
  require("../../assets/demo/page-4.jpg"),
];

const SLIDE_IMAGES = [
  require("../../assets/demo/slide-1.jpg"),
  require("../../assets/demo/slide-2.jpg"),
  require("../../assets/demo/slide-3.jpg"),
  require("../../assets/demo/slide-4.jpg"),
];

export const DEMO_ID = "demo-spacing";
export { DEMO_SLIDES_ID };

function demoTitle(): string {
  try {
    return localStorage.getItem(TITLE_KEY) || "Spacing Out Study Sessions";
  } catch {
    return "Spacing Out Study Sessions";
  }
}

function demoSlidesTitle(): string {
  try {
    return localStorage.getItem(SLIDES_TITLE_KEY) || "Valuing Bonds & Yield Curves (재무관리 슬라이드)";
  } catch {
    return "Valuing Bonds & Yield Curves (재무관리 슬라이드)";
  }
}

function demoDoc(): DocSummary {
  return {
    thumb: IMAGES[0],
    id: DEMO_ID,
    title: demoTitle(),
    pageCount: pagesJson.length,
    status: "ready",
    createdAt: "2026-12-21T00:00:00.000Z",
    demo: true,
    docKind: "paper",
  };
}

function demoSlidesDoc(): DocSummary {
  return {
    thumb: SLIDE_IMAGES[0],
    id: DEMO_SLIDES_ID,
    title: demoSlidesTitle(),
    pageCount: SLIDE_PAGES.length,
    status: "ready",
    createdAt: "2026-12-29T09:00:00.000Z",
    demo: true,
    docKind: "slide",
  };
}

export const DEMO_PAGES: PageData[] = pagesJson.map((p, i) => ({
  pageNo: p.page_no,
  image: IMAGES[i],
  width: p.width,
  height: p.height,
  text: p.text,
  items: p.items as TextItem[],
}));

export const DEMO_SLIDE_PAGES: PageData[] = SLIDE_PAGES.map((p, i) => ({
  pageNo: p.page_no,
  image: SLIDE_IMAGES[i],
  width: p.width,
  height: p.height,
  text: p.text,
  items: p.items,
}));

export const DEMO_DOC_MAP: DocMap = {
  title: "Spacing Out Study Sessions",
  summary:
    "Reviews why distributing practice over time (the spacing effect) reliably outperforms massed cramming for long-term retention, explains the cognitive mechanisms behind effortful retrieval, summarizes optimal inter-study intervals from Cepeda et al. (2008), and highlights practical classroom and self-study schedules.",
  outline: [
    { page: 1, heading: "1. Introduction & The Spacing Effect" },
    { page: 2, heading: "2. Why Forgetting Helps Retrieval Strength" },
    { page: 3, heading: "3. Choosing the Optimal Study Gap" },
    { page: 4, heading: "4. Practical Limits & Classroom Takeaway" },
  ],
  snippets: pagesJson.map((p) => p.text.slice(0, 200)),
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const CHAT_SUGGESTIONS: Record<Lang, string[]> = {
  ko: ["이 페이지 한 줄로 요약해 줘", "예시 하나만 더 들어 줘", "제일 중요한 문장이 뭐야?"],
  en: ["Sum up this page in one line", "Give me one more example", "What is the key sentence?"],
};

export const CHAT_SUGGESTIONS_SLIDE: Record<Lang, string[]> = {
  ko: ["이 그림·그래프 쉽게 해석해 줘", "생략된 논리·유추 과정 알려 줘", "수식·숫자 계산 단계별로 풀어 줘", "시험에 어떻게 나올까?"],
  en: ["Explain this chart/diagram simply", "Fill in the omitted logic", "Walk through the formula & numbers", "What's the likely exam trap?"],
};

// In-memory store for locally uploaded PDFs during a demo/offline session
interface LocalDoc {
  summary: DocSummary;
  fileHash: string;
  pages: PageData[];
  docMap: DocMap | null;
  chat: ChatMessage[];
}

const localDocs = new Map<string, LocalDoc>();
const localDocListeners = new Map<string, Set<() => void>>();
const localExpCache = new Map<string, PageExplanation>();
let hydratePromise: Promise<void> | null = null;

function ensureHydrated(): Promise<void> {
  if (!hydratePromise) {
    hydratePromise = (async () => {
      const [docs, exps] = await Promise.all([loadAllPersistedDocs(), loadAllPersistedExplanations()]);
      for (const d of docs) {
        if (!localDocs.has(d.id)) {
          localDocs.set(d.id, {
            summary: d.summary,
            fileHash: d.fileHash,
            pages: d.pages,
            docMap: d.docMap,
            chat: d.chat ?? [],
          });
        }
      }
      for (const item of exps) {
        if (!localExpCache.has(item.key)) localExpCache.set(item.key, item.value);
      }
    })();
  }
  return hydratePromise;
}

function persistLocalDoc(id: string, immediate = false) {
  const d = localDocs.get(id);
  if (!d) return;
  void savePersistedDoc(
    {
      id,
      summary: d.summary,
      fileHash: d.fileHash,
      pages: d.pages,
      docMap: d.docMap,
      chat: d.chat,
      updatedAt: new Date().toISOString(),
    },
    immediate,
  );
}

export function clearLocalAiCache() {
  localExpCache.clear();
}

function expCacheKey(docId: string, pageNo: number, lang: Lang, hasGemini: boolean): string {
  return `${docId}:${pageNo}:${lang}:${hasGemini ? "g" : "t"}`;
}

export function subscribeLocalDoc(docId: string, fn: () => void): () => void {
  let set = localDocListeners.get(docId);
  if (!set) {
    set = new Set();
    localDocListeners.set(docId, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
    if (set && set.size === 0) localDocListeners.delete(docId);
  };
}

function notifyLocalDoc(docId: string) {
  const set = localDocListeners.get(docId);
  if (!set) return;
  for (const fn of set) fn();
}

function buildLocalDocMap(title: string, pages: PageData[]): DocMap {
  const outline: Array<{ page: number; heading: string }> = [];
  for (const p of pages) {
    const paras = paragraphsOf(p.items);
    for (const para of paras) {
      if (para.heading && para.text.length >= 3 && para.text.length <= 90) {
        outline.push({ page: p.pageNo, heading: para.text });
        if (outline.length >= 30) break;
      }
    }
    if (outline.length >= 30) break;
  }
  const firstText = (pages[0]?.text ?? "").replace(/\s+/g, " ").trim();
  const sentences = firstText.split(/(?<=[.!?])\s+/).filter((s) => s.length > 25);
  const summary = sentences.slice(0, 3).join(" ").slice(0, 420) || `${title} (${pages.length}쪽)`;
  return {
    title,
    summary,
    outline: outline.length ? outline : pages.map((p) => ({ page: p.pageNo, heading: `Page ${p.pageNo}` })).slice(0, 20),
    snippets: pages.map((p) => p.text.slice(0, 200)),
  };
}

function imageUriOf(img?: PageData["image"]): string | undefined {
  return img && typeof img === "object" && "uri" in img ? img.uri : undefined;
}

async function buildLiveLocalExplanation(doc: LocalDoc, pageNo: number, lang: Lang): Promise<PageExplanation> {
  const geminiKey = getStoredGeminiKey();
  const ck = expCacheKey(doc.summary.id, pageNo, lang, !!geminiKey);
  const cached = localExpCache.get(ck);
  if (cached) return cached;

  const p = doc.pages.find((x) => x.pageNo === pageNo);
  const text = (p?.text ?? "").replace(/\s+/g, " ").trim();

  // 1) Optional direct Gemini 2.5 Flash Vision tutor when user saved a free Gemini API key in Settings
  if (geminiKey) {
    const rich = await explainPageWithGemini({
      apiKey: geminiKey,
      pageNo,
      pageCount: doc.pages.length,
      docKind: doc.summary.docKind ?? detectDocKind(doc.pages),
      text,
      imageDataUri: imageUriOf(p?.image),
      lang,
    });
    if (rich) {
      localExpCache.set(ck, rich);
      void savePersistedExplanation(ck, rich);
      return rich;
    }
  }

  // 2) Zero-setup automatic Korean translation (fast single batched call per slide)
  const allParas = p ? paragraphsOf(p.items).filter((x) => x.text.trim().length >= 8) : [];
  const bodyParas = allParas.filter((x) => !x.heading && x.text.trim().length >= 16);
  const bulletsSrc = (bodyParas.length ? bodyParas : allParas).slice(0, 4).map((x) => x.text.trim().slice(0, 260));
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().split(/\s+/).length >= 4);

  const gistSrc =
    bulletsSrc[0] ||
    sentences[0]?.slice(0, 200) ||
    allParas[0]?.text.slice(0, 180) ||
    "";

  const hlSources: Array<{ phrase: string; full: string; kind: Highlight["kind"] }> = [];
  const kinds: Highlight["kind"][] = ["claim", "definition", "result"];
  const hlPool = sentences.length ? sentences : bulletsSrc;
  for (let i = 0; i < Math.min(3, hlPool.length); i++) {
    const full = hlPool[i].trim();
    const words = full.split(/\s+/).slice(0, 14).join(" ");
    if (words.split(/\s+/).length >= 3) {
      hlSources.push({ phrase: words, full: full.slice(0, 220), kind: kinds[i % kinds.length] });
    }
  }

  const termMatches = Array.from(new Set((text.match(/\b[A-Z][a-zA-Z-]{3,}(?:\s+[A-Z][a-zA-Z-]{2,})?\b/g) ?? []).slice(0, 16)))
    .filter((w) => !/^(Slide|Page|Topic|Figure|Table|Chapter|Section|Note|Example|Summary|Introduction)$/i.test(w))
    .slice(0, 4);

  let gist = gistSrc || (lang === "ko" ? `${pageNo}쪽 원문 슬라이드를 확인해 보세요.` : `Review slide ${pageNo}.`);
  let bulletsOut = bulletsSrc;
  let hlNotes = hlSources.map((h) => h.full);
  let termMeanings = termMatches.map(() => (lang === "ko" ? `${pageNo}쪽 핵심 개념` : `Key term on page ${pageNo}`));

  if (lang === "ko") {
    const batch: string[] = [];
    const gistIdx = gistSrc ? batch.push(gistSrc) - 1 : -1;
    const bulletIdxs = bulletsSrc.map((b) => batch.push(b) - 1);
    const hlIdxs = hlSources.map((h) => batch.push(h.full) - 1);
    const termIdxs = termMatches.map((t) => batch.push(t) - 1);

    if (batch.length > 0) {
      const tr = await translateBatch(batch, "ko");
      if (gistIdx >= 0 && tr[gistIdx]) gist = tr[gistIdx];
      bulletsOut = bulletIdxs.map((idx, i) => tr[idx] || bulletsSrc[i]);
      hlNotes = hlIdxs.map((idx, i) => tr[idx] || hlSources[i].full);
      termMeanings = termIdxs.map((idx, i) => {
        const ko = (tr[idx] || "").trim();
        return ko && ko.toLowerCase() !== termMatches[i].toLowerCase() ? ko : `${pageNo}쪽 핵심 전공 용어`;
      });
    }
  }

  const highlights: Highlight[] = hlSources.map((h, i) => ({
    phrase: h.phrase,
    kind: h.kind,
    note: hlNotes[i] || h.full,
  }));

  const terms: Term[] = termMatches.map((t, i) => ({
    term: t,
    meaning: termMeanings[i],
  }));

  const simple =
    bulletsOut.length > 0
      ? bulletsOut.map((b) => `• ${b}`).join("\n\n")
      : lang === "ko"
        ? "이 슬라이드는 그림·도표 위주이거나 텍스트가 적습니다. 왼쪽 원문 슬라이드를 함께 확인해 주세요."
        : "This slide is mostly figures or diagrams. Check the original slide.";

  const context =
    pageNo === 1
      ? lang === "ko"
        ? `전체 ${doc.pages.length}장 중 1번째 슬라이드입니다.`
        : `Slide 1 of ${doc.pages.length}.`
      : lang === "ko"
        ? `${pageNo - 1}쪽에서 이어지는 내용입니다.${pageNo < doc.pages.length ? ` 다음은 ${pageNo + 1}쪽입니다.` : " 마지막 페이지입니다."}`
        : `Follows from p.${pageNo - 1}.${pageNo < doc.pages.length ? ` Next: p.${pageNo + 1}.` : " Final page."}`;

  const result: PageExplanation = {
    importance: pageNo === 1 ? 5 : 3,
    gist,
    simple,
    context,
    example: "",
    terms,
    highlights,
  };
  localExpCache.set(ck, result);
  void savePersistedExplanation(ck, result);
  return result;
}

function buildLocalRecallPlan(doc: LocalDoc, lang: Lang): RecallPlan {
  const sections: RecallSection[] = [];
  const step = Math.max(1, Math.ceil(doc.pages.length / 4));
  for (let start = 0; start < doc.pages.length; start += step) {
    const chunk = doc.pages.slice(start, start + step);
    const pageNums = chunk.map((p) => p.pageNo);
    const firstHeading =
      doc.docMap?.outline.find((o) => pageNums.includes(o.page))?.heading ||
      (lang === "ko" ? `파트 ${sections.length + 1} (${pageNums[0]}~${pageNums[pageNums.length - 1]}쪽)` : `Part ${sections.length + 1} (p.${pageNums[0]}–${pageNums[pageNums.length - 1]})`);

    const cloze: RecallSection["cloze"] = [];
    const points: RecallSection["points"] = [];

    for (const p of chunk) {
      const sents = p.text
        .replace(/\s+/g, " ")
        .split(/(?<=[.!?])\s+/)
        .filter((s) => s.length >= 40 && s.length <= 220);
      for (const s of sents.slice(0, 2)) {
        const words = s.match(/\b[A-Za-z]{5,}\b/g) ?? [];
        const answer = words.sort((a, b) => b.length - a.length)[0];
        if (answer && cloze.length < 3) {
          cloze.push({ sentence: s, answer, page: p.pageNo });
        }
        if (points.length < 3) {
          const kw = words.slice(0, 3);
          points.push({
            id: `lp${sections.length}_${points.length}`,
            cue: lang === "ko" ? `${p.pageNo}쪽에서 "${answer ?? "핵심 개념"}"에 대해 설명한 내용은?` : `What does page ${p.pageNo} say about "${answer ?? "the main point"}"?`,
            text: s,
            keywords: kw.length ? kw : [s.slice(0, 12)],
            page: p.pageNo,
            quote: s.slice(0, 80),
          });
        }
      }
    }

    if (points.length === 0) {
      points.push({
        id: `lp${sections.length}_0`,
        cue: lang === "ko" ? `${firstHeading}의 핵심 내용을 떠올려 보세요.` : `Recall the main point of ${firstHeading}.`,
        text: chunk[0]?.text.slice(0, 180) || firstHeading,
        keywords: [firstHeading.slice(0, 10)],
        page: pageNums[0],
        quote: "",
      });
    }
    sections.push({ title: firstHeading, pages: pageNums, cloze, points });
  }
  return { title: doc.summary.title, sections };
}

function demoAnswer(id: string, page: number, lang: Lang, message: string, local?: LocalDoc): string {
  if (local) {
    const p = local.pages.find((x) => x.pageNo === page);
    const snippet = (p?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 260);
    return lang === "ko"
      ? `**${page}쪽 원문 발췌**\n\n> ${snippet || "(이미지·도표 위주 슬라이드)"}\n\n로컬 미리보기 모드입니다. Supabase + Claude API를 연결하면 이 슬라이드 이미지와 텍스트를 Vision으로 직접 읽고 그래프 해석·생략된 논리 유추까지 실시간으로 답해 드려요.`
      : `**Page ${page} excerpt**\n\n> ${snippet || "(Visual/diagram slide)"}\n\nConnect Supabase + Claude API for live Vision Q&A.`;
  }
  const isSlides = id === DEMO_SLIDES_ID;
  const e = isSlides ? SLIDE_EXPLANATIONS[page]?.[lang] : DEMO_EXPLANATIONS[page - 1]?.[lang];
  if (!e) return "";
  const q = /^(?:이 문단에 대해|About this paragraph): "([\s\S]+?)…?"\n\n/.exec(message);
  if (q && !isSlides) return demoPassage(q[1], "explain", lang);

  if (isSlides) {
    const ss = CHAT_SUGGESTIONS_SLIDE[lang];
    if (message === ss[0] || /그림|그래프|표|chart|diagram|graph/i.test(message)) {
      return `**${lang === "ko" ? `슬라이드 ${page} · 그림·도표 쉽게 읽기` : `Slide ${page} · Visual Guide`}**\n\n${e.visualGuide || e.simple}`;
    }
    if (message === ss[1] || /생략|논리|유추|왜|logic|why/i.test(message)) {
      return `**${lang === "ko" ? "교수님이 생략한 행간 · 유추 포인트" : "Omitted Logic & Intuition"}**\n\n${e.hiddenLogic || e.simple}`;
    }
    if (message === ss[2] || /수식|계산|숫자|공식|formula|calc/i.test(message)) {
      return `**${lang === "ko" ? "수식·계산 단계별 풀이" : "Formula & Calculation Steps"}**\n\n${e.formulaSteps || e.simple}`;
    }
    if (message === ss[3] || /시험|함정|exam|quiz|trap/i.test(message)) {
      return `**${lang === "ko" ? "시험·복습 핵심 포인트" : "Exam & Review Takeaway"}**\n\n${e.examPoint || e.gist}`;
    }
    return lang === "ko"
      ? `**슬라이드 ${page} 핵심 정리**\n\n- **한 줄 결론**: ${e.gist}\n- **그림 읽기**: ${e.visualGuide || e.simple}\n- **생략된 행간**: ${e.hiddenLogic || e.context}`
      : `**Slide ${page} Tutor Breakdown**\n\n- **Gist**: ${e.gist}\n- **Visual**: ${e.visualGuide || e.simple}\n- **Omitted logic**: ${e.hiddenLogic || e.context}`;
  }

  const s = CHAT_SUGGESTIONS[lang];
  if (message === s[0]) return `**${lang === "ko" ? `${page}쪽 핵심 요약` : `Page ${page} summary`}**\n\n${e.gist}`;
  if (message === s[1]) return `**${lang === "ko" ? "추가 예시" : "Example"}**\n\n${e.example}`;
  if (message === s[2] && e.highlights[0]) return `> "${e.highlights[0].phrase}"\n\n${e.highlights[0].note}`;
  return lang === "ko"
    ? `체험 모드에서는 예시 문서의 **${page}쪽 핵심 해설**을 기반으로 답해 드려요.\n\n- **핵심**: ${e.gist}\n- **연결**: ${e.context || `${page}쪽의 핵심 내용을 앞뒤 맥락과 함께 정리해 보세요.`}\n\n서버를 연결하면 어떤 PDF든 실시간 Claude AI 튜터와 자유롭게 대화할 수 있어요.`
    : `In demo mode I answer using the curated notes for **page ${page}**:\n\n- **Gist**: ${e.gist}\n- **Context**: ${e.context}\n\nConnect Supabase + Claude to ask open-ended questions on any PDF.`;
}

export function createDemoBackend(): Backend {
  return {
    kind: "demo",
    async listDocuments() {
      await ensureHydrated();
      const locals = Array.from(localDocs.values())
        .map((d) => d.summary)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return [...locals, demoSlidesDoc(), demoDoc()];
    },
    async getDocument(id) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) {
        return { doc: local.summary, pages: local.pages, docMap: local.docMap };
      }
      if (id === DEMO_SLIDES_ID) {
        return { doc: demoSlidesDoc(), pages: DEMO_SLIDE_PAGES, docMap: { ...SLIDE_DOC_MAP, title: demoSlidesTitle() } };
      }
      return { doc: demoDoc(), pages: DEMO_PAGES, docMap: { ...DEMO_DOC_MAP, title: demoTitle() } };
    },
    async peekExplanation(id, page, lang) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) {
        const ck = expCacheKey(id, page, lang, !!getStoredGeminiKey());
        return localExpCache.get(ck) ?? null;
      }
      if (id === DEMO_SLIDES_ID) return SLIDE_EXPLANATIONS[page]?.[lang] ?? null;
      return DEMO_EXPLANATIONS[page - 1]?.[lang] ?? null;
    },
    async getExplanation(id, page, lang) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) return buildLiveLocalExplanation(local, page, lang);
      await wait(120);
      if (id === DEMO_SLIDES_ID) return SLIDE_EXPLANATIONS[page]?.[lang] ?? SLIDE_EXPLANATIONS[1][lang];
      return DEMO_EXPLANATIONS[page - 1][lang];
    },
    async chatHistory(id) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) return [...local.chat];
      return readJSON<ChatMessage[]>(`${CHAT_KEY}.${id}`, id === DEMO_ID ? readJSON<ChatMessage[]>(CHAT_KEY, []) : []);
    },
    async chat(id, page, lang, message, cropImageUri) {
      await ensureHydrated();
      const local = localDocs.get(id);
      let reply: string;
      const geminiKey = getStoredGeminiKey();
      if (local) {
        const p = local.pages.find((x) => x.pageNo === page);
        const visionImg = cropImageUri || imageUriOf(p?.image);
        if (geminiKey) {
          const ai = await chatWithGemini({
            apiKey: geminiKey,
            pageNo: page,
            text: p?.text ?? "",
            imageDataUri: visionImg,
            question: cropImageUri
              ? `${lang === "ko" ? "[사용자가 슬라이드에서 직접 캡처한 그래프·수식·표 영역 이미지입니다. 이 이미지 내용을 중심으로 쉽게 해석해 주세요]\n" : "[Cropped region from slide — explain this visual clearly]\n"}${message}`
              : message,
            lang,
          });
          if (ai) {
            reply = ai;
          } else {
            const snippet = (p?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 320);
            const ko = lang === "ko" && snippet ? await translateText(snippet, "ko") : snippet;
            reply =
              lang === "ko"
                ? `**${page}쪽 번역 요약**\n\n${ko || "(텍스트가 적은 그림 슬라이드입니다)"}\n\nGemini 응답이 지연되었어요. 설정에서 API 키를 확인한 뒤 다시 질문해 주세요.`
                : `**Page ${page} excerpt**\n\n${snippet || "(Diagram slide)"}`;
          }
        } else {
          const snippet = (p?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 380);
          const translated = lang === "ko" && snippet ? await translateText(snippet, "ko") : snippet;
          reply =
            lang === "ko"
              ? `**${page}쪽 ${cropImageUri ? "선택 영역 · " : ""}핵심 번역**\n\n${translated || "(이미지·도표 위주 슬라이드예요)"}\n\n설정에서 무료 **Gemini API 키**를 한 번만 넣어두면 방금 캡처한 그림·그래프·수식 이미지를 Vision AI가 직접 보고 정밀하게 해석해 줘요.`
              : `**Page ${page} summary**\n\n${snippet || "(Visual/diagram slide)"}\n\nAdd a free Gemini API key in Settings to unlock live multimodal Vision Q&A on cropped figures.`;
        }
        local.chat.push({ role: "user", content: message, pageNo: page }, { role: "assistant", content: reply, pageNo: page });
        persistLocalDoc(id);
      } else if (geminiKey && cropImageUri) {
        const ai = await chatWithGemini({
          apiKey: geminiKey,
          pageNo: page,
          text: "",
          imageDataUri: cropImageUri,
          question: message,
          lang,
        });
        reply = ai || demoAnswer(id, page, lang, message);
        const k = `${CHAT_KEY}.${id}`;
        const history = readJSON<ChatMessage[]>(k, []);
        history.push({ role: "user", content: message, pageNo: page }, { role: "assistant", content: reply, pageNo: page });
        writeJSON(k, history);
      } else {
        await wait(240);
        reply = demoAnswer(id, page, lang, message);
        const k = `${CHAT_KEY}.${id}`;
        const history = readJSON<ChatMessage[]>(k, []);
        history.push({ role: "user", content: message, pageNo: page }, { role: "assistant", content: reply, pageNo: page });
        writeJSON(k, history);
      }
      return reply;
    },
    async clearChat(id) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) {
        local.chat = [];
        persistLocalDoc(id, true);
        return;
      }
      writeJSON(`${CHAT_KEY}.${id}`, []);
      if (id === DEMO_ID) writeJSON(CHAT_KEY, []);
    },
    async renameDocument(id, title) {
      await ensureHydrated();
      const clean = title.trim().slice(0, 200);
      if (!clean) return;
      const local = localDocs.get(id);
      if (local) {
        local.summary.title = clean;
        if (local.docMap) local.docMap.title = clean;
        persistLocalDoc(id, true);
        return;
      }
      try {
        localStorage.setItem(id === DEMO_SLIDES_ID ? SLIDES_TITLE_KEY : TITLE_KEY, clean);
      } catch {
        // best effort
      }
    },
    async passage(id, page, lang, text, mode) {
      await ensureHydrated();
      const local = localDocs.get(id);
      if (local) {
        const geminiKey = getStoredGeminiKey();
        if (geminiKey && mode === "explain") {
          const p = local.pages.find((x) => x.pageNo === page);
          const ai = await chatWithGemini({
            apiKey: geminiKey,
            pageNo: page,
            text: p?.text ?? text,
            imageDataUri: imageUriOf(p?.image),
            question: lang === "ko" ? `다음 문장을 대학생 눈높이로 쉽게 설명해 줘:\n"${text}"` : `Explain this passage simply:\n"${text}"`,
            lang,
          });
          if (ai) return ai;
        }
        return await translateText(text, lang);
      }
      await wait(160);
      if (id === DEMO_SLIDES_ID) {
        const pageTr = SLIDE_PASSAGES[page]?.[lang];
        const hit = pageTr?.items.find((x) => text.toLowerCase().includes(SLIDE_PAGES[page - 1]?.items[x.index]?.s.slice(0, 14).toLowerCase() ?? ""));
        if (hit) return mode === "translate" ? hit.translation : hit.explanation;
        return SLIDE_EXPLANATIONS[page]?.[lang]?.hiddenLogic || SLIDE_EXPLANATIONS[page]?.[lang]?.gist || "";
      }
      return demoPassage(text, mode, lang);
    },
    async getPageTranslation(id, page, lang, paragraphs) {
      await ensureHydrated();
      if (localDocs.has(id)) {
        const translated = lang === "ko" ? await translateBatch(paragraphs, "ko") : paragraphs;
        return {
          page,
          lang,
          items: paragraphs.map((text, index) => ({
            index,
            translation: translated[index] || text,
            explanation: "",
          })),
        };
      }
      if (id === DEMO_SLIDES_ID) {
        const preset = SLIDE_PASSAGES[page]?.[lang];
        if (preset) return preset;
      }
      return {
        page,
        lang,
        items: paragraphs.map((text, index) => ({
          index,
          translation: demoPassage(text, "translate", lang),
          explanation: demoPassage(text, "explain", lang),
        })),
      };
    },
    // Local in-browser / on-device PDF upload in Demo mode (persisted in IndexedDB!)
    async startUpload(input) {
      await ensureHydrated();
      for (const [id, d] of localDocs.entries()) {
        if (d.fileHash === input.fileHash && d.summary.status === "ready") {
          return { documentId: id, existing: true, status: "ready" };
        }
      }
      const id = `local-${Date.now()}`;
      localDocs.set(id, {
        summary: {
          id,
          title: input.title,
          pageCount: input.pageCount,
          status: "uploading",
          createdAt: new Date().toISOString(),
        },
        fileHash: input.fileHash,
        pages: [],
        docMap: null,
        chat: [],
      });
      return { documentId: id, existing: false, status: "uploading" };
    },
    async uploadPageText(documentId, p: PageText) {
      const d = localDocs.get(documentId);
      if (!d) return;
      const { text } = joinItems(p.items);
      const existing = d.pages.find((x) => x.pageNo === p.pageNo);
      if (existing) {
        existing.width = p.width;
        existing.height = p.height;
        existing.text = text;
        existing.items = p.items;
      } else {
        d.pages.push({ pageNo: p.pageNo, image: { uri: "" }, width: p.width, height: p.height, text, items: p.items });
        d.pages.sort((a, b) => a.pageNo - b.pageNo);
      }
    },
    async uploadPageImage(documentId, pageNo, jpegBase64) {
      const d = localDocs.get(documentId);
      if (!d) return;
      const uri = `data:image/jpeg;base64,${jpegBase64}`;
      const p = d.pages.find((x) => x.pageNo === pageNo);
      if (p) p.image = { uri };
      if (pageNo === 1) d.summary.thumb = { uri };
      notifyLocalDoc(documentId);
      persistLocalDoc(documentId);
    },
    async prepare(documentId) {
      const d = localDocs.get(documentId);
      if (!d) return;
      d.docMap = buildLocalDocMap(d.summary.title, d.pages);
      d.summary.docKind = detectDocKind(d.pages);
      d.summary.status = "ready";
      notifyLocalDoc(documentId);
      persistLocalDoc(documentId, true);
    },
    async recallPlan(id, lang) {
      await ensureHydrated();
      await wait(180);
      const local = localDocs.get(id);
      const plan = local ? buildLocalRecallPlan(local, lang) : id === DEMO_SLIDES_ID ? SLIDE_RECALL[lang] : demoRecallPlan(lang);
      const key = id === DEMO_ID ? PROGRESS_KEY : `${PROGRESS_KEY}.${id}`;
      const saved = readJSON<Record<number, SectionProgress>>(key, {});
      return {
        plan,
        progress: plan.sections.map((_, i) => saved[i] ?? { ...DEFAULT_PROGRESS, level: id === DEMO_ID ? DEMO_START[i] ?? 1 : 1 }),
      };
    },
    async gradeRecall(id, lang, section, level, answer) {
      await ensureHydrated();
      await wait(level === 1 ? 220 : 520);
      const local = localDocs.get(id);
      const plan = local ? buildLocalRecallPlan(local, lang) : id === DEMO_SLIDES_ID ? SLIDE_RECALL[lang] : demoRecallPlan(lang);
      const sec = plan.sections[section];
      const grade = level === 1 ? gradeCloze(sec, answer.blanks ?? [], lang) : gradeByKeywords(sec, answer, level, lang);
      const key = id === DEMO_ID ? PROGRESS_KEY : `${PROGRESS_KEY}.${id}`;
      const saved = readJSON<Record<number, SectionProgress>>(key, {});
      const prev = saved[section] ?? { ...DEFAULT_PROGRESS, level: id === DEMO_ID ? DEMO_START[section] ?? 1 : 1 };
      const next = nextLevel(level, grade.score);
      saved[section] = { level: next, lastScore: grade.score, attempts: prev.attempts + 1, at: new Date().toISOString() };
      writeJSON(key, saved);
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      let added = 0;
      const nowISO = new Date().toISOString();
      for (const c of cardsFromGrade(sec, grade)) {
        if (cards.some((x) => x.documentId === id && x.front === c.front)) continue;
        cards.push({ id: `demo-card-${Date.now()}-${added}`, documentId: id, ...c, box: 1, dueAt: nowISO, createdAt: nowISO });
        added++;
      }
      writeJSON(CARDS_KEY, cards);
      return { grade, nextLevel: next, cardsAdded: added };
    },
    async cards(documentId) {
      const list = readJSON<Flashcard[]>(CARDS_KEY, []);
      const filtered = documentId ? list.filter((c) => c.documentId === documentId) : list;
      return filtered.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    },
    async addCard(documentId, card) {
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      const docId = documentId || DEMO_ID;
      const existing = cards.find((x) => x.documentId === docId && x.front === card.front.trim());
      if (existing) return existing;
      const nowISO = new Date().toISOString();
      const created: Flashcard = {
        id: `demo-card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        documentId: docId,
        front: card.front.trim().slice(0, 600),
        back: card.back.trim().slice(0, 600),
        page: Math.max(1, card.page || 1),
        quote: card.quote.trim().slice(0, 500),
        box: 1,
        dueAt: nowISO,
        createdAt: nowISO,
      };
      cards.unshift(created);
      writeJSON(CARDS_KEY, cards);
      return created;
    },
    async updateCard(cardId, patch) {
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      const c = cards.find((x) => x.id === cardId);
      if (!c) return;
      c.front = patch.front.trim().slice(0, 600);
      c.back = patch.back.trim().slice(0, 600);
      writeJSON(CARDS_KEY, cards);
    },
    async reviewCard(cardId, known, rating?: ReviewRating) {
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      const c = cards.find((x) => x.id === cardId);
      if (!c) return;
      const next = rating ? reviewScheduleByRating(c.box, rating, new Date()) : reviewSchedule(c.box, known, new Date());
      c.box = next.box;
      c.dueAt = next.dueAt;
      writeJSON(CARDS_KEY, cards);
    },
    async removeCard(cardId) {
      writeJSON(CARDS_KEY, readJSON<Flashcard[]>(CARDS_KEY, []).filter((x) => x.id !== cardId));
    },
    async deleteDocument(id) {
      await ensureHydrated();
      if (localDocs.has(id)) localDocs.delete(id);
      for (const k of Array.from(localExpCache.keys())) {
        if (k.startsWith(`${id}:`)) localExpCache.delete(k);
      }
      await deletePersistedDoc(id);
    },
    async usage() {
      const pro = getDemoProOverride();
      const plan = pro ? "pro" : "free";
      const l = PLAN_LIMITS[plan];
      return {
        plan,
        docsUsed: 1 + localDocs.size,
        docsLimit: l.docs,
        windowDays: l.windowDays,
        maxPages: l.maxPages,
        chatsUsed: Math.min(l.chatsPerDay, Math.floor(readJSON<ChatMessage[]>(CHAT_KEY, []).length / 2)),
        chatsLimit: l.chatsPerDay,
        passagesUsed: 0,
        passagesLimit: l.passagesPerDay,
        recallsUsed: 0,
        recallsLimit: l.recallsPerDay,
      };
    },
  };
}
