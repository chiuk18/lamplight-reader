import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import type { PdfProcessorHandle } from "../components/PdfProcessor";
import { BackendError, type Backend } from "./backend";
import { base64ToBytes, titleFromFileName, toHex } from "./bytes";
import { MAX_PDF_BYTES } from "./config";
import type { ProcessorMessage } from "./pdfProcessorHtml";
import { fastSha256Hex, runWebPdf } from "./webPdfEngine";
import { IMAGE_TEXT_THRESHOLD } from "../../supabase/functions/_shared/prompts.ts";
import { joinItems } from "../../supabase/functions/_shared/text.ts";

export type UploadState =
  | { step: "idle" }
  | { step: "reading"; name: string }
  | { step: "checking"; name: string }
  | { step: "pages"; name: string; done: number; total: number; explaining: boolean; phase?: "text" | "images" }
  | { step: "finishing"; name: string }
  | { step: "error"; message: string; code?: string };

const ERRORS: Record<string, string> = {
  password: "비밀번호가 걸린 PDF는 열 수 없어요. 잠금을 푼 파일로 다시 올려 주세요.",
  invalid: "PDF 파일을 읽지 못했어요. 파일이 깨졌는지 확인해 주세요.",
  too_big: "파일이 너무 커요. 25MB까지 올릴 수 있어요.",
  too_many_pages: "페이지가 너무 많아요. 무료 플랜은 40쪽, Pro는 150쪽까지 올릴 수 있어요.",
  doc_quota: "이번 주에 올릴 수 있는 문서를 다 썼어요.",
  upload_failed: "페이지를 올리다 끊겼어요. 연결을 확인하고 다시 시도해 주세요.",
  network: "서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.",
};

function errorText(code: string, extra: Record<string, unknown> = {}): string {
  if (code === "doc_quota" && typeof extra.resetAt === "string") {
    const d = new Date(extra.resetAt);
    return `${ERRORS.doc_quota} ${d.getMonth() + 1}월 ${d.getDate()}일부터 다시 올릴 수 있어요.`;
  }
  return ERRORS[code] ?? ERRORS.network;
}

async function retry(fn: () => Promise<void>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= 2) throw e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
}

interface Job {
  name: string;
  hash: string;
  docId?: string;
  total: number;
  texts: number;
  images: number;
  sparsePages: Set<number>;
  uploadedImages: Set<number>;
  queue: Promise<void>;
  prepare?: Promise<void>;
  failed: boolean;
}

/**
 * Pick (or drop on web/Mac) a PDF -> hash -> fast PDF.js extraction.
 * - On Web (iPhone/iPad Safari PWA, Mac, Desktop): runs direct pdf.js with a same-origin Blob Web Worker
 *   directly on raw Uint8Array (zero base64 triple-copy, zero srcDoc iframe hang).
 *   In local/demo mode, renders the first 3 slides and OPENS IMMEDIATELY (~1-3s even for 50+ page decks!),
 *   streaming remaining slides cleanly in the background.
 * - On Native (iOS/Android): uses hidden WKWebView PdfProcessor with parallel text batches.
 */
export function useUploader(backend: Backend | null, onDone: (id: string) => void) {
  const [state, setState] = useState<UploadState>({ step: "idle" });
  const [mounted, setMounted] = useState(false);
  const pending = useRef<string | null>(null);
  const proc = useRef<PdfProcessorHandle>(null);
  const job = useRef<Job | null>(null);
  const webCancelRef = useRef(false);

  const stop = useCallback(() => {
    job.current = null;
    pending.current = null;
    setMounted(false);
  }, []);

  const cancel = useCallback(() => {
    webCancelRef.current = true;
    proc.current?.cancel();
    if (job.current) job.current.failed = true;
    stop();
    setState({ step: "idle" });
  }, [stop]);

  const fail = useCallback(
    (code: string, extra?: Record<string, unknown>) => {
      webCancelRef.current = true;
      proc.current?.cancel();
      if (job.current) job.current.failed = true;
      stop();
      setState({ step: "error", message: errorText(code, extra), code });
    },
    [stop],
  );

  // Fast Direct Web Upload (raw Uint8Array, Blob Web Worker, Instant-Open after first 3 slides!)
  const startWebBytes = useCallback(
    async (name: string, bytes: Uint8Array) => {
      const b = backend;
      if (!b?.startUpload || !b.uploadPageText || !b.uploadPageImage || !b.prepare) return;
      if (bytes.length > MAX_PDF_BYTES) return fail("too_big");

      webCancelRef.current = false;
      setState({ step: "checking", name });

      try {
        const hash = await fastSha256Hex(bytes);
        if (webCancelRef.current) return;

        let docId = "";
        let totalPages = 0;
        let preparePromise: Promise<void> | undefined;
        let textsDone = 0;
        const sparsePages = new Set<number>();
        const uploadedImages = new Set<number>();
        const isDemo = b.kind === "demo";

        const maybeStartPrepare = () => {
          if (preparePromise || textsDone < totalPages || !docId) return;
          if (!isDemo) {
            for (const sp of sparsePages) {
              if (!uploadedImages.has(sp)) return;
            }
          }
          preparePromise = b.prepare!(docId).catch(() => {});
        };

        await runWebPdf(
          bytes,
          {
            isCancelled: () => webCancelRef.current,
            async onMeta(meta) {
              const r = await b.startUpload!({ title: name, fileHash: hash, pageCount: meta.pageCount });
              if (r.existing && r.status !== "uploading") {
                setState({ step: "idle" });
                onDone(r.documentId);
                return { docId: r.documentId, skip: true };
              }
              docId = r.documentId;
              totalPages = meta.pageCount;
              setState({ step: "pages", name, done: 0, total: totalPages, explaining: false, phase: "text" });
              return { docId, skip: false };
            },
            async onPageText(p) {
              const plainText = joinItems(p.items).text.trim();
              if (p.width > p.height * 1.05 || plainText.length < IMAGE_TEXT_THRESHOLD) sparsePages.add(p.pageNo);
              await retry(() => b.uploadPageText!(docId, p));
              textsDone++;
            },
            onTextProgress(done, total) {
              if (!webCancelRef.current) {
                setState({ step: "pages", name, done, total, explaining: false, phase: "text" });
              }
            },
            async onPageImage(pageNo, jpegBase64) {
              await retry(() => b.uploadPageImage!(docId, pageNo, jpegBase64));
              uploadedImages.add(pageNo);
              if (!isDemo) maybeStartPrepare();
            },
            onImageProgress(done, total) {
              if (!webCancelRef.current) {
                const targetTotal = isDemo ? Math.min(3, total) : total;
                setState({
                  step: "pages",
                  name,
                  done: Math.min(done, targetTotal),
                  total: targetTotal,
                  explaining: !!preparePromise,
                  phase: "images",
                });
              }
            },
            // Instant-Open for local/demo mode as soon as all text + first 3 slides are ready!
            async onEarlyOpen(readyDocId) {
              if (webCancelRef.current) return;
              setState({ step: "finishing", name });
              await b.prepare!(readyDocId).catch(() => {});
              if (webCancelRef.current) return;
              setState({ step: "idle" });
              onDone(readyDocId);
            },
            async onAllDone(readyDocId) {
              if (webCancelRef.current) return;
              if (isDemo && totalPages > 3) {
                // Already opened via onEarlyOpen; silently refresh metadata once all background slides finish
                await b.prepare!(readyDocId).catch(() => {});
                return;
              }
              setState({ step: "finishing", name });
              if (!preparePromise) preparePromise = b.prepare!(readyDocId).catch(() => {});
              await preparePromise;
              if (webCancelRef.current) return;
              setState({ step: "idle" });
              onDone(readyDocId);
            },
          },
          { earlyOpenPages: isDemo ? 3 : undefined },
        );
      } catch (e) {
        if (webCancelRef.current) return;
        if (e instanceof BackendError) fail(e.code, e.extra);
        else if (e instanceof Error && (e.message === "password" || e.message === "invalid")) fail(e.message);
        else fail("network");
      }
    },
    [backend, fail, onDone],
  );

  // Native fallback (hidden WKWebView PdfProcessor)
  const startFromBase64 = useCallback(
    async (name: string, b64: string) => {
      try {
        const bytes = base64ToBytes(b64);
        if (bytes.length > MAX_PDF_BYTES) return fail("too_big");
        const hash = toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
        job.current = {
          name,
          hash,
          total: 0,
          texts: 0,
          images: 0,
          sparsePages: new Set<number>(),
          uploadedImages: new Set<number>(),
          queue: Promise.resolve(),
          failed: false,
        };
        pending.current = b64;
        setMounted(true);
      } catch {
        fail("invalid");
      }
    },
    [fail],
  );

  const processBlob = useCallback(
    async (file: Blob & { name?: string }) => {
      if (!backend?.startUpload) return;
      if (file.size > MAX_PDF_BYTES) return fail("too_big");
      const name = titleFromFileName(file.name ?? "document.pdf");
      setState({ step: "reading", name });
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await startWebBytes(name, bytes);
      } catch {
        fail("invalid");
      }
    },
    [backend, fail, startWebBytes],
  );

  const pick = useCallback(async () => {
    if (!backend?.startUpload) return;
    const res = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    if (a.size && a.size > MAX_PDF_BYTES) return fail("too_big");
    const name = titleFromFileName(a.name);
    setState({ step: "reading", name });
    try {
      if (Platform.OS === "web") {
        let bytes: Uint8Array;
        if (a.file) {
          bytes = new Uint8Array(await (a.file as Blob).arrayBuffer());
        } else {
          const resp = await fetch(a.uri);
          bytes = new Uint8Array(await resp.arrayBuffer());
        }
        await startWebBytes(name, bytes);
      } else {
        const b64 = await new File(a.uri).base64();
        await startFromBase64(name, b64);
      }
    } catch {
      fail("invalid");
    }
  }, [backend, fail, startWebBytes, startFromBase64]);

  const onMessage = useCallback(
    async (m: ProcessorMessage) => {
      if (m.type === "ready") {
        if (pending.current) proc.current?.run(pending.current);
        pending.current = null;
        return;
      }
      const j = job.current;
      const b = backend;
      if (!j || !b?.startUpload || !b.uploadPageText || !b.uploadPageImage || !b.prepare) return;
      const show = (phase: "text" | "images" = "images") =>
        setState({
          step: "pages",
          name: j.name,
          done: phase === "text" ? j.texts : j.images,
          total: j.total,
          explaining: !!j.prepare,
          phase,
        });

      const maybeStartPrepare = (docId: string) => {
        if (j.prepare || j.texts < j.total) return;
        for (const sp of j.sparsePages) {
          if (!j.uploadedImages.has(sp)) return;
        }
        j.prepare = b.prepare!(docId).catch(() => {});
        show("images");
      };

      const enqueue = (work: () => Promise<void>) => {
        j.queue = j.queue.then(async () => {
          if (j.failed) return;
          try {
            await retry(work);
          } catch {
            fail("upload_failed");
          }
        });
      };

      if (m.type === "error") return fail(m.message === "password" ? "password" : "invalid");
      if (m.type === "meta") {
        setState({ step: "checking", name: j.name });
        try {
          const r = await b.startUpload({ title: j.name, fileHash: j.hash, pageCount: m.pageCount });
          if (r.existing && r.status !== "uploading") {
            proc.current?.cancel();
            stop();
            setState({ step: "idle" });
            return onDone(r.documentId);
          }
          j.docId = r.documentId;
          j.total = m.pageCount;
          show("text");
          proc.current?.go();
        } catch (e) {
          if (e instanceof BackendError) fail(e.code, e.extra);
          else fail("network");
        }
        return;
      }
      if (!j.docId) return;
      const docId = j.docId;
      if (m.type === "text") {
        const plainText = joinItems(m.items).text.trim();
        if (m.width > m.height * 1.05 || plainText.length < IMAGE_TEXT_THRESHOLD) j.sparsePages.add(m.pageNo);
        enqueue(async () => {
          await b.uploadPageText!(docId, { pageNo: m.pageNo, width: m.width, height: m.height, items: m.items });
          j.texts++;
          maybeStartPrepare(docId);
          show("text");
        });
        return;
      }
      if (m.type === "image") {
        enqueue(async () => {
          await b.uploadPageImage!(docId, m.pageNo, m.jpegBase64);
          j.images++;
          j.uploadedImages.add(m.pageNo);
          maybeStartPrepare(docId);
          show("images");
        });
        return;
      }
      if (m.type === "done") {
        await j.queue;
        if (j.failed || job.current !== j) return;
        setState({ step: "finishing", name: j.name });
        if (!j.prepare) j.prepare = b.prepare!(docId).catch(() => {});
        await j.prepare;
        stop();
        setState({ step: "idle" });
        onDone(docId);
      }
    },
    [backend, fail, stop, onDone],
  );

  return { state, pick, processBlob, cancel, proc, mounted, onMessage, reset: () => setState({ step: "idle" }) };
}
