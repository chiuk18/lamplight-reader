// End-to-end check of the on-device PDF step, in headless Chrome:
// make a real PDF with selectable text -> run the app's pdf.js page on it ->
// check page images, text boxes, and that a phrase maps to a highlight box.
// Usage: node tests/e2e/processor.test.mjs <dir with node_modules: puppeteer-core, @sparticuz/chromium, pdfjs-dist>
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { PDF_PROCESSOR_HTML } from "../../src/lib/pdfProcessorHtml.ts";
import { joinItems } from "../../supabase/functions/_shared/text.ts";
import { rectsForPhrase, validateHighlights } from "../../supabase/functions/_shared/highlights.ts";
import { paragraphsOf } from "../../supabase/functions/_shared/paragraphs.ts";

const deps = path.resolve(process.argv[2] ?? ".");
const require = createRequire(path.join(deps, "x.js"));
const chromiumMod = require("@sparticuz/chromium");
const chromium = chromiumMod.default ?? chromiumMod;
const puppeteer = require("puppeteer-core");
const pdfjsDir = path.join(deps, "node_modules/pdfjs-dist/legacy/build");

const html = PDF_PROCESSOR_HTML.replaceAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/pdfjs-dist@[^/]+\/legacy\/build/g, "/pdfjs");
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/pdfjs/")) {
    res.writeHead(200, { "Content-Type": "text/javascript" });
    return fs.createReadStream(path.join(pdfjsDir, req.url.slice(7))).pipe(res);
  }
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(req.url === "/doc" ? DOC : req.url === "/two" ? TWO : html);
});
const DOC = `<html><body style="font-family: 'Liberation Serif', serif; font-size: 14px; margin: 60px">
<h1>A Test Paper</h1>
<p>Working memory is the small mental workspace we use to hold information for a few seconds while we use it.</p>
<p>Our results show that short breaks between study sessions improved recall by a large margin across all groups.</p>
</body></html><div style="page-break-before: always"></div><p>Second page text about methods and samples.</p>`;
const P = (n) => `<p>Paragraph ${n} begins here. Consolidation of declarative knowledge depends on repeated reactivation of the underlying representations, and the experimental literature on retrieval-based learning consistently reports that distributed practice outperforms massed practice across a remarkable range of materials and delays. End of paragraph ${n}.</p>`;
const TWO = `<html><head><style>body{font-family:'Liberation Serif',serif;font-size:10pt;margin:48px} main{columns:2;column-gap:28px;text-align:justify;hyphens:auto} h2{font-size:12pt;margin:10px 0 4px} p{margin:0 0 6px;text-indent:0}</style></head><body lang="en">
<h1 style="font-size:16pt;text-align:center">Distributed Practice and Long-Term Retention</h1><main><h2>1. Introduction</h2>${P(1)}${P(2)}${P(3)}<h2>2. Method</h2>${P(4)}${P(5)}${P(6)}${P(7)}<h2>3. Results</h2>${P(8)}${P(9)}</main></body></html>`;
await new Promise((r) => server.listen(8811, "127.0.0.1", r));

const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
try {
  const maker = await browser.newPage();
  await maker.goto("http://127.0.0.1:8811/doc");
  const pdf = Buffer.from(await maker.pdf({ format: "A4" }));
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    window.__msgs = [];
    window.addEventListener("message", (e) => e.data && e.data.__pdfproc && window.__msgs.push(e.data));
  });
  await page.goto("http://127.0.0.1:8811/");
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "ready"), { timeout: 20000 });
  await page.evaluate((b64) => { window.__run(b64); }, pdf.toString("base64"));
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "meta" || m.type === "error"), { timeout: 20000 });
  const meta = await page.evaluate(() => window.__msgs.find((m) => m.type === "meta" || m.type === "error"));
  assert.equal(meta.type, "meta", JSON.stringify(meta));
  assert.equal(meta.pageCount, 2);
  await page.evaluate(() => window.__go());
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "done" || m.type === "error"), { timeout: 30000 });
  const msgs = await page.evaluate(() => window.__msgs.map((m) => ({ type: m.type, pageNo: m.pageNo })));
  // all text comes before any image, so the server can start explaining early
  const lastText = msgs.map((m) => m.type).lastIndexOf("text");
  const firstImage = msgs.map((m) => m.type).indexOf("image");
  assert.ok(lastText < firstImage, JSON.stringify(msgs));
  const pages = await page.evaluate(() => window.__msgs.filter((m) => m.type === "text"));
  const images = await page.evaluate(() => window.__msgs.filter((m) => m.type === "image"));
  assert.equal(pages.length, 2);
  assert.equal(images.length, 2);
  const p1 = { ...pages[0], jpegBase64: images[0].jpegBase64 };
  assert.ok(p1.jpegBase64.length > 10000, "page image");
  assert.ok(Math.abs(p1.width - 595) < 2 && Math.abs(p1.height - 842) < 2, `A4 size ${p1.width}x${p1.height}`);
  for (const it of p1.items) assert.ok(it.x >= 0 && it.x <= 1 && it.y >= 0 && it.y <= 1 && it.w > 0 && it.h > 0, JSON.stringify(it));
  const { text } = joinItems(p1.items);
  assert.match(text, /Working memory is the small mental workspace/);
  const hl = validateHighlights([{ phrase: "short breaks between study sessions improved recall", kind: "result", note: "n" }], text);
  assert.equal(hl.length, 1, "phrase found in extracted text: " + text);
  const rects = rectsForPhrase(p1.items, hl[0].phrase);
  assert.ok(rects.length >= 1);
  const line = p1.items.find((it) => it.s.includes("short breaks"));
  assert.ok(rects[0].x > line.x && rects[0].x < line.x + line.w, "box starts inside its line");
  // bad file
  await page.evaluate(() => { window.__msgs = []; window.__run(btoa("not a pdf")); });
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "error"), { timeout: 20000 });
  assert.equal(await page.evaluate(() => window.__msgs.find((m) => m.type === "error").message), "invalid");
  // a two-column, justified, hyphenated paper page: reading order and paragraphs
  await maker.goto("http://127.0.0.1:8811/two");
  const two = Buffer.from(await maker.pdf({ format: "A4" }));
  await page.evaluate(() => { window.__msgs = []; });
  await page.evaluate((b64) => { window.__run(b64); }, two.toString("base64"));
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "meta"), { timeout: 20000 });
  await page.evaluate(() => window.__go());
  await page.waitForFunction(() => window.__msgs.some((m) => m.type === "done" || m.type === "error"), { timeout: 30000 });
  const t1 = await page.evaluate(() => window.__msgs.find((m) => m.type === "text" && m.pageNo === 1));
  const paras = paragraphsOf(t1.items);
  const body = paras.filter((p) => /^Paragraph \d/.test(p.text)).map((p) => Number(p.text.match(/^Paragraph (\d+)/)[1]));
  assert.deepEqual(body, [...body].sort((a, b) => a - b), "paragraphs in reading order: " + body);
  assert.ok(body.length >= 6, "paragraphs found: " + body.length);
  for (const p of paras.filter((p) => /^Paragraph \d/.test(p.text))) {
    assert.match(p.text, /End of paragraph \d+\.$/, "paragraph kept whole: " + p.text.slice(-60));
    assert.ok(!/[a-z]- [a-z]/.test(p.text), "no broken hyphenation: " + p.text);
  }
  const heads = paras.filter((p) => p.heading).map((p) => p.text);
  assert.ok(heads.includes("1. Introduction") && heads.includes("2. Method"), "headings: " + heads);
  console.log(`two-column page: ${paras.length} blocks, headings ${JSON.stringify(heads)}`);
  console.log(`PROCESSOR E2E PASSED: ${pages.length} pages, ${p1.items.length} text runs on page 1, jpeg ${Math.round(p1.jpegBase64.length * 0.75 / 1024)} KB`);
} finally {
  await browser.close();
  server.close();
}
