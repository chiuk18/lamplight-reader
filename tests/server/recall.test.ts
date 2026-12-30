import { assert, assertEquals } from "jsr:@std/assert@1";
import {
  blankMatches,
  cardsFromGrade,
  clozeParts,
  gradeByKeywords,
  hasKeyword,
  nextLevel,
  normaliseGrade,
  normaliseRecallPlan,
  type RecallSection,
} from "../../supabase/functions/_shared/recall.ts";

const SEC: RecallSection = {
  title: "What the spacing effect is",
  pages: [2],
  cloze: [{ sentence: "Spacing works best when it is combined with retrieval practice.", answer: "retrieval practice", page: 2 }],
  points: [
    { id: "a", cue: "spacing effect란?", text: "같은 시간이라도 나눠서 하면 더 오래 기억해요.", keywords: ["나눠|나누|spread|divided", "오래|long"], page: 2, quote: "" },
    { id: "b", cue: "왜 효과가 있나?", text: "잊었다가 다시 떠올리는 노력이 기억을 튼튼하게 해요.", keywords: ["잊|forget", "노력|effort"], page: 2, quote: "", trap: { keywords: ["노력", "필요 없"], correction: "노력이 오히려 기억을 튼튼하게 해요." } },
  ],
};

Deno.test("blanks accept small typos, case and plurals, not other words", () => {
  assert(blankMatches("Retrieval Practice", "retrieval practice"));
  assert(blankMatches("retreival practice", "retrieval practice"));
  assert(blankMatches("spacing effects", "spacing effect"));
  assert(!blankMatches("rereading", "retrieval practice"));
  assert(!blankMatches("", "x"));
  assert(!blankMatches("60%", "74%"));
});

Deno.test("keywords match Korean inside words and English at word starts", () => {
  assert(hasKeyword("시간을 나눠서 공부하면", "나눠|spread"));
  assert(hasKeyword("we Spread it out", "나눠|spread"));
  assert(!hasKeyword("widespread", "spread"));
});

Deno.test("levels move up on 80+, down under 50, stay 1..4", () => {
  assertEquals(nextLevel(1, 80), 2);
  assertEquals(nextLevel(4, 100), 4);
  assertEquals(nextLevel(2, 49), 1);
  assertEquals(nextLevel(1, 0), 1);
  assertEquals(nextLevel(3, 60), 3);
});

Deno.test("keyword grading, with traps for backwards answers", () => {
  const g = gradeByKeywords(SEC, { text: "공부를 나눠서 하면 오래 남는다. 노력은 필요 없다" }, 3, "ko");
  assertEquals(g.items.map((i) => i.status), ["recalled", "wrong"]);
  assertEquals(g.score, 50);
  const l2 = gradeByKeywords(SEC, { answers: ["", "잊어버린 뒤 다시 떠올리는 노력"] }, 2, "ko");
  assertEquals(l2.items.map((i) => i.status), ["missed", "recalled"]);
});

Deno.test("AI grade is cleaned: one item per point, unknown status = missed", () => {
  const g = normaliseGrade({ items: [{ id: "b", status: "great", said: "x", feedback: "y" }, { id: "zzz", status: "recalled" }] }, SEC, 4, "en");
  assertEquals(g.items.map((i) => [i.id, i.status]), [["a", "missed"], ["b", "missed"]]);
  assertEquals(g.score, 0);
  assert(g.summary.length > 0);
});

Deno.test("cloze parts and cards", () => {
  assertEquals(clozeParts(SEC.cloze[0]), ["Spacing works best when it is combined with ", "retrieval practice", "."]);
  const cards = cardsFromGrade(SEC, { level: 1, score: 0, summary: "", items: [{ id: "c0", status: "missed", feedback: "" }, { id: "a", status: "recalled", feedback: "" }, { id: "b", status: "wrong", feedback: "" }] });
  assertEquals(cards.map((c) => c.front), ["Spacing works best when it is combined with _____.", "왜 효과가 있나?"]);
});

Deno.test("plan normaliser keeps sentences that are on the page and fixes pages", () => {
  const pages = ["The spacing effect describes a simple pattern: the same total study time produces better long-term memory when it is divided into separate\nsessions with gaps between them.", "x"];
  const p = normaliseRecallPlan(
    {
      sections: [
        {
          title: "Spacing",
          pages: [1, 1, 7],
          cloze: [
            { sentence: "the same total study time produces better long-term memory when it is divided into separate sessions with gaps between them.", answer: "long-term memory", page: 1 },
            { sentence: "the same total study time produces better long-term memory", answer: "the whole thing is way too long to blank", page: 1 },
          ],
          points: [{ cue: "q", text: "t", keywords: ["k", 3], page: 9, quote: "describes a simple pattern" }],
        },
      ],
    },
    "Doc",
    pages,
  );
  assertEquals(p.sections[0].pages, [1]);
  assertEquals(p.sections[0].cloze.length, 1);
  assertEquals(p.sections[0].points[0].page, 1);
  assertEquals(p.sections[0].points[0].quote, "describes a simple pattern");
  assertEquals(p.sections[0].points[0].keywords, ["k"]);
});
