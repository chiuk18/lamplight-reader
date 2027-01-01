import { Platform } from "react-native";

export interface RecordedLine {
  id: string;
  timestamp: string;
  seconds: number;
  pageNo: number;
  text: string;
  isStarred?: boolean;
}

export interface RecorderSession {
  stop: () => Promise<{ audioUrl?: string; transcriptText: string; lines: RecordedLine[] }>;
  markExamNow: (note?: string) => RecordedLine;
  setPage: (pageNo: number) => void;
}

export function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function isWebRecorderSupported(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(navigator.mediaDevices?.getUserMedia || w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function linesToTranscriptText(lines: RecordedLine[]): string {
  return lines
    .map((l) => {
      const star = l.isStarred ? " [시험 출제 유력 · 교수님 강조]" : "";
      return `[${l.timestamp}] [Slide ${l.pageNo}]${star} ${l.text}`;
    })
    .join("\n");
}

/**
 * Live Classroom Lecture Recorder:
 * - Captures microphone audio via MediaRecorder (playable immediately after class!)
 * - Runs continuous browser SpeechRecognition (en-US or ko-KR) when available
 * - Tags every spoken utterance AND 1-tap "Exam Star" bookmark with exact [MM:SS] + [Slide N]!
 */
export async function startLectureRecorder(opts: {
  initialPage: number;
  speechLang: "en-US" | "ko-KR";
  onLines: (lines: RecordedLine[]) => void;
  onInterim: (interim: string) => void;
  onTick: (seconds: number) => void;
  onStatus?: (msg: string) => void;
}): Promise<RecorderSession> {
  const startedAt = Date.now();
  let currentPage = opts.initialPage;
  const lines: RecordedLine[] = [];
  let mediaRecorder: MediaRecorder | null = null;
  let mediaStream: MediaStream | null = null;
  const audioChunks: Blob[] = [];
  let stopped = false;

  const elapsed = () => Math.max(0, Math.floor((Date.now() - startedAt) / 1000));

  const timer = setInterval(() => {
    if (!stopped) opts.onTick(elapsed());
  }, 500);

  // 1) Try MediaRecorder for classroom audio playback
  if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (typeof MediaRecorder !== "undefined") {
        mediaRecorder = new MediaRecorder(mediaStream);
        mediaRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
        };
        mediaRecorder.start(1000);
      }
    } catch {
      opts.onStatus?.("마이크 권한이 없어도 타임스탬프·시험 강조 마커 기록은 계속 작동해요.");
    }
  }

  // 2) Try continuous browser SpeechRecognition (Web Speech API — Chrome / Safari / iPadOS)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let recognition: any = null;
  if (Platform.OS === "web" && typeof window !== "undefined") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = opts.speechLang;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (event: any) => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const txt = String(res?.[0]?.transcript ?? "").trim();
            if (!txt) continue;
            if (res.isFinal) {
              const sec = elapsed();
              lines.push({
                id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                timestamp: formatClock(sec),
                seconds: sec,
                pageNo: currentPage,
                text: txt,
              });
              opts.onLines([...lines]);
            } else {
              interim += (interim ? " " : "") + txt;
            }
          }
          opts.onInterim(interim);
        };

        recognition.onend = () => {
          if (!stopped && recognition) {
            try {
              recognition.start();
            } catch {
              // ignore restart race
            }
          }
        };

        recognition.onerror = () => {
          // keep audio & manual markers running cleanly
        };

        recognition.start();
      } catch {
        recognition = null;
      }
    }
  }

  return {
    setPage(p: number) {
      currentPage = p;
    },
    markExamNow(note?: string) {
      const sec = elapsed();
      const item: RecordedLine = {
        id: `star-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatClock(sec),
        seconds: sec,
        pageNo: currentPage,
        text: note?.trim() || `교수님이 슬라이드 ${currentPage}에서 시험 출제 가능성을 강조한 구간입니다. (꼭 복습!)`,
        isStarred: true,
      };
      lines.push(item);
      opts.onLines([...lines]);
      return item;
    },
    async stop() {
      stopped = true;
      clearInterval(timer);
      opts.onInterim("");
      if (recognition) {
        try {
          recognition.onend = null;
          recognition.stop();
        } catch {
          // ignore
        }
      }
      let audioUrl: string | undefined;
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        await new Promise<void>((resolve) => {
          mediaRecorder!.onstop = () => resolve();
          try {
            mediaRecorder!.stop();
          } catch {
            resolve();
          }
        });
        if (audioChunks.length > 0 && typeof URL !== "undefined") {
          const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
          audioUrl = URL.createObjectURL(blob);
        }
      }
      if (mediaStream) {
        for (const t of mediaStream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
      }
      return {
        audioUrl,
        transcriptText: linesToTranscriptText(lines),
        lines: [...lines],
      };
    },
  };
}
