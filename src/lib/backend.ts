import type { DocKind, DocMap, Lang, PageExplanation, PageTranslation, Plan, TextItem } from "../../supabase/functions/_shared/types.ts";
import type { Flashcard, RecallAnswer, RecallGrade, RecallLevel, RecallPlan, ReviewRating, SectionProgress } from "../../supabase/functions/_shared/recall.ts";

export interface DocSummary {
  id: string;
  title: string;
  pageCount: number;
  status: "uploading" | "processing" | "ready" | "error";
  createdAt: string;
  demo?: boolean;
  /** auto-detected document type: university lecture slides vs prose academic paper */
  docKind?: DocKind;
  /** first page image, for the library */
  thumb?: number | { uri: string };
}

export interface PageData {
  pageNo: number;
  /** a bundled image (require) or a signed URL */
  image: number | { uri: string };
  width: number;
  height: number;
  text: string;
  items: TextItem[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  pageNo: number;
}

export interface UsageInfo {
  plan: Plan;
  docsUsed: number;
  docsLimit: number;
  windowDays: number;
  maxPages?: number;
  chatsUsed?: number;
  chatsLimit?: number;
  passagesUsed?: number;
  passagesLimit?: number;
  recallsUsed?: number;
  recallsLimit?: number;
}

/** One page's text after the on-device step. */
export interface PageText {
  pageNo: number;
  width: number;
  height: number;
  items: TextItem[];
}

export class BackendError extends Error {
  constructor(public code: string, public extra: Record<string, unknown> = {}) {
    super(code);
  }
}

export interface Backend {
  kind: "demo" | "server";
  listDocuments(): Promise<DocSummary[]>;
  getDocument(id: string): Promise<{ doc: DocSummary; pages: PageData[]; docMap?: DocMap | null }>;
  /** Saved explanation only; never starts AI work. */
  peekExplanation(id: string, page: number, lang: Lang): Promise<PageExplanation | null>;
  /** Saved explanation, or make one now. */
  getExplanation(id: string, page: number, lang: Lang): Promise<PageExplanation>;
  chatHistory(id: string): Promise<ChatMessage[]>;
  chat(id: string, page: number, lang: Lang, message: string, imageDataUri?: string): Promise<string>;
  clearChat?(id: string): Promise<void>;
  renameDocument(id: string, title: string): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  usage(): Promise<UsageInfo>;
  /** Upload steps (server only). */
  startUpload?(input: { title: string; fileHash: string; pageCount: number }): Promise<{ documentId: string; existing: boolean; status?: DocSummary["status"] }>;
  uploadPageText?(documentId: string, page: PageText): Promise<void>;
  uploadPageImage?(documentId: string, pageNo: number, jpegBase64: string): Promise<void>;
  /** explain or translate one paragraph */
  passage?(id: string, page: number, lang: Lang, text: string, mode: "explain" | "translate"): Promise<string>;
  /** Full paragraph-by-paragraph translation + tutor commentary for a page */
  getPageTranslation?(id: string, page: number, lang: Lang, paragraphs: string[]): Promise<PageTranslation>;
  prepare?(documentId: string): Promise<void>;
  setLang?(lang: Lang): Promise<void>;
  getConsent?(): Promise<boolean>;
  recordConsent?(): Promise<void>;
  deleteAccount?(): Promise<void>;
  /** leveled recall review */
  recallPlan(id: string, lang: Lang): Promise<{ plan: RecallPlan; progress: SectionProgress[] }>;
  gradeRecall(id: string, lang: Lang, section: number, level: RecallLevel, answer: RecallAnswer): Promise<{ grade: RecallGrade; nextLevel: RecallLevel; cardsAdded: number }>;
  cards(documentId: string | null): Promise<Flashcard[]>;
  addCard(documentId: string, card: { front: string; back: string; page: number; quote: string }): Promise<Flashcard | null>;
  updateCard(cardId: string, patch: { front: string; back: string }): Promise<void>;
  reviewCard(cardId: string, known: boolean, rating?: ReviewRating): Promise<void>;
  removeCard(cardId: string): Promise<void>;
}
