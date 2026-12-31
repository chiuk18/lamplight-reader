import "expo-sqlite/localStorage/install";
import type { DocKind, Lang, PageExplanation } from "../../supabase/functions/_shared/types.ts";

const GEMINI_KEY_STORAGE = "lamplight.geminiKey.v1";

export function getStoredGeminiKey(): string {
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function setStoredGeminiKey(key: string) {
  try {
    const clean = key.trim();
    if (clean) localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // best effort
  }
}

// In-memory translation cache so revisiting a slide is 0ms instant
const txCache = new Map<string, string>();

/** Translate a single English string into natural Korean via CORS-enabled Google Translate web endpoint. */
export async function translateText(text: string, target: Lang = "ko"): Promise<string> {
  const src = text.trim();
  if (!src || target === "en") return src;
  // Already mostly Korean -> skip
  const koChars = (src.match(/[가-힣]/g) ?? []).length;
  if (koChars > src.length * 0.35) return src;

  const ck = `${target}:${src}`;
  const hit = txCache.get(ck);
  if (hit) return hit;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${target}&dt=t&q=${encodeURIComponent(src.slice(0, 2400))}`;
    const res = await fetch(url);
    if (!res.ok) return src;
    const data = (await res.json()) as unknown[];
    const segs = Array.isArray(data?.[0]) ? (data[0] as unknown[]) : [];
    const out = segs
      .map((s) => (Array.isArray(s) && typeof s[0] === "string" ? s[0] : ""))
      .join("")
      .trim();
    if (out) {
      txCache.set(ck, out);
      return out;
    }
  } catch {
    // offline or blocked -> return original gracefully
  }
  return src;
}

/**
 * Translate an array of slide bullets/paragraphs into Korean in fast batched requests (~120ms/slide).
 * Uses a rare numeric delimiter to preserve 1:1 paragraph alignment, falling back to per-item calls if split mismatches.
 */
export async function translateBatch(texts: string[], target: Lang = "ko"): Promise<string[]> {
  if (target === "en" || texts.length === 0) return texts;
  const out = new Array<string>(texts.length);
  const todo: Array<{ idx: number; text: string }> = [];

  for (let i = 0; i < texts.length; i++) {
    const clean = texts[i].trim();
    const ck = `${target}:${clean}`;
    const hit = txCache.get(ck);
    if (!clean) out[i] = "";
    else if (hit) out[i] = hit;
    else todo.push({ idx: i, text: clean });
  }
  if (!todo.length) return out;

  // Group into ~1500-char chunks so an entire slide usually finishes in 1 single request
  const DELIM = "\n[[[99182]]]\n";
  const chunks: Array<Array<{ idx: number; text: string }>> = [];
  let cur: Array<{ idx: number; text: string }> = [];
  let curLen = 0;
  for (const item of todo) {
    if (cur.length > 0 && curLen + item.text.length > 1500) {
      chunks.push(cur);
      cur = [];
      curLen = 0;
    }
    cur.push(item);
    curLen += item.text.length + DELIM.length;
  }
  if (cur.length) chunks.push(cur);

  await Promise.all(
    chunks.map(async (chunk) => {
      if (chunk.length === 1) {
        out[chunk[0].idx] = await translateText(chunk[0].text, target);
        return;
      }
      const joined = chunk.map((c) => c.text).join(DELIM);
      const translated = await translateText(joined, target);
      const parts = translated.split(/\s*\[\[\[\s*99182\s*\]\]\]\s*/);
      if (parts.length === chunk.length) {
        for (let k = 0; k < chunk.length; k++) {
          const val = parts[k].trim() || chunk[k].text;
          txCache.set(`${target}:${chunk[k].text}`, val);
          out[chunk[k].idx] = val;
        }
      } else {
        // Delimiter altered -> clean parallel fallback per item
        await Promise.all(
          chunk.map(async (item) => {
            out[item.idx] = await translateText(item.text, target);
          }),
        );
      }
    }),
  );

  return out;
}

/** Optional Direct Gemini Vision Slide Tutor (runs straight from iPad/Mac browser when user adds their free Gemini API key in Settings!). */
export async function explainPageWithGemini(params: {
  apiKey: string;
  pageNo: number;
  pageCount: number;
  docKind: DocKind;
  text: string;
  imageDataUri?: string;
  lang: Lang;
}): Promise<PageExplanation | null> {
  const { apiKey, pageNo, pageCount, docKind, text, imageDataUri, lang } = params;
  const parts: Array<Record<string, unknown>> = [];

  if (imageDataUri && imageDataUri.startsWith("data:image/")) {
    const [meta, b64] = imageDataUri.split(",");
    const mimeType = meta.slice(5).split(";")[0] || "image/jpeg";
    if (b64) parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }

  const isKo = lang === "ko";
  const prompt = [
    `You are an elite university tutor helping a student understand ${docKind === "slide" ? "a university lecture slide" : "an academic paper page"} (page ${pageNo}/${pageCount}).`,
    `Respond strictly in JSON matching this schema (all explanations in ${isKo ? "clear, natural Korean with key English terms in parentheses" : "plain English"}):`,
    `{"importance":1..5,"gist":"1-sentence takeaway","simple":"2-3 concise bullet points separated by \\n\\n","visualGuide":"how to read any chart/table/diagram if present (empty string if none)","hiddenLogic":"omitted intuition or reasoning between bullet points","formulaSteps":"step-by-step calculation if formula exists (empty string if none)","examPoint":"likely exam question or trap","context":"how this connects to surrounding slides","example":"1 short everyday analogy","terms":[{"term":"English term","meaning":"plain meaning"}],"highlights":[{"phrase":"exact verbatim English substring from the slide text (3-12 words)","kind":"definition|claim|method|result|example","note":"1-2 sentence explanation"}]}`,
    `Extracted slide text:\n${text.slice(0, 3500)}`,
  ].join("\n\n");
  parts.push({ text: prompt });

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.25 },
        }),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PageExplanation>;
    if (!parsed.gist || !parsed.simple) return null;
    return {
      importance: typeof parsed.importance === "number" ? Math.max(1, Math.min(5, Math.round(parsed.importance))) : 4,
      gist: String(parsed.gist),
      simple: String(parsed.simple),
      visualGuide: parsed.visualGuide ? String(parsed.visualGuide) : undefined,
      hiddenLogic: parsed.hiddenLogic ? String(parsed.hiddenLogic) : undefined,
      formulaSteps: parsed.formulaSteps ? String(parsed.formulaSteps) : undefined,
      examPoint: parsed.examPoint ? String(parsed.examPoint) : undefined,
      context: String(parsed.context || ""),
      example: String(parsed.example || ""),
      terms: Array.isArray(parsed.terms) ? parsed.terms.slice(0, 6) : [],
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 5) : [],
    };
  } catch {
    return null;
  }
}

export async function chatWithGemini(params: {
  apiKey: string;
  pageNo: number;
  text: string;
  imageDataUri?: string;
  question: string;
  lang: Lang;
}): Promise<string | null> {
  const { apiKey, pageNo, text, imageDataUri, question, lang } = params;
  const parts: Array<Record<string, unknown>> = [];
  if (imageDataUri && imageDataUri.startsWith("data:image/")) {
    const [meta, b64] = imageDataUri.split(",");
    const mimeType = meta.slice(5).split(";")[0] || "image/jpeg";
    if (b64) parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
  }
  parts.push({
    text: `You are a warm, crystal-clear university tutor. Answer the student's question about slide/page ${pageNo} in ${lang === "ko" ? "clear Korean" : "plain English"}.\n\nSlide text:\n${text.slice(0, 3000)}\n\nStudent question:\n${question}`,
  });
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { temperature: 0.35 } }),
      },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}
