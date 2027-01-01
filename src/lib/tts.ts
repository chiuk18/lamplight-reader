import { Platform } from "react-native";
import type { Lang, PageExplanation } from "../../supabase/functions/_shared/types.ts";
import type { TranscriptCue } from "./transcript";

export type TtsState = "idle" | "speaking";

/** Build a natural, listenable Korean/English audio briefing script for a slide/page. */
export function buildBriefingScript(
  pageNo: number,
  lang: Lang,
  exp: PageExplanation | null,
  cues: TranscriptCue[] = [],
  isSlide = false,
): string {
  if (!exp) return "";
  const parts: string[] = [];
  if (lang === "ko") {
    parts.push(`${isSlide ? "슬라이드" : "페이지"} ${pageNo} 핵심 요약입니다.`);
    if (exp.gist) parts.push(exp.gist);
    if (exp.visualGuide) parts.push(`그림과 도표 읽기. ${exp.visualGuide}`);
    if (exp.hiddenLogic) parts.push(`생략된 행간과 유추 포인트. ${exp.hiddenLogic}`);
    if (exp.formulaSteps) parts.push(`수식과 계산 풀이. ${exp.formulaSteps}`);
    if (exp.examPoint) parts.push(`시험 핵심 포인트. ${exp.examPoint}`);
    const examCue = cues.find((c) => c.level === "exam");
    if (examCue) parts.push(`강의 대본에서 포착된 시험 출제 유력 발언입니다. ${examCue.headline}`);
    if (!exp.visualGuide && exp.simple) parts.push(exp.simple);
  } else {
    parts.push(`${isSlide ? "Slide" : "Page"} ${pageNo} briefing.`);
    if (exp.gist) parts.push(exp.gist);
    if (exp.visualGuide) parts.push(`Visual guide. ${exp.visualGuide}`);
    if (exp.hiddenLogic) parts.push(`Omitted logic. ${exp.hiddenLogic}`);
    if (exp.examPoint) parts.push(`Exam point. ${exp.examPoint}`);
  }
  return parts
    .join(" ")
    .replace(/[*#>`•①②③④$\\{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isTtsSupported(): boolean {
  return Platform.OS === "web" && typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking() {
  if (!isTtsSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

/** Prefer high-quality neural / Apple Siri / Yuna / Google voices over robotic fallback voices. */
function pickBestVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | undefined {
  const prefix = lang === "ko" ? "ko" : "en";
  const matching = voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix));
  if (!matching.length) return undefined;
  const preferred =
    lang === "ko"
      ? [/yuna/i, /sora/i, /siri/i, /natural/i, /google/i, /premium/i, /enhanced/i]
      : [/samantha/i, /siri/i, /natural/i, /google/i, /alex/i, /premium/i, /enhanced/i];
  for (const re of preferred) {
    const hit = matching.find((v) => re.test(v.name));
    if (hit) return hit;
  }
  return matching[0];
}

export function speakText(text: string, lang: Lang, rate = 1.02, onEnd?: () => void): boolean {
  if (!isTtsSupported() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "ko" ? "ko-KR" : "en-US";
    u.rate = rate;
    u.pitch = 1.0;
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const match = pickBestVoice(voices, lang);
    if (match) u.voice = match;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
