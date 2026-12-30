import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, Chip, cursorPointer, Icon, IconButton, T, ToastBanner } from "../components/ui";
import { select, tap } from "../lib/haptics";
import { useApp } from "../lib/store";
import {
  getDemoProOverride,
  PRO_OFFERS,
  restorePurchases,
  setDemoProOverride,
  startPurchase,
  type BillingCycle,
} from "../lib/subscription";
import { elevation, radius, space, useColors } from "../theme";

const ROWS = [
  { label: "업로드 문서 한도", free: "7일에 2개", pro: "30일에 40개" },
  { label: "문서당 최대 분량", free: "40쪽", pro: "150쪽 (긴 논문·교재)" },
  { label: "AI 튜터 질문", free: "하루 10회 (Haiku)", pro: "하루 80회 (Sonnet 심화)" },
  { label: "문단 쉽게 풀기 · 번역", free: "하루 40회", pro: "하루 400회" },
  { label: "백지복습 AI 채점", free: "하루 20회", pro: "하루 200회" },
  { label: "iPad · Mac · 모바일 동기화", free: "지원", pro: "지원 + 우선 처리" },
] as const;

export default function Paywall() {
  const c = useColors();
  const { mode, lang } = useApp();
  const [cycle, setCycle] = useState<BillingCycle>("annual");
  const [busy, setBusy] = useState(false);
  const [demoPro, setDemoPro] = useState(() => getDemoProOverride());
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  async function handleSubscribe() {
    tap();
    setBusy(true);
    try {
      const res = await startPurchase(cycle, mode === "server" ? "server" : "demo");
      if (res.ok) {
        if (mode === "demo") {
          setDemoPro(true);
          flash("체험 모드에서 Pro 플랜 미리보기가 켜졌어요!");
        } else {
          flash("결제 창을 열었어요.");
        }
      } else if (res.message) {
        flash(res.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    tap();
    const res = await restorePurchases(mode === "server" ? "server" : "demo");
    flash(res.message);
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={styles.top}>
        <IconButton name="close" label="닫기" onPress={() => router.back()} filled />
        <T v="h2">Lamplight Pro</T>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={{ alignItems: "center", gap: space.sm }}>
          <View style={[styles.heroBadge, { backgroundColor: c.brandSoft }]}>
            <Icon name="sparkles" size={26} color={c.brandInk} />
          </View>
          <T v="display" style={{ textAlign: "center", fontSize: 27, lineHeight: 35 }}>
            긴 영어 논문도 끝까지,{"\n"}막힘 없이 내 지식으로
          </T>
          <T color={c.ink2} style={{ textAlign: "center", maxWidth: 440 }}>
            최대 150쪽 PDF, 심화 Sonnet 튜터 질문, 하루 200회 백지복습 채점으로 논문 읽기와 장기 기억을 한 번에 해결해요.
          </T>
        </View>

        {/* Billing Cycle Cards */}
        <View style={styles.offerGrid}>
          {(["annual", "monthly"] as BillingCycle[]).map((k) => {
            const o = PRO_OFFERS[k];
            const on = cycle === k;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  select();
                  setCycle(k);
                }}
                style={[
                  styles.offerCard,
                  cursorPointer,
                  {
                    backgroundColor: c.surface,
                    borderColor: on ? c.brand : c.lineStrong,
                    borderWidth: on ? 2 : 1,
                  },
                  on && elevation(c, 2),
                ]}
              >
                <View style={styles.offerTop}>
                  <T v="h2">{k === "annual" ? "연간 구독" : "월간 구독"}</T>
                  {o.saveBadgeKo && <Chip text={o.saveBadgeKo} color={c.brandInk} bg={c.brandSoft} />}
                </View>
                <T v="title" style={{ fontSize: 21 }}>
                  {lang === "ko" ? o.priceKRW : o.priceUSD}
                </T>
                <T v="caption" color={c.muted}>
                  {lang === "ko" ? `${o.perMonthKRW} · 언제든 해지 가능` : `${o.perMonthUSD} · Cancel anytime`}
                </T>
              </Pressable>
            );
          })}
        </View>

        {/* Primary CTA */}
        <View style={{ gap: space.sm }}>
          <Button
            title={
              mode === "demo"
                ? demoPro
                  ? "Pro 미리보기 활성화됨 (닫기)"
                  : "Pro 미리보기 켜기 (체험 모드)"
                : `${cycle === "annual" ? "연간" : "월간"} Pro 시작하기`
            }
            kind="brand"
            icon="sparkles"
            loading={busy}
            onPress={() => {
              if (mode === "demo" && demoPro) router.back();
              else handleSubscribe();
            }}
          />
          {mode === "demo" && demoPro && (
            <Button
              title="무료 플랜 보기로 되돌리기"
              kind="ghost"
              small
              onPress={() => {
                setDemoProOverride(false);
                setDemoPro(false);
                flash("무료 플랜 보기로 전환했어요.");
              }}
            />
          )}
        </View>

        {/* Comparison Table */}
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <View style={[styles.tHead, { backgroundColor: c.surface2, borderBottomColor: c.line }]}>
            <T v="caption" color={c.muted} style={{ flex: 1.4 }}>
              기능 비교
            </T>
            <T v="caption" color={c.muted} style={{ flex: 0.9, textAlign: "center" }}>
              무료
            </T>
            <T v="caption" color={c.brandInk} style={{ flex: 1.1, textAlign: "center" }}>
              Pro
            </T>
          </View>
          {ROWS.map((r, i) => (
            <View key={r.label} style={[styles.tRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
              <T v="small" style={{ flex: 1.4 }}>
                {r.label}
              </T>
              <T v="caption" color={c.muted} style={{ flex: 0.9, textAlign: "center" }}>
                {r.free}
              </T>
              <T v="caption" color={c.ink} style={{ flex: 1.1, textAlign: "center" }}>
                {r.pro}
              </T>
            </View>
          ))}
        </Card>

        {/* Store Compliance Footer */}
        <View style={styles.footer}>
          <Pressable onPress={handleRestore} style={cursorPointer}>
            <T v="caption" color={c.ink2}>
              구매 복원
            </T>
          </Pressable>
          <T v="caption" color={c.muted}>
            ·
          </T>
          <Pressable onPress={() => router.push("/legal")} style={cursorPointer}>
            <T v="caption" color={c.ink2}>
              이용약관 및 개인정보처리방침
            </T>
          </Pressable>
        </View>
        <T v="caption" color={c.muted} style={{ textAlign: "center", lineHeight: 18 }}>
          구독은 현재 기간 종료 24시간 전까지 해지하지 않으면 자동 갱신되며, App Store · Google Play · 웹 계정 설정에서 언제든 취소할 수 있어요.
        </T>
      </ScrollView>
      <ToastBanner message={toast} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, paddingVertical: space.sm },
  body: { padding: space.xl, gap: space.xl, maxWidth: 640, width: "100%", alignSelf: "center", paddingBottom: space.xxl },
  heroBadge: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  offerGrid: { flexDirection: "row", gap: space.md, flexWrap: "wrap" },
  offerCard: { flex: 1, minWidth: 220, borderRadius: radius.lg, padding: space.lg, gap: 6 },
  offerTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  tHead: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  tRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.md, gap: 6 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md },
});
