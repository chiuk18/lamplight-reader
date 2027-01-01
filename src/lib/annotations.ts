import "expo-sqlite/localStorage/install";

export interface UserNote {
  id: string;
  docId: string;
  page: number;
  quote: string;
  note: string;
  color: "amber" | "blue" | "green" | "purple";
  createdAt: string;
}

const BM_KEY = (docId: string) => `lamplight.bookmarks.${docId}`;
const NOTE_KEY = (docId: string) => `lamplight.notes.${docId}`;
const STREAK_KEY = "lamplight.streak.v1";
const LAST_READ_KEY = "lamplight.lastRead.v1";

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // best effort
  }
}

// ---------- Bookmarks ----------
export function getBookmarks(docId: string): number[] {
  return readJSON<number[]>(BM_KEY(docId), []).filter((n) => Number.isFinite(n) && n >= 1).sort((a, b) => a - b);
}

export function toggleBookmark(docId: string, page: number): number[] {
  const cur = getBookmarks(docId);
  const next = cur.includes(page) ? cur.filter((p) => p !== page) : [...cur, page].sort((a, b) => a - b);
  writeJSON(BM_KEY(docId), next);
  return next;
}

// ---------- User Highlights & Notes ----------
export function getNotes(docId: string): UserNote[] {
  return readJSON<UserNote[]>(NOTE_KEY(docId), []);
}

export function addNote(docId: string, item: Omit<UserNote, "id" | "docId" | "createdAt">): UserNote[] {
  const list = getNotes(docId);
  const next: UserNote[] = [
    {
      ...item,
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      docId,
      createdAt: new Date().toISOString(),
    },
    ...list,
  ];
  writeJSON(NOTE_KEY(docId), next);
  return next;
}

export function removeNote(docId: string, noteId: string): UserNote[] {
  const next = getNotes(docId).filter((n) => n.id !== noteId);
  writeJSON(NOTE_KEY(docId), next);
  return next;
}

// ---------- Last-read timestamps (for "Continue Reading" & sorting) ----------
export function getLastReadMap(): Record<string, string> {
  return readJSON<Record<string, string>>(LAST_READ_KEY, {});
}

export function touchLastRead(docId: string) {
  const map = getLastReadMap();
  map[docId] = new Date().toISOString();
  writeJSON(LAST_READ_KEY, map);
  recordStudyDay();
}

// ---------- Study Streak ----------
function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function recordStudyDay(now = new Date()): number {
  const days = new Set(readJSON<string[]>(STREAK_KEY, []));
  days.add(dayKey(now));
  const sorted = [...days].sort().slice(-90);
  writeJSON(STREAK_KEY, sorted);
  return getStudyStreak(now);
}

export function getStudyStreak(now = new Date()): number {
  const days = new Set(readJSON<string[]>(STREAK_KEY, []));
  if (!days.size) return 0;
  let streak = 0;
  const cursor = new Date(now);
  // Allow streak to continue if user studied yesterday even if not yet today
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// ---------- Direct PDF / Slide Vector Ink Strokes (Highlighter & Pen) ----------
export type InkTool = "highlighter" | "pen";

export interface InkStroke {
  id: string;
  tool: InkTool;
  color: string;
  /** Normalized width relative to page width (e.g. 0.004 for pen, 0.022 for highlighter) */
  width: number;
  /** Normalized 0..1 coordinates so strokes scale perfectly across zoom and devices */
  points: Array<{ x: number; y: number }>;
}

const INK_KEY = (docId: string) => `lamplight.ink.v1.${docId}`;

export function getAllStrokes(docId: string): Record<number, InkStroke[]> {
  return readJSON<Record<number, InkStroke[]>>(INK_KEY(docId), {});
}

export function getPageStrokes(docId: string, pageNo: number): InkStroke[] {
  return getAllStrokes(docId)[pageNo] ?? [];
}

export function addPageStroke(docId: string, pageNo: number, stroke: InkStroke): Record<number, InkStroke[]> {
  const all = getAllStrokes(docId);
  const next = { ...all, [pageNo]: [...(all[pageNo] ?? []), stroke] };
  writeJSON(INK_KEY(docId), next);
  return next;
}

export function undoPageStroke(docId: string, pageNo: number): Record<number, InkStroke[]> {
  const all = getAllStrokes(docId);
  const cur = all[pageNo] ?? [];
  if (!cur.length) return all;
  const next = { ...all, [pageNo]: cur.slice(0, -1) };
  writeJSON(INK_KEY(docId), next);
  return next;
}

export function removePageStroke(docId: string, pageNo: number, strokeId: string): Record<number, InkStroke[]> {
  const all = getAllStrokes(docId);
  const cur = all[pageNo] ?? [];
  const filtered = cur.filter((s) => s.id !== strokeId);
  if (filtered.length === cur.length) return all;
  const next = { ...all, [pageNo]: filtered };
  writeJSON(INK_KEY(docId), next);
  return next;
}

export function clearPageStrokeAll(docId: string, pageNo: number): Record<number, InkStroke[]> {
  return clearPageStrokes(docId, pageNo);
}

export function clearPageStrokes(docId: string, pageNo: number): Record<number, InkStroke[]> {
  const all = getAllStrokes(docId);
  const next = { ...all, [pageNo]: [] };
  writeJSON(INK_KEY(docId), next);
  return next;
}

