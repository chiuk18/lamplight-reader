// Leveled recall review (백지복습 with scaffolding). Shared by the app and the server.
//
// A document is split into a few sections. Each section can be recalled at one of
// four levels, from most help to none:
//   1 빈칸 채우기  headings and key sentences shown, key terms blanked
//   2 질문에 답하기 one guiding question per point (problem, method, result, limit…)
//   3 제목만 보고   only the section heading
//   4 완전 백지     only "section n of m, pages x–y"
// The level moves up after a good score and down after many misses, per section.
import { findPhrase } from "./highlights.ts";
import { normalise } from "./text.ts";
import type { Lang } from "./types.ts";

export type RecallLevel = 1 | 2 | 3 | 4;
export const LEVELS: RecallLevel[] = [1, 2, 3, 4];

export const LEVEL_TEXT: Record<Lang, Record<RecallLevel, { name: string; hint: string }>> = {
  ko: {
    1: { name: "빈칸 채우기", hint: "핵심 문장의 빈칸에 key term을 채워요" },
    2: { name: "질문에 답하기", hint: "질문마다 기억나는 대로 짧게 답해요" },
    3: { name: "제목만 보고", hint: "섹션 제목만 보고 내용을 떠올려 써요" },
    4: { name: "완전 백지", hint: "제목도 없이 이 부분에 뭐가 있었는지 써요" },
  },
  en: {
    1: { name: "Fill the blanks", hint: "Fill in the key terms in the key sentences" },
    2: { name: "Answer questions", hint: "Answer each question briefly from memory" },
    3: { name: "Heading only", hint: "Write what you remember under the heading" },
    4: { name: "Blank page", hint: "No heading. Write what this part said" },
  },
};

/** One thing a reader should be able to recall from a section. */
export interface RecallPoint {
  id: string;
  /** a question that asks for this point (level 2 and flashcard front) */
  cue: string;
  /** the point itself, in the reader's language (flashcard back) */
  text: string;
  /** words that show the point was recalled; "a|b" means a or b */
  keywords: string[];
  page: number;
  /** exact words from the page, used to jump there */
  quote: string;
  /** optional: if all these words appear, the reader likely got it backwards */
  trap?: { keywords: string[]; correction: string };
}

export interface ClozeItem {
  /** a sentence copied from the page */
  sentence: string;
  /** the key term inside the sentence that is blanked */
  answer: string;
  page: number;
}

export interface RecallSection {
  title: string;
  pages: number[];
  cloze: ClozeItem[];
  points: RecallPoint[];
}

export interface RecallPlan {
  title: string;
  sections: RecallSection[];
}

export interface RecallAnswer {
  blanks?: string[];
  answers?: string[];
  text?: string;
}

export type PointStatus = "recalled" | "missed" | "wrong";

export interface GradedItem {
  /** point id, or c0, c1… for blanks */
  id: string;
  status: PointStatus;
  /** what the reader wrote that matched, or what they got wrong */
  said?: string;
  /** short note: the correct point or answer */
  feedback: string;
}

export interface RecallGrade {
  level: RecallLevel;
  score: number;
  items: GradedItem[];
  /** one or two encouraging, specific sentences */
  summary: string;
}

export interface SectionProgress {
  level: RecallLevel;
  lastScore: number | null;
  attempts: number;
  at: string | null;
}

export interface Flashcard {
  id: string;
  documentId: string;
  front: string;
  back: string;
  page: number;
  quote: string;
  box: number;
  dueAt: string;
  createdAt: string;
}

export const GOOD_SCORE = 80;
export const POOR_SCORE = 50;

export function nextLevel(level: RecallLevel, score: number): RecallLevel {
  if (score >= GOOD_SCORE) return Math.min(4, level + 1) as RecallLevel;
  if (score < POOR_SCORE) return Math.max(1, level - 1) as RecallLevel;
  return level;
}

export function clampLevel(n: unknown): RecallLevel {
  const v = Math.round(Number(n));
  return (v >= 1 && v <= 4 ? v : 1) as RecallLevel;
}

export const DEFAULT_PROGRESS: SectionProgress = { level: 1, lastScore: null, attempts: 0, at: null };

// ---------- matching ----------

/** Lower case, no accents/punctuation, single spaces. Keeps Hangul. */
export function fold(s: string): string {
  return normalise(s.normalize("NFKC")).norm.replace(/[^\p{L}\p{N}\s%]/gu, " ").replace(/\s+/g, " ").trim();
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return dp[b.length];
}

/** Is a typed blank close enough to the answer? Allows small typos and plural s. */
export function blankMatches(typed: string, answer: string): boolean {
  const t = fold(typed);
  const a = fold(answer);
  if (!t || !a) return false;
  if (t === a) return true;
  const strip = (s: string) => s.replace(/(es|s)\b/g, "");
  if (strip(t) === strip(a)) return true;
  const allowed = a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2;
  return editDistance(t, a) <= allowed;
}

/** Does the text contain the keyword (any of its "a|b" forms)? */
export function hasKeyword(text: string, keyword: string): boolean {
  const t = ` ${fold(text)} `;
  return keyword.split("|").some((k) => {
    const f = fold(k);
    if (!f) return false;
    // Hangul attaches particles, so match inside words; Latin needs a word start
    return /[\uAC00-\uD7A3]/.test(f) ? t.includes(f) : t.includes(` ${f}`);
  });
}

// ---------- the blanked sentence ----------

/** Split a cloze sentence into [before, answer, after]. */
export function clozeParts(item: ClozeItem): [string, string, string] {
  const at = findPhrase(item.sentence, item.answer);
  if (!at) return [item.sentence, item.answer, ""];
  return [item.sentence.slice(0, at[0]), item.sentence.slice(at[0], at[1]), item.sentence.slice(at[1])];
}

// ---------- grading ----------

function scoreOf(items: GradedItem[]): number {
  if (!items.length) return 0;
  return Math.round((100 * items.filter((i) => i.status === "recalled").length) / items.length);
}

function summaryFor(lang: Lang, score: number, level: RecallLevel): string {
  const up = nextLevel(level, score);
  if (lang === "ko") {
    if (up > level) return `${score}점이에요. 잘 기억하고 있어요. 다음엔 ${LEVEL_TEXT.ko[up].name}로 한 단계 올려 볼게요.`;
    if (up < level) return `${score}점이에요. 이번엔 빠진 게 많아서, 다음엔 ${LEVEL_TEXT.ko[up].name}로 조금 쉽게 할게요.`;
    return `${score}점이에요. 빠진 부분만 다시 보고 한 번 더 하면 올라갈 수 있어요.`;
  }
  if (up > level) return `${score}. You remember this well, so next time it moves up to ${LEVEL_TEXT.en[up].name}.`;
  if (up < level) return `${score}. Quite a lot was missing, so next time it goes back to ${LEVEL_TEXT.en[up].name}.`;
  return `${score}. Review the missed parts and try again to move up.`;
}

/** Level 1, graded on the device and the server alike: no AI needed. */
export function gradeCloze(section: RecallSection, blanks: string[], lang: Lang): RecallGrade {
  const items: GradedItem[] = section.cloze.map((c, i) => {
    const typed = (blanks[i] ?? "").trim();
    const ok = blankMatches(typed, c.answer);
    return { id: `c${i}`, status: ok ? "recalled" : typed ? "wrong" : "missed", said: typed || undefined, feedback: c.answer };
  });
  const score = scoreOf(items);
  return { level: 1, score, items, summary: summaryFor(lang, score, 1) };
}

/**
 * Levels 2–4 without AI: a point counts as recalled when about half of its
 * keywords appear. Used in demo mode and if the AI grader fails.
 */
export function gradeByKeywords(section: RecallSection, answer: RecallAnswer, level: RecallLevel, lang: Lang): RecallGrade {
  const items: GradedItem[] = section.points.map((p, i) => {
    const text = level === 2 ? answer.answers?.[i] ?? "" : answer.text ?? "";
    const hits = p.keywords.filter((k) => hasKeyword(text, k)).length;
    const need = Math.max(1, Math.ceil(p.keywords.length / 2));
    if (p.trap && p.trap.keywords.every((k) => hasKeyword(text, k))) return { id: p.id, status: "wrong", feedback: p.trap.correction };
    return { id: p.id, status: hits >= need ? "recalled" : "missed", feedback: p.text };
  });
  const score = scoreOf(items);
  return { level, score, items, summary: summaryFor(lang, score, level) };
}

/** Clean up the AI grader's answer: one item per point, in order. */
export function normaliseGrade(raw: unknown, section: RecallSection, level: RecallLevel, lang: Lang): RecallGrade {
  const r = (raw ?? {}) as { items?: unknown; summary?: unknown };
  const got = Array.isArray(r.items) ? (r.items as Array<Record<string, unknown>>) : [];
  const items: GradedItem[] = section.points.map((p) => {
    const g = got.find((x) => String(x.id) === p.id);
    const status: PointStatus = g && (g.status === "recalled" || g.status === "wrong") ? g.status : "missed";
    const said = g && typeof g.said === "string" && g.said.trim() ? g.said.trim().slice(0, 300) : undefined;
    const fb = g && typeof g.feedback === "string" && g.feedback.trim() ? g.feedback.trim().slice(0, 400) : p.text;
    return { id: p.id, status, said, feedback: status === "recalled" ? p.text : fb };
  });
  const score = scoreOf(items);
  const summary = typeof r.summary === "string" && r.summary.trim() ? r.summary.trim().slice(0, 300) : summaryFor(lang, score, level);
  return { level, score, items, summary };
}

export const GRADE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items", "summary"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "status", "said", "feedback"],
        properties: {
          id: { type: "string" },
          status: { type: "string", enum: ["recalled", "missed", "wrong"] },
          said: { type: "string" },
          feedback: { type: "string" },
        },
      },
    },
    summary: { type: "string" },
  },
} as const;

// ---------- the plan the AI writes ----------

export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["sections"],
  properties: {
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "pages", "cloze", "points"],
        properties: {
          title: { type: "string" },
          pages: { type: "array", items: { type: "integer" } },
          cloze: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["sentence", "answer", "page"],
              properties: { sentence: { type: "string" }, answer: { type: "string" }, page: { type: "integer" } },
            },
          },
          points: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["cue", "text", "keywords", "page", "quote"],
              properties: {
                cue: { type: "string" },
                text: { type: "string" },
                keywords: { type: "array", items: { type: "string" } },
                page: { type: "integer" },
                quote: { type: "string" },
              },
            },
          },
        },
      },
    },
  },
} as const;

const squash = (s: string) => s.replace(/\s+/g, " ").replace(/(\w)- (\w)/g, "$1$2").trim();

/**
 * Keep only what is safe to show: cloze sentences really on their page with the
 * answer inside them, points with a cue and text, pages inside the document.
 * Sections without anything usable are dropped.
 */
export function normaliseRecallPlan(raw: unknown, title: string, pageTexts: string[]): RecallPlan {
  const r = (raw ?? {}) as { sections?: unknown };
  const n = pageTexts.length;
  const okPage = (p: unknown) => {
    const v = Math.round(Number(p));
    return v >= 1 && v <= n ? v : null;
  };
  const sections: RecallSection[] = [];
  for (const s of Array.isArray(r.sections) ? (r.sections as Array<Record<string, unknown>>) : []) {
    const sTitle = typeof s.title === "string" ? s.title.trim().slice(0, 120) : "";
    if (!sTitle) continue;
    const pages = (Array.isArray(s.pages) ? s.pages : []).map(okPage).filter((p): p is number => p !== null);
    const cloze: ClozeItem[] = [];
    for (const c of Array.isArray(s.cloze) ? (s.cloze as Array<Record<string, unknown>>) : []) {
      const page = okPage(c.page);
      const sentence = typeof c.sentence === "string" ? squash(c.sentence) : "";
      const answer = typeof c.answer === "string" ? c.answer.trim() : "";
      if (!page || !sentence || !answer || answer.split(/\s+/).length > 4) continue;
      if (!findPhrase(pageTexts[page - 1], sentence) || !findPhrase(sentence, answer)) continue;
      cloze.push({ sentence, answer, page });
      if (cloze.length >= 6) break;
    }
    const points: RecallPoint[] = [];
    for (const p of Array.isArray(s.points) ? (s.points as Array<Record<string, unknown>>) : []) {
      const cue = typeof p.cue === "string" ? p.cue.trim().slice(0, 200) : "";
      const text = typeof p.text === "string" ? p.text.trim().slice(0, 400) : "";
      const page = okPage(p.page) ?? pages[0] ?? 1;
      if (!cue || !text) continue;
      const keywords = (Array.isArray(p.keywords) ? p.keywords : []).filter((k): k is string => typeof k === "string" && !!k.trim()).map((k) => k.trim()).slice(0, 8);
      const q = typeof p.quote === "string" ? squash(p.quote) : "";
      const quote = q && findPhrase(pageTexts[page - 1], q) ? q : "";
      points.push({ id: `p${sections.length}_${points.length}`, cue, text, keywords, page, quote });
      if (points.length >= 6) break;
    }
    if (!points.length) continue;
    sections.push({ title: sTitle, pages: pages.length ? [...new Set(pages)].sort((a, b) => a - b) : [points[0].page], cloze, points });
    if (sections.length >= 8) break;
  }
  return { title, sections };
}

/** Flashcards for what was missed or got wrong. */
export function cardsFromGrade(section: RecallSection, grade: RecallGrade): Array<{ front: string; back: string; page: number; quote: string }> {
  const out: Array<{ front: string; back: string; page: number; quote: string }> = [];
  for (const it of grade.items) {
    if (it.status === "recalled") continue;
    if (it.id.startsWith("c")) {
      const c = section.cloze[Number(it.id.slice(1))];
      if (!c) continue;
      const [a, , b] = clozeParts(c);
      out.push({ front: `${a}_____${b}`.trim(), back: c.answer, page: c.page, quote: c.sentence });
    } else {
      const p = section.points.find((x) => x.id === it.id);
      if (p) out.push({ front: p.cue, back: p.text, page: p.page, quote: p.quote });
    }
  }
  return out;
}

export type ReviewRating = 1 | 2 | 3 | 4;

/** Leitner boxes: 1 day, 2, 4, 8, 16. A miss sends the card back to box 1. */
export function reviewSchedule(box: number, known: boolean, now: Date): { box: number; dueAt: string } {
  const next = known ? Math.min(5, box + 1) : 1;
  const days = known ? [1, 2, 4, 8, 16][next - 1] : 0;
  const due = new Date(now.getTime() + days * 86400_000 + (known ? 0 : 10 * 60_000));
  return { box: next, dueAt: due.toISOString() };
}

/** 4-level Anki-style scheduling: 1=Again (10m), 2=Hard, 3=Good, 4=Easy. */
export function reviewScheduleByRating(box: number, rating: ReviewRating, now: Date): { box: number; dueAt: string; days: number } {
  const b = Math.max(1, Math.min(5, Math.round(box || 1)));
  if (rating === 1) {
    return { box: 1, dueAt: new Date(now.getTime() + 10 * 60_000).toISOString(), days: 0 };
  }
  if (rating === 2) {
    const next = Math.max(1, b);
    const days = [1, 1, 2, 4, 8][next - 1];
    return { box: next, dueAt: new Date(now.getTime() + days * 86400_000).toISOString(), days };
  }
  if (rating === 3) {
    const next = Math.min(5, b + 1);
    const days = [1, 2, 4, 8, 16][next - 1];
    return { box: next, dueAt: new Date(now.getTime() + days * 86400_000).toISOString(), days };
  }
  // rating === 4 (Easy)
  const next = Math.min(5, b + 2);
  const days = [3, 5, 10, 18, 30][next - 1];
  return { box: next, dueAt: new Date(now.getTime() + days * 86400_000).toISOString(), days };
}

/** Preview next-review intervals for the 4 rating buttons. */
export function intervalPreviews(box: number, lang: Lang): Record<ReviewRating, string> {
  const now = new Date(0);
  const fmt = (days: number) =>
    days === 0 ? (lang === "ko" ? "10분" : "10m") : lang === "ko" ? `${days}일` : `${days}d`;
  return {
    1: fmt(reviewScheduleByRating(box, 1, now).days),
    2: fmt(reviewScheduleByRating(box, 2, now).days),
    3: fmt(reviewScheduleByRating(box, 3, now).days),
    4: fmt(reviewScheduleByRating(box, 4, now).days),
  };
}

/** Where to jump for an item: page and the exact words to find. */
export function itemTarget(section: RecallSection, id: string): { page: number; quote: string } | null {
  if (id.startsWith("c")) {
    const c = section.cloze[Number(id.slice(1))];
    return c ? { page: c.page, quote: c.sentence } : null;
  }
  const p = section.points.find((x) => x.id === id);
  return p ? { page: p.page, quote: p.quote } : null;
}
