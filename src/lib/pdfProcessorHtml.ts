// The page that turns a PDF into page images + positioned text, using pdf.js.
// Runs inside a hidden WebView (iPhone/Android) or iframe (web).
// Messages out: {type:"meta",pageCount,title} -> waits for go() ->
// {type:"text",...} for every page first (fast, so the server can start
// explaining) -> {type:"image",...} per page -> {type:"done"} | {type:"error"}.
export const PDFJS_VERSION = "4.10.38";
const CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/legacy/build`;

export const TARGET_WIDTH = 980;

export const PDF_PROCESSOR_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body>
<script type="module">
import * as pdfjs from "${CDN}/pdf.min.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = "${CDN}/pdf.worker.min.mjs";
const send = (m) => {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(m));
  else window.parent.postMessage({ __pdfproc: true, ...m }, "*");
};
let goResolve = null;
let cancelled = false;
window.__go = () => { if (goResolve) goResolve(true); };
window.__cancel = () => { cancelled = true; if (goResolve) goResolve(false); };

function itemsOf(tc, vp) {
  const out = [];
  for (const it of tc.items) {
    if (!("str" in it)) continue;
    if (!it.str) { if (it.hasEOL && out.length) out[out.length - 1].eol = true; continue; }
    const t = pdfjs.Util.transform(vp.transform, it.transform);
    const fh = Math.hypot(t[2], t[3]) || it.height || 10;
    if (Math.abs(t[1]) > 0.01 * Math.abs(t[0]) + 0.01) continue; // skip rotated text
    const w = it.width * vp.scale;
    out.push({
      s: it.str,
      x: +(t[4] / vp.width).toFixed(5),
      y: +((t[5] - fh * 0.85) / vp.height).toFixed(5),
      w: +(w / vp.width).toFixed(5),
      h: +((fh * 1.1) / vp.height).toFixed(5),
      eol: !!it.hasEOL,
    });
  }
  return out;
}

async function run(b64) {
  cancelled = false;
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const pdf = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
    let title = "";
    try { title = ((await pdf.getMetadata()).info || {}).Title || ""; } catch (e) {}
    send({ type: "meta", pageCount: pdf.numPages, title });
    const go = await new Promise((r) => { goResolve = r; });
    goResolve = null;
    if (!go) return;
    for (let start = 1; start <= pdf.numPages; start += 6) {
      if (cancelled) return;
      const end = Math.min(pdf.numPages, start + 5);
      const batch = [];
      for (let n = start; n <= end; n++) batch.push(n);
      const rows = await Promise.all(batch.map(async (n) => {
        const page = await pdf.getPage(n);
        const vp1 = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        return { pageNo: n, width: vp1.width, height: vp1.height, items: itemsOf(tc, vp1) };
      }));
      for (const r of rows) send({ type: "text", ...r });
    }
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    for (let n = 1; n <= pdf.numPages; n++) {
      if (cancelled) return;
      const page = await pdf.getPage(n);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(2.0, ${TARGET_WIDTH} / vp1.width);
      const vp = page.getViewport({ scale });
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
      send({ type: "image", pageNo: n, jpegBase64: canvas.toDataURL("image/jpeg", 0.78).split(",")[1] });
      page.cleanup();
    }
    canvas.width = canvas.height = 0;
    send({ type: "done" });
  } catch (e) {
    const name = (e && e.name) || "";
    send({ type: "error", message: name === "PasswordException" ? "password" : name === "InvalidPDFException" ? "invalid" : String((e && e.message) || e) });
  }
}
window.__run = run;
window.addEventListener("message", (ev) => {
  const d = ev.data || {};
  if (d.cmd === "run") run(d.b64);
  if (d.cmd === "go") window.__go();
  if (d.cmd === "cancel") window.__cancel();
});
send({ type: "ready" });
</script></body></html>`;

export type ProcessorMessage =
  | { type: "ready" }
  | { type: "meta"; pageCount: number; title: string }
  | { type: "text"; pageNo: number; width: number; height: number; items: import("../../supabase/functions/_shared/types.ts").TextItem[] }
  | { type: "image"; pageNo: number; jpegBase64: string }
  | { type: "done" }
  | { type: "error"; message: string };
