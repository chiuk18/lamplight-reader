// Database and file access with the service role. Every query is scoped to the
// signed-in user's id, which comes from their verified login token.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.1";
import type { Flashcard, RecallPlan } from "./recall.ts";
import type { ChatRow, DocumentRow, Repo } from "./service.ts";
import type { Lang, PageExplanation, PageRecord, Plan } from "./types.ts";

export const BUCKET = "pages";

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Verify the caller's login token and return their user id, or null. */
export async function userIdFromRequest(db: SupabaseClient, req: Request): Promise<string | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}

function must<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function createSupabaseRepo(db: SupabaseClient): Repo {
  return {
    async getPlan(userId) {
      const r = must(await db.from("profiles").select("plan, plan_expires_at").eq("id", userId).maybeSingle());
      if (!r) return "free";
      const active = r.plan === "pro" && (!r.plan_expires_at || new Date(r.plan_expires_at) > new Date());
      return (active ? "pro" : "free") as Plan;
    },
    async getLang(userId) {
      const r = must(await db.from("profiles").select("lang").eq("id", userId).maybeSingle());
      return (r?.lang === "en" ? "en" : "ko") as Lang;
    },
    async docCreatedTimes(userId, sinceISO) {
      // deleted documents still count, so deleting and re-uploading does not reset the allowance
      const r = must(await db.from("document_uploads").select("created_at").eq("user_id", userId).gte("created_at", sinceISO));
      return (r ?? []).map((x: { created_at: string }) => x.created_at);
    },
    async findDocByHash(userId, hash) {
      return must(await db.from("documents").select("*").eq("user_id", userId).eq("file_hash", hash).maybeSingle()) as DocumentRow | null;
    },
    async createDocument(row) {
      const doc = must(await db.from("documents").insert(row).select("*").single()) as DocumentRow;
      must(await db.from("document_uploads").insert({ user_id: row.user_id, document_id: doc.id }));
      return doc;
    },
    async getDocument(userId, docId) {
      return must(await db.from("documents").select("*").eq("id", docId).eq("user_id", userId).maybeSingle()) as DocumentRow | null;
    },
    async updateDocument(docId, patch) {
      must(await db.from("documents").update(patch).eq("id", docId));
    },
    async getPages(docId) {
      return (must(await db.from("pages").select("page_no, text, items, width, height, image_path").eq("document_id", docId).order("page_no")) ?? []) as PageRecord[];
    },
    async getExplanation(docId, page, lang) {
      const r = must(await db.from("explanations").select("content").eq("document_id", docId).eq("page_no", page).eq("lang", lang).maybeSingle());
      return (r?.content ?? null) as PageExplanation | null;
    },
    async saveExplanation(userId, docId, page, lang, model, content) {
      must(await db.from("explanations").upsert({ user_id: userId, document_id: docId, page_no: page, lang, model, content }, { onConflict: "document_id,page_no,lang", ignoreDuplicates: true }));
    },
    async chatsSince(userId, sinceISO) {
      const r = await db.from("chat_messages").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("role", "user").gte("created_at", sinceISO);
      if (r.error) throw r.error;
      return r.count ?? 0;
    },
    async usageCount(userId, kind, sinceISO) {
      const r = await db.from("usage_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind).gte("created_at", sinceISO);
      if (r.error) throw r.error;
      return r.count ?? 0;
    },
    async recentChat(docId, limit) {
      const r = must(await db.from("chat_messages").select("role, content, page_no, created_at").eq("document_id", docId).order("created_at", { ascending: false }).limit(limit));
      return ((r ?? []) as ChatRow[]).reverse();
    },
    async saveChat(userId, docId, rows) {
      const t = Date.now();
      must(await db.from("chat_messages").insert(rows.map((r, i) => ({ ...r, user_id: userId, document_id: docId, created_at: new Date(t + i).toISOString() }))));
    },
    async logUsage(row) {
      must(
        await db.from("usage_events").insert({
          user_id: row.user_id,
          document_id: row.document_id,
          kind: row.kind,
          model: row.model,
          input_tokens: row.usage.input_tokens ?? 0,
          output_tokens: row.usage.output_tokens ?? 0,
          cache_write_tokens: row.usage.cache_creation_input_tokens ?? 0,
          cache_read_tokens: row.usage.cache_read_input_tokens ?? 0,
          cost_usd: row.cost_usd,
        }),
      );
    },
    async pageImageBase64(path) {
      const { data, error } = await db.storage.from(BUCKET).download(path);
      if (error || !data) return null;
      return toBase64(new Uint8Array(await data.arrayBuffer()));
    },
    async deleteUserData(userId) {
      // files first (the database rows go with the user through ON DELETE CASCADE)
      const docs = must(await db.from("documents").select("id").eq("user_id", userId)) ?? [];
      for (const d of docs as Array<{ id: string }>) {
        const prefix = `${userId}/${d.id}`;
        const list = must(await db.storage.from(BUCKET).list(prefix, { limit: 1000 })) ?? [];
        if (list.length) must(await db.storage.from(BUCKET).remove(list.map((f: { name: string }) => `${prefix}/${f.name}`)));
      }
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) throw error;
    },
    async getRecallPlan(docId, lang) {
      const r = must(await db.from("recall_plans").select("plan").eq("document_id", docId).eq("lang", lang).maybeSingle());
      return (r?.plan as RecallPlan) ?? null;
    },
    async saveRecallPlan(userId, docId, lang, model, plan) {
      must(await db.from("recall_plans").upsert({ user_id: userId, document_id: docId, lang, model, plan }, { onConflict: "document_id,lang", ignoreDuplicates: true }));
    },
    async getRecallProgress(docId) {
      const rows = (must(await db.from("recall_progress").select("section_idx, level, last_score, attempts, updated_at").eq("document_id", docId)) ?? []) as Array<{ section_idx: number; level: number; last_score: number | null; attempts: number; updated_at: string }>;
      return rows.map((r) => ({ section_idx: r.section_idx, level: r.level as 1 | 2 | 3 | 4, lastScore: r.last_score, attempts: r.attempts, at: r.updated_at }));
    },
    async saveRecallProgress(userId, docId, sectionIdx, p) {
      must(await db.from("recall_progress").upsert({ user_id: userId, document_id: docId, section_idx: sectionIdx, level: p.level, last_score: p.lastScore, attempts: p.attempts, updated_at: p.at ?? new Date().toISOString() }, { onConflict: "document_id,section_idx" }));
    },
    async addCards(userId, docId, cards, dueAt) {
      if (!cards.length) return 0;
      const rows = cards.map((c) => ({ user_id: userId, document_id: docId, front: c.front.slice(0, 600), back: c.back.slice(0, 600), page_no: c.page, quote: c.quote, due_at: dueAt }));
      const added = must(await db.from("flashcards").upsert(rows, { onConflict: "document_id,front", ignoreDuplicates: true }).select("id")) ?? [];
      return (added as unknown[]).length;
    },
    async listCards(userId, docId) {
      let q = db.from("flashcards").select("*").eq("user_id", userId);
      if (docId) q = q.eq("document_id", docId);
      const rows = (must(await q.order("due_at")) ?? []) as CardRow[];
      return rows.map(cardOf);
    },
    async getCard(userId, cardId) {
      const r = must(await db.from("flashcards").select("*").eq("id", cardId).eq("user_id", userId).maybeSingle()) as CardRow | null;
      return r ? cardOf(r) : null;
    },
    async updateCard(cardId, patch) {
      const row: Record<string, unknown> = {};
      if (patch.box !== undefined) row.box = patch.box;
      if (patch.dueAt !== undefined) row.due_at = patch.dueAt;
      if (patch.front !== undefined) row.front = patch.front.slice(0, 600);
      if (patch.back !== undefined) row.back = patch.back.slice(0, 600);
      if (Object.keys(row).length) must(await db.from("flashcards").update(row).eq("id", cardId));
    },
    async deleteCard(userId, cardId) {
      must(await db.from("flashcards").delete().eq("id", cardId).eq("user_id", userId));
    },
  };
}

interface CardRow {
  id: string;
  document_id: string;
  front: string;
  back: string;
  page_no: number;
  quote: string;
  box: number;
  due_at: string;
  created_at: string;
}

function cardOf(r: CardRow): Flashcard {
  return { id: r.id, documentId: r.document_id, front: r.front, back: r.back, page: r.page_no, quote: r.quote, box: r.box, dueAt: r.due_at, createdAt: r.created_at };
}
