// Types shared by the app and the server (Supabase Edge Functions).
// Keep this folder free of runtime dependencies so both sides can import it.

export type Lang = "ko" | "en";

export type DocKind = "slide" | "paper";

export type HighlightKind = "definition" | "claim" | "method" | "result" | "example";

export const HIGHLIGHT_KINDS: HighlightKind[] = ["definition", "claim", "method", "result", "example"];

/** One text run on a page, from pdf.js. Box is normalised to 0..1 of the page (top-left origin). */
export interface TextItem {
  s: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** true when the run ends a line */
  eol?: boolean;
}

export interface Highlight {
  phrase: string;
  kind: HighlightKind;
  /** why this phrase matters here, in the reader's language */
  note: string;
}

export interface Term {
  term: string;
  meaning: string;
}

export interface PageExplanation {
  /** 1 (skim) .. 5 (core of the document) */
  importance: number;
  /** the page's point in one sentence */
  gist: string;
  /** easy tutor-style explanation, paragraphs split by blank lines */
  simple: string;
  /** how this page connects to the pages before and after */
  context: string;
  /** a small everyday example */
  example: string;
  /** visual breakdown of any diagram, chart, graph, table, or slide figure */
  visualGuide?: string;
  /** unspoken reasoning & logical leaps the professor/author omitted between sparse bullets */
  hiddenLogic?: string;
  /** plain-language step-by-step walkthrough of formulas, symbols, or numerical calculations */
  formulaSteps?: string;
  /** high-yield takeaway or likely exam / review question */
  examPoint?: string;
  terms: Term[];
  highlights: Highlight[];
}

export interface DocOutlineItem {
  page: number;
  heading: string;
}

export interface DocMap {
  title: string;
  summary: string;
  outline: DocOutlineItem[];
  /** first ~200 characters of each page, index 0 = page 1 */
  snippets: string[];
}

export interface PageRecord {
  page_no: number;
  text: string;
  items: TextItem[];
  width: number;
  height: number;
  image_path: string;
}

export type Plan = "free" | "pro";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ParagraphTranslation {
  /** Paragraph index on the page (matching paragraphsOf(page.items)) */
  index: number;
  /** Natural translated text (Korean or plain English) */
  translation: string;
  /** Short tutor-style commentary explaining why it matters */
  explanation: string;
}

export interface PageTranslation {
  page: number;
  lang: Lang;
  items: ParagraphTranslation[];
}
