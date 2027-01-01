import { Fragment } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import { font, radius, space, type as typo, useColors } from "../theme";
import { Icon } from "./ui";

interface Props {
  text: string;
  color?: string;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
  pageCount?: number;
  onJumpPage?: (page: number) => void;
}

const SUP_MAP: Record<string, string> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ", t: "ᵗ", k: "ᵏ", x: "ˣ",
};
const SUB_MAP: Record<string, string> = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", i: "ᵢ", j: "ⱼ", k: "ₖ", n: "ₙ", t: "ₜ", x: "ₓ",
};

const LATEX_SYMBOLS: Array<[RegExp, string]> = [
  [/\\alpha\b/g, "α"], [/\\beta\b/g, "β"], [/\\gamma\b/g, "γ"], [/\\delta\b/g, "δ"], [/\\Delta\b/g, "Δ"],
  [/\\epsilon\b|\\varepsilon\b/g, "ε"], [/\\theta\b/g, "θ"], [/\\lambda\b/g, "λ"], [/\\mu\b/g, "μ"],
  [/\\pi\b/g, "π"], [/\\rho\b/g, "ρ"], [/\\sigma\b/g, "σ"], [/\\Sigma\b|\\sum\b/g, "Σ"], [/\\prod\b/g, "Π"],
  [/\\tau\b/g, "τ"], [/\\phi\b|\\varphi\b/g, "φ"], [/\\omega\b/g, "ω"], [/\\Omega\b/g, "Ω"],
  [/\\infty\b/g, "∞"], [/\\approx\b/g, "≈"], [/\\neq\b|\\ne\b/g, "≠"], [/\\leq\b|\\le\b/g, "≤"],
  [/\\geq\b|\\ge\b/g, "≥"], [/\\times\b/g, "×"], [/\\cdot\b/g, "·"], [/\\pm\b/g, "±"],
  [/\\rightarrow\b|\\to\b/g, "→"], [/\\leftarrow\b/g, "←"], [/\\leftrightarrow\b|\\iff\b/g, "↔"],
  [/\\Rightarrow\b/g, "⇒"], [/\\partial\b/g, "∂"], [/\\int\b/g, "∫"], [/\\in\b/g, "∈"], [/\\forall\b/g, "∀"],
  [/\\exists\b/g, "∃"], [/\\ldots\b|\\cdots\b|\\dots\b/g, "…"], [/\\left|\\right/g, ""],
  [/\\text\{([^}]*)\}/g, "$1"], [/\\mathrm\{([^}]*)\}/g, "$1"], [/\\mathbf\{([^}]*)\}/g, "$1"],
];

function toScript(str: string, map: Record<string, string>, fallbackPrefix: string): string {
  const mapped = Array.from(str).map((ch) => map[ch]);
  return mapped.every(Boolean) ? mapped.join("") : `${fallbackPrefix}(${str})`;
}

/** Convert LaTeX expressions into crisp academic Unicode typography offline on every platform. */
export function formatLatex(raw: string): string {
  let s = raw.trim();
  // \frac{a}{b} -> (a) / (b) (clean nested up to 2 passes)
  for (let pass = 0; pass < 2; pass++) {
    s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, a: string, b: string) => {
      const ca = a.trim();
      const cb = b.trim();
      const wa = ca.includes(" ") || ca.includes("+") || ca.includes("-") ? `(${ca})` : ca;
      const wb = cb.includes(" ") || cb.includes("+") || cb.includes("-") ? `(${cb})` : cb;
      return `${wa} / ${wb}`;
    });
  }
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");
  for (const [re, sym] of LATEX_SYMBOLS) s = s.replace(re, sym);
  s = s.replace(/\^\{([^{}]+)\}/g, (_, g: string) => toScript(g.trim(), SUP_MAP, "^"));
  s = s.replace(/\^([0-9a-zA-Z])/g, (_, g: string) => SUP_MAP[g] ?? `^${g}`);
  s = s.replace(/_\{([^{}]+)\}/g, (_, g: string) => toScript(g.trim(), SUB_MAP, "_"));
  s = s.replace(/_([0-9a-zA-Z])/g, (_, g: string) => SUB_MAP[g] ?? `_${g}`);
  return s.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Lightweight, zero-dependency Markdown + LaTeX math renderer for AI tutor replies & notes.
 * Supports headings, bullet/numbered lists, blockquotes, block & inline LaTeX math, **bold**, *italic*, `code`,
 * and optional tappable page-jump chips ("3쪽", "p.3", "Page 3").
 */
export function MarkdownText({ text, color, style, selectable = true, pageCount, onJumpPage }: Props) {
  const c = useColors();
  const baseColor = color ?? c.ink;
  const blocks = splitBlocks(text);

  const refs =
    onJumpPage && pageCount
      ? Array.from(
          new Set(
            (text.match(/(\d+)\s*(?:쪽|페이지)|p\.?\s?(\d+)|page\s+(\d+)/gi) ?? [])
              .map((m) => Number(m.match(/\d+/)?.[0] ?? 0))
              .filter((n) => n >= 1 && n <= pageCount),
          ),
        ).slice(0, 6)
      : [];

  return (
    <View style={{ gap: space.sm }}>
      {blocks.map((b, i) => {
        if (b.kind === "math") {
          return (
            <View key={i} style={[styles.mathBlock, { backgroundColor: c.surface2, borderColor: c.line }]}>
              <Text selectable={selectable} style={[styles.mathBlockText, { color: c.ink, fontFamily: font.serif }]}>
                {formatLatex(b.text)}
              </Text>
            </View>
          );
        }
        if (b.kind === "heading") {
          return (
            <Text key={i} selectable={selectable} style={[typo.h2, { color: baseColor, marginTop: i > 0 ? 4 : 0 }, style]}>
              <Inline text={b.text} baseColor={baseColor} codeBg={c.surface2} mathInk={c.brandInk} />
            </Text>
          );
        }
        if (b.kind === "quote") {
          return (
            <View key={i} style={[styles.quote, { borderLeftColor: c.brand, backgroundColor: c.surface2 }]}>
              <Text selectable={selectable} style={[typo.small, { color: c.ink2, fontFamily: font.serifItalic }, style]}>
                <Inline text={b.text} baseColor={c.ink2} codeBg={c.surface} mathInk={c.brandInk} />
              </Text>
            </View>
          );
        }
        if (b.kind === "list") {
          return (
            <View key={i} style={{ gap: 5 }}>
              {b.items.map((item, j) => (
                <View key={j} style={styles.listRow}>
                  <Text style={[typo.body, { color: c.brandInk, fontFamily: font.semibold, width: item.marker.length > 2 ? 24 : 16 }]}>
                    {item.marker}
                  </Text>
                  <Text selectable={selectable} style={[typo.body, { flex: 1, color: baseColor }, style]}>
                    <Inline text={item.text} baseColor={baseColor} codeBg={c.surface2} mathInk={c.brandInk} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Text key={i} selectable={selectable} style={[typo.body, { color: baseColor }, style]}>
            <Inline text={b.text} baseColor={baseColor} codeBg={c.surface2} mathInk={c.brandInk} />
          </Text>
        );
      })}
      {refs.length > 0 && onJumpPage && (
        <View style={styles.refsRow}>
          {refs.map((p) => (
            <Pressable
              key={p}
              onPress={() => onJumpPage(p)}
              style={({ pressed }) => [styles.refChip, { borderColor: c.line, backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 }]}
            >
              <Icon name="document-text-outline" size={12} color={c.brandInk} />
              <Text style={[typo.caption, { color: c.ink }]}>{p}쪽 보기</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

type Block =
  | { kind: "heading"; text: string }
  | { kind: "math"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "list"; items: Array<{ marker: string; text: string }> }
  | { kind: "para"; text: string };

function splitBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  let list: Array<{ marker: string; text: string }> = [];
  let mathBuf: string[] | null = null;

  const flushPara = () => {
    if (para.length) {
      out.push({ kind: "para", text: para.join("\n").trim() });
      para = [];
    }
  };
  const flushList = () => {
    if (list.length) {
      out.push({ kind: "list", items: list });
      list = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (mathBuf !== null) {
      if (trimmed === "$$" || trimmed === "\\]") {
        out.push({ kind: "math", text: mathBuf.join(" ").trim() });
        mathBuf = null;
      } else {
        mathBuf.push(trimmed);
      }
      continue;
    }

    if (trimmed === "$$" || trimmed === "\\[") {
      flushPara();
      flushList();
      mathBuf = [];
      continue;
    }

    const singleMath = /^(?:\$\$(.+)\$\$|\\\[(.+)\\\])$/.exec(trimmed);
    if (singleMath) {
      flushPara();
      flushList();
      out.push({ kind: "math", text: (singleMath[1] ?? singleMath[2] ?? "").trim() });
      continue;
    }

    if (!trimmed) {
      flushPara();
      flushList();
      continue;
    }
    const h = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (h) {
      flushPara();
      flushList();
      out.push({ kind: "heading", text: h[1] });
      continue;
    }
    const q = /^>\s?(.*)$/.exec(trimmed);
    if (q) {
      flushPara();
      flushList();
      out.push({ kind: "quote", text: q[1] });
      continue;
    }
    const ul = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (ul) {
      flushPara();
      list.push({ marker: "•", text: ul[1] });
      continue;
    }
    const ol = /^(\d+\.)\s+(.+)$/.exec(trimmed);
    if (ol) {
      flushPara();
      list.push({ marker: ol[1], text: ol[2] });
      continue;
    }
    flushList();
    para.push(line);
  }
  if (mathBuf !== null && mathBuf.length) {
    out.push({ kind: "math", text: mathBuf.join(" ").trim() });
  }
  flushPara();
  flushList();
  return out;
}

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\$\$[^$]+\$\$|\\\([^)]+\\\)|\$[^$\n]+\$|\*[^*\n]+\*)/g;

function Inline({ text, baseColor, codeBg, mathInk }: { text: string; baseColor: string; codeBg: string; mathInk: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((part, i) => {
        if (!part) return null;
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <Text key={i} style={{ fontFamily: font.semibold, color: baseColor }}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        if ((part.startsWith("$$") && part.endsWith("$$") && part.length > 4) || (part.startsWith("\\(") && part.endsWith("\\)") && part.length > 4)) {
          return (
            <Text key={i} style={{ fontFamily: font.serif, backgroundColor: codeBg, color: mathInk }}>
              {" "}{formatLatex(part.slice(2, -2))}{" "}
            </Text>
          );
        }
        if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
          const inner = part.slice(1, -1);
          // Don't treat currency amounts like "$1,000 and $35" as LaTeX math
          if (!/^\d/.test(inner.trim()) || /[=^_\\+\-/*]/.test(inner)) {
            return (
              <Text key={i} style={{ fontFamily: font.serif, backgroundColor: codeBg, color: mathInk }}>
                {" "}{formatLatex(inner)}{" "}
              </Text>
            );
          }
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return (
            <Text key={i} style={{ fontFamily: "monospace", fontSize: 13.5, backgroundColor: codeBg, color: baseColor }}>
              {" "}{part.slice(1, -1)}{" "}
            </Text>
          );
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return (
            <Text key={i} style={{ fontStyle: "italic", color: baseColor }}>
              {part.slice(1, -1)}
            </Text>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

const styles = StyleSheet.create({
  mathBlock: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  mathBlockText: { fontSize: 16, lineHeight: 24, textAlign: "center" },
  quote: { borderLeftWidth: 3, borderRadius: radius.sm, paddingVertical: 8, paddingHorizontal: 12 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  refsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  refChip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
});
