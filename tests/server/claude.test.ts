// Checks the exact requests sent to the Claude API, using a fake fetch (no network, no key).
import { assert, assertEquals } from "jsr:@std/assert@1";
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";
import { createClaudeAI } from "../../supabase/functions/_shared/ai_claude.ts";

function capture(reply: unknown) {
  const sent: Array<{ url: string; body: Record<string, unknown>; headers: Headers }> = [];
  const fetch = (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)), headers: new Headers(init?.headers) });
    return Promise.resolve(new Response(JSON.stringify(reply), { status: 200, headers: { "content-type": "application/json" } }));
  };
  const client = new Anthropic({ apiKey: "test", fetch: fetch as typeof globalThis.fetch, maxRetries: 0 });
  return { client, sent };
}

const msg = (text: string, model = "claude-haiku-5-5") => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model,
  content: [{ type: "text", text }],
  stop_reason: "end_turn",
  usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
});

Deno.test("explain request: Haiku, structured output, cached map, no thinking", async () => {
  const { client, sent } = capture(msg(JSON.stringify({ gist: "g", simple: "s" })));
  const ai = createClaudeAI(client);
  const r = await ai.explain({ lang: "ko", mapText: "MAP", page: 2, pageCount: 3, prev: "p1", current: "p2 text", next: "p3" });
  assertEquals((r.data as { gist: string }).gist, "g");
  const b = sent[0].body;
  assertEquals(b.model, "claude-haiku-5-5");
  assertEquals(b.thinking, { type: "disabled" });
  const oc = b.output_config as { effort: string; format: { type: string } };
  assertEquals(oc.effort, "low");
  assertEquals(oc.format.type, "json_schema");
  const system = b.system as Array<{ text: string; cache_control?: unknown }>;
  assertEquals(system[1].cache_control, { type: "ephemeral" });
  assert(system[1].text.includes("MAP"));
  const content = (b.messages as Array<{ content: Array<{ type: string; text?: string }> }>)[0].content;
  assertEquals(content.length, 1); // no image for a text page
  assert(content[0].text!.includes("PAGE 2 (explain this one)"));
});

Deno.test("explain request attaches the page image when asked", async () => {
  const { client, sent } = capture(msg("{}"));
  await createClaudeAI(client).explain({ lang: "en", mapText: "M", page: 1, pageCount: 1, current: "", imageBase64: "QUJD" });
  const content = (sent[0].body.messages as Array<{ content: Array<{ type: string }> }>)[0].content;
  assertEquals(content[0].type, "image");
});

Deno.test("pro chat uses Sonnet 5.5 with the server-side fallback beta", async () => {
  const { client, sent } = capture(msg("답변이에요", "claude-sonnet-5-5"));
  const r = await createClaudeAI(client).chat({ lang: "ko", plan: "pro", mapText: "M", pageText: "T", page: 4, history: [{ role: "assistant", content: "old", page_no: 1 }, { role: "user", content: "q1", page_no: 1 }, { role: "assistant", content: "a1", page_no: 1 }], message: "왜요?" });
  assertEquals(r.data, "답변이에요");
  const b = sent[0].body;
  assertEquals(b.model, "claude-sonnet-5-5");
  assertEquals(b.fallbacks, "default");
  assertEquals(b.thinking, undefined);
  assert((sent[0].headers.get("anthropic-beta") ?? "").includes("server-side-fallback-2026-07-01"));
  const m = b.messages as Array<{ role: string; content: string }>;
  assertEquals(m[0].role, "user"); // leading assistant message dropped
  assert(m.at(-1)!.content.includes("page 4"));
});

Deno.test("free chat uses Haiku without the fallback beta", async () => {
  const { client, sent } = capture(msg("hi"));
  await createClaudeAI(client).chat({ lang: "en", plan: "free", mapText: "M", pageText: "T", page: 1, history: [], message: "q" });
  assertEquals(sent[0].body.model, "claude-haiku-5-5");
  assertEquals(sent[0].body.fallbacks, undefined);
});

Deno.test("passage request: Haiku, page text and paragraph in the message, map cached", async () => {
  const { client, sent } = capture(msg("번역문"));
  const r = await createClaudeAI(client).passage({ mode: "translate", lang: "ko", mapText: "M", pageText: "PAGE", page: 3, passage: "The paragraph." });
  assertEquals(r.data, "번역문");
  const b = sent[0].body;
  assertEquals(b.model, "claude-haiku-5-5");
  assert(((b.system as Array<{ text: string }>)[0].text).includes("natural Korean"));
  assertEquals((b.system as Array<{ cache_control?: unknown }>)[1].cache_control, { type: "ephemeral" });
  assert(((b.messages as Array<{ content: string }>)[0].content).includes("The paragraph."));
});

Deno.test("recall requests: structured output with the recall schemas", async () => {
  const { client, sent } = capture(msg(JSON.stringify({ sections: [] })));
  const ai = createClaudeAI(client);
  await ai.recallPlan({ lang: "ko", mapText: "M", pageTexts: ["p1 text", "p2 text"] });
  const plan = sent[0].body;
  assertEquals(plan.model, "claude-haiku-5-5");
  assertEquals((plan.output_config as { format: { type: string } }).format.type, "json_schema");
  assert(JSON.stringify(plan.messages).includes("--- PAGE 2 ---"));
  await ai.recallGrade({ lang: "ko", title: "Intro", level: 3, points: [{ id: "p0_0", cue: "q", text: "t" }], pageText: "PT", answer: "my answer" });
  const grade = sent[1].body;
  assert(JSON.stringify(grade.messages).includes("my answer"));
  assert(JSON.stringify(grade.messages).includes("id p0_0"));
});
