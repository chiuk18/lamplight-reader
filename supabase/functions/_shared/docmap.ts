import type { DocMap, DocOutlineItem } from "./types.ts";
import { clip } from "./text.ts";

export const DOC_MAP_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "summary", "outline"],
  properties: {
    title: { type: "string", description: "The document's real title, or a short descriptive one." },
    summary: { type: "string", description: "What the whole document argues or reports, 3-5 sentences, in English." },
    outline: {
      type: "array",
      description: "Sections in order, each with the page where it starts.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["page", "heading"],
        properties: { page: { type: "integer" }, heading: { type: "string" } },
      },
    },
  },
} as const;

export function snippets(pageTexts: string[], n = 200): string[] {
  return pageTexts.map((t) => clip(t, n));
}

export function normaliseDocMap(raw: unknown, pageTexts: string[], fallbackTitle: string): DocMap {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pages = pageTexts.length;
  const outline: DocOutlineItem[] = Array.isArray(r.outline)
    ? (r.outline as unknown[])
        .map((o) => (o && typeof o === "object" ? (o as Record<string, unknown>) : {}))
        .map((o) => ({ page: Math.round(Number(o.page)), heading: String(o.heading ?? "").trim().slice(0, 120) }))
        .filter((o) => o.heading && o.page >= 1 && o.page <= pages)
        .slice(0, 40)
    : [];
  return {
    title: String(r.title ?? "").trim().slice(0, 200) || fallbackTitle,
    summary: String(r.summary ?? "").trim().slice(0, 1500),
    outline,
    snippets: snippets(pageTexts),
  };
}

/** The document map as plain text, used as the cached part of every page prompt. */
export function docMapText(map: DocMap): string {
  const lines = [`TITLE: ${map.title}`, `SUMMARY: ${map.summary || "(none)"}`, "OUTLINE:"];
  if (map.outline.length) for (const o of map.outline) lines.push(`- p.${o.page} ${o.heading}`);
  else lines.push("- (none)");
  lines.push("PAGE OPENINGS:");
  map.snippets.forEach((s, i) => lines.push(`p.${i + 1}: ${s || "(no text: figure or scanned page)"}`));
  return lines.join("\n");
}
