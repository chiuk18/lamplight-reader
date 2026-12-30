// Works with no server: one built-in sample document and hand-written explanations.
import "expo-sqlite/localStorage/install";
import type { Backend, ChatMessage, DocSummary, PageData } from "./backend";
import { DEMO_EXPLANATIONS } from "./demo/explanations";
import { demoRecallPlan } from "./demo/recall";
import { demoPassage } from "./demo/passages";
import pagesJson from "./demo/pages.json";
import { getDemoProOverride } from "./subscription";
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
  type ReviewRating,
  type SectionProgress,
} from "../../supabase/functions/_shared/recall.ts";
import { PLAN_LIMITS } from "../../supabase/functions/_shared/limits.ts";
import type { DocMap, Lang, TextItem } from "../../supabase/functions/_shared/types.ts";

// demo review progress and cards stay on this device
const PROGRESS_KEY = "demo.recall.progress.v2";
const DEMO_START: RecallLevel[] = [1, 2, 3, 4];
const CARDS_KEY = "demo.recall.cards";
const TITLE_KEY = "demo.doc.title";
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

export const DEMO_ID = "demo-spacing";

function demoTitle(): string {
  try {
    return localStorage.getItem(TITLE_KEY) || "Spacing Out Study Sessions";
  } catch {
    return "Spacing Out Study Sessions";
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

function demoAnswer(page: number, lang: Lang, message: string): string {
  const e = DEMO_EXPLANATIONS[page - 1]?.[lang];
  if (!e) return "";
  const s = CHAT_SUGGESTIONS[lang];
  const q = /^(?:이 문단에 대해|About this paragraph): "([\s\S]+?)…?"\n\n/.exec(message);
  if (q) return demoPassage(q[1], "explain", lang);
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
      return [demoDoc()];
    },
    async getDocument() {
      return { doc: demoDoc(), pages: DEMO_PAGES, docMap: { ...DEMO_DOC_MAP, title: demoTitle() } };
    },
    async peekExplanation(_id, page, lang) {
      return DEMO_EXPLANATIONS[page - 1]?.[lang] ?? null;
    },
    async getExplanation(_id, page, lang) {
      await wait(180);
      return DEMO_EXPLANATIONS[page - 1][lang];
    },
    async chatHistory() {
      return readJSON<ChatMessage[]>(CHAT_KEY, []);
    },
    async chat(_id, page, lang, message) {
      await wait(420);
      const reply = demoAnswer(page, lang, message);
      const history = readJSON<ChatMessage[]>(CHAT_KEY, []);
      history.push({ role: "user", content: message, pageNo: page }, { role: "assistant", content: reply, pageNo: page });
      writeJSON(CHAT_KEY, history);
      return reply;
    },
    async clearChat() {
      writeJSON(CHAT_KEY, []);
    },
    async renameDocument(_id, title) {
      const clean = title.trim().slice(0, 200);
      if (!clean) return;
      try {
        localStorage.setItem(TITLE_KEY, clean);
      } catch {
        // best effort
      }
    },
    async passage(_id, _page, lang, text, mode) {
      await wait(360);
      return demoPassage(text, mode, lang);
    },
    async recallPlan(_id, lang) {
      await wait(250);
      const plan = demoRecallPlan(lang);
      const saved = readJSON<Record<number, SectionProgress>>(PROGRESS_KEY, {});
      return { plan, progress: plan.sections.map((_, i) => saved[i] ?? { ...DEFAULT_PROGRESS, level: DEMO_START[i] ?? 1 }) };
    },
    async gradeRecall(_id, lang, section, level, answer) {
      await wait(level === 1 ? 260 : 750);
      const sec = demoRecallPlan(lang).sections[section];
      const grade = level === 1 ? gradeCloze(sec, answer.blanks ?? [], lang) : gradeByKeywords(sec, answer, level, lang);
      const saved = readJSON<Record<number, SectionProgress>>(PROGRESS_KEY, {});
      const prev = saved[section] ?? { ...DEFAULT_PROGRESS, level: DEMO_START[section] ?? 1 };
      const next = nextLevel(level, grade.score);
      saved[section] = { level: next, lastScore: grade.score, attempts: prev.attempts + 1, at: new Date().toISOString() };
      writeJSON(PROGRESS_KEY, saved);
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      let added = 0;
      const nowISO = new Date().toISOString();
      for (const c of cardsFromGrade(sec, grade)) {
        if (cards.some((x) => x.front === c.front)) continue;
        cards.push({ id: `demo-card-${Date.now()}-${added}`, documentId: DEMO_ID, ...c, box: 1, dueAt: nowISO, createdAt: nowISO });
        added++;
      }
      writeJSON(CARDS_KEY, cards);
      return { grade, nextLevel: next, cardsAdded: added };
    },
    async cards() {
      return readJSON<Flashcard[]>(CARDS_KEY, []).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    },
    async addCard(documentId, card) {
      const cards = readJSON<Flashcard[]>(CARDS_KEY, []);
      const existing = cards.find((x) => x.documentId === documentId && x.front === card.front.trim());
      if (existing) return existing;
      const nowISO = new Date().toISOString();
      const created: Flashcard = {
        id: `demo-card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        documentId: documentId || DEMO_ID,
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
    async deleteDocument() {
      // Sample document cannot be permanently removed in demo mode
    },
    async usage() {
      const pro = getDemoProOverride();
      const plan = pro ? "pro" : "free";
      const l = PLAN_LIMITS[plan];
      return {
        plan,
        docsUsed: 1,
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
