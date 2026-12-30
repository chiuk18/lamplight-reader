import type { Highlight, HighlightKind, Rect, TextItem } from "./types.ts";
import { HIGHLIGHT_KINDS } from "./types.ts";
import { joinItems, normalise, wordCount } from "./text.ts";

export const MIN_WORDS = 2;
export const MAX_WORDS = 18;
export const MAX_HIGHLIGHTS = 3;

/** Find where a phrase sits in the page text. Returns original-text [start, end) or null. */
export function findPhrase(pageText: string, phrase: string): [number, number] | null {
  const page = normalise(pageText);
  const p = normalise(phrase).norm.replace(/^["'(]+|["'.,;:)]+$/g, "");
  if (!p) return null;
  const at = page.norm.indexOf(p);
  if (at < 0) return null;
  const start = page.map[at];
  const end = page.map[at + p.length - 1] + 1;
  return [start, end];
}

/**
 * Keep only highlights that are safe to draw: the phrase is really on the page,
 * 2..18 words long, not the page's first line (usually a title), and not
 * overlapping another kept highlight. At most 3.
 */
export function validateHighlights(raw: unknown, pageText: string): Highlight[] {
  if (!Array.isArray(raw)) return [];
  const firstLineEnd = (() => {
    const t = pageText.trimStart();
    const lead = pageText.length - t.length;
    const nl = t.indexOf("\n");
    return lead + (nl < 0 ? t.length : nl);
  })();
  const kept: Array<Highlight & { range: [number, number] }> = [];
  for (const h of raw) {
    if (kept.length >= MAX_HIGHLIGHTS) break;
    if (!h || typeof h !== "object") continue;
    const phrase = String((h as Record<string, unknown>).phrase ?? "").trim();
    const note = String((h as Record<string, unknown>).note ?? "").trim();
    let kind = String((h as Record<string, unknown>).kind ?? "") as HighlightKind;
    if (!HIGHLIGHT_KINDS.includes(kind)) kind = "claim";
    const n = wordCount(phrase);
    if (n < MIN_WORDS || n > MAX_WORDS || !note) continue;
    const range = findPhrase(pageText, phrase);
    if (!range) continue;
    // reject a phrase that sits wholly inside the first line, if the page has more lines
    if (range[1] <= firstLineEnd && firstLineEnd < pageText.trim().length) continue;
    if (kept.some((k) => range[0] < k.range[1] && k.range[0] < range[1])) continue;
    kept.push({ phrase, kind, note, range });
  }
  return kept.map(({ phrase, kind, note }) => ({ phrase, kind, note }));
}

// Character widths of Times-Roman (per 1000 em; Times New Roman and Liberation
// Serif share them). Used to place a box inside a text run more accurately than
// "every character is the same width". Other fonts still land close.
const TIMES =
  "250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541"
    .split(",")
    .map(Number);

export function charWidth(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 32 && code <= 126) return TIMES[code - 32];
  if (code >= 0xac00 && code <= 0xd7a3) return 1000; // Hangul syllables are full width
  if (code >= 0x4e00 && code <= 0x9fff) return 1000; // CJK
  return 500;
}

/** Share of the run's width taken by characters [0, i). */
function widthFraction(s: string, i: number): number {
  let total = 0;
  let before = 0;
  for (let k = 0; k < s.length; k++) {
    const w = charWidth(s[k]);
    if (k < i) before += w;
    total += w;
  }
  return total ? before / total : 0;
}

/** Boxes to draw for one phrase, in 0..1 page units. Runs on the same line are merged. */
export function rectsForPhrase(items: TextItem[], phrase: string): Rect[] {
  const { text, starts } = joinItems(items);
  const range = findPhrase(text, phrase);
  if (!range) return [];
  const [a, b] = range;
  const rects: Rect[] = [];
  items.forEach((it, i) => {
    const s = starts[i];
    const e = s + it.s.length;
    if (e <= a || s >= b || it.s.length === 0) return;
    const from = Math.max(a, s) - s;
    const to = Math.min(b, e) - s;
    const x = it.x + it.w * widthFraction(it.s, from);
    const w = it.w * (widthFraction(it.s, to) - widthFraction(it.s, from));
    rects.push({ x, y: it.y, w, h: it.h });
  });
  // merge boxes that sit on the same line and touch
  const merged: Rect[] = [];
  for (const r of rects) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.y - r.y) < r.h * 0.5 && r.x - (last.x + last.w) < r.h) {
      const right = Math.max(last.x + last.w, r.x + r.w);
      last.x = Math.min(last.x, r.x);
      last.w = right - last.x;
      last.h = Math.max(last.h, r.h);
    } else merged.push({ ...r });
  }
  return merged;
}
