import { Platform } from "react-native";
import type { PageData } from "./backend";
import type { PageExplanation, PageTranslation } from "../../supabase/functions/_shared/types.ts";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Generate a clean, print-ready Apple-styled Study Handout (Slides + Korean Translations + Key Explanations)
 * and open the native browser Print / Save-as-PDF sheet on iPad, Mac, and Desktop.
 */
export function exportStudyHandoutPdf(params: {
  title: string;
  pages: PageData[];
  explanations: Record<number, PageExplanation | null | undefined>;
  translations: Record<number, PageTranslation | null | undefined>;
}): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const win = window.open("", "_blank");
  if (!win) return false;

  const sections = params.pages
    .map((p) => {
      const imgUri = typeof p.image === "object" && p.image && "uri" in p.image ? p.image.uri : "";
      const exp = params.explanations[p.pageNo];
      const tr = params.translations[p.pageNo];
      const trHtml = tr?.items?.length
        ? `<div class="tr-box">${tr.items.map((x) => `<p>${esc(x.translation)}</p>`).join("")}</div>`
        : "";
      const expHtml = exp
        ? `<div class="exp-box">
            <div class="gist"><strong>핵심 결론:</strong> ${esc(exp.gist)}</div>
            ${exp.examPoint ? `<div class="exam"><strong>시험 포인트:</strong> ${esc(exp.examPoint)}</div>` : ""}
            ${exp.simple ? `<div class="simple">${esc(exp.simple).replace(/\n/g, "<br/>")}</div>` : ""}
          </div>`
        : "";

      return `<section class="slide">
        <div class="slide-head">SLIDE ${p.pageNo} / ${params.pages.length}</div>
        ${imgUri ? `<img class="slide-img" src="${imgUri}" alt="Slide ${p.pageNo}" />` : ""}
        ${expHtml}
        ${trHtml}
      </section>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${esc(params.title)} — Lamplight 학습 정리본</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", sans-serif; color: #1d1d1f; margin: 0; padding: 24px; background: #fff; }
  header { border-bottom: 1px solid #e5e5ea; padding-bottom: 12px; margin-bottom: 20px; }
  header h1 { font-size: 20px; margin: 0 0 4px; }
  header p { font-size: 12px; color: #6e6e73; margin: 0; }
  .slide { break-inside: avoid; border: 1px solid #e5e5ea; border-radius: 12px; padding: 14px; margin-bottom: 18px; }
  .slide-head { font-size: 11px; font-weight: 700; color: #007aff; margin-bottom: 8px; letter-spacing: 0.04em; }
  .slide-img { width: 100%; max-height: 300px; object-fit: contain; border-radius: 6px; border: 1px solid #f0f0f3; margin-bottom: 10px; }
  .exp-box { background: #f5f5f7; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; font-size: 13px; line-height: 1.6; }
  .exam { color: #c81e1e; margin-top: 6px; }
  .simple { margin-top: 6px; color: #3a3a3c; }
  .tr-box p { font-size: 13px; line-height: 1.65; margin: 4px 0; color: #1d1d1f; }
</style>
</head>
<body>
  <header>
    <h1>${esc(params.title)}</h1>
    <p>Lamplight 학습 정리본 · 총 ${params.pages.length}쪽 · 인쇄 대화상자에서 ‘PDF로 저장’을 선택하세요</p>
  </header>
  ${sections}
  <script>setTimeout(() => { window.print(); }, 350);</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
