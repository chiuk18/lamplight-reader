import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import type { PageData } from "../lib/backend";
import type { UserNote } from "../lib/annotations";
import type { PdfTint, ReaderFont, ReaderPrefs, ThemeMode } from "../lib/readerPrefs";
import type { DocMap, Lang } from "../../supabase/functions/_shared/types.ts";
import { elevation, font, NOTE_COLORS, radius, space, useColors } from "../theme";
import { Button, Chip, cursorPointer, Icon, IconButton, noOutline, SearchInput, Segmented, T } from "./ui";

export type OutlineTab = "toc" | "search" | "notes";
type TocFilter = "all" | "bookmarked" | "exam";

/**
 * Apple Keynote / GoodNotes-style visual Slide Navigator + Search + Bookmarks/Notes panel.
 */
export function OutlinePanel({
  lang,
  docMap,
  pages,
  currentPage,
  bookmarks,
  examPages = [],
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
  examPages?: number[];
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
  const [tocFilter, setTocFilter] = useState<TocFilter>("all");
  const [draftNote, setDraftNote] = useState("");
  const [noteColor, setNoteColor] = useState<UserNote["color"]>("amber");

  const headingByPage = useMemo(() => {
    const map = new Map<number, string>();
    for (const o of docMap?.outline ?? []) {
      if (!map.has(o.page) && o.heading.trim()) map.set(o.page, o.heading.trim());
    }
    return map;
  }, [docMap]);

  const titleForPage = (p: PageData): string => {
    const fromMap = headingByPage.get(p.pageNo);
    if (fromMap && !/^Page\s+\d+$/i.test(fromMap)) return fromMap;
    const firstLine = p.text
      .split(/\n+/)
      .map((s) => s.trim())
      .find((s) => s.length >= 4);
    if (firstLine) return firstLine.slice(0, 72);
    return lang === "ko" ? `슬라이드 ${p.pageNo}` : `Slide ${p.pageNo}`;
  };

  const visiblePages = useMemo(() => {
    if (tocFilter === "bookmarked") return pages.filter((p) => bookmarks.includes(p.pageNo));
    if (tocFilter === "exam") return pages.filter((p) => examPages.includes(p.pageNo));
    return pages;
  }, [pages, tocFilter, bookmarks, examPages]);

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

  const showFilterRow = bookmarks.length > 0 || examPages.length > 0;

  return (
    <View style={[styles.panel, { backgroundColor: c.surface }]}>
      <View style={[styles.panelHead, { borderBottomColor: c.line }]}>
        <View style={{ flex: 1 }}>
          <Segmented<OutlineTab>
            fullWidth
            value={tab}
            onChange={setTab}
            compact
            options={[
              { key: "toc", label: lang === "ko" ? "목차" : "Slides" },
              { key: "search", label: lang === "ko" ? "검색" : "Find" },
              { key: "notes", label: lang === "ko" ? "메모" : "Notes" },
            ]}
          />
        </View>
        {onClose && <IconButton name="close" label="닫기" onPress={onClose} size={18} />}
      </View>

      <ScrollView contentContainerStyle={{ padding: space.sm, gap: 6, paddingBottom: space.xxl }} keyboardShouldPersistTaps="handled">
        {tab === "toc" && (
          <>
            {showFilterRow && (
              <View style={styles.filterRow}>
                <Pressable
                  onPress={() => setTocFilter("all")}
                  style={[styles.filterPill, cursorPointer, { backgroundColor: tocFilter === "all" ? c.brandSoft : c.surface2 }]}
                >
                  <T v="caption" color={tocFilter === "all" ? c.brandInk : c.muted} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                    전체 {pages.length}
                  </T>
                </Pressable>
                {bookmarks.length > 0 && (
                  <Pressable
                    onPress={() => setTocFilter("bookmarked")}
                    style={[styles.filterPill, cursorPointer, { backgroundColor: tocFilter === "bookmarked" ? c.brandSoft : c.surface2 }]}
                  >
                    <Icon name="bookmark" size={11} color={tocFilter === "bookmarked" ? c.brandInk : c.muted} />
                    <T v="caption" color={tocFilter === "bookmarked" ? c.brandInk : c.muted} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                      {bookmarks.length}
                    </T>
                  </Pressable>
                )}
                {examPages.length > 0 && (
                  <Pressable
                    onPress={() => setTocFilter("exam")}
                    style={[styles.filterPill, cursorPointer, { backgroundColor: tocFilter === "exam" ? c.dangerSoft : c.surface2 }]}
                  >
                    <Icon name="flame" size={11} color={tocFilter === "exam" ? c.danger : c.muted} />
                    <T v="caption" color={tocFilter === "exam" ? c.danger : c.muted} style={{ fontFamily: font.semibold, fontSize: 11.5 }}>
                      시험 {examPages.length}
                    </T>
                  </Pressable>
                )}
              </View>
            )}

            {visiblePages.map((p) => {
              const active = p.pageNo === currentPage;
              const bm = bookmarks.includes(p.pageNo);
              const isExam = examPages.includes(p.pageNo);
              const isLandscape = p.width >= p.height;
              const imgUri = p.image && typeof p.image === "object" && "uri" in p.image ? p.image.uri : p.image ? "asset" : "";

              return (
                <Pressable
                  key={p.pageNo}
                  onPress={() => onJumpPage(p.pageNo)}
                  style={({ pressed }) => [
                    styles.slideRow,
                    cursorPointer,
                    {
                      backgroundColor: active ? c.brandSoft : pressed ? c.surface2 : "transparent",
                      borderColor: active ? c.brandBorder : "transparent",
                    },
                  ]}
                >
                  {/* Visual Keynote-style Slide Thumbnail */}
                  <View
                    style={[
                      styles.slideThumb,
                      {
                        width: isLandscape ? 76 : 48,
                        height: 54,
                        borderColor: active ? c.brand : c.lineStrong,
                        borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                        backgroundColor: c.surface2,
                      },
                    ]}
                  >
                    {imgUri ? (
                      <Image source={p.image} style={StyleSheet.absoluteFill} contentFit="cover" />
                    ) : (
                      <View style={styles.thumbPlaceholder}>
                        <T v="caption" color={c.muted} style={{ fontSize: 10 }}>
                          {p.pageNo}
                        </T>
                      </View>
                    )}
                    <View style={[styles.thumbBadge, { backgroundColor: active ? c.brand : "rgba(15,17,24,0.72)" }]}>
                      <T v="caption" color="#FFFFFF" style={{ fontSize: 10, fontFamily: font.bold }}>
                        {p.pageNo}
                      </T>
                    </View>
                    {isExam && <View style={styles.thumbExamDot} />}
                  </View>

                  {/* Clean Slide Title + Subtle Bookmark Button */}
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <T
                      v="small"
                      color={active ? c.brandInk : c.ink}
                      numberOfLines={2}
                      style={{
                        fontSize: 13,
                        lineHeight: 17.5,
                        fontFamily: active ? font.semibold : font.medium,
                      }}
                    >
                      {titleForPage(p)}
                    </T>
                    {isExam && (
                      <T v="caption" color={c.danger} style={{ fontSize: 10.5, fontFamily: font.semibold }}>
                        시험 유력
                      </T>
                    )}
                  </View>

                  <Pressable
                    hitSlop={8}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      onToggleBookmark(p.pageNo);
                    }}
                    style={[styles.bmBtn, cursorPointer]}
                  >
                    <Icon name={bm ? "bookmark" : "bookmark-outline"} size={14} color={bm ? c.brand : c.muted} />
                  </Pressable>
                </Pressable>
              );
            })}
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
  filterRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4, paddingBottom: 4 },
  filterPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  slideRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  slideThumb: { borderRadius: 6, overflow: "hidden", position: "relative", flexShrink: 0 },
  thumbPlaceholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  thumbBadge: { position: "absolute", left: 4, bottom: 4, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  thumbExamDot: { position: "absolute", top: 4, right: 4, width: 7, height: 7, borderRadius: 3.5, backgroundColor: "#FF3B30", borderWidth: 1.5, borderColor: "#FFFFFF" },
  bmBtn: { padding: 4, opacity: 0.72 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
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
