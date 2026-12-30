import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageCanvas } from "../components/PageCanvas";
import { Button, Chip, Icon, T } from "../components/ui";
import { DEMO_PAGES } from "../lib/demoBackend";
import { DEMO_EXPLANATIONS } from "../lib/demo/explanations";
import { tap } from "../lib/haptics";
import { useApp } from "../lib/store";
import { elevation, radius, space, useColors } from "../theme";

const POINTS = [
  { icon: "sparkles-outline", title: "페이지마다 과외식 해설", text: "번역투 없이 핵심 논지와 앞뒤 맥락을 쉬운 한국어로 풀어 줘요" },
  { icon: "color-wand-outline", title: "핵심 문장 형광펜 & 문단 풀이", text: "정의·주장·결과를 색으로 구분하고, 막힌 문단만 눌러 바로 번역해요" },
  { icon: "create-outline", title: "4단계 백지복습 & 플래시카드", text: "빈칸→질문→제목만→완전백지로 떠올려 보고, 빠뜨린 건 간격 복습 카드로 남겨요" },
  { icon: "laptop-outline", title: "iPad · Mac · 모바일 완벽 지원", text: "넓은 화면에서는 원문·목차·AI 튜터를 한눈에 나란히 보고 단축키로 넘겨요" },
] as const;

export default function Welcome() {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const { enterDemo, serverConfigured } = useApp();
  const [active, setActive] = useState<number | null>(0);
  const page = DEMO_PAGES[0];
  const ex = DEMO_EXPLANATIONS[0].ko;

  const wide = width >= 900;
  const pageW = wide ? Math.min(440, width * 0.4) : Math.min(width - space.xl * 2, 420);
  const frameH = Math.min(pageW * 1.24, wide ? height * 0.72 : height * 0.46);

  const preview = (
    <View style={[styles.frame, { width: pageW, height: frameH, backgroundColor: c.surface2, borderColor: c.lineStrong }, elevation(c, 3)]}>
      <View style={{ marginTop: -pageW * 0.03 }}>
        <PageCanvas
          page={page}
          width={pageW}
          lang="ko"
          highlights={ex.highlights}
          active={active}
          onPressHighlight={(i) => {
            tap();
            setActive(i);
          }}
        />
      </View>
    </View>
  );

  const copyCol = (
    <View style={{ gap: space.xl, flex: 1, maxWidth: 520, width: "100%" }}>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: c.brand }]}>
          <Icon name="book" size={16} color="#1A1200" />
        </View>
        <T v="h2">Lamplight</T>
        <Chip text="iPad · Mac · Mobile" color={c.brandInk} bg={c.brandSoft} />
      </View>

      <View style={{ gap: space.md }}>
        <T v="display" style={{ fontSize: wide ? 36 : 30, lineHeight: wide ? 45 : 38 }}>
          영어 논문,{"\n"}읽고 끝내지 않고{"\n"}내 지식으로
        </T>
        <T color={c.ink2}>PDF를 올리면 AI 튜터가 페이지마다 핵심을 짚고 쉬운 한국어로 풀어 줘요. 읽은 뒤엔 백지복습과 플래시카드로 장기 기억까지 완성합니다.</T>
      </View>

      <View style={{ gap: space.md }}>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <View style={[styles.pointIcon, { backgroundColor: c.surface2 }]}>
              <Icon name={p.icon} size={18} color={c.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="h2" style={{ fontSize: 15 }}>
                {p.title}
              </T>
              <T v="small" color={c.muted}>
                {p.text}
              </T>
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: space.sm, marginTop: space.xs }}>
        {serverConfigured && <Button title="이메일로 시작하기" onPress={() => router.push("/sign-in")} />}
        <Button
          title="예시 논문으로 바로 체험하기"
          icon="sparkles-outline"
          kind={serverConfigured ? "secondary" : "primary"}
          onPress={() => {
            tap();
            enterDemo();
            router.replace("/library");
          }}
        />
        {!serverConfigured && (
          <T v="caption" color={c.muted} style={{ textAlign: "center", marginTop: space.xs }}>
            현재 체험 모드로 모든 핵심 기능을 바로 써볼 수 있어요
          </T>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={[styles.root, wide && styles.rootWide]} bounces={false}>
        {wide ? (
          <View style={styles.splitRow}>
            {copyCol}
            {preview}
          </View>
        ) : (
          <>
            {copyCol}
            {preview}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.xl, gap: space.xl, alignItems: "center", flexGrow: 1, justifyContent: "center" },
  rootWide: { paddingVertical: space.xxl, paddingHorizontal: space.xxl },
  splitRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 48, maxWidth: 1080, width: "100%" },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm },
  logo: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  frame: { borderRadius: radius.xl, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  point: { flexDirection: "row", alignItems: "center", gap: space.md },
  pointIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
