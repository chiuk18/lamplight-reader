// Server logic, written against two small interfaces (Repo, AI) so it can be
// tested without Supabase or the Claude API. index.ts wires the real ones in.
import type { DocKind, DocMap, Lang, PageExplanation, PageRecord, Plan } from "./types.ts";
import { checkChat, checkNewDocument } from "./limits.ts";
import { docMapText, normaliseDocMap } from "./docmap.ts";
import { normaliseExplanation } from "./explanation.ts";
import { detectDocKind, shouldSendPageImage, type PassageMode } from "./prompts.ts";
import { PLAN_LIMITS } from "./limits.ts";
import { costUSD, type Usage } from "./pricing.ts";
import {
  cardsFromGrade,
  clampLevel,
  DEFAULT_PROGRESS,
  type Flashcard,
  gradeByKeywords,
  gradeCloze,
  nextLevel,
  normaliseGrade,
  normaliseRecallPlan,
  type RecallAnswer,
  type RecallGrade,
  type RecallPlan,
  type ReviewRating,
  reviewSchedule,
  reviewScheduleByRating,
  type SectionProgress,
} from "./recall.ts";

export interface DocumentRow {
  id: string;
  user_id: string;
  title: string;
  file_hash: string;
  page_count: number;
  status: "uploading" | "processing" | "ready" | "error";
  doc_map: DocMap | null;
  created_at: string;
}

export interface ChatRow {
  role: "user" | "assistant";
  content: string;
  page_no: number;
  created_at?: string;
}

export interface Repo {
  getPlan(userId: string): Promise<Plan>;
  getLang(userId: string): Promise<Lang>;
  docCreatedTimes(userId: string, sinceISO: string): Promise<string[]>;
  findDocByHash(userId: string, hash: string): Promise<DocumentRow | null>;
  createDocument(row: Omit<DocumentRow, "id" | "created_at" | "doc_map">): Promise<DocumentRow>;
  getDocument(userId: string, docId: string): Promise<DocumentRow | null>;
  updateDocument(docId: string, patch: Partial<DocumentRow>): Promise<void>;
  getPages(docId: string): Promise<PageRecord[]>;
  getExplanation(docId: string, page: number, lang: Lang): Promise<PageExplanation | null>;
  saveExplanation(userId: string, docId: string, page: number, lang: Lang, model: string, content: PageExplanation): Promise<void>;
  chatsSince(userId: string, sinceISO: string): Promise<number>;
  usageCount(userId: string, kind: string, sinceISO: string): Promise<number>;
  recentChat(docId: string, limit: number): Promise<ChatRow[]>;
  saveChat(userId: string, docId: string, rows: ChatRow[]): Promise<void>;
  logUsage(row: { user_id: string; document_id: string | null; kind: string; model: string; usage: Usage; cost_usd: number }): Promise<void>;
  pageImageBase64(path: string): Promise<string | null>;
  deleteUserData(userId: string): Promise<void>;
  // leveled recall review
  getRecallPlan(docId: string, lang: Lang): Promise<RecallPlan | null>;
  saveRecallPlan(userId: string, docId: string, lang: Lang, model: string, plan: RecallPlan): Promise<void>;
  getRecallProgress(docId: string): Promise<Array<{ section_idx: number } & SectionProgress>>;
  saveRecallProgress(userId: string, docId: string, sectionIdx: number, p: SectionProgress): Promise<void>;
  /** adds cards, skipping any whose front already exists for the document; returns how many were added */
  addCards(userId: string, docId: string, cards: Array<{ front: string; back: string; page: number; quote: string }>, dueAt: string): Promise<number>;
  listCards(userId: string, docId: string | null): Promise<Flashcard[]>;
  getCard(userId: string, cardId: string): Promise<Flashcard | null>;
  updateCard(cardId: string, patch: { box?: number; dueAt?: string; front?: string; back?: string }): Promise<void>;
  deleteCard(userId: string, cardId: string): Promise<void>;
}

export interface AIResult<T> {
  data: T;
  model: string;
  usage: Usage;
}

export interface AI {
  docMap(pageTexts: string[]): Promise<AIResult<unknown>>;
  explain(input: {
    lang: Lang;
    docKind?: DocKind;
    mapText: string;
    page: number;
    pageCount: number;
    prev?: string;
    current: string;
    next?: string;
    imageBase64?: string;
  }): Promise<AIResult<unknown>>;
  chat(input: {
    lang: Lang;
    docKind?: DocKind;
    plan: Plan;
    mapText: string;
    pageText: string;
    page: number;
    history: ChatRow[];
    message: string;
    imageBase64?: string;
  }): Promise<AIResult<string>>;
  passage(input: { mode: PassageMode; lang: Lang; mapText: string; pageText: string; page: number; passage: string }): Promise<AIResult<string>>;
  recallPlan(input: { lang: Lang; mapText: string; pageTexts: string[] }): Promise<AIResult<unknown>>;
  recallGrade(input: { lang: Lang; title: string; level: number; points: Array<{ id: string; cue: string; text: string }>; pageText: string; answer: string }): Promise<AIResult<unknown>>;
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string, public extra?: Record<string, unknown>) {
    super(message ?? code);
  }
}

export interface Ctx {
  repo: Repo;
  ai: AI;
  userId: string;
  now?: () => Date;
  /** run work after the response is sent (EdgeRuntime.waitUntil in production) */
  background?: (p: Promise<unknown>) => void;
}

const now = (c: Ctx) => (c.now ? c.now() : new Date());

async function log(c: Ctx, docId: string | null, kind: string, r: AIResult<unknown>) {
  try {
    await c.repo.logUsage({ user_id: c.userId, document_id: docId, kind, model: r.model, usage: r.usage, cost_usd: costUSD(r.model, r.usage) });
  } catch (_e) {
    // usage logging must never break the request
  }
}

// ---------- start: check limits, de-duplicate, create the document row ----------
export async function startDocument(c: Ctx, body: { title?: string; fileHash?: string; pageCount?: number }) {
  const title = String(body.title ?? "").trim().slice(0, 200) || "Untitled";
  const fileHash = String(body.fileHash ?? "");
  const pageCount = Math.round(Number(body.pageCount));
  if (!/^[a-f0-9]{64}$/.test(fileHash)) throw new HttpError(400, "bad_hash");
  if (!Number.isFinite(pageCount) || pageCount < 1) throw new HttpError(400, "bad_page_count");

  const existing = await c.repo.findDocByHash(c.userId, fileHash);
  if (existing && existing.status !== "error") return { documentId: existing.id, existing: true, status: existing.status };

  const plan = await c.repo.getPlan(c.userId);
  const since = new Date(now(c).getTime() - 31 * 86400_000).toISOString();
  const times = await c.repo.docCreatedTimes(c.userId, since);
  const check = checkNewDocument(plan, times, pageCount, now(c));
  if (!check.ok) throw new HttpError(402, check.reason, undefined, { used: check.used, limit: check.limit, resetAt: check.resetAt });

  const doc = await c.repo.createDocument({ user_id: c.userId, title, file_hash: fileHash, page_count: pageCount, status: "uploading" });
  return { documentId: doc.id, existing: false, status: doc.status };
}

// ---------- explain one page (cached) ----------
export async function explainPage(c: Ctx, docId: string, page: number, lang: Lang, preload?: { doc: DocumentRow; pages: PageRecord[] }) {
  const cached = await c.repo.getExplanation(docId, page, lang);
  if (cached) return { explanation: cached, cached: true };
  const doc = preload?.doc ?? (await c.repo.getDocument(c.userId, docId));
  if (!doc) throw new HttpError(404, "not_found");
  if (!doc.doc_map) throw new HttpError(409, "not_ready");
  const pages = preload?.pages ?? (await c.repo.getPages(docId));
  const cur = pages.find((p) => p.page_no === page);
  if (!cur) throw new HttpError(404, "no_page");
  const prev = pages.find((p) => p.page_no === page - 1);
  const next = pages.find((p) => p.page_no === page + 1);
  const docKind = detectDocKind(pages);
  let imageBase64: string | undefined;
  if (shouldSendPageImage(cur, docKind === "slide")) {
    imageBase64 = (await c.repo.pageImageBase64(cur.image_path)) ?? undefined;
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await c.ai.explain({
        lang,
        docKind,
        mapText: docMapText(doc.doc_map),
        page,
        pageCount: doc.page_count,
        prev: prev?.text,
        current: cur.text,
        next: next?.text,
        imageBase64,
      });
      await log(c, docId, "explain", r);
      const exp = normaliseExplanation(r.data, cur.text);
      if (!exp) {
        lastErr = new Error("bad_output");
        continue;
      }
      await c.repo.saveExplanation(c.userId, docId, page, lang, r.model, exp);
      return { explanation: exp, cached: false };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new HttpError(502, "explain_failed", String(lastErr));
}

/** Pages in the order a reader meets them: from `first` forward, then the ones before. */
export function readingOrder(pageCount: number, first = 1): number[] {
  const out: number[] = [];
  for (let p = first; p <= pageCount; p++) out.push(p);
  for (let p = 1; p < first; p++) out.push(p);
  return out;
}

async function pool<T>(items: T[], size: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const t = items[i++];
      try {
        await fn(t);
      } catch (_e) {
        // one failed page must not stop the others; it is made on demand later
      }
    }
  });
  await Promise.all(workers);
}

// ---------- prepare: build the document map, explain page 1 now, the rest in the background ----------
export async function prepareDocument(c: Ctx, docId: string) {
  const doc = await c.repo.getDocument(c.userId, docId);
  if (!doc) throw new HttpError(404, "not_found");
  const pages = (await c.repo.getPages(docId)).sort((a, b) => a.page_no - b.page_no);
  if (pages.length !== doc.page_count) throw new HttpError(409, "pages_missing", undefined, { have: pages.length, want: doc.page_count });
  const lang = await c.repo.getLang(c.userId);

  let map = doc.doc_map;
  if (!map) {
    await c.repo.updateDocument(docId, { status: "processing" });
    const texts = pages.map((p) => p.text);
    try {
      const r = await c.ai.docMap(texts);
      await log(c, docId, "doc_map", r);
      map = normaliseDocMap(r.data, texts, doc.title);
    } catch (_e) {
      map = normaliseDocMap(null, texts, doc.title); // still usable: snippets only
    }
    await c.repo.updateDocument(docId, { doc_map: map, title: map.title || doc.title, status: "ready" });
  }
  const ready = { ...doc, doc_map: map, status: "ready" as const };

  let first: PageExplanation | null = null;
  try {
    first = (await explainPage(c, docId, 1, lang, { doc: ready, pages })).explanation;
  } catch (_e) {
    // page 1 will be retried when the reader opens it
  }
  const rest = readingOrder(pages.length, 2).filter((p) => p !== 1);
  const work = pool(rest, 3, async (p) => {
    await explainPage(c, docId, p, lang, { doc: ready, pages });
  });
  if (c.background) c.background(work);
  else await work;
  return { status: "ready", title: map.title, firstPage: first };
}

// ---------- chat ----------
export async function chat(c: Ctx, body: { documentId?: string; page?: number; message?: string; lang?: Lang }) {
  const docId = String(body.documentId ?? "");
  const page = Math.round(Number(body.page));
  const message = String(body.message ?? "").trim().slice(0, 2000);
  if (!message) throw new HttpError(400, "empty_message");
  const doc = await c.repo.getDocument(c.userId, docId);
  if (!doc || !doc.doc_map) throw new HttpError(404, "not_found");
  const plan = await c.repo.getPlan(c.userId);
  const since = new Date(now(c).getTime() - 86400_000).toISOString();
  if (!checkChat(plan, await c.repo.chatsSince(c.userId, since))) throw new HttpError(402, "chat_quota");
  const lang: Lang = body.lang === "en" || body.lang === "ko" ? body.lang : await c.repo.getLang(c.userId);
  const pages = await c.repo.getPages(docId);
  const cur = pages.find((p) => p.page_no === page);
  const docKind = detectDocKind(pages);
  let imageBase64: string | undefined;
  if (cur && shouldSendPageImage(cur, docKind === "slide")) {
    imageBase64 = (await c.repo.pageImageBase64(cur.image_path)) ?? undefined;
  }
  const history = await c.repo.recentChat(docId, 10);
  const r = await c.ai.chat({
    lang,
    docKind,
    plan,
    mapText: docMapText(doc.doc_map),
    pageText: cur?.text ?? "",
    page,
    history,
    message,
    imageBase64,
  });
  await log(c, docId, "chat", r);
  const reply = r.data.trim();
  await c.repo.saveChat(c.userId, docId, [
    { role: "user", content: message, page_no: page },
    { role: "assistant", content: reply, page_no: page },
  ]);
  return { reply };
}

export async function deleteAccount(c: Ctx) {
  await c.repo.deleteUserData(c.userId);
  return { deleted: true };
}

// ---------- explain or translate one paragraph the reader tapped ----------
export async function passage(c: Ctx, body: { documentId?: string; page?: number; text?: string; mode?: string; lang?: Lang }) {
  const docId = String(body.documentId ?? "");
  const page = Math.round(Number(body.page));
  const text = String(body.text ?? "").trim();
  const mode: PassageMode = body.mode === "translate" ? "translate" : "explain";
  if (text.length < 2) throw new HttpError(400, "empty_text");
  if (text.length > 4000) throw new HttpError(400, "too_long");
  const doc = await c.repo.getDocument(c.userId, docId);
  if (!doc || !doc.doc_map) throw new HttpError(404, "not_found");
  const plan = await c.repo.getPlan(c.userId);
  const since = new Date(now(c).getTime() - 86400_000).toISOString();
  if ((await c.repo.usageCount(c.userId, "passage", since)) >= PLAN_LIMITS[plan].passagesPerDay) throw new HttpError(402, "passage_quota");
  const lang: Lang = body.lang === "en" || body.lang === "ko" ? body.lang : await c.repo.getLang(c.userId);
  const pages = await c.repo.getPages(docId);
  const cur = pages.find((p) => p.page_no === page);
  const r = await c.ai.passage({ mode, lang, mapText: docMapText(doc.doc_map), pageText: cur?.text ?? "", page, passage: text });
  await log(c, docId, "passage", r);
  return { text: r.data.trim(), mode };
}

// ---------- leveled recall review ----------

const langOf = async (c: Ctx, l: unknown): Promise<Lang> => (l === "en" || l === "ko" ? l : await c.repo.getLang(c.userId));

async function readyDoc(c: Ctx, docId: string) {
  const doc = await c.repo.getDocument(c.userId, docId);
  if (!doc || !doc.doc_map) throw new HttpError(404, "not_found");
  return doc;
}

async function progressMap(c: Ctx, docId: string, sections: number): Promise<SectionProgress[]> {
  const rows = await c.repo.getRecallProgress(docId);
  return Array.from({ length: sections }, (_, i) => {
    const r = rows.find((x) => x.section_idx === i);
    return r ? { level: clampLevel(r.level), lastScore: r.lastScore, attempts: r.attempts, at: r.at } : { ...DEFAULT_PROGRESS };
  });
}

/** The review sheet for a document (made once per language, then saved) and where each section stands. */
export async function recallPlan(c: Ctx, body: { documentId?: string; lang?: Lang }) {
  const docId = String(body.documentId ?? "");
  const doc = await readyDoc(c, docId);
  const lang = await langOf(c, body.lang);
  let plan = await c.repo.getRecallPlan(docId, lang);
  if (!plan) {
    const pages = await c.repo.getPages(docId);
    const texts = Array.from({ length: doc.page_count }, (_, i) => pages.find((p) => p.page_no === i + 1)?.text ?? "");
    let made: RecallPlan | null = null;
    let model = "";
    for (let attempt = 0; attempt < 2 && !made; attempt++) {
      const r = await c.ai.recallPlan({ lang, mapText: docMapText(doc.doc_map!), pageTexts: texts });
      await log(c, docId, "recall_plan", r);
      const p = normaliseRecallPlan(r.data, doc.doc_map!.title || doc.title, texts);
      if (p.sections.length) {
        made = p;
        model = r.model;
      }
    }
    if (!made) throw new HttpError(502, "recall_plan_failed");
    plan = made;
    await c.repo.saveRecallPlan(c.userId, docId, lang, model, plan);
  }
  return { plan, progress: await progressMap(c, docId, plan.sections.length) };
}

/** Grade one section. Level 1 is checked exactly; levels 2-4 by the AI against the page text. */
export async function recallGrade(c: Ctx, body: { documentId?: string; lang?: Lang; section?: number; level?: number; answer?: RecallAnswer }) {
  const docId = String(body.documentId ?? "");
  await readyDoc(c, docId);
  const lang = await langOf(c, body.lang);
  const plan = await c.repo.getRecallPlan(docId, lang);
  const idx = Math.round(Number(body.section));
  const section = plan?.sections[idx];
  if (!plan || !section) throw new HttpError(404, "no_section");
  const level = clampLevel(body.level);
  const a = body.answer ?? {};
  const answer: RecallAnswer = {
    blanks: Array.isArray(a.blanks) ? a.blanks.map((x) => String(x ?? "").slice(0, 100)) : undefined,
    answers: Array.isArray(a.answers) ? a.answers.map((x) => String(x ?? "").slice(0, 1500)) : undefined,
    text: typeof a.text === "string" ? a.text.slice(0, 6000) : undefined,
  };

  let grade: RecallGrade;
  if (level === 1 && section.cloze.length) {
    grade = gradeCloze(section, answer.blanks ?? [], lang);
  } else {
    const written = level === 2
      ? section.points.map((p, i) => `Q: ${p.cue}\nA: ${answer.answers?.[i] ?? ""}`).join("\n\n")
      : answer.text ?? "";
    const plain = written.replace(/Q: .*\nA: /g, "").trim();
    if (!plain) {
      grade = gradeByKeywords(section, answer, level, lang); // nothing written: all missed, no AI call
    } else {
      const userPlan = await c.repo.getPlan(c.userId);
      const since = new Date(now(c).getTime() - 86400_000).toISOString();
      if ((await c.repo.usageCount(c.userId, "recall_grade", since)) >= PLAN_LIMITS[userPlan].recallsPerDay) throw new HttpError(402, "recall_quota");
      const pages = await c.repo.getPages(docId);
      const pageText = section.pages.map((n) => pages.find((p) => p.page_no === n)?.text ?? "").join("\n\n");
      try {
        const r = await c.ai.recallGrade({ lang, title: section.title, level, points: section.points.map(({ id, cue, text }) => ({ id, cue, text })), pageText, answer: written });
        await log(c, docId, "recall_grade", r);
        grade = normaliseGrade(r.data, section, level, lang);
      } catch (_e) {
        grade = gradeByKeywords(section, answer, level, lang);
      }
    }
  }

  const prev = (await progressMap(c, docId, plan.sections.length))[idx];
  const next = nextLevel(level, grade.score);
  await c.repo.saveRecallProgress(c.userId, docId, idx, { level: next, lastScore: grade.score, attempts: prev.attempts + 1, at: now(c).toISOString() });
  const cardsAdded = await c.repo.addCards(c.userId, docId, cardsFromGrade(section, grade), now(c).toISOString());
  return { grade, nextLevel: next, cardsAdded };
}

export async function listCards(c: Ctx, body: { documentId?: string }) {
  const docId = body.documentId ? String(body.documentId) : null;
  return { cards: await c.repo.listCards(c.userId, docId) };
}

export async function createCard(c: Ctx, body: { documentId?: string; front?: string; back?: string; page?: number; quote?: string }) {
  const docId = String(body.documentId ?? "");
  const front = String(body.front ?? "").trim().slice(0, 600);
  const back = String(body.back ?? "").trim().slice(0, 600);
  const page = Math.max(1, Math.round(Number(body.page) || 1));
  const quote = String(body.quote ?? "").trim().slice(0, 500);
  if (!front || !back) throw new HttpError(400, "empty_card");
  const doc = await c.repo.getDocument(c.userId, docId);
  if (!doc) throw new HttpError(404, "not_found");
  const added = await c.repo.addCards(c.userId, docId, [{ front, back, page, quote }], now(c).toISOString());
  const cards = await c.repo.listCards(c.userId, docId);
  const card = cards.find((x) => x.front === front) ?? cards[0];
  return { added, card };
}

export async function reviewCard(c: Ctx, body: { cardId?: string; known?: boolean; rating?: number; remove?: boolean; front?: string; back?: string }) {
  const card = await c.repo.getCard(c.userId, String(body.cardId ?? ""));
  if (!card) throw new HttpError(404, "not_found");
  if (body.remove) {
    await c.repo.deleteCard(c.userId, card.id);
    return { removed: true };
  }
  if (typeof body.front === "string" || typeof body.back === "string") {
    const front = typeof body.front === "string" ? body.front.trim().slice(0, 600) : card.front;
    const back = typeof body.back === "string" ? body.back.trim().slice(0, 600) : card.back;
    if (!front || !back) throw new HttpError(400, "empty_card");
    await c.repo.updateCard(card.id, { front, back });
    return { updated: true };
  }
  const r = Number(body.rating);
  const s =
    r === 1 || r === 2 || r === 3 || r === 4
      ? reviewScheduleByRating(card.box, r as ReviewRating, now(c))
      : reviewSchedule(card.box, !!body.known, now(c));
  await c.repo.updateCard(card.id, { box: s.box, dueAt: s.dueAt });
  return { box: s.box, dueAt: s.dueAt };
}

/** Authoritative quota snapshot using document_uploads + last-24h AI usage. */
export async function getUsage(c: Ctx) {
  const plan = await c.repo.getPlan(c.userId);
  const l = PLAN_LIMITS[plan];
  const docSince = new Date(now(c).getTime() - l.windowDays * 86400_000).toISOString();
  const daySince = new Date(now(c).getTime() - 86400_000).toISOString();
  const [times, chatsUsed, passagesUsed, recallsUsed] = await Promise.all([
    c.repo.docCreatedTimes(c.userId, docSince),
    c.repo.chatsSince(c.userId, daySince),
    c.repo.usageCount(c.userId, "passage", daySince),
    c.repo.usageCount(c.userId, "recall_grade", daySince),
  ]);
  return {
    plan,
    docsUsed: times.length,
    docsLimit: l.docs,
    windowDays: l.windowDays,
    maxPages: l.maxPages,
    chatsUsed,
    chatsLimit: l.chatsPerDay,
    passagesUsed,
    passagesLimit: l.passagesPerDay,
    recallsUsed,
    recallsLimit: l.recallsPerDay,
  };
}
