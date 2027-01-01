import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { PageExplanation, Term } from "../../../supabase/functions/_shared/types.ts";
import { MarkdownText } from "../../components/MarkdownText";
import { Button, Chip, cursorPointer, Icon, IconButton, noOutline, Segmented, T, ToastBanner } from "../../components/ui";
import type { DocSummary } from "../../lib/backend";
import { FOLDER_COLORS, getFolderAssignments, getFolders, type Folder } from "../../lib/folders";
import { select, tap } from "../../lib/haptics";
import { useApp } from "../../lib/store";
import { getStoredTranscript, matchTranscriptToPages, type TranscriptCue } from "../../lib/transcript";
import { elevation, font, radius, space, useColors } from "../../theme";

type StudyTab = "cheatsheet" | "qa" | "quiz";

interface CompiledDoc {
  doc: DocSummary;
  explanations: Array<{ pageNo: number; exp: PageExplanation }>;
  examCues: TranscriptCue[];
  keyCues: TranscriptCue[];
}

interface QuizItem {
  id: string;
  docId: string;
  docTitle: string;
  pageNo: number;
  tag: string;
  question: string;
  answer: string;
}

/**
 * Subject-Folder Unified Study Hub:
 * 1) 1-Page Exam Cheat Sheet (auto-compiled from all PDFs + professor transcript exam signals in the folder)
 * 2) Cross-Document Subject AI Q&A
 * 3) Unified Exam Mock Quiz with 1-tap Flashcard saving
 */
export default function FolderStudy() {
  const { id: folderId } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { backend, lang } = useApp();

  const [folder, setFolder] = useState<Folder | null>(null);
  const [compiled, setCompiled] = useState<CompiledDoc[] | null>(null);
  const [tab, setTab] = useState<StudyTab>("cheatsheet");
  const [toast, setToast] = useState<string | null>(null);

  // Cross-doc QA state
  const [qaInput, setQaInput] = useState("");
  const [qaMsgs, setQaMsgs] = useState<Array<{ role: "user" | "assistant"; text: string }>>([]);
  const [qaBusy, setQaBusy] = useState(false);

  // Quiz state
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [known, setKnown] = useState<Record<string, boolean>>({});

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2000);
  }, []);

  useEffect(() => {
    const f = getFolders().find((x) => x.id === folderId) ?? null;
    setFolder(f);
    if (!backend || !f) {
      setCompiled([]);
      return;
    }
    const assign = getFolderAssignments();
    backend
      .listDocuments()
      .then(async (allDocs) => {
        const inFolder = allDocs.filter((d) => assign[d.id] === f.id);
        const results: CompiledDoc[] = [];
        for (const doc of inFolder) {
          try {
            const full = await backend.getDocument(doc.id);
            const explanations: Array<{ pageNo: number; exp: PageExplanation }> = [];
            for (const p of full.pages) {
              const ex = await backend.peekExplanation(doc.id, p.pageNo, lang);
              if (ex) explanations.push({ pageNo: p.pageNo, exp: ex });
            }
            // If this deck was freshly uploaded and has zero cached slides yet, auto-analyze the first 6 key slides!
            if (explanations.length === 0 && full.pages.length > 0) {
              const samplePages = full.pages.slice(0, 6);
              const generated = await Promise.all(
                samplePages.map(async (p) => {
                  try {
                    const exp = await backend.getExplanation(doc.id, p.pageNo, lang);
                    return { pageNo: p.pageNo, exp };
                  } catch {
                    return null;
                  }
                }),
              );
              for (const item of generated) {
                if (item) explanations.push(item);
              }
            }
            const stored = getStoredTranscript(doc.id);
            const matched = stored ? matchTranscriptToPages(stored.rawText, stored.fileName, full.pages, stored.updatedAt) : null;
            const cues = matched ? Object.values(matched.byPage).flat() : [];
            results.push({
              doc,
              explanations,
              examCues: cues.filter((x) => x.level === "exam"),
              keyCues: cues.filter((x) => x.level === "key"),
            });
          } catch {
            // skip failed doc
          }
        }
        setCompiled(results);
      })
      .catch(() => setCompiled([]));
  }, [backend, folderId, lang]);

  // Deduplicated compiled cheat sheet sections
  const sheet = useMemo(() => {
    const examItems: Array<{ docId: string; docTitle: string; pageNo: number; source: "transcript" | "slide"; text: string; reason?: string }> = [];
    const formulas: Array<{ docTitle: string; pageNo: number; text: string }> = [];
    const visuals: Array<{ docTitle: string; pageNo: number; gist: string; visual: string }> = [];
    const termMap = new Map<string, Term & { pageNo: number; docTitle: string }>();

    for (const item of compiled ?? []) {
      for (const cue of item.examCues) {
        examItems.push({
          docId: item.doc.id,
          docTitle: item.doc.title,
          pageNo: cue.pageNo,
          source: "transcript",
          text: cue.quote,
          reason: cue.reason,
        });
      }
      for (const { pageNo, exp } of item.explanations) {
        if (exp.examPoint) {
          examItems.push({
            docId: item.doc.id,
            docTitle: item.doc.title,
            pageNo,
            source: "slide",
            text: exp.examPoint,
          });
        }
        if (exp.formulaSteps) {
          formulas.push({ docTitle: item.doc.title, pageNo, text: exp.formulaSteps });
        }
        if (exp.visualGuide) {
          visuals.push({ docTitle: item.doc.title, pageNo, gist: exp.gist, visual: exp.visualGuide });
        }
        for (const t of exp.terms) {
          const k = t.term.toLowerCase();
          if (!termMap.has(k)) termMap.set(k, { ...t, pageNo, docTitle: item.doc.title });
        }
      }
    }

    return {
      examItems,
      formulas,
      visuals,
      terms: Array.from(termMap.values()),
    };
  }, [compiled]);

  const quizItems = useMemo<QuizItem[]>(() => {
    const out: QuizItem[] = [];
    for (const item of compiled ?? []) {
      for (const cue of item.examCues) {
        out.push({
          id: `q-cue-${cue.id}`,
          docId: item.doc.id,
          docTitle: item.doc.title,
          pageNo: cue.pageNo,
          tag: "강의 대본 시험 출제 유력",
          question: `${item.doc.title} (${cue.pageNo}쪽)에서 교수님이 강조한 시험 함정·핵심 원리는 무엇인가요?`,
          answer: `${cue.reason}\n\n“${cue.quote}”`,
        });
      }
      for (const { pageNo, exp } of item.explanations) {
        if (exp.examPoint || exp.gist) {
          out.push({
            id: `q-p-${item.doc.id}-${pageNo}`,
            docId: item.doc.id,
            docTitle: item.doc.title,
            pageNo,
            tag: exp.examPoint ? "시험 핵심 포인트" : "페이지 핵심 개념",
            question: `${pageNo}쪽의 핵심 결론${exp.formulaSteps ? " 및 공식/계산 원리" : ""}를 스스로 설명해 보세요.`,
            answer: [exp.gist, exp.examPoint, exp.formulaSteps].filter(Boolean).join("\n\n"),
          });
        }
      }
    }
    return out;
  }, [compiled]);

  function buildPlainCheatSheet(): string {
    const lines: string[] = [`# ${folder?.name ?? "과목"} — 시험장 1장 핵심 요약 (Lamplight)`, ""];
    if (sheet.examItems.length) {
      lines.push("## 1. 시험 출제 유력 & 단골 함정");
      sheet.examItems.forEach((e, i) => lines.push(`${i + 1}. [${e.docTitle} · ${e.pageNo}쪽] ${e.reason ? `(${e.reason}) ` : ""}${e.text}`));
      lines.push("");
    }
    if (sheet.formulas.length) {
      lines.push("## 2. 핵심 공식 & 계산 단계");
      sheet.formulas.forEach((f) => lines.push(`- [${f.docTitle} · ${f.pageNo}쪽]\n${f.text}`));
      lines.push("");
    }
    if (sheet.terms.length) {
      lines.push("## 3. 필수 용어 초압축 사전");
      sheet.terms.forEach((t) => lines.push(`- **${t.term}**: ${t.meaning}`));
    }
    return lines.join("\n");
  }

  async function copyCheatSheet() {
    const text = buildPlainCheatSheet();
    try {
      if (Platform.OS === "web" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        flash("1장 요약 전체를 클립보드에 복사했어요");
      } else {
        flash("웹/맥에서 원클릭 복사 및 인쇄를 지원해요");
      }
    } catch {
      flash("복사에 실패했어요");
    }
  }

  function printCheatSheet() {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.print();
    } else {
      flash("인쇄·PDF 저장은 웹/맥/아이패드 Safari에서 바로 동작해요");
    }
  }

  async function sendSubjectQuestion(q: string) {
    const ask = q.trim();
    if (!ask || qaBusy || !compiled?.length) return;
    setQaInput("");
    setQaMsgs((m) => [...m, { role: "user", text: ask }]);
    setQaBusy(true);
    try {
      // If server backend is available, query the first doc with rich cross-doc context; in demo/offline mode synthesize directly across all compiled docs
      let reply = "";
      if (backend?.kind === "server") {
        const primary = compiled[0].doc.id;
        reply = await backend.chat(primary, 1, lang, `[과목 통합 질문: ${folder?.name} (${compiled.length}개 문서)]\n${ask}`);
      } else {
        await new Promise((r) => setTimeout(r, 260));
        if (/시험|출제|함정|exam/i.test(ask)) {
          reply =
            `**${folder?.name} 과목 전체 시험 출제 유력 TOP 정리**\n\n` +
            sheet.examItems
              .slice(0, 6)
              .map((e, i) => `${i + 1}. **${e.pageNo}쪽 (${e.source === "transcript" ? "강의 대본 포착" : "슬라이드 핵심"})**: ${e.text}`)
              .join("\n\n");
        } else if (/공식|계산|수식|formula/i.test(ask)) {
          reply =
            sheet.formulas.length > 0
              ? `**${folder?.name} 핵심 공식·계산 총정리**\n\n` + sheet.formulas.map((f) => `- **${f.pageNo}쪽**: ${f.text}`).join("\n\n")
              : "이 과목 폴더 문서에는 별도 수식 풀이가 아직 없어요.";
        } else if (/그래프|도표|그림|visual/i.test(ask)) {
          reply =
            sheet.visuals.length > 0
              ? `**${folder?.name} 필수 그래프·도표 비교**\n\n` + sheet.visuals.map((v) => `- **${v.pageNo}쪽**: ${v.visual}`).join("\n\n")
              : "이 과목 폴더의 핵심 개념들을 페이지별로 확인해 보세요.";
        } else {
          reply =
            `**${folder?.name} 과목 통합 핵심 요약 (${compiled.length}개 문서)**\n\n` +
            compiled
              .map((cDoc) => `**${cDoc.doc.title}**\n` + cDoc.explanations.map((e) => `- ${e.pageNo}쪽: ${e.exp.gist}`).join("\n"))
              .join("\n\n");
        }
      }
      setQaMsgs((m) => [...m, { role: "assistant", text: reply }]);
    } catch {
      setQaMsgs((m) => [...m, { role: "assistant", text: "답변을 생성하지 못했어요. 잠시 뒤 다시 시도해 주세요." }]);
    } finally {
      setQaBusy(false);
    }
  }

  async function saveQuizCard(q: QuizItem) {
    if (!backend) return;
    await backend.addCard(q.docId, { front: q.question, back: q.answer.slice(0, 500), page: q.pageNo, quote: q.tag });
    flash("오답 플래시카드에 저장했어요");
  }

  const pal = folder ? FOLDER_COLORS[folder.color] : FOLDER_COLORS.blue;
  const examBg = c.isDark ? "#2A151B" : "#FFF1F2";
  const examBorder = c.isDark ? "#881337" : "#FECDD3";
  const examInk = c.isDark ? "#FDA4AF" : "#BE123C";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top", "left", "right"]}>
      {/* Header */}
      <View style={[styles.head, { borderBottomColor: c.line, backgroundColor: c.surface }]}>
        <IconButton name="chevron-back" label="서재로 돌아가기" onPress={() => router.back()} />
        <View style={[styles.dot, { backgroundColor: pal.body }]} />
        <View style={{ flex: 1 }}>
          <T v="h2" numberOfLines={1}>
            {folder?.name ?? "과목"} 통합 학습
          </T>
          <T v="caption" color={c.muted}>
            {compiled ? `문서 ${compiled.length}개 · 시험 유력 ${sheet.examItems.length}개 · 공식 ${sheet.formulas.length}개` : "과목 전체 자료를 취합하는 중…"}
          </T>
        </View>
        {tab === "cheatsheet" && (
          <View style={{ flexDirection: "row", gap: 4 }}>
            <IconButton name="copy-outline" label="치트시트 복사" onPress={copyCheatSheet} />
            <IconButton name="print-outline" label="인쇄 / PDF 저장" onPress={printCheatSheet} />
          </View>
        )}
      </View>

      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, maxWidth: 920, width: "100%", alignSelf: "center" }}>
        <Segmented<StudyTab>
          fullWidth
          value={tab}
          onChange={(t) => {
            select();
            setTab(t);
          }}
          options={[
            { key: "cheatsheet", label: "시험장 1장 요약", icon: "document-text-outline" },
            { key: "qa", label: "과목 통합 질문", icon: "chatbubbles-outline" },
            { key: "quiz", label: `모의 퀴즈 (${quizItems.length})`, icon: "school-outline" },
          ]}
        />
      </View>

      {compiled === null ? (
        <View style={styles.center}>
          <ActivityIndicator color={c.brand} />
          <T v="small" color={c.muted}>
            과목 내 모든 슬라이드·논문·강의 대본을 취합하는 중…
          </T>
        </View>
      ) : compiled.length === 0 ? (
        <View style={styles.center}>
          <Icon name="folder-open-outline" size={32} color={c.muted} />
          <T v="h2">이 과목 폴더에 아직 파일이 없어요</T>
          <Button title="서재로 돌아가기" kind="secondary" small onPress={() => router.back()} />
        </View>
      ) : tab === "cheatsheet" ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 60 }]}>
          {/* Printable 1-Page Exam Cheat Sheet Banner */}
          <View style={[styles.sheetBanner, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 1)]}>
            <View style={{ flex: 1, gap: 4 }}>
              <T v="caption" color={c.brandInk} style={{ fontFamily: font.bold, letterSpacing: 0.4 }}>
                ONE-PAGE EXAM CHEAT SHEET
              </T>
              <T v="title">{folder?.name} 시험장 초압축 요약본</T>
              <T v="small" color={c.muted}>
                포함 파일: {compiled.map((x) => x.doc.title).join(" · ")}
              </T>
            </View>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Button title="전체 복사" icon="copy-outline" kind="secondary" small onPress={copyCheatSheet} />
              <Button title="인쇄 · PDF 저장" icon="print-outline" kind="brand" small onPress={printCheatSheet} />
            </View>
          </View>

          {/* 1. Exam-Likely TOP Points */}
          {sheet.examItems.length > 0 && (
            <View style={{ gap: space.sm }}>
              <View style={styles.secHead}>
                <Icon name="flame" size={16} color={examInk} />
                <T v="h2" color={examInk}>
                  1. 시험 출제 유력 & 단골 함정 ({sheet.examItems.length})
                </T>
              </View>
              {sheet.examItems.map((e, idx) => (
                <Pressable
                  key={idx}
                  onPress={() => router.push({ pathname: "/reader/[id]", params: { id: e.docId, page: String(e.pageNo), mode: "bilingual" } })}
                  style={[styles.card, cursorPointer, { backgroundColor: examBg, borderColor: examBorder }]}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <Chip
                      text={e.source === "transcript" ? "강의 대본 포착" : "슬라이드 시험 핵심"}
                      color={examInk}
                      bg={c.isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.8)"}
                    />
                    <Chip text={`${e.pageNo}쪽`} color={c.ink} bg={c.surface} />
                    <T v="caption" color={c.muted} numberOfLines={1} style={{ flex: 1 }}>
                      {e.docTitle}
                    </T>
                  </View>
                  {!!e.reason && (
                    <T v="caption" color={examInk} style={{ fontFamily: font.semibold }}>
                      {e.reason}
                    </T>
                  )}
                  <T v="small" color={c.ink} style={{ lineHeight: 22 }}>
                    {e.text}
                  </T>
                </Pressable>
              ))}
            </View>
          )}

          {/* 2. Formulas & Calculations */}
          {sheet.formulas.length > 0 && (
            <View style={{ gap: space.sm }}>
              <View style={styles.secHead}>
                <Icon name="calculator-outline" size={16} color={c.isDark ? "#38BDF8" : "#0369A1"} />
                <T v="h2">2. 핵심 공식 & 계산 단계</T>
              </View>
              {sheet.formulas.map((f, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.card,
                    {
                      backgroundColor: c.isDark ? "#0E2030" : "#F0F9FF",
                      borderColor: c.isDark ? "#0C4A6E" : "#BAE6FD",
                    },
                  ]}
                >
                  <T v="caption" color={c.isDark ? "#38BDF8" : "#0369A1"} style={{ fontFamily: font.bold }}>
                    {f.docTitle} · {f.pageNo}쪽
                  </T>
                  <MarkdownText text={f.text} />
                </View>
              ))}
            </View>
          )}

          {/* 3. Visual Patterns */}
          {sheet.visuals.length > 0 && (
            <View style={{ gap: space.sm }}>
              <View style={styles.secHead}>
                <Icon name="analytics-outline" size={16} color={c.isDark ? "#34D399" : "#047857"} />
                <T v="h2">3. 필수 그래프·도표 읽기 핵심</T>
              </View>
              {sheet.visuals.map((v, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.card,
                    {
                      backgroundColor: c.isDark ? "#0D2420" : "#ECFDF5",
                      borderColor: c.isDark ? "#134E4A" : "#A7F3D0",
                    },
                  ]}
                >
                  <T v="caption" color={c.isDark ? "#34D399" : "#047857"} style={{ fontFamily: font.bold }}>
                    {v.docTitle} · {v.pageNo}쪽
                  </T>
                  <T v="small" color={c.ink} style={{ fontFamily: font.semibold }}>
                    {v.gist}
                  </T>
                  <MarkdownText text={v.visual} />
                </View>
              ))}
            </View>
          )}

          {/* 4. Deduplicated Subject Glossary */}
          {sheet.terms.length > 0 && (
            <View style={{ gap: space.sm }}>
              <View style={styles.secHead}>
                <Icon name="book-outline" size={16} color={c.brandInk} />
                <T v="h2">4. 과목 핵심 용어 초압축 사전 ({sheet.terms.length})</T>
              </View>
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
                {sheet.terms.map((t, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.termRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingTop: 10 },
                    ]}
                  >
                    <T v="h2" style={{ fontSize: 14.5 }}>
                      {t.term}
                    </T>
                    <T v="small" color={c.ink2} style={{ lineHeight: 21 }}>
                      {t.meaning}
                    </T>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      ) : tab === "qa" ? (
        <View style={{ flex: 1, maxWidth: 920, width: "100%", alignSelf: "center" }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            {qaMsgs.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                <Icon name="sparkles" size={24} color={c.brandInk} />
                <T v="h2">{folder?.name} 과목 전체를 묶어서 질문해 보세요</T>
                <T v="small" color={c.muted} style={{ textAlign: "center" }}>
                  폴더 안의 모든 강의 슬라이드·논문·강의 대본을 한꺼번에 훑고 답변해 드려요.
                </T>
                <View style={styles.promptWrap}>
                  {["이 과목 시험 출제 유력 포인트 총정리", "핵심 공식과 계산 함정만 묶어 줘", "그래프·도표 패턴 비교 정리해 줘", "과목 전체 핵심 요약해 줘"].map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => sendSubjectQuestion(p)}
                      style={[styles.promptChip, cursorPointer, { backgroundColor: c.surface2, borderColor: c.lineStrong }]}
                    >
                      <T v="caption" color={c.ink}>
                        {p}
                      </T>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              qaMsgs.map((m, i) => (
                <View
                  key={i}
                  style={[
                    styles.bubble,
                    m.role === "user"
                      ? { alignSelf: "flex-end", backgroundColor: c.ink, maxWidth: "85%" }
                      : { alignSelf: "stretch", backgroundColor: c.surface, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth },
                  ]}
                >
                  {m.role === "user" ? (
                    <T v="small" color={c.bg}>
                      {m.text}
                    </T>
                  ) : (
                    <MarkdownText text={m.text} />
                  )}
                </View>
              ))
            )}
            {qaBusy && <ActivityIndicator color={c.brand} />}
          </ScrollView>

          <View style={[styles.qaBar, { borderTopColor: c.line, backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, 10) }]}>
            <TextInput
              value={qaInput}
              onChangeText={setQaInput}
              placeholder={`${folder?.name ?? "과목"} 전체 내용에 대해 질문하기…`}
              placeholderTextColor={c.muted}
              onSubmitEditing={() => sendSubjectQuestion(qaInput)}
              style={[styles.qaInput, noOutline, { backgroundColor: c.surface2, color: c.ink }]}
            />
            <Button title="질문" kind="brand" small onPress={() => sendSubjectQuestion(qaInput)} disabled={!qaInput.trim() || qaBusy} />
          </View>
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 60 }]}>
          <T v="small" color={c.muted}>
            과목 내 모든 슬라이드와 교수님 시험 출제 유력 발언에서 자동 생성된 모의 퀴즈예요. 정답을 확인하고 헷갈리는 문제는 바로 플래시카드로 보내세요.
          </T>
          {quizItems.map((q, idx) => {
            const open = !!revealed[q.id];
            const mastered = !!known[q.id];
            return (
              <View
                key={q.id}
                style={[
                  styles.card,
                  { backgroundColor: c.surface, borderColor: mastered ? c.good : c.line, borderWidth: mastered ? 1.5 : 1 },
                  elevation(c, 1),
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <Chip text={`Q${idx + 1}`} color={c.brandInk} bg={c.brandSoft} />
                    <Chip text={q.tag} color={q.tag.includes("시험") ? examInk : c.ink2} bg={q.tag.includes("시험") ? examBg : c.surface2} />
                  </View>
                  <T v="caption" color={c.muted}>
                    {q.pageNo}쪽
                  </T>
                </View>

                <T v="h2" style={{ fontSize: 15.5, lineHeight: 23 }}>
                  {q.question}
                </T>

                {!open ? (
                  <Button
                    title="모범 답안 확인하기"
                    kind="secondary"
                    small
                    onPress={() => {
                      tap();
                      setRevealed((r) => ({ ...r, [q.id]: true }));
                    }}
                    style={{ alignSelf: "flex-start" }}
                  />
                ) : (
                  <View style={{ gap: space.sm }}>
                    <View style={[styles.answerBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                      <MarkdownText text={q.answer} />
                    </View>
                    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                      <Button
                        title={mastered ? "암기 완료 ✓" : "알고 있음"}
                        kind={mastered ? "brand" : "secondary"}
                        small
                        onPress={() => {
                          select();
                          setKnown((k) => ({ ...k, [q.id]: !k[q.id] }));
                        }}
                      />
                      <Button title="오답 카드 저장" icon="albums-outline" kind="ghost" small onPress={() => saveQuizCard(q)} />
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}

      <ToastBanner message={toast} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: space.sm, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { width: 12, height: 12, borderRadius: 4 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  body: { padding: space.lg, gap: space.md, maxWidth: 920, width: "100%", alignSelf: "center" },
  sheetBanner: { borderRadius: radius.xl, borderWidth: 1, padding: space.lg, gap: space.md },
  secHead: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: space.sm },
  termRow: { gap: 3, paddingBottom: 8 },
  emptyCard: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.xl, alignItems: "center", gap: space.md },
  promptWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 4 },
  promptChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  bubble: { borderRadius: radius.lg, padding: space.md },
  qaBar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  qaInput: { flex: 1, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 10, fontFamily: font.regular, fontSize: 14.5 },
  answerBox: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md },
});
