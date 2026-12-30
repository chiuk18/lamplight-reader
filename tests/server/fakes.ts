import type { Flashcard, RecallPlan, SectionProgress } from "../../supabase/functions/_shared/recall.ts";
import type { AI, ChatRow, DocumentRow, Repo } from "../../supabase/functions/_shared/service.ts";
import type { Lang, PageExplanation, PageRecord, Plan } from "../../supabase/functions/_shared/types.ts";

export function fakeRepo(opts: { plan?: Plan } = {}) {
  const docs: DocumentRow[] = [];
  const uploads: { user_id: string; created_at: string }[] = [];
  const pages = new Map<string, PageRecord[]>();
  const explanations = new Map<string, PageExplanation>();
  const chats: (ChatRow & { user_id: string; document_id: string; created_at: string })[] = [];
  const usage: unknown[] = [];
  const recallPlans = new Map<string, RecallPlan>();
  const progress = new Map<string, Array<{ section_idx: number } & SectionProgress>>();
  const cards: Flashcard[] = [];
  let nowISO = () => new Date().toISOString();
  const repo: Repo = {
    getPlan: () => Promise.resolve(opts.plan ?? "free"),
    getLang: () => Promise.resolve("ko" as Lang),
    docCreatedTimes: (u, since) => Promise.resolve(uploads.filter((x) => x.user_id === u && x.created_at >= since).map((x) => x.created_at)),
    findDocByHash: (u, h) => Promise.resolve(docs.find((d) => d.user_id === u && d.file_hash === h) ?? null),
    createDocument: (row) => {
      const d: DocumentRow = { ...row, id: `doc${docs.length + 1}`, created_at: nowISO(), doc_map: null };
      docs.push(d);
      uploads.push({ user_id: row.user_id, created_at: d.created_at });
      return Promise.resolve(d);
    },
    getDocument: (u, id) => Promise.resolve(docs.find((d) => d.id === id && d.user_id === u) ?? null),
    updateDocument: (id, patch) => {
      Object.assign(docs.find((d) => d.id === id)!, patch);
      return Promise.resolve();
    },
    getPages: (id) => Promise.resolve(pages.get(id) ?? []),
    getExplanation: (id, p, l) => Promise.resolve(explanations.get(`${id}/${p}/${l}`) ?? null),
    saveExplanation: (_u, id, p, l, _m, c) => {
      if (!explanations.has(`${id}/${p}/${l}`)) explanations.set(`${id}/${p}/${l}`, c);
      return Promise.resolve();
    },
    usageCount: (u, kind, since) => Promise.resolve((usage as Array<{ user_id: string; kind: string }>).filter((x) => x.user_id === u && x.kind === kind).length),
    chatsSince: (u, since) => Promise.resolve(chats.filter((c) => c.user_id === u && c.role === "user" && c.created_at >= since).length),
    recentChat: (id, n) => Promise.resolve(chats.filter((c) => c.document_id === id).slice(-n)),
    saveChat: (u, id, rows) => {
      rows.forEach((r) => chats.push({ ...r, user_id: u, document_id: id, created_at: nowISO() }));
      return Promise.resolve();
    },
    logUsage: (row) => {
      usage.push(row);
      return Promise.resolve();
    },
    pageImageBase64: () => Promise.resolve("AAAA"),
    getRecallPlan: (id, l) => Promise.resolve(recallPlans.get(`${id}/${l}`) ?? null),
    saveRecallPlan: (_u, id, l, _m, plan) => {
      recallPlans.set(`${id}/${l}`, plan);
      return Promise.resolve();
    },
    getRecallProgress: (id) => Promise.resolve(progress.get(id) ?? []),
    saveRecallProgress: (_u, id, i, p) => {
      const rows = (progress.get(id) ?? []).filter((x) => x.section_idx !== i);
      rows.push({ section_idx: i, ...p });
      progress.set(id, rows);
      return Promise.resolve();
    },
    addCards: (_u, id, list, dueAt) => {
      let n = 0;
      for (const c of list) {
        if (cards.some((x) => x.documentId === id && x.front === c.front)) continue;
        cards.push({ id: `card${cards.length + 1}`, documentId: id, front: c.front, back: c.back, page: c.page, quote: c.quote, box: 1, dueAt, createdAt: dueAt });
        n++;
      }
      return Promise.resolve(n);
    },
    listCards: (_u, id) => Promise.resolve(cards.filter((c) => !id || c.documentId === id)),
    getCard: (_u, id) => Promise.resolve(cards.find((c) => c.id === id) ?? null),
    updateCard: (id, p) => {
      Object.assign(cards.find((c) => c.id === id)!, p);
      return Promise.resolve();
    },
    deleteCard: (_u, id) => {
      const i = cards.findIndex((c) => c.id === id);
      if (i >= 0) cards.splice(i, 1);
      return Promise.resolve();
    },
    deleteUserData: (u) => {
      for (let i = docs.length - 1; i >= 0; i--) if (docs[i].user_id === u) docs.splice(i, 1);
      return Promise.resolve();
    },
  };
  return {
    repo,
    docs,
    pages,
    explanations,
    chats,
    usage,
    recallPlans,
    progress,
    cards,
    setNow(f: () => string) {
      nowISO = f;
    },
  };
}

export function page(n: number, text: string): PageRecord {
  return { page_no: n, text, items: [], width: 612, height: 792, image_path: `u/d/${n}.jpg` };
}

/** AI fake: echoes a valid explanation that highlights the first 4 words of line 2. */
export function fakeAI(opts: { failExplain?: number; badOutput?: boolean; failGrade?: boolean } = {}) {
  const calls = { docMap: 0, explain: [] as Array<{ page: number; image: boolean; lang: Lang }>, chat: 0, recallPlan: 0, recallGrade: [] as string[] };
  let failures = opts.failExplain ?? 0;
  const ai: AI = {
    docMap(texts) {
      calls.docMap++;
      return Promise.resolve({ data: { title: "Real Title", summary: "s", outline: [{ page: 1, heading: "Intro" }, { page: 99, heading: "bad" }] }, model: "claude-haiku-5-5", usage: { input_tokens: 1000, output_tokens: 100 } });
    },
    explain(i) {
      calls.explain.push({ page: i.page, image: !!i.imageBase64, lang: i.lang });
      if (failures > 0) {
        failures--;
        return Promise.reject(new Error("overloaded"));
      }
      if (opts.badOutput) return Promise.resolve({ data: { nope: 1 }, model: "claude-haiku-5-5", usage: {} });
      const line2 = i.current.split("\n")[1] ?? "";
      const phrase = line2.split(/\s+/).slice(0, 4).join(" ");
      return Promise.resolve({
        data: {
          importance: 9,
          gist: `page ${i.page}`,
          simple: "a\n\nb",
          context: "c",
          example: "e",
          terms: [{ term: "t", meaning: "m" }],
          highlights: [{ phrase, kind: "claim", note: "n" }, { phrase: "not on the page at all", kind: "claim", note: "n" }],
        },
        model: "claude-haiku-5-5",
        usage: { input_tokens: 2000, output_tokens: 800, cache_read_input_tokens: 3000 },
      });
    },
    passage(i) {
      return Promise.resolve({ data: ` ${i.mode}: ${i.passage.slice(0, 10)} `, model: "claude-haiku-5-5", usage: { input_tokens: 300, output_tokens: 80 } });
    },
    recallPlan(i) {
      calls.recallPlan++;
      // section 1 uses real text from page 1; one cloze is not on the page and must be dropped
      const line = i.pageTexts[0].split("\n")[1];
      return Promise.resolve({
        data: {
          sections: [
            {
              title: "Intro",
              pages: [1, 99],
              cloze: [
                { sentence: line, answer: "key line", page: 1 },
                { sentence: "a sentence that is nowhere", answer: "nowhere", page: 1 },
              ],
              points: [
                { cue: "What is page 1 about?", text: "The key line.", keywords: ["key line|핵심"], page: 1, quote: "this is the key line" },
                { cue: "Which page?", text: "Page one.", keywords: ["page 1"], page: 1, quote: "not on the page" },
              ],
            },
            { title: "", pages: [2], cloze: [], points: [] },
          ],
        },
        model: "claude-haiku-5-5",
        usage: { input_tokens: 5000, output_tokens: 900 },
      });
    },
    recallGrade(i) {
      calls.recallGrade.push(i.answer);
      if (opts.failGrade) return Promise.reject(new Error("overloaded"));
      return Promise.resolve({
        data: { items: [{ id: i.points[0].id, status: "recalled", said: "key", feedback: "good" }, { id: i.points[1].id, status: "wrong", said: "page 3", feedback: "It is page 1." }], summary: "잘했어요" },
        model: "claude-haiku-5-5",
        usage: { input_tokens: 1500, output_tokens: 200 },
      });
    },
    chat(i) {
      calls.chat++;
      return Promise.resolve({ data: ` answer to ${i.message} `, model: "claude-haiku-5-5", usage: { input_tokens: 500, output_tokens: 50 } });
    },
  };
  return { ai, calls };
}
