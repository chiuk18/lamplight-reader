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
import { IMAGE_TEXT_THRESHOLD } from "../../supabase/functions/_shared/prompts.ts";
import { joinItems } from "../../supabase/functions/_shared/text.ts";

export type UploadState =
  | { step: "idle" }
  | { step: "reading"; name: string }
  | { step: "checking"; name: string }
  | { step: "pages"; name: string; done: number; total: number; explaining: boolean }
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
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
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
  /** Pages whose extracted text is sparse so server AI will need their rendered JPEG */
  sparsePages: Set<number>;
  uploadedImages: Set<number>;
  queue: Promise<void>;
  prepare?: Promise<void>;
  failed: boolean;
}

/**
 * Pick (or drop on web/Mac) a PDF -> hash -> pdf.js on the device.
 * Text pages upload first; once all texts AND any sparse-page images are uploaded,
 * server prepare() begins in parallel with remaining images.
 * Also resumes cleanly if an earlier upload was interrupted in status="uploading".
 */
export function useUploader(backend: Backend | null, onDone: (id: string) => void) {
  const [state, setState] = useState<UploadState>({ step: "idle" });
  const [mounted, setMounted] = useState(false);
  const pending = useRef<string | null>(null);
  const proc = useRef<PdfProcessorHandle>(null);
  const job = useRef<Job | null>(null);

  const stop = useCallback(() => {
    job.current = null;
    pending.current = null;
    setMounted(false);
  }, []);

  const cancel = useCallback(() => {
    proc.current?.cancel();
    if (job.current) job.current.failed = true;
    stop();
    setState({ step: "idle" });
  }, [stop]);

  const fail = useCallback(
    (code: string, extra?: Record<string, unknown>) => {
      proc.current?.cancel();
      if (job.current) job.current.failed = true;
      stop();
      setState({ step: "error", message: errorText(code, extra), code });
    },
    [stop],
  );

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
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        await startFromBase64(name, btoa(s));
      } catch {
        fail("invalid");
      }
    },
    [backend, fail, startFromBase64],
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
      let b64: string;
      if (Platform.OS === "web") {
        const bytes = new Uint8Array(await (a.file as Blob).arrayBuffer());
        let s = "";
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        b64 = btoa(s);
      } else {
        b64 = await new File(a.uri).base64();
      }
      await startFromBase64(name, b64);
    } catch {
      fail("invalid");
    }
  }, [backend, fail, startFromBase64]);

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
      const show = () => setState({ step: "pages", name: j.name, done: j.images, total: j.total, explaining: !!j.prepare });

      const maybeStartPrepare = (docId: string) => {
        if (j.prepare || j.texts < j.total) return;
        // Wait until any sparse/scanned page (e.g. figure-only page 1) has its image uploaded first
        for (const sp of j.sparsePages) {
          if (!j.uploadedImages.has(sp)) return;
        }
        j.prepare = b.prepare!(docId).catch(() => {});
        show();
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
          // Only jump straight to existing doc when it already finished uploading
          if (r.existing && r.status !== "uploading") {
            proc.current?.cancel();
            stop();
            setState({ step: "idle" });
            return onDone(r.documentId);
          }
          j.docId = r.documentId;
          j.total = m.pageCount;
          show();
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
        });
        return;
      }
      if (m.type === "image") {
        enqueue(async () => {
          await b.uploadPageImage!(docId, m.pageNo, m.jpegBase64);
          j.images++;
          j.uploadedImages.add(m.pageNo);
          maybeStartPrepare(docId);
          show();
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
