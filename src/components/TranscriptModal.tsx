import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Lang } from "../../supabase/functions/_shared/types.ts";
import { DEMO_SLIDES_ID } from "../lib/demo/slides";
import { formatClock, type RecordedLine } from "../lib/lectureRecorder";
import type { CueLevel, MatchedTranscript, TranscriptCue } from "../lib/transcript";
import { font, radius, space, useColors } from "../theme";
import { Button, Chip, cursorPointer, Icon, IconButton, noOutline, Segmented, T } from "./ui";

type ModalTab = "analysis" | "record" | "import";
type CueFilter = "all" | "exam" | "key";

/**
 * Professor Lecture Transcript Manager, Live Classroom Recorder & Exam-Signal Dashboard.
 */
export function TranscriptModal({
  visible,
  docId,
  lang,
  currentPage = 1,
  matched,
  rawText,
  recording = false,
  recSeconds = 0,
  recLines = [],
  recInterim = "",
  recAudioUrl,
  recSpeechLang = "en-US",
  onChangeSpeechLang,
  onStartRecord,
  onStopRecord,
  onMarkExamNow,
  onSave,
  onClear,
  onRestoreDemo,
  onJumpSlide,
  onSaveCard,
  onClose,
}: {
  visible: boolean;
  docId: string;
  lang: Lang;
  currentPage?: number;
  matched: MatchedTranscript | null;
  rawText: string;
  recording?: boolean;
  recSeconds?: number;
  recLines?: RecordedLine[];
  recInterim?: string;
  recAudioUrl?: string;
  recSpeechLang?: "en-US" | "ko-KR";
  onChangeSpeechLang?: (l: "en-US" | "ko-KR") => void;
  onStartRecord?: () => void;
  onStopRecord?: () => void;
  onMarkExamNow?: (note?: string) => void;
  onSave: (fileName: string, text: string) => void;
  onClear: () => void;
  onRestoreDemo?: () => void;
  onJumpSlide: (pageNo: number) => void;
  onSaveCard: (cue: TranscriptCue) => void;
  onClose: () => void;
}) {
  const c = useColors();
  const [tab, setTab] = useState<ModalTab>(recording ? "record" : matched && matched.totalSegments > 0 ? "analysis" : "record");
  const [filter, setFilter] = useState<CueFilter>("all");
  const [draft, setDraft] = useState(rawText);
  const [fileName, setFileName] = useState(matched?.fileName || "lecture-transcript.txt");
  const [err, setErr] = useState("");
  const [starNote, setStarNote] = useState("");

  async function pickTextFile() {
    setErr("");
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ["text/plain", "text/vtt", "application/x-subrip", "*/*"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const a = res.assets[0];
      let content = "";
      if (Platform.OS === "web" && a.file) {
        content = await (a.file as Blob).text();
      } else {
        content = await new File(a.uri).text();
      }
      if (!content.trim()) {
        setErr("파일에서 텍스트를 읽지 못했어요.");
        return;
      }
      setFileName(a.name || "transcript.txt");
      setDraft(content);
      onSave(a.name || "transcript.txt", content);
      setTab("analysis");
    } catch {
      setErr("대본 파일을 불러오지 못했어요. .txt 파일이거나 아래 입력창에 직접 붙여넣어 주세요.");
    }
  }

  function applyDraft() {
    if (!draft.trim()) {
      setErr("강의 대본 내용을 입력하거나 .txt 파일을 선택해 주세요.");
      return;
    }
    setErr("");
    onSave(fileName || "lecture-transcript.txt", draft);
    setTab("analysis");
  }

  const allCues = matched
    ? Object.values(matched.byPage)
        .flat()
        .sort((a, b) => {
          const rank = (l: CueLevel) => (l === "exam" ? 0 : l === "key" ? 1 : 2);
          return rank(a.level) - rank(b.level) || a.pageNo - b.pageNo;
        })
    : [];

  const filteredCues =
    filter === "exam"
      ? allCues.filter((x) => x.level === "exam")
      : filter === "key"
        ? allCues.filter((x) => x.level === "key")
        : allCues;

  const examBg = c.isDark ? "#2A151B" : "#FFF1F2";
  const examBorder = c.isDark ? "#881337" : "#FECDD3";
  const examInk = c.isDark ? "#FDA4AF" : "#BE123C";

  const keyBg = c.isDark ? "#241D0E" : "#FFFBEB";
  const keyBorder = c.isDark ? "#78350F" : "#FDE68A";
  const keyInk = c.isDark ? "#FCD34D" : "#B45309";

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        {/* Header */}
        <View style={[styles.head, { borderBottomColor: c.line, backgroundColor: c.surface }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name={recording ? "radio-button-on" : "mic-outline"} size={18} color={recording ? c.danger : c.brandInk} />
              <T v="h2">{lang === "ko" ? "강의 녹음 · 대본 · 시험 분석" : "Lecture Recorder & Exam Signals"}</T>
            </View>
            <T v="caption" color={c.muted} numberOfLines={1}>
              {recording
                ? `녹음 중 · ${formatClock(recSeconds)} · 현재 SLIDE ${currentPage} 자동 동기화`
                : matched && matched.totalSegments > 0
                  ? `${matched.fileName} · 시험 유력 ${matched.examCount}개 · 핵심 강조 ${matched.keyCount}개`
                  : "수업 실시간 녹음 또는 대본(.txt)으로 시험 포인트를 자동 추출해요"}
            </T>
          </View>
          <IconButton name="close" label="닫기" onPress={onClose} />
        </View>

        <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
          <Segmented<ModalTab>
            fullWidth
            value={tab}
            onChange={setTab}
            options={[
              {
                key: "analysis",
                label: `시험 분석 (${matched ? matched.examCount + matched.keyCount : 0})`,
              },
              {
                key: "record",
                label: recording ? `녹음 중 ${formatClock(recSeconds)}` : "실시간 녹음",
              },
              { key: "import", label: "대본 첨부" },
            ]}
          />
        </View>

        {tab === "record" ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            <View style={[styles.recCard, { backgroundColor: c.surface, borderColor: recording ? c.danger : c.line }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <View style={{ gap: 2 }}>
                  <T v="caption" color={recording ? c.danger : c.muted} style={{ fontFamily: font.semibold }}>
                    {recording ? `● 녹음 중 · SLIDE ${currentPage} 동기화` : "강의실 실시간 녹음 & 자동 받아쓰기"}
                  </T>
                  <T v="display" style={{ fontSize: 28, fontFamily: font.bold }}>
                    {formatClock(recSeconds)}
                  </T>
                </View>
                {onChangeSpeechLang && !recording && (
                  <Segmented<"en-US" | "ko-KR">
                    compact
                    value={recSpeechLang}
                    onChange={onChangeSpeechLang}
                    options={[
                      { key: "en-US", label: "영어 강의" },
                      { key: "ko-KR", label: "한국어" },
                    ]}
                  />
                )}
              </View>

              <T v="small" color={c.ink2} style={{ lineHeight: 20 }}>
                녹음을 켠 채 이 창을 닫고 슬라이드를 넘기며 필기하면, 교수님 발언과 타임스탬프가 현재 보고 있는 슬라이드 번호에 자동으로 묶입니다.
              </T>

              <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                {!recording ? (
                  <Button
                    title="수업 녹음 시작"
                    icon="mic"
                    kind="brand"
                    onPress={() => onStartRecord?.()}
                  />
                ) : (
                  <>
                    <Button
                      title="녹음 종료 · 시험 분석하기"
                      icon="stop-circle-outline"
                      kind="danger"
                      onPress={() => {
                        onStopRecord?.();
                        setTab("analysis");
                      }}
                    />
                    <Button title="창 닫고 슬라이드 보며 계속 녹음" kind="secondary" small onPress={onClose} />
                  </>
                )}
              </View>

              {recording && onMarkExamNow && (
                <View style={[styles.starBox, { backgroundColor: c.surface2, borderColor: c.line }]}>
                  <T v="caption" color={c.danger} style={{ fontFamily: font.semibold }}>
                    교수님이 지금 시험에 나온다고 했나요?
                  </T>
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <TextInput
                      value={starNote}
                      onChangeText={setStarNote}
                      placeholder={`SLIDE ${currentPage} 한 줄 메모 (선택)`}
                      placeholderTextColor={c.muted}
                      style={[styles.starInput, noOutline, { backgroundColor: c.surface, borderColor: c.line, color: c.ink }]}
                    />
                    <Button
                      title="시험 강조 ⭐"
                      kind="brand"
                      small
                      onPress={() => {
                        onMarkExamNow(starNote);
                        setStarNote("");
                      }}
                    />
                  </View>
                </View>
              )}
            </View>

            {Platform.OS === "web" && !!recAudioUrl && !recording && (
              <View style={[styles.recCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
                  방금 녹음한 강의 오디오 다시 듣기
                </T>
                {/* Native HTML5 audio player on Web */}
                <audio controls src={recAudioUrl} style={{ width: "100%", height: 36 }} />
              </View>
            )}

            {(recLines.length > 0 || !!recInterim) && (
              <View style={{ gap: 8 }}>
                <T v="caption" color={c.muted}>
                  실시간 기록 ({recLines.length}개 구간)
                </T>
                {!!recInterim && (
                  <View style={[styles.cueCard, { backgroundColor: c.surface2, borderColor: c.line }]}>
                    <T v="caption" color={c.brandInk}>
                      인식 중 (SLIDE {currentPage})…
                    </T>
                    <T v="small" color={c.ink2}>
                      {recInterim}
                    </T>
                  </View>
                )}
                {[...recLines].reverse().map((line) => (
                  <View
                    key={line.id}
                    style={[
                      styles.cueCard,
                      {
                        backgroundColor: line.isStarred ? examBg : c.surface,
                        borderColor: line.isStarred ? examBorder : c.line,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Chip text={`SLIDE ${line.pageNo}`} color={c.ink} bg={c.surface2} />
                      <T v="caption" color={c.muted}>
                        {line.timestamp}
                      </T>
                      {line.isStarred && <Chip text="시험 강조 ⭐" color={examInk} bg="rgba(255,59,48,0.12)" />}
                    </View>
                    <T v="small" color={c.ink} style={{ lineHeight: 21 }}>
                      {line.text}
                    </T>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        ) : tab === "analysis" ? (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            {!matched || matched.totalSegments === 0 ? (
              <View style={[styles.emptyBox, { borderColor: c.lineStrong, backgroundColor: c.surface }]}>
                <Icon name="mic-off-outline" size={30} color={c.muted} />
                <T v="h2">아직 연결된 강의 대본이 없어요</T>
                <T v="small" color={c.muted} style={{ textAlign: "center" }}>
                  ‘실시간 녹음’으로 수업을 바로 기록하거나 `.txt`/`.vtt` 대본을 올리면 슬라이드별 시험 포인트를 자동으로 골라줘요.
                </T>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button title="실시간 녹음 시작" icon="mic-outline" kind="brand" small onPress={() => setTab("record")} />
                  <Button title=".txt 대본 불러오기" icon="cloud-upload-outline" kind="secondary" small onPress={pickTextFile} />
                </View>
              </View>
            ) : (
              <>
                {/* Exam vs Key Summary Cards */}
                <View style={styles.statRow}>
                  <Pressable
                    onPress={() => setFilter(filter === "exam" ? "all" : "exam")}
                    style={[
                      styles.statCard,
                      cursorPointer,
                      { backgroundColor: examBg, borderColor: filter === "exam" ? examInk : examBorder, borderWidth: filter === "exam" ? 1.5 : 1 },
                    ]}
                  >
                    <T v="caption" color={examInk} style={{ fontFamily: font.bold }}>
                      시험 출제 유력
                    </T>
                    <T v="display" color={examInk} style={{ fontSize: 24 }}>
                      {matched.examCount}개
                    </T>
                  </Pressable>
                  <Pressable
                    onPress={() => setFilter(filter === "key" ? "all" : "key")}
                    style={[
                      styles.statCard,
                      cursorPointer,
                      { backgroundColor: keyBg, borderColor: filter === "key" ? keyInk : keyBorder, borderWidth: filter === "key" ? 1.5 : 1 },
                    ]}
                  >
                    <T v="caption" color={keyInk} style={{ fontFamily: font.bold }}>
                      교수님 강조 핵심
                    </T>
                    <T v="display" color={keyInk} style={{ fontSize: 24 }}>
                      {matched.keyCount}개
                    </T>
                  </Pressable>
                </View>

                {/* Filter Pills */}
                <View style={styles.filterRow}>
                  {(
                    [
                      ["all", `전체 (${allCues.length})`],
                      ["exam", `시험 출제 유력 (${matched.examCount})`],
                      ["key", `핵심 강조 (${matched.keyCount})`],
                    ] as const
                  ).map(([k, label]) => {
                    const on = filter === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => setFilter(k)}
                        style={[
                          styles.pill,
                          cursorPointer,
                          { backgroundColor: on ? c.ink : c.surface, borderColor: on ? c.ink : c.line },
                        ]}
                      >
                        <T v="caption" color={on ? c.bg : c.ink2} style={{ fontFamily: font.semibold }}>
                          {label}
                        </T>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Matched Cues List */}
                {filteredCues.map((cue) => {
                  const isExam = cue.level === "exam";
                  const isKey = cue.level === "key";
                  const cardBg = isExam ? examBg : isKey ? keyBg : c.surface;
                  const cardBorder = isExam ? examBorder : isKey ? keyBorder : c.line;
                  const badgeColor = isExam ? examInk : isKey ? keyInk : c.muted;
                  const badgeText = isExam ? "시험 출제 유력" : isKey ? "핵심 강조" : "수업 보충";

                  return (
                    <View key={cue.id} style={[styles.cueCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                      <View style={styles.cueTop}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", flex: 1 }}>
                          <Chip text={badgeText} color={badgeColor} bg={c.isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.75)"} />
                          <Chip text={`SLIDE ${cue.pageNo}`} color={c.ink} bg={c.surface2} />
                          {!!cue.timestamp && (
                            <T v="caption" color={c.muted}>
                              {cue.timestamp}
                            </T>
                          )}
                        </View>
                        {isExam && (
                          <T v="caption" color={examInk} style={{ fontFamily: font.bold }}>
                            출제확률 높음
                          </T>
                        )}
                      </View>

                      <T v="caption" color={badgeColor} style={{ fontFamily: font.semibold }}>
                        {cue.reason}
                      </T>
                      <T v="small" color={c.ink} style={{ lineHeight: 22 }} selectable>
                        “{cue.quote}”
                      </T>

                      <View style={styles.cueFoot}>
                        <Pressable
                          onPress={() => {
                            onJumpSlide(cue.pageNo);
                            onClose();
                          }}
                          style={({ pressed }) => [styles.actionChip, cursorPointer, { backgroundColor: c.surface, borderColor: c.lineStrong, opacity: pressed ? 0.7 : 1 }]}
                        >
                          <Icon name="arrow-forward" size={12} color={c.ink} />
                          <T v="caption" color={c.ink}>
                            슬라이드 {cue.pageNo} 보기
                          </T>
                        </Pressable>
                        <Pressable
                          onPress={() => onSaveCard(cue)}
                          style={({ pressed }) => [styles.actionChip, cursorPointer, { backgroundColor: c.surface, borderColor: c.brandBorder, opacity: pressed ? 0.7 : 1 }]}
                        >
                          <Icon name="albums-outline" size={12} color={c.brandInk} />
                          <T v="caption" color={c.brandInk}>
                            암기 카드 저장
                          </T>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>
        ) : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body}>
            <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
              <Button title=".txt / .vtt 파일 불러오기" icon="document-attach-outline" kind="brand" small onPress={pickTextFile} />
              {docId === DEMO_SLIDES_ID && onRestoreDemo && (
                <Button
                  title="예시 대본 복원"
                  icon="refresh"
                  kind="secondary"
                  small
                  onPress={() => {
                    onRestoreDemo();
                    setTab("analysis");
                  }}
                />
              )}
              {matched && matched.totalSegments > 0 && (
                <Button
                  title="대본 비우기"
                  kind="ghost"
                  small
                  onPress={() => {
                    onClear();
                    setDraft("");
                  }}
                />
              )}
            </View>

            <View style={{ gap: 6 }}>
              <T v="caption" color={c.muted}>
                강의 대본 직접 붙여넣기 (타임스탬프 `[03:05]` 포함 가능)
              </T>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                multiline
                textAlignVertical="top"
                placeholder="교수님 강의 녹음 텍스트(Transcript)를 여기에 붙여넣으세요. 슬라이드 제목·핵심 용어와 자동 매칭해 시험 출제 유력 발언을 따로 추출해 드려요."
                placeholderTextColor={c.muted}
                style={[styles.textarea, noOutline, { backgroundColor: c.surface, borderColor: c.lineStrong, color: c.ink }]}
              />
            </View>

            {!!err && (
              <T v="small" color={c.danger}>
                {err}
              </T>
            )}

            <Button title="슬라이드와 자동 매칭 · 시험 포인트 분석" icon="sparkles" kind="brand" onPress={applyDraft} />
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { padding: space.lg, gap: space.md, paddingBottom: 60 },
  statRow: { flexDirection: "row", gap: space.md },
  statCard: { flex: 1, borderRadius: radius.lg, padding: space.md, gap: 4 },
  filterRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  cueCard: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: space.sm },
  cueTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cueFoot: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  actionChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  emptyBox: { borderRadius: radius.xl, borderWidth: 1, borderStyle: "dashed", padding: space.xl, alignItems: "center", gap: space.sm },
  textarea: { minHeight: 260, borderRadius: radius.lg, borderWidth: 1, padding: space.md, fontFamily: font.regular, fontSize: 14, lineHeight: 21 },
  recCard: { borderRadius: radius.lg, borderWidth: 1, padding: space.lg, gap: space.md },
  starBox: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 8 },
  starInput: { flex: 1, height: 36, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, fontSize: 13.5 },
});
