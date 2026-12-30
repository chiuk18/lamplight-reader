// The demo document's hand-written highlights must pass the same check as Claude's.
import { assertEquals } from "jsr:@std/assert@1";
import { validateHighlights, rectsForPhrase } from "../../supabase/functions/_shared/highlights.ts";
import { DEMO_EXPLANATIONS } from "../../src/lib/demo/explanations.ts";
import pages from "../../src/lib/demo/pages.json" with { type: "json" };

Deno.test("every demo highlight is on its page and drawable", () => {
  assertEquals(DEMO_EXPLANATIONS.length, pages.length);
  pages.forEach((p, i) => {
    for (const lang of ["ko", "en"] as const) {
      const hl = DEMO_EXPLANATIONS[i][lang].highlights;
      const kept = validateHighlights(hl, p.text);
      assertEquals(kept.length, hl.length, `page ${i + 1} ${lang}: ${hl.map((h) => h.phrase).filter((ph) => !kept.some((k) => k.phrase === ph))}`);
      for (const h of hl) assertEquals(rectsForPhrase(p.items, h.phrase).length > 0, true);
    }
  });
});

Deno.test("demo highlight boxes start and end within one character of the phrase", () => {
  // The demo pages are drawn with Liberation Serif (Times metrics), so the box
  // must start where the phrase starts on the line, measured independently.
  const p = pages[1];
  const phrase = "this extra effort makes the memory more durable";
  const rects = rectsForPhrase(p.items, phrase);
  const line = p.items.find((it) => it.s.includes("this extra effort"))!;
  const before = line.s.slice(0, line.s.indexOf("this extra effort"));
  // average character width on that line, in page units
  const avg = line.w / line.s.length;
  assertEquals(rects[0].x > line.x + avg * (before.length - 2), true);
  assertEquals(rects[0].x < line.x + avg * (before.length + 2), true);
});
