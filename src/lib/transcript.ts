import "expo-sqlite/localStorage/install";
import type { PageData } from "./backend";
import { DEMO_SLIDES_ID } from "./demo/slides";

export type CueLevel = "exam" | "key" | "context";

export interface TranscriptCue {
  id: string;
  pageNo: number;
  level: CueLevel;
  timestamp?: string;
  /** Short Korean/English headline summarizing why this matters */
  headline: string;
  /** Exact matched professor transcript excerpt */
  quote: string;
  /** Why the classifier marked this as exam-likely or key point */
  reason: string;
  /** Confidence 0..100 for sorting */
  score: number;
}

export interface StoredTranscript {
  docId: string;
  fileName: string;
  rawText: string;
  updatedAt: string;
}

export interface MatchedTranscript {
  fileName: string;
  updatedAt: string;
  totalSegments: number;
  examCount: number;
  keyCount: number;
  /** All cues grouped by 1-based slide/page number */
  byPage: Record<number, TranscriptCue[]>;
  /** All exam-likely and key cues across the entire deck, highest priority first */
  highlights: TranscriptCue[];
}

const KEY = (docId: string) => `lamplight.transcript.v1.${docId}`;
const CLEARED_KEY = (docId: string) => `lamplight.transcript.cleared.v1.${docId}`;

/**
 * Realistic Finance Lecture Transcript pre-loaded for the demo slide deck
 * so users can immediately see how Professor Transcript ↔ Slide Matching
 * separates 🔴 Exam-Likely signals vs 🟠 Key Points per slide!
 */
export const DEMO_FINANCE_TRANSCRIPT_RAW = `[02:15] Okay everyone, let's look closely at Cash Flows of a Coupon Bond. Here we have a 5-year, $1,000 face value bond with a 7% annual coupon rate paid semiannually.
[03:05] Pay very close attention here because this is the #1 mistake students make on the midterm exam: when a bond says 7% semiannual, you MUST divide the annual coupon by 2 to get $35 per period and multiply 5 years by 2 to get 10 periods! Don't forget at Year 5 you get $1,035 — that's the final $35 coupon plus the $1,000 principal. I almost always test semiannual bond cash flows on the exam.
[11:20] Now moving to The Effect of Time on Bond Prices. Look at this sawtooth graph on the slide. Why do the blue 10% premium curve and the yellow 3% discount curve all converge to 100% at Year 30? That core intuition is called Pull to Par: at maturity, the issuer only owes you face value, so any extra coupon premium shrinks to zero.
[13:45] Here is a classic final exam conceptual question I love to ask: why does the purple Zero-Coupon Bond curve look completely smooth while the 10%, 5%, and 3% coupon bonds have sharp sawtooth drops? Make sure you know this — each sudden vertical drop happens right on the coupon payment date when the accrued interest is paid out, and a zero-coupon bond pays no interim coupons!
[21:10] Let's derive the Bond Pricing Equation and Yield to Maturity (YTM). Remember the key takeaway: bond price P and market yield YTM always move in opposite directions because (1+y) sits in the denominator. If Coupon Rate is less than YTM, it trades as a discount bond below face value.
[23:40] Crucial exam tip on Interest Rate Risk: compare the 20-year bond curve and the 3-year bond curve in the bottom right graph. Longer maturity means much steeper sensitivity to interest rate changes. Also practice the 1-year zero-coupon quick check: $1,000 divided by $952.38 minus 1 equals 5.00% YTM, and if YTM jumps to 7% the price drops to $934.58. Expect a calculation problem just like this on the quiz!
[34:15] Finally, look at Corporate Yield Curves by Credit Rating comparing Government Treasury, Corporate AAA, and Corporate BBB. The vertical gap between BBB (5.35%) and Treasury (3.00%) at Year 20 is the +2.35% Credit Spread — the extra yield investors demand for default risk.
[36:50] Listen carefully, this is a notorious trap on the final exam: for a risky corporate BBB bond, is Yield to Maturity equal to the bond's Expected Return? NO! YTM is strictly greater than Expected Return because YTM assumes no default, whereas some BBB firms will default in reality. Guarantee this concept shows up on the exam.`;

const EXAM_PATTERNS: Array<{ re: RegExp; reason: string; weight: number }> = [
  { re: /\b(final exam|midterm|exam|quiz|test question|tested|on the test)\b|시험|중간고사|기말고사|출제|퀴즈/i, reason: "교수님이 시험·퀴즈 출제를 직접 언급한 구간이에요", weight: 42 },
  { re: /\b(classic trap|notorious trap|mistake students make|don'?t forget|watch out|common error|guarantee)\b|함정|자주 틀리|실수|반드시|무조건/i, reason: "학생들이 가장 많이 틀리는 시험 함정·필수 주의사항이에요", weight: 36 },
  { re: /\b(make sure you know|always ask|love to ask|expect a|show up on|pay very close attention)\b|꼭 외워|기억해|나올 거|나온다/i, reason: "교수님이 꼭 암기·숙지하라고 강하게 짚은 핵심이에요", weight: 32 },
  { re: /\b(strictly greater|must divide|formula|calculate|calculation problem)\b|공식|계산 문제/i, reason: "계산·개념 비교 문제로 바로 출제되기 좋은 포인트예요", weight: 22 },
];

const KEY_PATTERNS: Array<{ re: RegExp; reason: string; weight: number }> = [
  { re: /\b(key takeaway|core intuition|important|crucial|remember|the reason why|essentially|in other words|main point)\b|핵심|중요|직관|결론|이유는/i, reason: "개념의 원리·직관을 풀어주는 교수님 핵심 설명이에요", weight: 24 },
  { re: /\b(notice|compare|look at|because|therefore|which means|why does)\b|비교|왜냐하면|따라서|그래프/i, reason: "슬라이드 도표·항목 사이의 인과관계를 연결해 주는 설명이에요", weight: 16 },
];

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
  "you", "your", "they", "their", "what", "when", "where", "which", "will", "would", "could", "should",
  "about", "into", "over", "then", "than", "also", "just", "very", "here", "there", "more", "most",
  "some", "each", "only", "both", "such", "does", "been", "being", "okay", "everyone", "look", "now",
  "slide", "page", "lecture", "today", "let", "lets", "see", "can", "not", "but", "all", "one", "two",
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9%$가-힣]{2,}/g) ?? []).filter((w) => !STOP_WORDS.has(w));
}

interface RawSegment {
  timestamp?: string;
  text: string;
}

/** Parse raw .txt / .vtt / .srt / plain lecture transcript into clean spoken chunks. */
export function parseTranscriptSegments(raw: string): RawSegment[] {
  const cleaned = raw
    .replace(/\r\n/g, "\n")
    .replace(/^WEBVTT.*$/gm, "")
    .replace(/^\d+\s*$/gm, "")
    .trim();
  if (!cleaned) return [];

  // Handle VTT/SRT timestamp lines like "00:12:34.000 --> 00:12:40.000"
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  const segments: RawSegment[] = [];
  let curTime: string | undefined;
  let buf: string[] = [];

  const flush = () => {
    const joined = buf.join(" ").replace(/\s+/g, " ").trim();
    if (joined.length >= 18) segments.push({ timestamp: curTime, text: joined });
    buf = [];
  };

  for (const line of lines) {
    // SRT/VTT cue range
    const vtt = /^(\d{1,2}:\d{2}(?::\d{2})?)[.,\d]*\s*-->/.exec(line);
    if (vtt) {
      if (buf.length >= 2) flush();
      curTime = vtt[1];
      continue;
    }
    // Bracketed timestamp at line start e.g. [03:05] or (03:05) or 03:05 -
    const inlineTs = /^(?:\[|\()?(\d{1,2}:\d{2}(?::\d{2})?)(?:\]|\))?\s*[-–:]?\s*(.+)$/.exec(line);
    if (inlineTs) {
      flush();
      curTime = inlineTs[1];
      buf.push(inlineTs[2]);
      flush();
      continue;
    }
    buf.push(line);
    // Split long prose paragraphs into manageable ~280-char spoken chunks
    if (buf.join(" ").length >= 280) flush();
  }
  flush();

  // If raw text was a single giant paragraph without timestamps, split every 2-3 sentences
  if (segments.length <= 2 && cleaned.length > 420) {
    const sents = cleaned.split(/(?<=[.!?。])\s+/).filter((s) => s.trim().length > 10);
    const chunked: RawSegment[] = [];
    for (let i = 0; i < sents.length; i += 2) {
      chunked.push({ text: sents.slice(i, i + 2).join(" ").trim() });
    }
    return chunked;
  }

  return segments;
}

function summarizeCueHeadline(text: string, level: CueLevel): string {
  // Prefer the most punchy sentence inside the matched professor utterance
  const sents = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  let pick = sents[0] ?? text;
  for (const s of sents) {
    if (level === "exam" && EXAM_PATTERNS.some((p) => p.re.test(s))) {
      pick = s;
      break;
    }
    if (level === "key" && KEY_PATTERNS.some((p) => p.re.test(s))) {
      pick = s;
      break;
    }
  }
  return pick.length > 140 ? pick.slice(0, 138).trim() + "…" : pick;
}

/**
 * Automatically align a lecture transcript to every slide/page using TF-IDF token overlap
 * + sequential lecture-order bias, and classify each segment into:
 * - 🔴 `exam` (시험 출제 유력)
 * - 🟠 `key` (교수님 강조 핵심 포인트)
 * - 💬 `context` (수업 보충 설명)
 */
export function matchTranscriptToPages(rawText: string, fileName: string, pages: PageData[], updatedAt = new Date().toISOString()): MatchedTranscript {
  const segments = parseTranscriptSegments(rawText);
  const byPage: Record<number, TranscriptCue[]> = {};
  if (!pages.length || !segments.length) {
    return { fileName, updatedAt, totalSegments: 0, examCount: 0, keyCount: 0, byPage, highlights: [] };
  }

  // Build IDF weights across all pages
  const pageTokens = pages.map((p) => new Set(tokenize(p.text)));
  const df = new Map<string, number>();
  for (const set of pageTokens) {
    for (const tok of set) df.set(tok, (df.get(tok) ?? 0) + 1);
  }
  const N = pages.length;

  const allCues: TranscriptCue[] = [];

  segments.forEach((seg, idx) => {
    // Live-recorded utterances tagged with [Slide N] map with 100% accuracy to that exact slide!
    const explicitMatch = /\[(?:Slide|슬라이드)\s+(\d+)\]/i.exec(seg.text);
    const cleanText = seg.text.replace(/\[(?:Slide|슬라이드)\s+\d+\]\s*/gi, "").trim();
    const explicitPage = explicitMatch ? Number(explicitMatch[1]) : 0;

    const segTokens = tokenize(cleanText);
    const expectedPos = (idx / Math.max(1, segments.length - 1)) * (N - 1);

    let bestPageIdx =
      explicitPage >= 1 && explicitPage <= N ? pages.findIndex((p) => p.pageNo === explicitPage) : Math.round(expectedPos);
    if (bestPageIdx < 0) bestPageIdx = Math.round(expectedPos);

    if (!(explicitPage >= 1 && explicitPage <= N)) {
      let bestScore = -1;
      for (let pIdx = 0; pIdx < N; pIdx++) {
        const pSet = pageTokens[pIdx];
        let overlap = 0;
        const seen = new Set<string>();
        for (const tok of segTokens) {
          if (seen.has(tok) || !pSet.has(tok)) continue;
          seen.add(tok);
          const idf = Math.log(1 + N / (1 + (df.get(tok) ?? 1)));
          overlap += idf;
        }
        // Small chronological prior so slides with identical words stay in lecture order
        const dist = Math.abs(pIdx - expectedPos) / Math.max(1, N);
        const total = overlap + (1 - dist) * 0.85;
        if (total > bestScore) {
          bestScore = total;
          bestPageIdx = pIdx;
        }
      }
    }
    seg.text = cleanText || seg.text;

    // Classify importance: exam vs key vs context
    let examScore = 0;
    let examReason = "";
    for (const p of EXAM_PATTERNS) {
      if (p.re.test(seg.text)) {
        examScore += p.weight;
        if (!examReason) examReason = p.reason;
      }
    }

    let keyScore = 0;
    let keyReason = "";
    for (const p of KEY_PATTERNS) {
      if (p.re.test(seg.text)) {
        keyScore += p.weight;
        if (!keyReason) keyReason = p.reason;
      }
    }

    let level: CueLevel = "context";
    let reason = "슬라이드 내용과 연결된 교수님 구두 설명이에요";
    let score = 40;
    if (examScore >= 32) {
      level = "exam";
      reason = examReason;
      score = Math.min(99, 60 + examScore);
    } else if (keyScore >= 16 || examScore >= 20) {
      level = "key";
      reason = keyReason || examReason;
      score = Math.min(89, 50 + keyScore + examScore);
    }

    const pageNo = pages[bestPageIdx].pageNo;
    const cue: TranscriptCue = {
      id: `cue-${pageNo}-${idx}`,
      pageNo,
      level,
      timestamp: seg.timestamp,
      headline: summarizeCueHeadline(seg.text, level),
      quote: seg.text,
      reason,
      score,
    };
    if (!byPage[pageNo]) byPage[pageNo] = [];
    byPage[pageNo].push(cue);
    allCues.push(cue);
  });

  // Sort each page's cues: exam first -> key -> context
  const rank = (l: CueLevel) => (l === "exam" ? 0 : l === "key" ? 1 : 2);
  for (const list of Object.values(byPage)) {
    list.sort((a, b) => rank(a.level) - rank(b.level) || b.score - a.score);
  }

  const highlights = allCues
    .filter((c) => c.level !== "context")
    .sort((a, b) => rank(a.level) - rank(b.level) || a.pageNo - b.pageNo || b.score - a.score);

  return {
    fileName,
    updatedAt,
    totalSegments: segments.length,
    examCount: allCues.filter((c) => c.level === "exam").length,
    keyCount: allCues.filter((c) => c.level === "key").length,
    byPage,
    highlights,
  };
}

// ---------- Persistence ----------

export function getStoredTranscript(docId: string): StoredTranscript | null {
  try {
    const raw = localStorage.getItem(KEY(docId));
    if (raw) return JSON.parse(raw) as StoredTranscript;
    // Pre-populate realistic professor transcript for the Finance Lecture Slide demo unless cleared
    if (docId === DEMO_SLIDES_ID && !localStorage.getItem(CLEARED_KEY(docId))) {
      return {
        docId,
        fileName: "Corporate_Finance_L05_Transcript.txt",
        rawText: DEMO_FINANCE_TRANSCRIPT_RAW,
        updatedAt: "2026-12-29T09:05:00.000Z",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTranscript(docId: string, fileName: string, rawText: string): StoredTranscript {
  const item: StoredTranscript = {
    docId,
    fileName: fileName.trim() || "lecture-transcript.txt",
    rawText: rawText.trim(),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(KEY(docId), JSON.stringify(item));
    localStorage.removeItem(CLEARED_KEY(docId));
  } catch {
    // best effort
  }
  return item;
}

export function clearTranscript(docId: string) {
  try {
    localStorage.removeItem(KEY(docId));
    localStorage.setItem(CLEARED_KEY(docId), "1");
  } catch {
    // best effort
  }
}

export function restoreDemoTranscript(docId: string): StoredTranscript | null {
  try {
    localStorage.removeItem(CLEARED_KEY(docId));
    localStorage.removeItem(KEY(docId));
  } catch {
    // best effort
  }
  return getStoredTranscript(docId);
}
