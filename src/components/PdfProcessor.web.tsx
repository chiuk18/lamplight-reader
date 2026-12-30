import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { PDF_PROCESSOR_HTML, type ProcessorMessage } from "../lib/pdfProcessorHtml";
import type { PdfProcessorHandle } from "./PdfProcessor";

export type { PdfProcessorHandle };

/** Web version: the same pdf.js page in a hidden iframe. */
export const PdfProcessor = forwardRef<PdfProcessorHandle, { onMessage: (m: ProcessorMessage) => void }>(function PdfProcessor({ onMessage }, ref) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const cb = useRef(onMessage);
  cb.current = onMessage;
  useEffect(() => {
    const h = (ev: MessageEvent) => {
      if (ev.source !== frame.current?.contentWindow || !ev.data?.__pdfproc) return;
      const { __pdfproc: _, ...m } = ev.data;
      cb.current(m as ProcessorMessage);
    };
    window.addEventListener("message", h);
    return () => window.removeEventListener("message", h);
  }, []);
  const post = (m: unknown) => frame.current?.contentWindow?.postMessage(m, "*");
  useImperativeHandle(ref, () => ({
    run: (b64) => post({ cmd: "run", b64 }),
    go: () => post({ cmd: "go" }),
    cancel: () => post({ cmd: "cancel" }),
  }));
  return <iframe ref={frame} srcDoc={PDF_PROCESSOR_HTML} title="pdf" style={{ position: "absolute", width: 2, height: 2, opacity: 0, border: 0, left: -10, top: -10 }} />;
});
