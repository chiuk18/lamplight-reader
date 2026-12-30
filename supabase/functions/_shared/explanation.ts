import type { PageExplanation, Term } from "./types.ts";
import { HIGHLIGHT_KINDS } from "./types.ts";
import { validateHighlights } from "./highlights.ts";

/** JSON schema the model must follow for one page explanation. */
export const EXPLANATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["importance", "gist", "simple", "context", "example", "terms", "highlights"],
  properties: {
    importance: { type: "integer", description: "1 = skim, 5 = core of the whole document" },
    gist: { type: "string", description: "The page's point in one short sentence." },
    simple: { type: "string", description: "Easy explanation, 2-4 short paragraphs separated by a blank line." },
    context: { type: "string", description: "How this page links to the pages before and after (1-2 sentences)." },
    example: { type: "string", description: "One small everyday example that makes the idea concrete." },
    terms: {
      type: "array",
      description: "Up to 5 key terms from this page.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["term", "meaning"],
        properties: { term: { type: "string" }, meaning: { type: "string" } },
      },
    },
    highlights: {
      type: "array",
      description: "1-3 key phrases copied exactly from the page text.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["phrase", "kind", "note"],
        properties: {
          phrase: { type: "string", description: "2-18 words copied character for character from the page text." },
          kind: { type: "string", enum: HIGHLIGHT_KINDS },
          note: { type: "string", description: "Why this phrase matters here, one short sentence." },
        },
      },
    },
  },
} as const;

function str(v: unknown, max = 4000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/**
 * Turn whatever the model returned into a safe PageExplanation, or null when
 * the core fields are missing. Highlights are checked against the page text.
 */
export function normaliseExplanation(raw: unknown, pageText: string): PageExplanation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const gist = str(r.gist, 400);
  const simple = str(r.simple);
  if (!gist || !simple) return null;
  let importance = Math.round(Number(r.importance));
  if (!Number.isFinite(importance)) importance = 3;
  importance = Math.min(5, Math.max(1, importance));
  const terms: Term[] = Array.isArray(r.terms)
    ? (r.terms as unknown[])
        .map((t) => (t && typeof t === "object" ? (t as Record<string, unknown>) : {}))
        .map((t) => ({ term: str(t.term, 80), meaning: str(t.meaning, 300) }))
        .filter((t) => t.term && t.meaning)
        .slice(0, 5)
    : [];
  return {
    importance,
    gist,
    simple,
    context: str(r.context, 800),
    example: str(r.example, 800),
    terms,
    highlights: validateHighlights(r.highlights, pageText),
  };
}

/** Split the simple text into paragraphs for display. */
export function paragraphs(s: string): string[] {
  return s
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
}
