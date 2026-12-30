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

/**
 * Lightweight, zero-dependency Markdown renderer for AI tutor replies & notes.
 * Supports headings, bullet/numbered lists, blockquotes, **bold**, *italic*, `code`,
 * and optional tappable page-jump chips ("3쪽", "p.3", "Page 3").
 */
export function MarkdownText({ text, color, style, selectable = true, pageCount, onJumpPage }: Props) {
  const c = useColors();
  const baseColor = color ?? c.ink;
  const blocks = splitBlocks(text);

  // Extract unique page refs if jump handler is supplied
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
        if (b.kind === "heading") {
          return (
            <Text key={i} selectable={selectable} style={[typo.h2, { color: baseColor, marginTop: i > 0 ? 4 : 0 }, style]}>
              <Inline text={b.text} baseColor={baseColor} codeBg={c.surface2} />
            </Text>
          );
        }
        if (b.kind === "quote") {
          return (
            <View key={i} style={[styles.quote, { borderLeftColor: c.brand, backgroundColor: c.surface2 }]}>
              <Text selectable={selectable} style={[typo.small, { color: c.ink2, fontFamily: font.serifItalic }, style]}>
                <Inline text={b.text} baseColor={c.ink2} codeBg={c.surface} />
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
                    <Inline text={item.text} baseColor={baseColor} codeBg={c.surface2} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Text key={i} selectable={selectable} style={[typo.body, { color: baseColor }, style]}>
            <Inline text={b.text} baseColor={baseColor} codeBg={c.surface2} />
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
  | { kind: "quote"; text: string }
  | { kind: "list"; items: Array<{ marker: string; text: string }> }
  | { kind: "para"; text: string };

function splitBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  let list: Array<{ marker: string; text: string }> = [];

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
  flushPara();
  flushList();
  return out;
}

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;

function Inline({ text, baseColor, codeBg }: { text: string; baseColor: string; codeBg: string }) {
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
  quote: { borderLeftWidth: 3, borderRadius: radius.sm, paddingVertical: 8, paddingHorizontal: 12 },
  listRow: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  refsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  refChip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
});
