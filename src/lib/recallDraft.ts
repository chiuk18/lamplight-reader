import "expo-sqlite/localStorage/install";
import type { RecallLevel } from "../../supabase/functions/_shared/recall.ts";

export interface RecallDraft {
  blanks: string[];
  answers: string[];
  text: string;
  updatedAt: string;
}

const KEY = (docId: string, sectionIdx: number, level: RecallLevel) => `lamplight.draft.${docId}.${sectionIdx}.${level}`;

export function loadDraft(docId: string, sectionIdx: number, level: RecallLevel): RecallDraft | null {
  try {
    const raw = localStorage.getItem(KEY(docId, sectionIdx, level));
    return raw ? (JSON.parse(raw) as RecallDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(docId: string, sectionIdx: number, level: RecallLevel, draft: Omit<RecallDraft, "updatedAt">) {
  try {
    const hasContent = draft.blanks.some((b) => b.trim()) || draft.answers.some((a) => a.trim()) || draft.text.trim().length > 0;
    if (!hasContent) {
      localStorage.removeItem(KEY(docId, sectionIdx, level));
      return;
    }
    localStorage.setItem(KEY(docId, sectionIdx, level), JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }));
  } catch {
    // best effort
  }
}

export function clearDraft(docId: string, sectionIdx: number, level: RecallLevel) {
  try {
    localStorage.removeItem(KEY(docId, sectionIdx, level));
  } catch {
    // best effort
  }
}
