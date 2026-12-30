import { assert, assertAlmostEquals, assertEquals } from "jsr:@std/assert@1";
import { findPhrase, rectsForPhrase, validateHighlights } from "../../supabase/functions/_shared/highlights.ts";
import { joinItems, normalise } from "../../supabase/functions/_shared/text.ts";
import { normaliseExplanation, paragraphs } from "../../supabase/functions/_shared/explanation.ts";
import { checkNewDocument, checkChat } from "../../supabase/functions/_shared/limits.ts";
import { costUSD } from "../../supabase/functions/_shared/pricing.ts";
import { docMapText, normaliseDocMap } from "../../supabase/functions/_shared/docmap.ts";
import { explainSystemPrompt, explainUserPrompt } from "../../supabase/functions/_shared/prompts.ts";
import type { TextItem } from "../../supabase/functions/_shared/types.ts";

Deno.test("normalise collapses space, quotes, dashes, ligatures and keeps a map", () => {
  const { norm, map } = normalise("The  \u201Cspacing\u201D\n effect \u2014 e\ufb03cient");
  assertEquals(norm, 'the "spacing" effect - efficient');
  assertEquals(map.length, norm.length);
  assertEquals("The  \u201Cspacing\u201D\n effect \u2014 e\ufb03cient"[map[4]], "\u201C");
});

Deno.test("findPhrase matches across line breaks and case", () => {
  const text = "Results\nStudents who spaced their\nreview remembered more.";
  const r = findPhrase(text, "students who spaced their review");
  assert(r);
  assertEquals(text.slice(r[0], r[1]), "Students who spaced their\nreview");
  assertEquals(findPhrase(text, "not here"), null);
});

const PAGE = "A Study Title\nSpaced practice means splitting study time into short sessions.\nIn our study, spaced groups scored 18% higher.";

Deno.test("validateHighlights keeps real phrases and drops bad ones", () => {
  const out = validateHighlights(
    [
      { phrase: "splitting study time into short sessions", kind: "definition", note: "def" },
      { phrase: "A Study Title", kind: "claim", note: "title line" },
      { phrase: "spaced groups scored 18% higher", kind: "weird", note: "result" },
      { phrase: "short", kind: "claim", note: "one word" },
      { phrase: "invented sentence not present", kind: "claim", note: "x" },
      { phrase: "study time into short", kind: "claim", note: "overlaps first" },
      { phrase: "Spaced practice means", kind: "claim", note: "" },
    ],
    PAGE,
  );
  assertEquals(out.map((h) => h.phrase), ["splitting study time into short sessions", "spaced groups scored 18% higher"]);
  assertEquals(out[1].kind, "claim"); // unknown kind falls back
  assertEquals(validateHighlights("nope", PAGE), []);
});

Deno.test("rectsForPhrase gives partial boxes and merges on a line", () => {
  const items: TextItem[] = [
    { s: "Spaced practice means", x: 0.1, y: 0.2, w: 0.42, h: 0.02 },
    { s: "splitting study time.", x: 0.53, y: 0.2, w: 0.42, h: 0.02, eol: true },
    { s: "Next line here", x: 0.1, y: 0.23, w: 0.3, h: 0.02, eol: true },
  ];
  assertEquals(joinItems(items).text, "Spaced practice means splitting study time.\nNext line here");
  const rects = rectsForPhrase(items, "practice means splitting");
  assertEquals(rects.length, 1);
  // "Spaced " is 7 characters of 21, but narrower than average in Times
  assert(rects[0].x > 0.1 + 0.42 * 0.25 && rects[0].x < 0.1 + 0.42 * 0.4);
  assert(rects[0].x + rects[0].w > 0.53);
  const two = rectsForPhrase(items, "study time. Next line");
  assertEquals(two.length, 2);
  assertEquals(rectsForPhrase(items, "missing words"), []);
});

Deno.test("normaliseExplanation clamps, trims and validates", () => {
  const e = normaliseExplanation(
    { importance: 11, gist: " g ", simple: "s", terms: [{ term: "a", meaning: "b" }, { term: "", meaning: "x" }, 5], highlights: [{ phrase: "spaced groups scored 18% higher", kind: "result", note: "n" }] },
    PAGE,
  );
  assert(e);
  assertEquals(e.importance, 5);
  assertEquals(e.gist, "g");
  assertEquals(e.terms.length, 1);
  assertEquals(e.highlights.length, 1);
  assertEquals(e.context, "");
  assertEquals(normaliseExplanation({ gist: "only" }, PAGE), null);
  assertEquals(normaliseExplanation(null, PAGE), null);
  assertEquals(paragraphs("one\ntwo\n\n three "), ["one two", "three"]);
});

Deno.test("free plan: 2 documents per 7 days, 40 pages max", () => {
  const now = new Date("2026-12-21T00:00:00Z");
  assertEquals(checkNewDocument("free", [], 10, now).ok, true);
  const two = ["2026-12-15T00:00:00Z", "2026-12-20T00:00:00Z"];
  const r = checkNewDocument("free", two, 10, now);
  assertEquals(r.ok, false);
  if (!r.ok) {
    assertEquals(r.reason, "doc_quota");
    assertEquals(r.resetAt, "2026-12-22T00:00:00.000Z");
  }
  assertEquals(checkNewDocument("free", ["2026-12-01T00:00:00Z", "2026-12-20T00:00:00Z"], 10, now).ok, true);
  const big = checkNewDocument("free", [], 41, now);
  assertEquals(big.ok ? "" : big.reason, "too_many_pages");
  assertEquals(checkNewDocument("pro", two, 120, now).ok, true);
  assertEquals(checkChat("free", 9), true);
  assertEquals(checkChat("free", 10), false);
});

Deno.test("cost per call", () => {
  assertAlmostEquals(costUSD("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 }), 0.6, 1e-9);
  assertAlmostEquals(costUSD("claude-sonnet-5-5", { input_tokens: 2000, output_tokens: 1600, cache_read_input_tokens: 3000 }), 0.004 + 0.016 + 0.0003, 1e-9);
  assertEquals(costUSD("unknown", { input_tokens: 5 }), 0);
});

Deno.test("doc map keeps valid outline and renders as text", () => {
  const m = normaliseDocMap({ title: "", summary: "sum", outline: [{ page: 1, heading: "Intro" }, { page: 7, heading: "x" }] }, ["first page text", ""], "File name");
  assertEquals(m.title, "File name");
  assertEquals(m.outline.length, 1);
  const t = docMapText(m);
  assert(t.includes("p.1 Intro"));
  assert(t.includes("p.2: (no text"));
});

Deno.test("prompts carry the language rules", () => {
  assert(explainSystemPrompt("ko").includes("해요체"));
  assert(explainSystemPrompt("ko").includes("keep subject terms in English"));
  assert(!explainSystemPrompt("en").includes("해요체"));
  const u = explainUserPrompt({ page: 1, pageCount: 3, current: "now", next: "after" });
  assert(u.includes("no page before") && u.includes("PAGE 2 (context only)"));
});

import { joinLines, paragraphsOf } from "../../supabase/functions/_shared/paragraphs.ts";
import pagesJson from "../../src/lib/demo/pages.json" with { type: "json" };

Deno.test("joinLines mends hyphenated words but keeps real hyphens", () => {
  assertEquals(joinLines(["the organi-", "zation of memory"]), "the organization of memory");
  assertEquals(joinLines(["long-", "Term"]), "long- Term");
  assertEquals(joinLines(["a 60-minute", "session"]), "a 60-minute session");
});

Deno.test("paragraphsOf splits the demo pages into headings and paragraphs", () => {
  const p2 = paragraphsOf(pagesJson[1].items as TextItem[]);
  assertEquals(p2.map((p) => p.heading), [true, false, false, false]);
  assert(p2[1].text.startsWith("The spacing effect describes"));
  assert(p2[3].text.endsWith("can be misleading."));
  const p1 = paragraphsOf(pagesJson[0].items as TextItem[]);
  assert(p1.some((p) => p.heading && p.text === "Abstract"));
  assert(p1.some((p) => p.heading && p.text === "1. Introduction"));
});

Deno.test("paragraphsOf starts a new paragraph at a new column", () => {
  const L = (s: string, x: number, y: number, w = 0.38): TextItem => ({ s, x, y, w, h: 0.012, eol: true });
  const items = [L("Left column line one continues", 0.08, 0.1), L("and ends here.", 0.08, 0.115, 0.2), L("Right column starts", 0.54, 0.1), L("and goes on.", 0.54, 0.115, 0.2)];
  const ps = paragraphsOf(items);
  assertEquals(ps.length, 2);
  assertEquals(ps[1].text, "Right column starts and goes on.");
});
