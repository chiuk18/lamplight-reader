// One Edge Function, several routes:
//   POST   /api/start      { title, fileHash, pageCount }
//   POST   /api/prepare    { documentId }
//   POST   /api/explain    { documentId, page, lang }
//   POST   /api/chat       { documentId, page, message, lang? }
//   DELETE /api/account
import { adminClient, createSupabaseRepo, userIdFromRequest } from "../_shared/repo_supabase.ts";
import { createClaudeAI } from "../_shared/ai_claude.ts";
import { route } from "../_shared/router.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const db = adminClient();
const repo = createSupabaseRepo(db);
const ai = createClaudeAI();

Deno.serve((req) =>
  route(req, {
    repo,
    ai,
    authenticate: (r) => userIdFromRequest(db, r),
    background: typeof EdgeRuntime !== "undefined" && EdgeRuntime ? (p) => EdgeRuntime!.waitUntil(p) : undefined,
  })
);
