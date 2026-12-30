import type { AI, Ctx, Repo } from "./service.ts";
import { chat, createCard, deleteAccount, explainPage, getUsage, HttpError, listCards, passage, prepareDocument, recallGrade, recallPlan, reviewCard, startDocument } from "./service.ts";
import type { Lang } from "./types.ts";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

export interface RouteDeps {
  repo: Repo;
  ai: AI;
  authenticate: (req: Request) => Promise<string | null>;
  background?: (p: Promise<unknown>) => void;
  now?: () => Date;
}

export async function route(req: Request, deps: RouteDeps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const path = new URL(req.url).pathname.replace(/\/+$/, "").split("/").pop() ?? "";
  try {
    const userId = await deps.authenticate(req);
    if (!userId) throw new HttpError(401, "unauthorized");
    const c: Ctx = { repo: deps.repo, ai: deps.ai, userId, background: deps.background, now: deps.now };
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (req.method === "POST" && path === "start") return json(200, await startDocument(c, body));
    if (req.method === "POST" && path === "prepare") return json(200, await prepareDocument(c, String(body.documentId ?? "")));
    if (req.method === "POST" && path === "explain") {
      const page = Math.round(Number(body.page));
      const lang: Lang = body.lang === "en" ? "en" : "ko";
      if (!Number.isFinite(page) || page < 1) throw new HttpError(400, "bad_page");
      return json(200, await explainPage(c, String(body.documentId ?? ""), page, lang));
    }
    if (req.method === "POST" && path === "chat") return json(200, await chat(c, body));
    if (req.method === "POST" && path === "passage") return json(200, await passage(c, body));
    if (req.method === "POST" && path === "recall-plan") return json(200, await recallPlan(c, body));
    if (req.method === "POST" && path === "recall-grade") return json(200, await recallGrade(c, body));
    if (req.method === "POST" && path === "cards") return json(200, await listCards(c, body));
    if (req.method === "POST" && path === "card-add") return json(200, await createCard(c, body));
    if (req.method === "POST" && path === "card-review") return json(200, await reviewCard(c, body));
    if (req.method === "POST" && path === "usage") return json(200, await getUsage(c));
    if (req.method === "DELETE" && path === "account") return json(200, await deleteAccount(c));
    throw new HttpError(404, "no_route");
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code, ...(e.extra ?? {}) });
    console.error(e);
    return json(500, { error: "server_error" });
  }
}
