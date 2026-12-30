import type { Plan } from "./types.ts";

export interface PlanLimits {
  /** new documents allowed in the window */
  docs: number;
  /** window length in days for the document allowance */
  windowDays: number;
  maxPages: number;
  chatsPerDay: number;
  /** "explain this paragraph" / "translate this paragraph" taps per day */
  passagesPerDay: number;
  /** AI-graded recall answers (levels 2-4) per day; level 1 is free */
  recallsPerDay: number;
}

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: { docs: 2, windowDays: 7, maxPages: 40, chatsPerDay: 10, passagesPerDay: 40, recallsPerDay: 20 },
  pro: { docs: 40, windowDays: 30, maxPages: 150, chatsPerDay: 80, passagesPerDay: 400, recallsPerDay: 200 },
};

export type LimitCheck =
  | { ok: true; used: number; limit: number }
  | { ok: false; reason: "too_many_pages" | "doc_quota"; used: number; limit: number; resetAt?: string };

/** May this user start a new document now? createdAt = ISO times of their documents. */
export function checkNewDocument(plan: Plan, createdAt: string[], pageCount: number, now: Date): LimitCheck {
  const l = PLAN_LIMITS[plan];
  const since = now.getTime() - l.windowDays * 86400_000;
  const recent = createdAt.map((t) => new Date(t).getTime()).filter((t) => t > since).sort((a, b) => a - b);
  if (pageCount > l.maxPages) return { ok: false, reason: "too_many_pages", used: pageCount, limit: l.maxPages };
  if (recent.length >= l.docs) {
    const resetAt = new Date(recent[recent.length - l.docs] + l.windowDays * 86400_000).toISOString();
    return { ok: false, reason: "doc_quota", used: recent.length, limit: l.docs, resetAt };
  }
  return { ok: true, used: recent.length, limit: l.docs };
}

export function checkChat(plan: Plan, chatsLast24h: number): boolean {
  return chatsLast24h < PLAN_LIMITS[plan].chatsPerDay;
}
