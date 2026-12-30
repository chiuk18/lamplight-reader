import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { chat, createCard, explainPage, getUsage, HttpError, listCards, passage, prepareDocument, readingOrder, recallGrade, recallPlan, reviewCard, startDocument } from "../../supabase/functions/_shared/service.ts";
import { route } from "../../supabase/functions/_shared/router.ts";
import { fakeAI, fakeRepo, page } from "./fakes.ts";

const HASH = "a".repeat(64);
const U = "user-1";

function setup(opts: { plan?: "free" | "pro"; failExplain?: number; badOutput?: boolean; failGrade?: boolean } = {}) {
  const r = fakeRepo({ plan: opts.plan });
  const a = fakeAI(opts);
  return { ...r, ...a, ctx: { repo: r.repo, ai: a.ai, userId: U } };
}

async function readyDoc(s: ReturnType<typeof setup>, n = 4) {
  const { documentId } = await startDocument(s.ctx, { title: "file.pdf", fileHash: HASH, pageCount: n });
  s.pages.set(documentId, Array.from({ length: n }, (_, i) => page(i + 1, `Heading ${i + 1}\nthis is the key line of page ${i + 1} with words\n` + "more text ".repeat(30))));
  return documentId;
}

Deno.test("start: validates input, de-duplicates, enforces the free allowance", async () => {
  const s = setup();
  assertEquals((await assertRejects(() => startDocument(s.ctx, { fileHash: "x", pageCount: 2 }), HttpError)).code, "bad_hash");
  const a = await startDocument(s.ctx, { title: "a.pdf", fileHash: HASH, pageCount: 2 });
  assertEquals(a.existing, false);
  const again = await startDocument(s.ctx, { title: "a.pdf", fileHash: HASH, pageCount: 2 });
  assertEquals(again, { documentId: a.documentId, existing: true, status: "uploading" });
  await startDocument(s.ctx, { fileHash: "b".repeat(64), pageCount: 2 });
  const err = await assertRejects(() => startDocument(s.ctx, { fileHash: "c".repeat(64), pageCount: 2 }), HttpError);
  assertEquals(err.status, 402);
  assertEquals(err.code, "doc_quota");
  // deleting documents does not give the allowance back
  s.docs.splice(0);
  await assertRejects(() => startDocument(s.ctx, { fileHash: "d".repeat(64), pageCount: 2 }), HttpError, "doc_quota");
});

Deno.test("prepare: builds the map, explains page 1 first, then the rest in background", async () => {
  const s = setup();
  const id = await readyDoc(s, 5);
  let bg: Promise<unknown> | null = null;
  const res = await prepareDocument({ ...s.ctx, background: (p) => (bg = p) }, id);
  assertEquals(res.title, "Real Title");
  assert(res.firstPage);
  assertEquals(res.firstPage!.importance, 5);
  assertEquals(res.firstPage!.highlights.length, 1); // invented phrase dropped
  assertEquals(s.calls.explain[0].page, 1);
  await bg;
  assertEquals(s.calls.explain.map((c) => c.page).sort(), [1, 2, 3, 4, 5]);
  assertEquals(s.docs[0].status, "ready");
  assertEquals(s.docs[0].doc_map!.outline.length, 1);
  // opening a page again costs nothing
  const before = s.calls.explain.length;
  const again = await explainPage(s.ctx, id, 3, "ko");
  assertEquals(again.cached, true);
  assertEquals(s.calls.explain.length, before);
  assertEquals(s.usage.length, 6); // 1 map + 5 pages
});

Deno.test("prepare refuses until every page is uploaded", async () => {
  const s = setup();
  const { documentId } = await startDocument(s.ctx, { fileHash: HASH, pageCount: 3 });
  s.pages.set(documentId, [page(1, "x")]);
  await assertRejects(() => prepareDocument(s.ctx, documentId), HttpError, "pages_missing");
});

Deno.test("explain: retries once, then reports failure; image only for text-poor pages", async () => {
  const s = setup({ failExplain: 1 });
  const id = await readyDoc(s, 2);
  await prepareDocument(s.ctx, id);
  assertEquals(s.calls.explain[0].image, false);
  const s2 = setup({ badOutput: true });
  const id2 = await readyDoc(s2, 1);
  s2.pages.set(id2, [page(1, "Figure 1")]);
  await prepareDocument(s2.ctx, id2); // page 1 fails quietly
  const err = await assertRejects(() => explainPage(s2.ctx, id2, 1, "en"), HttpError);
  assertEquals(err.code, "explain_failed");
  assertEquals(s2.calls.explain.at(-1)!.image, true);
});

Deno.test("explain: other users cannot reach a document", async () => {
  const s = setup();
  const id = await readyDoc(s, 1);
  await prepareDocument(s.ctx, id);
  await assertRejects(() => explainPage({ ...s.ctx, userId: "intruder" }, id, 1, "en"), HttpError, "not_found");
});

Deno.test("chat: answers, saves both sides, and stops at the daily limit", async () => {
  const s = setup();
  const id = await readyDoc(s, 1);
  await prepareDocument(s.ctx, id);
  const r = await chat(s.ctx, { documentId: id, page: 1, message: "what is this?" });
  assertEquals(r.reply, "answer to what is this?");
  assertEquals(s.chats.length, 2);
  for (let i = 0; i < 9; i++) await chat(s.ctx, { documentId: id, page: 1, message: `q${i}` });
  await assertRejects(() => chat(s.ctx, { documentId: id, page: 1, message: "one more" }), HttpError, "chat_quota");
  await assertRejects(() => chat(s.ctx, { documentId: id, page: 1, message: "  " }), HttpError, "empty_message");
});

Deno.test("reading order starts at the page asked for", () => {
  assertEquals(readingOrder(5, 3), [3, 4, 5, 1, 2]);
  assertEquals(readingOrder(2), [1, 2]);
});

Deno.test("router: auth, routes, errors", async () => {
  const s = setup();
  const deps = { repo: s.repo, ai: s.ai, authenticate: (req: Request) => Promise.resolve(req.headers.get("Authorization") ? U : null) };
  const post = (path: string, body: unknown, auth = true) =>
    route(new Request(`https://x.supabase.co/functions/v1/api/${path}`, { method: "POST", headers: auth ? { Authorization: "Bearer t" } : {}, body: JSON.stringify(body) }), deps);
  assertEquals((await post("start", {}, false)).status, 401);
  const start = await post("start", { title: "f.pdf", fileHash: HASH, pageCount: 1 });
  assertEquals(start.status, 200);
  const { documentId } = await start.json();
  s.pages.set(documentId, [page(1, "Title\nthe key line of the only page here\nmore")]);
  assertEquals((await post("prepare", { documentId })).status, 200);
  const ex = await post("explain", { documentId, page: 1, lang: "ko" });
  assertEquals((await ex.json()).cached, true);
  assertEquals((await post("explain", { documentId, page: 0 })).status, 400);
  assertEquals((await post("nothing", {})).status, 404);
  const opt = await route(new Request("https://x/functions/v1/api/start", { method: "OPTIONS" }), deps);
  assertEquals(opt.headers.get("Access-Control-Allow-Origin"), "*");
  const del = await route(new Request("https://x/functions/v1/api/account", { method: "DELETE", headers: { Authorization: "Bearer t" } }), deps);
  assertEquals((await del.json()).deleted, true);
  assertEquals(s.docs.length, 0);
});

Deno.test("passage: explains or translates a tapped paragraph, with a daily limit", async () => {
  const s = setup();
  const id = await readyDoc(s, 1);
  await prepareDocument(s.ctx, id);
  const r = await passage(s.ctx, { documentId: id, page: 1, text: "Working memory is small.", mode: "translate" });
  assertEquals(r, { text: "translate: Working me", mode: "translate" });
  assertEquals((await passage(s.ctx, { documentId: id, page: 1, text: "Working memory is small." })).mode, "explain");
  assertEquals((await assertRejects(() => passage(s.ctx, { documentId: id, page: 1, text: " " }), HttpError)).code, "empty_text");
  assertEquals((await assertRejects(() => passage({ ...s.ctx, userId: "x" }, { documentId: id, page: 1, text: "hello there" }), HttpError)).code, "not_found");
  for (let i = 0; i < 38; i++) await passage(s.ctx, { documentId: id, page: 1, text: "again and again" });
  assertEquals((await assertRejects(() => passage(s.ctx, { documentId: id, page: 1, text: "one too many" }), HttpError)).code, "passage_quota");
});

Deno.test("recall: plan is made once, checked against the page, and saved", async () => {
  const s = setup();
  const id = await readyDoc(s);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  const a = await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  assertEquals(a.plan.sections.length, 1); // the empty section is dropped
  const sec = a.plan.sections[0];
  assertEquals(sec.pages, [1]);
  assertEquals(sec.cloze.length, 1);
  assertEquals(sec.points[1].quote, ""); // quote not on the page
  assertEquals(a.progress, [{ level: 1, lastScore: null, attempts: 0, at: null }]);
  await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  assertEquals(s.calls.recallPlan, 1);
  await assertRejects(() => recallPlan({ ...s.ctx, userId: "other" }, { documentId: id }), HttpError, "not_found");
});

Deno.test("recall: level 1 grades blanks exactly, moves the level, saves cards", async () => {
  const s = setup();
  const id = await readyDoc(s);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  const bad = await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 1, answer: { blanks: ["wrong word"] } });
  assertEquals(bad.grade.score, 0);
  assertEquals(bad.grade.items[0].status, "wrong");
  assertEquals(bad.nextLevel, 1);
  assertEquals(bad.cardsAdded, 1);
  assert(s.cards[0].front.includes("_____"));
  const good = await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 1, answer: { blanks: ["Key Lines"] } });
  assertEquals(good.grade.score, 100);
  assertEquals(good.nextLevel, 2);
  assertEquals(s.calls.recallGrade.length, 0); // no AI for blanks
  const { progress } = await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  assertEquals(progress[0].level, 2);
  assertEquals(progress[0].attempts, 2);
  // the same missed blank is not saved twice
  await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 1, answer: { blanks: [""] } });
  assertEquals(s.cards.length, 1);
});

Deno.test("recall: levels 2-4 are graded by the AI, with a keyword fallback and a daily limit", async () => {
  const s = setup();
  const id = await readyDoc(s);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  const r = await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 3, answer: { text: "key line, page 3" } });
  assertEquals(r.grade.items.map((x) => x.status), ["recalled", "wrong"]);
  assertEquals(r.grade.score, 50);
  assertEquals(r.grade.summary, "잘했어요");
  assertEquals(r.nextLevel, 3);
  assertEquals(s.cards.map((c) => c.front), ["Which page?"]);
  // empty answer: no AI call, everything missed
  const empty = await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 3, answer: { text: "  " } });
  assertEquals(empty.grade.score, 0);
  assertEquals(empty.nextLevel, 2);
  assertEquals(s.calls.recallGrade.length, 1);
  // level 2 sends questions with answers
  await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 2, answer: { answers: ["핵심 문장", ""] } });
  assert(s.calls.recallGrade[1].includes("Q: What is page 1 about?\nA: 핵심 문장"));
  // daily limit
  for (let i = 0; i < 18; i++) s.usage.push({ user_id: U, kind: "recall_grade" });
  await assertRejects(() => recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 3, answer: { text: "x" } }), HttpError, "recall_quota");
  await assertRejects(() => recallGrade(s.ctx, { documentId: id, lang: "ko", section: 5, level: 3, answer: { text: "x" } }), HttpError, "no_section");
});

Deno.test("recall: falls back to keywords when the AI grader fails", async () => {
  const s = setup({ failGrade: true });
  const id = await readyDoc(s);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  const r = await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 4, answer: { text: "핵심은 key line" } });
  assertEquals(r.grade.items[0].status, "recalled");
});

Deno.test("cards: review moves boxes, a miss goes back to box 1, remove deletes", async () => {
  const s = setup();
  const id = await readyDoc(s);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  await recallPlan(s.ctx, { documentId: id, lang: "ko" });
  await recallGrade(s.ctx, { documentId: id, lang: "ko", section: 0, level: 1, answer: { blanks: [""] } });
  const { cards } = await listCards(s.ctx, { documentId: id });
  const t0 = new Date("2026-12-23T00:00:00Z");
  const c = { ...s.ctx, now: () => t0 };
  assertEquals((await reviewCard(c, { cardId: cards[0].id, known: true })).box, 2);
  const again = await reviewCard(c, { cardId: cards[0].id, known: true });
  assertEquals(again, { box: 3, dueAt: "2026-12-27T00:00:00.000Z" });
  assertEquals((await reviewCard(c, { cardId: cards[0].id, known: false })).box, 1);
  await reviewCard(c, { cardId: cards[0].id, remove: true });
  assertEquals(s.cards.length, 0);
});

Deno.test("cards: createCard, edit front/back, 4-level SRS rating, and getUsage", async () => {
  const s = setup();
  const id = await readyDoc(s, 2);
  await prepareDocument({ ...s.ctx, background: () => {} }, id);
  const t0 = new Date("2026-12-30T00:00:00Z");
  const c = { ...s.ctx, now: () => t0 };

  const created = await createCard(c, { documentId: id, front: "Spacing effect?", back: "Distributed practice improves memory.", page: 1, quote: "key line" });
  assertEquals(created.added, 1);
  assert(created.card);

  await reviewCard(c, { cardId: created.card!.id, front: "What is spacing effect?", back: "Spread study over time." });
  assertEquals(s.cards[0].front, "What is spacing effect?");

  // Easy rating (4) jumps from box 1 -> box 3 (10 days)
  const easy = await reviewCard(c, { cardId: created.card!.id, rating: 4 });
  assertEquals(easy, { box: 3, dueAt: "2027-01-09T00:00:00.000Z" });

  // Again rating (1) resets to box 1 (+10 min)
  const again = await reviewCard(c, { cardId: created.card!.id, rating: 1 });
  assertEquals(again, { box: 1, dueAt: "2026-12-30T00:10:00.000Z" });

  // Usage counts document_uploads accurately even after doc deletion
  s.docs.splice(0);
  const u = await getUsage(c);
  assertEquals(u.plan, "free");
  assertEquals(u.docsUsed, 1);
  assertEquals(u.docsLimit, 2);
});
