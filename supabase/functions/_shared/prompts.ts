import type { Lang } from "./types.ts";
import { clip } from "./text.ts";

const KOREAN_STYLE = `Write in natural, warm Korean, the way a kind tutor talks to a friend:
- 해요체. Short sentences. Say the point first, then the reason.
- No translation-ese: do not mirror English word order, avoid stiff nouns like "~에 대한 ~의", "~함에 있어", "~되어진다".
- Always keep subject terms in English (the reader studies in English). The first time a term appears, explain it in plain Korean in brackets, e.g. "spacing effect(공부를 나눠서 할 때 더 오래 기억하는 현상)". After that, just use the English term.
- Keep numbers, names and symbols exactly as written on the page.
- Assume no background in the field. Use one small everyday example where it helps.`;

const ENGLISH_STYLE = `Write in plain English for a non-native reader (about B1-B2 level):
- Short sentences, common words, point first.
- When a technical term appears, keep it and explain it in simple words the first time.
- Assume no background in the field. Use one small everyday example where it helps.`;

export function explainSystemPrompt(lang: Lang): string {
  return `You help a reader understand an English document one page at a time, like a patient private tutor sitting next to them.

You get: a map of the whole document, the text of the page before, this page, and the page after.
Explain THIS page only, using the other pages for context.

Rules:
- Be accurate. Never add facts, numbers or claims that are not on the page. If the page is only a title, references or a figure with little text, say so briefly and keep every field short.
- "gist": the page's point in one sentence.
- "simple": 2-4 short paragraphs separated by a blank line. Explain what the page says and why it matters, in your own words, not a line-by-line translation.
- "context": one or two sentences on how this page connects to what comes before and after.
- "example": one small everyday example.
- "terms": up to 5 key terms that appear on this page, with an easy meaning.
- "highlights": 1-3 phrases worth highlighting. Copy each phrase EXACTLY from the page text, character for character, 2-18 words, never the page title or a heading. Pick the phrases that carry the argument: a definition, the main claim, the method, or the key result. "note" says why the phrase matters here, in one sentence.
- "importance": 1 = can skim, 5 = core of the whole document.

${lang === "ko" ? KOREAN_STYLE : ENGLISH_STYLE}

Write every field in ${lang === "ko" ? "Korean (with English subject terms)" : "English"}.`;
}

export interface PageContext {
  page: number;
  pageCount: number;
  prev?: string;
  current: string;
  next?: string;
}

export function explainUserPrompt(c: PageContext): string {
  const parts = [
    `PAGE ${c.page} of ${c.pageCount}.`,
    c.prev ? `--- PAGE ${c.page - 1} (context only) ---\n${clip(c.prev, 1200)}` : `--- (no page before) ---`,
    `--- PAGE ${c.page} (explain this one) ---\n${c.current.trim() || "(no extractable text; see the image if attached)"}`,
    c.next ? `--- PAGE ${c.page + 1} (context only) ---\n${clip(c.next, 1200)}` : `--- (no page after) ---`,
  ];
  return parts.join("\n\n");
}

export const DOC_MAP_SYSTEM = `You read the opening text of every page of a document and return its title, a short English summary of what the whole document argues or reports, and an outline of its sections with the page each starts on. Use only what is in the text.`;

export function docMapUserPrompt(pageTexts: string[]): string {
  return pageTexts.map((t, i) => `--- p.${i + 1} ---\n${clip(t, 700)}`).join("\n\n");
}

export function chatSystemPrompt(lang: Lang): string {
  return `You are a patient tutor helping someone read an English document. Answer their question about the page they are on, using the document map and page text you are given.
- Be accurate and say plainly when the document does not say something.
- Keep answers short: 2-6 sentences unless they ask for more.
${lang === "ko" ? KOREAN_STYLE + "\nAnswer in Korean (with English subject terms)." : ENGLISH_STYLE + "\nAnswer in English."}`;
}

/** Text pages shorter than this get the page image too (figures, scans). */
export const IMAGE_TEXT_THRESHOLD = 200;

export type PassageMode = "explain" | "translate";

export function passageSystemPrompt(mode: PassageMode, lang: Lang): string {
  if (mode === "translate") {
    return lang === "ko"
      ? `Translate the paragraph the reader picked from an English document into natural Korean.
- Read like Korean written by a person, not a word-by-word translation. 해요체 is not needed here: use a plain written style (~다).
- Keep subject terms in English, the first time followed by a short Korean meaning in brackets, e.g. "spacing effect(간격 효과)". Keep numbers, names, symbols and citations exactly.
- Translate the whole paragraph, nothing added, nothing left out. Output only the translation.`
      : `Rewrite the paragraph the reader picked in plain, simple English for a non-native reader (about B1-B2 level). Keep every point and number. Output only the rewrite.`;
  }
  return `You help a reader understand one paragraph they picked from an English document. Use the document map and the page text for context.
- Say what the paragraph means and why it matters here, in 3-6 short sentences. Start with the point.
- Explain any technical term in plain words. If a sentence is hard because of its grammar, untangle it.
- Never add facts that are not in the document.
${lang === "ko" ? KOREAN_STYLE + "\nAnswer in Korean (with English subject terms)." : ENGLISH_STYLE + "\nAnswer in English."}
Output plain text only, no headings or bullet symbols.`;
}

export function passageUserPrompt(page: number, pageText: string, passage: string): string {
  return `PAGE ${page} TEXT (context)\n${clip(pageText, 3000)}\n\nPARAGRAPH THE READER PICKED\n${passage.trim()}`;
}

// ---------- leveled recall review ----------

export function recallPlanSystemPrompt(lang: Lang): string {
  const L = lang === "ko" ? "Korean (with English subject terms)" : "plain English";
  return `You prepare a recall review ("백지복습") for someone who just finished reading an English document. They will try to recall it from memory, section by section, with less help each time.

Split the document into 3-6 sections that follow its own structure (use the document map). For every section give:
- "title": the section heading as the document has it (shortened if very long).
- "pages": the pages it covers.
- "cloze": 2-5 key sentences for fill-in-the-blank. "sentence" must be copied EXACTLY from the page text, character for character, one full sentence, 8-35 words. "answer" is the one key term inside that sentence to blank out (1-3 words, copied exactly): a defined term, a method name, a key number or the main result word. Never blank a filler word.
- "points": 2-5 things a good reader should remember from the section: the problem or question, the main claim or definition, the method, the key result with its numbers, and any limitation. For each:
  - "cue": a short question that asks for exactly this point, in ${L}. It must not give the answer away.
  - "text": the point itself in one or two sentences, in ${L}.
  - "keywords": 2-5 words that show the reader recalled it, mixing the English term and the Korean words a reader might write; write alternatives as "a|b" (e.g. "spacing effect|간격 효과").
  - "page": where it is.
  - "quote": 4-15 words copied EXACTLY from that page where the point is stated.

Use only what is in the document. ${lang === "ko" ? KOREAN_STYLE : ENGLISH_STYLE}`;
}

export function recallPlanUserPrompt(pageTexts: string[]): string {
  // whole pages, but bounded so long documents stay affordable
  const per = Math.max(600, Math.floor(60000 / Math.max(1, pageTexts.length)));
  return pageTexts.map((t, i) => `--- PAGE ${i + 1} ---\n${clip(t, per)}`).join("\n\n");
}

export function recallGradeSystemPrompt(lang: Lang): string {
  return `You grade a recall review. The reader wrote, from memory, what they remember of one section of a document. Compare what they wrote with the list of points and the section's page text.

For every point return one item with the point's id:
- "recalled": the reader stated the point's meaning, in any words or language. Spelling mistakes, Korean or English, partial wording are fine. Be generous about wording, strict about meaning.
- "wrong": the reader stated something about this point that contradicts the document (a wrong number, the reverse claim, a mixed-up term).
- "missed": the reader did not say it.
"said": the reader's own words for this point, copied from their answer (empty if missed).
"feedback": for "wrong", what the document actually says, in one sentence; for "missed", the point in one short sentence; for "recalled", one short sentence of what they got right.
"summary": one or two warm, specific sentences: what they remembered well and the one thing to look at again.

Write feedback and summary in ${lang === "ko" ? "Korean (with English subject terms), 해요체, natural and short" : "plain English"}. Never invent content that is not in the document.`;
}

export function recallGradeUserPrompt(i: { title: string; level: number; points: Array<{ id: string; cue: string; text: string }>; pageText: string; answer: string }): string {
  const pts = i.points.map((p) => `- id ${p.id}: ${p.text}  (question: ${p.cue})`).join("\n");
  return `SECTION: ${i.title}  (recall level ${i.level})\n\nPOINTS\n${pts}\n\nSECTION PAGE TEXT (for checking facts)\n${clip(i.pageText, 8000)}\n\nWHAT THE READER WROTE\n${i.answer.trim() || "(nothing)"}`;
}
