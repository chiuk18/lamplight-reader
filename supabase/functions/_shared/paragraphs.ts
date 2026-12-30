import type { TextItem } from "./types.ts";

export interface Paragraph {
  /** reading text with line-end hyphens joined */
  text: string;
  /** index of the first and last item in the page's item list */
  from: number;
  to: number;
  /** top of the paragraph, 0..1 of the page */
  y: number;
  /** looks like a heading (short, larger font, no full stop) */
  heading: boolean;
}

interface Line {
  from: number;
  to: number;
  text: string;
  x: number;
  y: number;
  h: number;
  right: number;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((p, q) => p - q);
  return s[Math.floor(s.length / 2)];
}

/** Group pdf.js items into lines (items end with eol, or the next item sits on another baseline). */
export function linesOf(items: TextItem[]): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  items.forEach((it, i) => {
    const newLine = !cur || Math.abs(it.y - cur.y) > Math.max(it.h, cur.h) * 0.5 || it.x < cur.right - 0.02;
    if (newLine) {
      if (cur) lines.push(cur);
      cur = { from: i, to: i, text: it.s, x: it.x, y: it.y, h: it.h, right: it.x + it.w };
    } else if (cur) {
      cur.to = i;
      cur.text += (/\s$/.test(cur.text) || /^\s/.test(it.s) ? "" : " ") + it.s;
      cur.right = Math.max(cur.right, it.x + it.w);
      cur.h = Math.max(cur.h, it.h);
    }
    if (it.eol && cur) {
      lines.push(cur);
      cur = null;
    }
  });
  if (cur) lines.push(cur);
  return lines.filter((l) => l.text.trim().length > 0);
}

/** Join lines into one string, mending words split by a line-end hyphen ("organi-" + "zation"). */
export function joinLines(texts: string[]): string {
  let out = "";
  for (const raw of texts) {
    const t = raw.trim();
    if (!out) out = t;
    else if (/[a-z]-$/.test(out) && /^[a-z]/.test(t)) out = out.slice(0, -1) + t;
    else out += " " + t;
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Split a page into paragraphs for the reading view: a new paragraph starts
 * after a bigger vertical gap, at a jump back up the page (next column), when
 * a line is indented, or after a line that stops well short of the column edge.
 */
export function paragraphsOf(items: TextItem[]): Paragraph[] {
  const lines = linesOf(items);
  if (!lines.length) return [];
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const g = lines[i].y - lines[i - 1].y;
    if (g > 0) gaps.push(g);
  }
  const step = median(gaps) || median(lines.map((l) => l.h)) * 1.3;
  const bodyH = median(lines.map((l) => l.h));
  const groups: Line[][] = [];
  let group: Line[] = [];
  let colRight = lines[0].right;
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    let split = false;
    if (prev) {
      const gap = l.y - prev.y;
      const jumped = gap < -bodyH; // went back up: new column
      const bigGap = gap > step * 1.25;
      const indented = l.x - prev.x > bodyH * 0.8 && Math.abs(l.y - prev.y) < step * 1.6;
      const shortPrev = prev.right < colRight - bodyH * 3 && /[.!?:)"']$/.test(prev.text.trim());
      const sizeChange = Math.abs(l.h / prev.h - 1) > 0.08;
      const headingAbove = prev.right < colRight - bodyH * 3 && !/[.!?,;]$/.test(prev.text.trim()) && /^[A-Z0-9]/.test(l.text.trim()) && (group.length <= 2);
      // a paragraph often runs on from the bottom of one column to the top of the next
      const newColumnPara = jumped && /[.!?:"')]$/.test(prev.text.trim());
      split = newColumnPara || (!jumped && bigGap) || indented || shortPrev || sizeChange || headingAbove;
      if (jumped) colRight = l.right;
    }
    if (split && group.length) {
      groups.push(group);
      group = [];
    }
    colRight = Math.max(colRight, l.right);
    group.push(l);
  });
  if (group.length) groups.push(group);
  const out = groups.map((g) => {
    const text = joinLines(g.map((l) => l.text));
    const h = median(g.map((l) => l.h));
    return {
      text,
      from: g[0].from,
      to: g[g.length - 1].to,
      y: g[0].y,
      h,
      heading: g.length <= 2 && text.length < 120 && !/[.!?]$/.test(text) && (h > bodyH * 1.12 || /^(\d+(\.\d+)*\.?|[IVX]+\.)\s+[A-Z]/.test(text) || /^(abstract|introduction|conclusions?|references|methods?|results|discussion)$/i.test(text)),
    };
  });
  // a title wrapped over two lines arrives as two headings: put them back together
  const merged: typeof out = [];
  for (const p of out) {
    const last = merged[merged.length - 1];
    if (last && last.heading && p.heading && Math.abs(last.h / p.h - 1) < 0.08 && p.y - last.y < step * 2.2) {
      last.text = `${last.text} ${p.text}`;
      last.to = p.to;
    } else merged.push({ ...p });
  }
  return merged.map(({ h: _h, ...p }) => p);
}
