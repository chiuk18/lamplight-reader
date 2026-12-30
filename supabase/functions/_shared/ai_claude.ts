// Claude API calls. Runs only on the server: the API key never ships in the app.
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";
import type { AI, AIResult, ChatRow } from "./service.ts";
import type { Lang, Plan } from "./types.ts";
import { EXPLANATION_SCHEMA } from "./explanation.ts";
import { DOC_MAP_SCHEMA } from "./docmap.ts";
import { chatSystemPrompt, DOC_MAP_SYSTEM, docMapUserPrompt, explainSystemPrompt, explainUserPrompt, passageSystemPrompt, passageUserPrompt, recallGradeSystemPrompt, recallGradeUserPrompt, recallPlanSystemPrompt, recallPlanUserPrompt } from "./prompts.ts";
import { GRADE_SCHEMA, PLAN_SCHEMA } from "./recall.ts";
import { MODELS } from "./pricing.ts";

/** Model choice can be changed with Supabase secrets, without a new app build. */
function env(name: string, fallback: string): string {
  return Deno.env.get(name) || fallback;
}

function textOf(content: Array<{ type: string; text?: string }>): string {
  return content
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
}

function parseJSON(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    const m = s.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  }
}

/** Haiku runs with thinking off for speed; other models use adaptive thinking at low effort. */
function speedSettings(model: string) {
  return model.startsWith("claude-haiku")
    ? { thinking: { type: "disabled" as const }, effort: "low" as const }
    : { thinking: undefined, effort: "low" as const };
}

export function createClaudeAI(client = new Anthropic()): AI {
  const explainModel = env("EXPLAIN_MODEL", MODELS.haiku);
  const mapModel = env("MAP_MODEL", MODELS.haiku);

  async function structured(model: string, system: Anthropic.TextBlockParam[], user: Anthropic.ContentBlockParam[], schema: Record<string, unknown>, maxTokens: number): Promise<AIResult<unknown>> {
    const s = speedSettings(model);
    const res = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system,
      ...(s.thinking ? { thinking: s.thinking } : {}),
      output_config: { effort: s.effort, format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: user }],
    });
    if (res.stop_reason === "refusal") throw new Error("refusal");
    if (res.stop_reason === "max_tokens") throw new Error("max_tokens");
    return { data: parseJSON(textOf(res.content as Array<{ type: string; text?: string }>)), model, usage: res.usage };
  }

  return {
    docMap(pageTexts: string[]) {
      return structured(mapModel, [{ type: "text", text: DOC_MAP_SYSTEM }], [{ type: "text", text: docMapUserPrompt(pageTexts) }], DOC_MAP_SCHEMA as unknown as Record<string, unknown>, 4000);
    },

    explain(i) {
      // System prompt + document map are the same for every page of a document:
      // mark them for prompt caching so pages 2..n read them at a tenth of the price.
      const system: Anthropic.TextBlockParam[] = [
        { type: "text", text: explainSystemPrompt(i.lang, i.docKind ?? "paper") },
        { type: "text", text: `DOCUMENT MAP\n${i.mapText}`, cache_control: { type: "ephemeral" } },
      ];
      const user: Anthropic.ContentBlockParam[] = [];
      if (i.imageBase64) user.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.imageBase64 } });
      user.push({ type: "text", text: explainUserPrompt({ page: i.page, pageCount: i.pageCount, prev: i.prev, current: i.current, next: i.next, docKind: i.docKind }) });
      return structured(explainModel, system, user, EXPLANATION_SCHEMA as unknown as Record<string, unknown>, 4000);
    },

    async chat(i) {
      const model = i.plan === "pro" ? env("CHAT_MODEL_PRO", MODELS.sonnet) : env("CHAT_MODEL_FREE", MODELS.haiku);
      const s = speedSettings(model);
      const messages: Anthropic.Beta.BetaMessageParam[] = [];
      for (const h of i.history) messages.push({ role: h.role, content: h.content });
      while (messages.length && messages[0].role !== "user") messages.shift();
      const userContent: Anthropic.Beta.BetaContentBlockParam[] = [];
      if (i.imageBase64) {
        userContent.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.imageBase64 } });
      }
      userContent.push({ type: "text", text: `[I am on ${i.docKind === "slide" ? "slide" : "page"} ${i.page}]\n${i.message}` });
      messages.push({ role: "user", content: userContent });
      const system: Anthropic.Beta.BetaTextBlockParam[] = [
        { type: "text", text: chatSystemPrompt(i.lang, i.docKind ?? "paper") },
        { type: "text", text: `DOCUMENT MAP\n${i.mapText}`, cache_control: { type: "ephemeral" } },
        { type: "text", text: `CURRENT ${i.docKind === "slide" ? "SLIDE" : "PAGE"} ${i.page} TEXT\n${i.pageText || "(no text on this page; inspect the attached image)"}` },
      ];
      const useFallback = model.startsWith("claude-sonnet-5-5");
      const res = await client.beta.messages.create({
        model,
        max_tokens: 2200,
        system,
        ...(s.thinking ? { thinking: s.thinking } : {}),
        output_config: { effort: s.effort },
        messages,
        // on a safety decline, retry on the default fallback model inside the same call
        ...(useFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      } as Anthropic.Beta.MessageCreateParamsNonStreaming);
      if (res.stop_reason === "refusal") throw new Error("refusal");
      return { data: textOf(res.content as Array<{ type: string; text?: string }>), model: res.model, usage: res.usage };
    },
  
    async passage(i) {
      const model = env("PASSAGE_MODEL", MODELS.haiku);
      const s = speedSettings(model);
      const res = await client.messages.create({
        model,
        max_tokens: 2000,
        system: [
          { type: "text", text: passageSystemPrompt(i.mode, i.lang) },
          { type: "text", text: `DOCUMENT MAP\n${i.mapText}`, cache_control: { type: "ephemeral" } },
        ],
        ...(s.thinking ? { thinking: s.thinking } : {}),
        output_config: { effort: s.effort },
        messages: [{ role: "user", content: passageUserPrompt(i.page, i.pageText, i.passage) }],
      });
      if (res.stop_reason === "refusal") throw new Error("refusal");
      return { data: textOf(res.content as Array<{ type: string; text?: string }>), model, usage: res.usage };
    },

    recallPlan(i) {
      const model = env("RECALL_MODEL", MODELS.haiku);
      const system: Anthropic.TextBlockParam[] = [
        { type: "text", text: recallPlanSystemPrompt(i.lang) },
        { type: "text", text: `DOCUMENT MAP\n${i.mapText}` },
      ];
      return structured(model, system, [{ type: "text", text: recallPlanUserPrompt(i.pageTexts) }], PLAN_SCHEMA as unknown as Record<string, unknown>, 8000);
    },

    recallGrade(i) {
      const model = env("RECALL_MODEL", MODELS.haiku);
      return structured(model, [{ type: "text", text: recallGradeSystemPrompt(i.lang) }], [{ type: "text", text: recallGradeUserPrompt(i) }], GRADE_SCHEMA as unknown as Record<string, unknown>, 3000);
    },
  };
}
