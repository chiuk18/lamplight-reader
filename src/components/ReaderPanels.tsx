import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import type { PageData } from "../lib/backend";
import type { UserNote } from "../lib/annotations";
import type { PdfTint, ReaderFont, ReaderPrefs, ThemeMode } from "../lib/readerPrefs";
import type { DocMap, Lang } from "../../supabase/functions/_shared/types.ts";
import { elevation, font, NOTE_COLORS, radius, space, useColors } from "../theme";
import { Button, Chip, cursorPointer, Icon, IconButton, noOutline, SearchInput, Segmented, T } from "./ui";

export type OutlineTab = "toc" | "search" | "notes";

/**
 * Document Map / Table of Contents + Full-Text Search + Bookmarks & User Notes panel.
 * Embedded on the left side on wide screens (iPad/Mac) or rendered inside a modal drawer on compact screens.
 */
export function OutlinePanel({
  lang,
  docMap,
  pages,
  currentPage,
  bookmarks,
  notes,
  searchQuery,
  initialTab = "toc",
  onSearchChange,
  onJumpPage,
  onToggleBookmark,
  onAddNote,
  onRemoveNote,
  onClose,
}: {
  lang: Lang;
  docMap: DocMap | null;
  pages: PageData[];
  currentPage: number;
  bookmarks: number[];
  notes: UserNote[];
  searchQuery: string;
  initialTab?: OutlineTab;
  onSearchChange: (q: string) => void;
  onJumpPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onAddNote: (note: { page: number; quote: string; note: string; color: UserNote["color"] }) => void;
  onRemoveNote: (noteId: string) => void;
  onClose?: () => void;
}) {
  const c = useColors();
  const [tab, setTab] = useState<OutlineTab>(initialTab);
  const [draftNote, setDraftNote] = useState("");
  const [noteColor, setNoteColor] = useState<UserNote["color"]>("amber");

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: Array<{ page: number; snippet: string }> = [];
    for (const p of pages) {
      const idx = p.text.toLowerCase().indexOf(q);
      if (idx < 0) continue;
      const start = Math.max(0, idx - 42);
      const end = Math.min(p.text.length, idx + q.length + 72);
      const snippet = (start > 0 ? "…" : "") + p.text.slice(start, end).replace(/\s+/g, " ") + (end < p.text.length ? "…" : "");
      hits.push({ page: p.pageNo, snippet });
    }
    return hits;
  }, [pages, searchQuery]);

  function submitQuickNote() {
    const text = draftNote.trim();
    if (!text) return;
    onAddNote({ page: currentPage, quote: "", note: text, color: noteColor });
    setDraftNote("");
  }

  return (
    <View style={[styles.panel, { backgroundColor: c.surface }]}>
      <View style={[styles.panelHead, { borderBottomColor: c.line }]}>
        <Segmented<OutlineTab>
          value={tab}
          onChange={setTab}
          compact
          options={[
            { key: "toc", label: lang === "ko" ? "목차" : "Outline", icon: "list-outline" },
            { key: "search", label: lang === "ko" ? "검색" : "Search", icon: "search-outline" },
            { key: "notes", label: lang === "ko" ? `노트 ${bookmarks.length + notes.length}` : `Notes ${bookmarks.length + notes.length}`, icon: "bookmark-outline" },
          ]}
        />
        {onClose && <IconButton name="close" label="닫기" onPress={onClose} size={18} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: space.md, gap: space.md, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {tab === "toc" && (
          <>
            {!!docMap?.summary && (
              <View style={[styles.summaryBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                <View style={styles.row}>
                  <Icon name="map-outline" size={14} color={c.brandInk} />
                  <T v="caption" color={c.brandInk}>
                    {lang === "ko" ? "문서 전체 지도" : "Document overview"}
                  </T>
                </View>
                <T v="small" color={c.ink2} selectable>
                  {docMap.summary}
                </T>
              </View>
            )}

            {docMap && docMap.outline.length > 0 && (
              <View style={{ gap: 4 }}>
                <T v="caption" color={c.muted} style={{ paddingHorizontal: 4, marginBottom: 2 }}>
                  {lang === "ko" ? "섹션 목차" : "Sections"}
                </T>
                {docMap.outline.map((o, i) => {
                  const active = currentPage === o.page;
                  return (
                    <Pressable
                      key={`${o.page}-${i}`}
                      onPress={() => onJumpPage(o.page)}
                      style={({ pressed }) => [
                        styles.tocRow,
                        cursorPointer,
                        { backgroundColor: active ? c.brandSoft : pressed ? c.surface2 : "transparent" },
                      ]}
                    >
                      <T v="small" color={active ? c.brandInk : c.ink} style={{ flex: 1, fontFamily: active ? font.semibold : font.regular }} numberOfLines={2}>
                        {o.heading}
                      </T>
                      <T v="caption" color={active ? c.brandInk : c.muted}>
                        p.{o.page}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={{ gap: space.sm }}>
              <T v="caption" color={c.muted} style={{ paddingHorizontal: 4 }}>
                {lang === "ko" ? `페이지 바로가기 (${pages.length}쪽)` : `Jump to page (${pages.length})`}
              </T>
              <View style={styles.pageGrid}>
                {pages.map((p) => {
                  const active = p.pageNo === currentPage;
                  const bm = bookmarks.includes(p.pageNo);
                  return (
                    <Pressable
                      key={p.pageNo}
                      onPress={() => onJumpPage(p.pageNo)}
                      style={({ pressed }) => [
                        styles.pageBtn,
                        cursorPointer,
                        {
                          backgroundColor: active ? c.primary : c.surface2,
                          borderColor: bm ? c.brand : "transparent",
                          borderWidth: bm ? 1.5 : 0,
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <T v="caption" color={active ? c.onPrimary : c.ink}>
                        {p.pageNo}
                      </T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {tab === "search" && (
          <View style={{ gap: space.md }}>
            <SearchInput
              value={searchQuery}
              onChangeText={onSearchChange}
              placeholder={lang === "ko" ? "논문 내 단어·표현 검색…" : "Find words in paper…"}
            />
            {searchQuery.trim().length < 2 ? (
              <T v="small" color={c.muted} style={{ textAlign: "center", paddingVertical: space.lg }}>
                {lang === "ko" ? "2글자 이상 입력하면 원문과 읽기 보기에서 바로 찾아줘요." : "Type at least 2 characters to search across all pages."}
              </T>
            ) : searchHits.length === 0 ? (
              <T v="small" color={c.muted} style={{ textAlign: "center", paddingVertical: space.lg }}>
                {lang === "ko" ? "일치하는 문장이 없어요." : "No matches found."}
              </T>
            ) : (
              <View style={{ gap: space.sm }}>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? `${searchHits.length}개 페이지에서 발견` : `Found on ${searchHits.length} pages`}
                </T>
                {searchHits.map((h) => (
                  <Pressable
                    key={h.page}
                    onPress={() => onJumpPage(h.page)}
                    style={({ pressed }) => [styles.hitCard, cursorPointer, { backgroundColor: c.surface2, opacity: pressed ? 0.8 : 1 }]}
                  >
                    <Chip text={`${h.page}쪽`} color={c.brandInk} bg={c.brandSoft} />
                    <T v="small" color={c.ink2} numberOfLines={3}>
                      {h.snippet}
                    </T>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}

        {tab === "notes" && (
          <View style={{ gap: space.lg }}>
            {/* Quick add note for current page */}
            <View style={[styles.noteComposer, { backgroundColor: c.surface2, borderColor: c.line }]}>
              <View style={styles.rowBetween}>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? `${currentPage}쪽 빠른 메모` : `Note for page ${currentPage}`}
                </T>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {(["amber", "blue", "green", "purple"] as const).map((col) => (
                    <Pressable
                      key={col}
                      onPress={() => setNoteColor(col)}
                      style={[
                        styles.colorDot,
                        cursorPointer,
                        { backgroundColor: NOTE_COLORS[col].fill, borderWidth: noteColor === col ? 2 : 0, borderColor: c.ink },
                      ]}
                    />
                  ))}
                </View>
              </View>
              <TextInput
                value={draftNote}
                onChangeText={setDraftNote}
                placeholder={lang === "ko" ? "핵심 생각이나 의문을 적어두세요…" : "Write a thought or takeaway…"}
                placeholderTextColor={c.muted}
                multiline
                style={[styles.noteInput, noOutline, { color: c.ink, fontFamily: font.regular }]}
              />
              <Button title={lang === "ko" ? "메모 저장" : "Save note"} small onPress={submitQuickNote} disabled={!draftNote.trim()} />
            </View>

            {/* Bookmarks */}
            <View style={{ gap: space.sm }}>
              <T v="caption" color={c.muted}>
                {lang === "ko" ? `북마크 (${bookmarks.length})` : `Bookmarks (${bookmarks.length})`}
              </T>
              {bookmarks.length === 0 ? (
                <T v="small" color={c.muted}>
                  {lang === "ko" ? "상단 북마크 아이콘을 눌러 중요한 페이지를 표시해 두세요." : "Tap the bookmark icon in the header to save pages."}
                </T>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {bookmarks.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => onJumpPage(p)}
                      onLongPress={() => onToggleBookmark(p)}
                      style={({ pressed }) => [styles.bmChip, cursorPointer, { backgroundColor: c.brandSoft, opacity: pressed ? 0.75 : 1 }]}
                    >
                      <Icon name="bookmark" size={12} color={c.brandInk} />
                      <T v="caption" color={c.brandInk}>
                        {p}쪽
                      </T>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            {/* Notes List */}
            <View style={{ gap: space.sm }}>
              <T v="caption" color={c.muted}>
                {lang === "ko" ? `내 메모 (${notes.length})` : `My Notes (${notes.length})`}
              </T>
              {notes.length === 0 ? (
                <T v="small" color={c.muted}>
                  {lang === "ko" ? "아직 저장한 메모가 없어요." : "No notes yet."}
                </T>
              ) : (
                notes.map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => onJumpPage(n.page)}
                    style={[styles.noteCard, cursorPointer, { backgroundColor: c.surface2, borderLeftColor: NOTE_COLORS[n.color].fill }]}
                  >
                    <View style={styles.rowBetween}>
                      <T v="caption" color={c.muted}>
                        {n.page}쪽
                      </T>
                      <Pressable
                        hitSlop={8}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          onRemoveNote(n.id);
                        }}
                      >
                        <Icon name="trash-outline" size={14} color={c.muted} />
                      </Pressable>
                    </View>
                    {!!n.quote && (
                      <T v="small" color={c.ink2} numberOfLines={2} style={{ fontFamily: font.serifItalic }}>
                        “{n.quote}”
                      </T>
                    )}
                    <T v="small">{n.note}</T>
                  </Pressable>
                ))
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** Apple Books / Readwise-style typography & theme appearance popover. */
export function AppearanceModal({
  visible,
  onClose,
  prefs,
  onUpdate,
  lang,
}: {
  visible: boolean;
  onClose: () => void;
  prefs: ReaderPrefs;
  onUpdate: (patch: Partial<ReaderPrefs>) => void;
  lang: Lang;
}) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.modalBg, { backgroundColor: c.scrim }]} onPress={onClose}>
        <Pressable style={[styles.popCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]} onPress={() => {}}>
          <View style={styles.rowBetween}>
            <T v="h2">{lang === "ko" ? "읽기 화면 설정" : "Appearance"}</T>
            <IconButton name="close" label="닫기" onPress={onClose} size={18} />
          </View>

          {/* Theme Mode */}
          <View style={{ gap: 6 }}>
            <T v="caption" color={c.muted}>
              {lang === "ko" ? "배경 테마" : "Theme"}
            </T>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(
                [
                  ["light", "라이트", "#F7F6F2", "#16161A"],
                  ["sepia", "세피아", "#F2E9D8", "#2B241B"],
                  ["dark", "다크", "#141418", "#F4F4F6"],
                  ["system", "시스템", c.surface2, c.ink],
                ] as Array<[ThemeMode, string, string, string]>
              ).map(([mode, label, bg, fg]) => {
                const on = prefs.themeMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => onUpdate({ themeMode: mode })}
                    style={[
                      styles.themeChip,
                      cursorPointer,
                      { backgroundColor: bg, borderColor: on ? c.brand : c.lineStrong, borderWidth: on ? 2 : 1 },
                    ]}
                  >
                    <T v="caption" color={fg}>
                      {label}
                    </T>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Reading View Font & Size */}
          <View style={{ gap: 6 }}>
            <T v="caption" color={c.muted}>
              {lang === "ko" ? `글자 크기 (${prefs.fontSize}pt)` : `Font size (${prefs.fontSize}pt)`}
            </T>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button
                title="A-"
                kind="secondary"
                small
                style={{ flex: 1 }}
                disabled={prefs.fontSize <= 14}
                onPress={() => onUpdate({ fontSize: Math.max(14, prefs.fontSize - 1) })}
              />
              <Button
                title="기본"
                kind="ghost"
                small
                onPress={() => onUpdate({ fontSize: 17, lineScale: 1.65 })}
              />
              <Button
                title="A+"
                kind="secondary"
                small
                style={{ flex: 1 }}
                disabled={prefs.fontSize >= 24}
                onPress={() => onUpdate({ fontSize: Math.min(24, prefs.fontSize + 1) })}
              />
            </View>
          </View>

          {/* Font Family & Line Height */}
          <View style={{ flexDirection: "row", gap: space.md }}>
            <View style={{ flex: 1, gap: 6 }}>
              <T v="caption" color={c.muted}>
                {lang === "ko" ? "글꼴" : "Font"}
              </T>
              <Segmented<ReaderFont>
                value={prefs.fontFamily}
                onChange={(fontFamily) => onUpdate({ fontFamily })}
                options={[
                  { key: "serif", label: "명조" },
                  { key: "sans", label: "고딕" },
                ]}
              />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <T v="caption" color={c.muted}>
                {lang === "ko" ? "줄 간격" : "Spacing"}
              </T>
              <Segmented<string>
                value={prefs.lineScale <= 1.5 ? "tight" : prefs.lineScale >= 1.85 ? "loose" : "normal"}
                onChange={(v) => onUpdate({ lineScale: v === "tight" ? 1.48 : v === "loose" ? 1.9 : 1.65 })}
                options={[
                  { key: "tight", label: "좁게" },
                  { key: "normal", label: "보통" },
                  { key: "loose", label: "넓게" },
                ]}
              />
            </View>
          </View>

          {/* Original PDF Eye-Care Tint */}
          <View style={{ gap: 6 }}>
            <T v="caption" color={c.muted}>
              {lang === "ko" ? "원문 PDF 눈부심 완화 틴트" : "PDF eye-comfort tint"}
            </T>
            <Segmented<PdfTint>
              value={prefs.pdfTint}
              onChange={(pdfTint) => onUpdate({ pdfTint })}
              options={[
                { key: "none", label: "원본 흰색" },
                { key: "sepia", label: "따뜻한 종이" },
                { key: "dim", label: "야간 어둡게" },
              ]}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, paddingHorizontal: space.md, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  summaryBox: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  tocRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 9, borderRadius: radius.sm },
  pageGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pageBtn: { width: 40, height: 34, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  hitCard: { borderRadius: radius.md, padding: space.md, gap: 6 },
  noteComposer: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.sm },
  colorDot: { width: 18, height: 18, borderRadius: 9 },
  noteInput: { minHeight: 56, fontSize: 14, lineHeight: 20, textAlignVertical: "top" },
  bmChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  noteCard: { borderRadius: radius.md, borderLeftWidth: 3, padding: space.md, gap: 4 },
  modalBg: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  popCard: { width: "100%", maxWidth: 420, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, gap: space.lg },
  themeChip: { flex: 1, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
