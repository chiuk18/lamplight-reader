import type { TextItem } from "./types.ts";

/** Build the page text from pdf.js items and remember where each item starts. */
export function joinItems(items: TextItem[]): { text: string; starts: number[] } {
  let text = "";
  const starts: number[] = [];
  items.forEach((it, i) => {
    if (i > 0) {
      const prev = items[i - 1];
      if (prev.eol) text += "\n";
      else if (!/\s$/.test(text) && !/^\s/.test(it.s) && it.s.length > 0) text += " ";
    }
    starts.push(text.length);
    text += it.s;
  });
  return { text, starts };
}

const LIGATURES: Record<string, string> = { "\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl" };

/**
 * Normalise text for matching: lower case, one space for any whitespace run,
 * straight quotes, plain hyphens, ligatures expanded. Returns the normalised
 * string and, for every normalised character, the index in the original.
 */
export function normalise(src: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastSpace = true;
  for (let i = 0; i < src.length; i++) {
    let ch = src[i];
    if (LIGATURES[ch]) {
      for (const c of LIGATURES[ch]) {
        norm += c;
        map.push(i);
      }
      lastSpace = false;
      continue;
    }
    if (/\s/.test(ch)) {
      if (lastSpace) continue;
      norm += " ";
      map.push(i);
      lastSpace = true;
      continue;
    }
    if (/[\u2018\u2019\u201B\u2032]/.test(ch)) ch = "'";
    else if (/[\u201C\u201D\u201F\u2033]/.test(ch)) ch = '"';
    else if (/[\u2010-\u2015\u2212]/.test(ch)) ch = "-";
    norm += ch.toLowerCase();
    map.push(i);
    lastSpace = false;
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

export function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/** Trim text to at most n characters on a word boundary. */
export function clip(s: string, n: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const sp = cut.lastIndexOf(" ");
  return (sp > n * 0.6 ? cut.slice(0, sp) : cut) + "…";
}
