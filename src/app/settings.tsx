import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Chip, Icon, IconButton, ProgressBar, Segmented, T } from "../components/ui";
import type { UsageInfo } from "../lib/backend";
import { clearLocalAiCache } from "../lib/demoBackend";
import { getStoredGeminiKey, setStoredGeminiKey } from "../lib/liveTranslate";
import type { PdfTint, ReaderFont, ThemeMode } from "../lib/readerPrefs";
import { useApp } from "../lib/store";
import { font, radius, space, useColors } from "../theme";
import type { Lang } from "../../supabase/functions/_shared/types.ts";

function confirm(title: string, body: string, ok: string): Promise<boolean> {
  if (Platform.OS === "web") return Promise.resolve(window.confirm(`${title}\n\n${body}`));
  return new Promise((r) =>
    Alert.alert(title, body, [
      { text: "취소", style: "cancel", onPress: () => r(false) },
      { text: ok, style: "destructive", onPress: () => r(true) },
    ]),
  );
}

const SHORTCUTS = [
  ["← / →  또는  K / J", "이전 / 다음 페이지"],
  ["1 / 2", "원문 보기 / 읽기 보기 전환"],
  ["M", "문서 지도·목차 사이드바 열기/닫기"],
  ["⌘F / Ctrl+F", "문서 내 텍스트 검색"],
  ["B", "현재 페이지 북마크"],
  ["+ / -", "PDF 확대·축소 또는 글자 크기 조절"],
  ["Space / 1~4", "플래시카드 뒤집기 및 난이도 평가"],
  ["⌘Enter", "백지복습 바로 채점"],
] as const;

export default function Settings() {
  const c = useColors();
  const { mode, email, lang, setLang, leave, backend, prefs, updatePrefs } = useApp();
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => getStoredGeminiKey());
  const [keySaved, setKeySaved] = useState(false);

  useFocusEffect(
    useCallback(() => {
      backend?.usage().then(setUsage).catch(() => {});
      setGeminiKey(getStoredGeminiKey());
    }, [backend]),
  );

  async function deleteAccount() {
    if (!(await confirm("계정을 삭제할까요?", "올린 문서, 설명, 질문 기록이 모두 지워지고 되돌릴 수 없어요.", "삭제"))) return;
    setBusy(true);
    try {
      await backend?.deleteAccount?.();
      await leave();
      router.replace("/welcome");
    } catch {
      if (Platform.OS === "web") window.alert("삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      else Alert.alert("삭제하지 못했어요", "잠시 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.header}>
        <IconButton name="chevron-back" label="뒤로" onPress={() => router.back()} />
        <T v="title">설정</T>
      </View>
      <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg, maxWidth: 660, width: "100%", alignSelf: "center", paddingBottom: space.xxl }}>
        {/* Plan & Quota Card */}
        <Card style={{ gap: space.md }}>
          <View style={styles.rowBetween}>
            <View style={{ gap: 2 }}>
              <T v="caption" color={c.muted}>
                구독 및 사용량
              </T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T v="h2">{usage?.plan === "pro" ? "Lamplight Pro" : "무료 플랜"}</T>
                <Chip
                  text={usage?.plan === "pro" ? "활성" : "Free"}
                  color={usage?.plan === "pro" ? c.brandInk : c.ink2}
                  bg={usage?.plan === "pro" ? c.brandSoft : c.surface2}
                />
              </View>
            </View>
            <Button
              title={usage?.plan === "pro" ? "플랜 보기" : "Pro 업그레이드"}
              kind={usage?.plan === "pro" ? "secondary" : "brand"}
              small
              icon="sparkles"
              onPress={() => router.push("/paywall")}
            />
          </View>

          {usage && (
            <View style={{ gap: space.sm, marginTop: 4 }}>
              <QuotaRow label={`문서 업로드 (${usage.windowDays}일)`} used={usage.docsUsed} limit={usage.docsLimit} />
              {usage.chatsLimit !== undefined && <QuotaRow label="오늘 AI 튜터 질문" used={usage.chatsUsed ?? 0} limit={usage.chatsLimit} />}
              {usage.passagesLimit !== undefined && <QuotaRow label="오늘 문단 풀이·번역" used={usage.passagesUsed ?? 0} limit={usage.passagesLimit} />}
              {usage.recallsLimit !== undefined && <QuotaRow label="오늘 백지복습 AI 채점" used={usage.recallsUsed ?? 0} limit={usage.recallsLimit} />}
            </View>
          )}
        </Card>

        {/* Appearance & Reading Preferences */}
        <Card style={{ gap: space.md }}>
          <T v="caption" color={c.muted}>
            화면 테마 및 읽기 기본값
          </T>
          <View style={{ gap: 6 }}>
            <T v="small" color={c.ink2}>
              앱 테마
            </T>
            <Segmented<ThemeMode>
              fullWidth
              value={prefs.themeMode}
              onChange={(themeMode) => updatePrefs({ themeMode })}
              options={[
                { key: "system", label: "시스템" },
                { key: "light", label: "라이트" },
                { key: "sepia", label: "세피아" },
                { key: "dark", label: "다크" },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <T v="small" color={c.ink2}>
              읽기 보기 글꼴 · 크기 ({prefs.fontSize}pt)
            </T>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <Segmented<ReaderFont>
                value={prefs.fontFamily}
                onChange={(fontFamily) => updatePrefs({ fontFamily })}
                options={[
                  { key: "serif", label: "명조" },
                  { key: "sans", label: "고딕" },
                ]}
              />
              <View style={{ flex: 1 }} />
              <Button title="A-" kind="secondary" small onPress={() => updatePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })} />
              <Button title="A+" kind="secondary" small onPress={() => updatePrefs({ fontSize: Math.min(24, prefs.fontSize + 1) })} />
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <T v="small" color={c.ink2}>
              원문 PDF 눈부심 완화 틴트
            </T>
            <Segmented<PdfTint>
              fullWidth
              value={prefs.pdfTint}
              onChange={(pdfTint) => updatePrefs({ pdfTint })}
              options={[
                { key: "none", label: "원본" },
                { key: "sepia", label: "종이 톤" },
                { key: "dim", label: "야간 어둡게" },
              ]}
            />
          </View>
        </Card>

        {/* Language */}
        <Card style={{ gap: space.md }}>
          <T v="caption" color={c.muted}>
            기본 설명 언어
          </T>
          <Segmented<Lang>
            fullWidth
            value={lang}
            onChange={setLang}
            options={[
              { key: "ko", label: "한국어" },
              { key: "en", label: "English" },
            ]}
          />
          <T v="small" color={c.muted}>
            한국어 설명에서도 전공 용어는 원문 영어 표현을 함께 유지해요.
          </T>
        </Card>

        {/* Optional BYOK Gemini Vision Tutor */}
        <Card style={{ gap: space.md }}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="caption" color={c.muted}>
                AI 심화 튜터 연결 (선택)
              </T>
              <T v="h2" style={{ fontSize: 16 }}>
                Gemini Vision API 키
              </T>
            </View>
            <Chip
              text={geminiKey.trim() ? "연결됨" : "기본 번역"}
              color={geminiKey.trim() ? c.brandInk : c.ink2}
              bg={geminiKey.trim() ? c.brandSoft : c.surface2}
            />
          </View>
          <T v="small" color={c.ink2} style={{ lineHeight: 20 }}>
            키가 없어도 올린 영어 슬라이드의 한국어 번역은 자동으로 작동해요. Google AI Studio 무료 Gemini 키를 넣으면 그림·그래프·수식 심화 해설과 자유 AI 질문까지 바로 켜져요. (이 기기 브라우저에만 저장돼요)
          </T>
          <TextInput
            value={geminiKey}
            onChangeText={(v) => {
              setGeminiKey(v);
              setKeySaved(false);
            }}
            placeholder="AIza... (선택 입력)"
            placeholderTextColor={c.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.keyInput,
              {
                color: c.ink,
                backgroundColor: c.surface2,
                borderColor: c.line,
                fontFamily: font.regular,
              },
            ]}
          />
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Button
              title={keySaved ? "저장됨 ✓" : "키 저장"}
              kind="brand"
              small
              onPress={() => {
                setStoredGeminiKey(geminiKey);
                clearLocalAiCache();
                setKeySaved(true);
              }}
            />
            {!!geminiKey.trim() && (
              <Button
                title="지우기"
                kind="secondary"
                small
                onPress={() => {
                  setGeminiKey("");
                  setStoredGeminiKey("");
                  clearLocalAiCache();
                  setKeySaved(false);
                }}
              />
            )}
          </View>
        </Card>

        {/* Mac / iPad Keyboard Shortcuts */}
        <Card style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="keypad-outline" size={15} color={c.muted} />
            <T v="caption" color={c.muted}>
              Mac · iPad 키보드 단축키
            </T>
          </View>
          {SHORTCUTS.map(([k, desc], i) => (
            <View key={k} style={[styles.shortcutRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <T v="caption" color={c.ink} style={{ fontFamily: "monospace" }}>
                {k}
              </T>
              <T v="small" color={c.ink2}>
                {desc}
              </T>
            </View>
          ))}
        </Card>

        {/* Account */}
        <Card style={{ gap: space.md }}>
          <T v="caption" color={c.muted}>
            계정
          </T>
          <T>{mode === "demo" ? "체험 모드 (로그인 안 함)" : email}</T>
          <Button
            title={mode === "demo" ? "체험 모드 끝내기" : "로그아웃"}
            kind="secondary"
            onPress={async () => {
              await leave();
              router.replace("/welcome");
            }}
          />
        </Card>

        {/* Legal */}
        <Card style={{ gap: space.md }}>
          <T v="caption" color={c.muted}>
            정보
          </T>
          <Button title="개인정보처리방침과 이용약관" kind="ghost" onPress={() => router.push("/legal")} />
        </Card>

        {mode === "server" && <Button title="계정 삭제" kind="danger" onPress={deleteAccount} loading={busy} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function QuotaRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  const c = useColors();
  const ratio = limit > 0 ? Math.min(1, used / limit) : 0;
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.rowBetween}>
        <T v="small" color={c.ink2}>
          {label}
        </T>
        <T v="caption" color={ratio >= 0.9 ? c.danger : c.muted}>
          {used} / {limit}
        </T>
      </View>
      <ProgressBar value={ratio} color={ratio >= 0.9 ? c.danger : c.brand} height={4} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  shortcutRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, gap: space.md },
  keyInput: { height: 42, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.md, fontSize: 14 },
});
