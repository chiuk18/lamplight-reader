// Talks to Supabase: database (read, protected by row level security),
// storage (page images) and the `api` Edge Function (anything that uses AI).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Flashcard, RecallGrade, RecallLevel, RecallPlan, ReviewRating, SectionProgress } from "../../supabase/functions/_shared/recall.ts";
import type { Backend, ChatMessage, DocSummary, PageData, PageText, UsageInfo } from "./backend";
import { BackendError } from "./backend";
import { base64ToBytes } from "./bytes";
import { joinItems } from "../../supabase/functions/_shared/text.ts";
import { PLAN_LIMITS } from "../../supabase/functions/_shared/limits.ts";
import type { DocMap, Lang, PageExplanation, Plan, TextItem } from "../../supabase/functions/_shared/types.ts";

const BUCKET = "pages";

interface DocRow {
  id: string;
  title: string;
  page_count: number;
  status: DocSummary["status"];
  created_at: string;
  doc_map?: DocMap | null;
}

const toSummary = (d: DocRow): DocSummary => ({ id: d.id, title: d.title, pageCount: d.page_count, status: d.status, createdAt: d.created_at });

export function createServerBackend(db: SupabaseClient, userId: string): Backend {
  async function call<T>(path: string, body: unknown, method: "POST" | "DELETE" = "POST"): Promise<T> {
    const { data, error } = await db.functions.invoke(`api/${path}`, { body: body as Record<string, unknown>, method });
    if (error) {
      let payload: Record<string, unknown> = {};
      const ctx = (error as { context?: Response }).context;
      try {
        if (ctx && typeof ctx.json === "function") payload = await ctx.json();
      } catch {
        // not JSON
      }
      throw new BackendError(String(payload.error ?? "network"), payload);
    }
    return data as T;
  }

  return {
    kind: "server",
    async listDocuments() {
      const { data, error } = await db.from("documents").select("id, title, page_count, status, created_at").order("created_at", { ascending: false });
      if (error) throw new BackendError("network");
      const docs = (data as DocRow[]).map(toSummary);
      const ready = docs.filter((d) => d.status === "ready");
      if (ready.length) {
        const { data: urls } = await db.storage.from(BUCKET).createSignedUrls(ready.map((d) => `${userId}/${d.id}/1.jpg`), 60 * 60 * 6);
        const byPath = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]));
        for (const d of ready) {
          const u = byPath.get(`${userId}/${d.id}/1.jpg`);
          if (u) d.thumb = { uri: u };
        }
      }
      return docs;
    },

    async getDocument(id) {
      const [{ data: doc, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
        db.from("documents").select("id, title, page_count, status, created_at, doc_map").eq("id", id).single(),
        db.from("pages").select("page_no, width, height, text, items, image_path").eq("document_id", id).order("page_no"),
      ]);
      if (e1 || e2 || !doc) throw new BackendError("not_found");
      const list = (rows ?? []) as Array<{ page_no: number; width: number; height: number; text: string; items: TextItem[]; image_path: string }>;
      const signed = list.length ? await db.storage.from(BUCKET).createSignedUrls(list.map((r) => r.image_path), 60 * 60 * 6) : { data: [] };
      const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
      const pages: PageData[] = list.map((r) => ({
        pageNo: r.page_no,
        image: { uri: urls.get(r.image_path) ?? "" },
        width: r.width,
        height: r.height,
        text: r.text,
        items: r.items ?? [],
      }));
      const row = doc as DocRow;
      return { doc: toSummary(row), pages, docMap: row.doc_map ?? null };
    },

    async peekExplanation(id, page, lang) {
      const { data } = await db.from("explanations").select("content").eq("document_id", id).eq("page_no", page).eq("lang", lang).maybeSingle();
      return (data?.content as PageExplanation) ?? null;
    },

    async getExplanation(id, page, lang) {
      const saved = await this.peekExplanation(id, page, lang);
      if (saved) return saved;
      const r = await call<{ explanation: PageExplanation }>("explain", { documentId: id, page, lang });
      return r.explanation;
    },

    async chatHistory(id) {
      const { data } = await db.from("chat_messages").select("role, content, page_no").eq("document_id", id).order("created_at").limit(100);
      return ((data ?? []) as Array<{ role: ChatMessage["role"]; content: string; page_no: number }>).map((m) => ({ role: m.role, content: m.content, pageNo: m.page_no }));
    },

    async chat(id, page, lang, message) {
      const r = await call<{ reply: string }>("chat", { documentId: id, page, lang, message });
      return r.reply;
    },

    async clearChat(id) {
      await db.from("chat_messages").delete().eq("document_id", id);
    },

    async renameDocument(id, title) {
      const clean = title.trim().slice(0, 200);
      if (!clean) return;
      const { error } = await db.from("documents").update({ title: clean }).eq("id", id);
      if (error) throw new BackendError("network");
    },

    async deleteDocument(id) {
      const prefix = `${userId}/${id}`;
      const { data: files } = await db.storage.from(BUCKET).list(prefix, { limit: 1000 });
      if (files?.length) await db.storage.from(BUCKET).remove(files.map((f) => `${prefix}/${f.name}`));
      const { error } = await db.from("documents").delete().eq("id", id);
      if (error) throw new BackendError("network");
    },

    async usage() {
      try {
        return await call<UsageInfo>("usage", {});
      } catch {
        const { data: prof } = await db.from("profiles").select("plan, plan_expires_at").eq("id", userId).maybeSingle();
        const plan: Plan = prof?.plan === "pro" && (!prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date()) ? "pro" : "free";
        const l = PLAN_LIMITS[plan];
        const since = new Date(Date.now() - l.windowDays * 86400_000).toISOString();
        const { count } = await db.from("documents").select("id", { count: "exact", head: true }).gte("created_at", since);
        return {
          plan,
          docsUsed: count ?? 0,
          docsLimit: l.docs,
          windowDays: l.windowDays,
          maxPages: l.maxPages,
          chatsLimit: l.chatsPerDay,
          passagesLimit: l.passagesPerDay,
          recallsLimit: l.recallsPerDay,
        };
      }
    },

    async startUpload(input) {
      return call<{ documentId: string; existing: boolean; status?: DocSummary["status"] }>("start", input);
    },

    async uploadPageText(documentId, p: PageText) {
      const { text } = joinItems(p.items);
      const { error } = await db
        .from("pages")
        .upsert({ document_id: documentId, page_no: p.pageNo, user_id: userId, text, items: p.items, width: p.width, height: p.height, image_path: `${userId}/${documentId}/${p.pageNo}.jpg` }, { onConflict: "document_id,page_no", ignoreDuplicates: true });
      if (error) throw new BackendError("upload_failed");
    },

    async uploadPageImage(documentId, pageNo, jpegBase64) {
      const up = await db.storage.from(BUCKET).upload(`${userId}/${documentId}/${pageNo}.jpg`, base64ToBytes(jpegBase64), { contentType: "image/jpeg", upsert: true });
      if (up.error) throw new BackendError("upload_failed");
    },

    async passage(id, page, lang, text, mode) {
      const r = await call<{ text: string }>("passage", { documentId: id, page, lang, text, mode });
      return r.text;
    },

    async getPageTranslation(id, page, lang, paragraphs) {
      const cacheKey = `lamplight.bilingual.${id}.${page}.${lang}`;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as import("../../supabase/functions/_shared/types.ts").PageTranslation;
          if (parsed.items?.length === paragraphs.length) return parsed;
        }
      } catch {
        // ignore cache read error
      }
      const items = await Promise.all(
        paragraphs.map(async (text, index) => {
          const [tr, ex] = await Promise.all([
            call<{ text: string }>("passage", { documentId: id, page, lang, text, mode: "translate" }).then((r) => r.text).catch(() => text),
            call<{ text: string }>("passage", { documentId: id, page, lang, text, mode: "explain" }).then((r) => r.text).catch(() => ""),
          ]);
          return { index, translation: tr, explanation: ex };
        }),
      );
      const out = { page, lang, items };
      try {
        localStorage.setItem(cacheKey, JSON.stringify(out));
      } catch {
        // best effort
      }
      return out;
    },

    async recallPlan(id, lang) {
      return await call<{ plan: RecallPlan; progress: SectionProgress[] }>("recall-plan", { documentId: id, lang });
    },
    async gradeRecall(id, lang, section, level, answer) {
      return await call<{ grade: RecallGrade; nextLevel: RecallLevel; cardsAdded: number }>("recall-grade", { documentId: id, lang, section, level, answer });
    },
    async cards(documentId) {
      return (await call<{ cards: Flashcard[] }>("cards", { documentId })).cards;
    },
    async addCard(documentId, card) {
      const r = await call<{ added: number; card: Flashcard | null }>("card-add", { documentId, ...card });
      return r.card;
    },
    async updateCard(cardId, patch) {
      await call("card-review", { cardId, front: patch.front, back: patch.back });
    },
    async reviewCard(cardId, known, rating?: ReviewRating) {
      await call("card-review", { cardId, known, ...(rating ? { rating } : {}) });
    },
    async removeCard(cardId) {
      await call("card-review", { cardId, remove: true });
    },

    async prepare(documentId) {
      await call("prepare", { documentId });
    },

    async setLang(lang: Lang) {
      await db.from("profiles").update({ lang }).eq("id", userId);
    },

    async getConsent() {
      const { data } = await db.from("profiles").select("ai_consent_at").eq("id", userId).maybeSingle();
      return Boolean(data?.ai_consent_at);
    },

    async recordConsent() {
      await db.from("profiles").update({ ai_consent_at: new Date().toISOString() }).eq("id", userId);
    },

    async deleteAccount() {
      await call("account", {}, "DELETE");
      await db.auth.signOut();
    },
  };
}
