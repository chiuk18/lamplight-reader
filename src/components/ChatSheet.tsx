import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BackendError, type Backend, type ChatMessage } from "../lib/backend";
import { CHAT_SUGGESTIONS, CHAT_SUGGESTIONS_SLIDE } from "../lib/demoBackend";
import type { DocKind, Lang } from "../../supabase/functions/_shared/types.ts";
import { font, radius, space, useColors } from "../theme";
import { MarkdownText } from "./MarkdownText";
import { Chip, cursorPointer, Icon, IconButton, noOutline, T } from "./ui";

const L = {
  ko: {
    title: "AI 튜터 질문",
    placeholder: "이 페이지에서 궁금한 점 (Enter로 전송)",
    empty: "막힌 문장, 복잡한 그래프, 생략된 논리나 수식… 무엇이든 편하게 물어보세요.",
    limit: "오늘 질문을 다 썼어요. Pro로 업그레이드하거나 내일 다시 쓸 수 있어요.",
    fail: "답을 받지 못했어요. 잠시 뒤 다시 보내 주세요.",
    page: (n: number) => `${n}쪽 기준`,
    slide: (n: number) => `슬라이드 ${n}`,
    clear: "대화 비우기",
    saveCard: "카드로 저장",
  },
  en: {
    title: "Ask AI Tutor",
    placeholder: "Ask about this page",
    empty: "A dense graph, omitted logic, formula, or tricky sentence… just ask.",
    limit: "You've reached today's question limit. Upgrade to Pro or try again tomorrow.",
    fail: "No answer came back. Please send it again in a moment.",
    page: (n: number) => `Page ${n}`,
    slide: (n: number) => `Slide ${n}`,
    clear: "Clear",
    saveCard: "Save card",
  },
};

export interface ChatProps {
  backend: Backend;
  docId: string;
  docKind?: DocKind;
  page: number;
  pageCount?: number;
  lang: Lang;
  quote?: string;
  quoteImage?: string;
  onClearQuote?: () => void;
  onJumpPage?: (page: number) => void;
  onSaveCard?: (question: string, answer: string, pageNo: number) => void;
  embedded?: boolean;
  onClose?: () => void;
}

/**
 * Reusable Chat panel — rendered directly inside the right split-pane on iPad/Mac
 * or inside a pageSheet modal on mobile.
 */
export function ChatContent({ backend, docId, docKind = "paper", page, pageCount, lang, quote, quoteImage, onClearQuote, onJumpPage, onSaveCard, embedded, onClose }: ChatProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const l = L[lang];
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [attached, setAttached] = useState<string | undefined>(quote);
  const [attachedImg, setAttachedImg] = useState<string | undefined>(quoteImage);
  const scroll = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    backend
      .chatHistory(docId)
      .then((h) => setMsgs([...h]))
      .catch(() => {});
  }, [docId, backend]);

  useEffect(() => {
    if (quote) setAttached(quote);
    if (quoteImage !== undefined) setAttachedImg(quoteImage);
  }, [quote, quoteImage]);

  async function send(q: string) {
    const prevAttached = attached;
    const prevImg = attachedImg;
    const ask = q.trim() || (prevImg ? (lang === "ko" ? "캡처한 이 그래프·수식을 쉽게 설명해 줘" : "Explain this cropped diagram/formula") : prevAttached ? QUOTE_SUGGESTIONS[lang][0] : "");
    if (!ask || busy) return;
    const clip = prevAttached && (prevAttached.length > 600 ? prevAttached.slice(0, 600) + "…" : prevAttached);
    const message = clip ? (lang === "ko" ? `이 문단에 대해: "${clip}"\n\n${ask}` : `About this paragraph: "${clip}"\n\n${ask}`) : ask;
    setText("");
    setAttached(undefined);
    setAttachedImg(undefined);
    onClearQuote?.();
    setNote("");
    setBusy(true);
    setMsgs((m) => [...m, { role: "user", content: message, pageNo: page }]);
    try {
      const reply = await backend.chat(docId, page, lang, message, prevImg);
      setMsgs((m) => [...m, { role: "assistant", content: reply, pageNo: page }]);
    } catch (e) {
      setNote(e instanceof BackendError && e.code === "chat_quota" ? l.limit : l.fail);
      setMsgs((m) => m.slice(0, -1));
      setText(q);
      setAttached(prevAttached);
      setAttachedImg(prevImg);
    } finally {
      setBusy(false);
    }
  }

  async function handleClear() {
    if (!msgs.length) return;
    await backend.clearChat?.(docId).catch(() => {});
    setMsgs([]);
    setNote("");
  }

  const suggestions = (attached ? QUOTE_SUGGESTIONS : docKind === "slide" ? CHAT_SUGGESTIONS_SLIDE : CHAT_SUGGESTIONS)[lang];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: embedded ? c.surface : c.bg }}>
      {/* Header */}
      <View
        style={[
          styles.head,
          {
            paddingTop: embedded ? space.md : Platform.OS === "android" ? insets.top + space.sm : space.lg,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: c.line,
          },
        ]}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm }}>
          {!embedded && (
            <T v="title" style={{ fontSize: 19 }}>
              {l.title}
            </T>
          )}
          <Chip text={l.page(page)} color={c.ink2} bg={c.surface2} icon="document-text-outline" />
        </View>
        {msgs.length > 0 && (
          <Pressable onPress={handleClear} hitSlop={8} style={({ pressed }) => [styles.clearBtn, cursorPointer, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="trash-outline" size={14} color={c.muted} />
            <T v="caption" color={c.muted}>
              {l.clear}
            </T>
          </Pressable>
        )}
        {!embedded && onClose && <IconButton name="close" label="닫기" onPress={onClose} filled size={19} />}
      </View>

      {/* Messages */}
      <ScrollView
        ref={scroll}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ padding: space.lg, gap: space.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        {msgs.length === 0 && (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: c.brandSoft }]}>
              <Icon name="chatbubbles-outline" size={24} color={c.brandInk} />
            </View>
            <T color={c.ink2} style={{ textAlign: "center" }}>
              {l.empty}
            </T>
          </View>
        )}
        {msgs.map((m, i) => {
          if (m.role === "user") {
            const q = QUOTED.exec(m.content);
            return (
              <View key={i} style={[styles.bubble, { alignSelf: "flex-end", backgroundColor: c.primary }]}>
                {!q ? (
                  <T color={c.onPrimary} selectable>
                    {m.content}
                  </T>
                ) : (
                  <View style={{ gap: space.sm }}>
                    <View style={[styles.quoteIn, { borderLeftColor: c.brand }]}>
                      <T v="small" color={c.onPrimary} numberOfLines={2} style={{ opacity: 0.78, fontFamily: font.serifItalic }}>
                        {q[1]}
                      </T>
                    </View>
                    <T color={c.onPrimary} selectable>
                      {q[2]}
                    </T>
                  </View>
                )}
              </View>
            );
          }
          const prevUser = i > 0 && msgs[i - 1]?.role === "user" ? msgs[i - 1].content.replace(QUOTED, "$2") : `${m.pageNo}쪽 질문`;
          return (
            <View key={i} style={{ alignSelf: "stretch", flexDirection: "row", gap: space.sm }}>
              <View style={[styles.avatar, { backgroundColor: c.brandSoft }]}>
                <Icon name="sparkles" size={13} color={c.brandInk} />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <MarkdownText text={m.content} pageCount={pageCount} onJumpPage={onJumpPage} />
                {onSaveCard && (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Pressable
                      onPress={() => onSaveCard(prevUser, m.content, m.pageNo)}
                      style={({ pressed }) => [styles.msgAction, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Icon name="albums-outline" size={12} color={c.ink2} />
                      <T v="caption" color={c.ink2} style={{ fontSize: 11 }}>
                        {l.saveCard}
                      </T>
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          );
        })}
        {busy && <ActivityIndicator style={{ alignSelf: "flex-start", marginLeft: 34 }} color={c.muted} />}
        {!!note && (
          <T v="small" color={c.danger}>
            {note}
          </T>
        )}
      </ScrollView>

      {/* Always-accessible contextual quick suggestions */}
      {embedded ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space.md, gap: 6, paddingTop: 6, paddingBottom: 6 }}>
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => send(s)}
              style={({ pressed }) => [
                styles.chip,
                cursorPointer,
                { borderColor: c.lineStrong, backgroundColor: c.bg, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <T v="caption" color={c.ink2}>
                {s}
              </T>
            </Pressable>
          ))}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: space.md, gap: 6, paddingTop: 6, paddingBottom: 6 }}
          keyboardShouldPersistTaps="handled"
        >
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => send(s)}
              style={({ pressed }) => [
                styles.chip,
                cursorPointer,
                { borderColor: c.lineStrong, backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <T v="caption" color={c.ink2}>
                {s}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* Composer */}
      <View style={[styles.inputRow, { paddingBottom: embedded ? Math.max(insets.bottom, space.md) : Math.max(insets.bottom, space.md) }]}>
        {(attached || attachedImg) && (
          <View style={[styles.quote, { backgroundColor: c.surface2 }]}>
            {attachedImg ? (
              <Image source={{ uri: attachedImg }} style={{ width: 64, height: 48, borderRadius: 6, backgroundColor: "#FFF" }} contentFit="cover" />
            ) : (
              <View style={[styles.quoteBar, { backgroundColor: c.brand }]} />
            )}
            <T v="small" color={c.ink2} numberOfLines={2} style={{ flex: 1, fontFamily: font.serifItalic }}>
              {attached || (lang === "ko" ? "캡처한 그래프·수식 영역" : "Cropped chart/formula region")}
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="인용 빼기"
              hitSlop={8}
              onPress={() => {
                setAttached(undefined);
                setAttachedImg(undefined);
                onClearQuote?.();
              }}
            >
              <Icon name="close" size={16} color={c.muted} />
            </Pressable>
          </View>
        )}
        <View style={[styles.inputWrap, { backgroundColor: embedded ? c.bg : c.surface, borderColor: c.lineStrong }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={attachedImg ? (lang === "ko" ? "캡처한 그림에서 궁금한 점" : "Ask about this cropped figure") : attached ? (lang === "ko" ? "이 문단에서 궁금한 점" : "Ask about this paragraph") : l.placeholder}
            placeholderTextColor={c.muted}
            multiline
            numberOfLines={1}
            onKeyPress={(e) => {
              if (Platform.OS === "web") {
                const ev = e.nativeEvent as unknown as { key: string; shiftKey?: boolean; preventDefault?: () => void };
                if (ev.key === "Enter" && !ev.shiftKey) {
                  ev.preventDefault?.();
                  send(text);
                }
              }
            }}
            style={[styles.input, noOutline, { color: c.ink, fontFamily: font.regular }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="보내기"
            onPress={() => send(text)}
            style={[styles.send, cursorPointer, { backgroundColor: text.trim() || attached || attachedImg ? c.primary : c.surface2 }]}
          >
            <Icon name="arrow-up" size={17} color={text.trim() || attached || attachedImg ? c.onPrimary : c.muted} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function ChatSheet({ visible, onClose, ...rest }: ChatProps & { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ChatContent {...rest} onClose={onClose} />
    </Modal>
  );
}

const QUOTED = /^(?:이 문단에 대해|About this paragraph): "([\s\S]+)"\n\n([\s\S]*)$/;

const QUOTE_SUGGESTIONS: Record<Lang, string[]> = {
  ko: ["이 문단 쉽게 설명해 줘", "이 문단이 왜 중요해?", "여기 나온 용어 정리해 줘"],
  en: ["Explain this paragraph simply", "Why does this paragraph matter?", "List the key terms here"],
};

const styles = StyleSheet.create({
  quote: { flexDirection: "row", alignItems: "center", gap: space.sm, borderRadius: radius.md, padding: space.md, marginBottom: space.sm, overflow: "hidden" },
  quoteIn: { borderLeftWidth: 3, paddingLeft: space.sm },
  quoteBar: { width: 3, alignSelf: "stretch", borderRadius: 2 },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  clearBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.xxl },
  emptyIcon: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  bubble: { maxWidth: "86%", paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.lg, borderBottomRightRadius: 6 },
  avatar: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", marginTop: 2 },
  msgAction: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  chip: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
  inputRow: { paddingHorizontal: space.md, paddingTop: 4 },
  inputWrap: { flexDirection: "row", alignItems: "flex-end", borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, paddingLeft: space.md, paddingRight: 6, paddingVertical: 5 },
  input: { flex: 1, minHeight: 34, maxHeight: 110, fontSize: 15, paddingTop: 7, paddingBottom: 7 },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", marginLeft: space.sm },
});
