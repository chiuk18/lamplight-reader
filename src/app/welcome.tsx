import { router } from "expo-router";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Chip, Icon, T } from "../components/ui";
import { tap } from "../lib/haptics";
import { useApp } from "../lib/store";
import { elevation, font, radius, space, useColors } from "../theme";

const POINTS = [
  { icon: "language-outline", title: "논문 전체 문단별 번역·해설", text: "영어 원문과 자연스러운 한국어 번역, 과외 해설을 한 화면에 나란히 봐요" },
  { icon: "sparkles-outline", title: "페이지별 핵심 요약 & 용어 사전", text: "꼭 읽을 문장, 쉬운 풀이, 앞뒤 맥락을 카드별로 깔끔하게 정리해요" },
  { icon: "create-outline", title: "4단계 백지복습 & 플래시카드", text: "빈칸→질문→제목만→완전백지로 떠올려 보고, 놓친 부분은 카드로 복습해요" },
] as const;

export default function Welcome() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { enterDemo, serverConfigured } = useApp();
  const wide = width >= 900;

  // Live Editorial Bilingual Preview Card — shows the magic in 1 second!
  const previewCard = (
    <View style={[styles.previewCard, { backgroundColor: c.surface, borderColor: c.lineStrong }, elevation(c, 3)]}>
      <View style={[styles.previewTop, { borderBottomColor: c.line }]}>
        <Chip text="영·한 대조 번역" color={c.brandInk} bg={c.brandSoft} icon="language-outline" />
        <T v="caption" color={c.muted}>
          Spacing Out Study Sessions · p.1
        </T>
      </View>

      <View style={[styles.enBox, { backgroundColor: c.surface2, borderLeftColor: c.lineStrong }]}>
        <T v="caption" color={c.muted} style={{ fontSize: 10.5, letterSpacing: 0.8, marginBottom: 4 }}>
          ORIGINAL
        </T>
        <T v="serif" color={c.ink2} style={{ fontSize: 15, lineHeight: 24 }}>
          Forgetting is not a sign of a weak memory. The question for learners is therefore not whether to review, but when.
        </T>
      </View>

      <View style={{ gap: 4 }}>
        <T v="caption" color={c.brandInk} style={{ fontSize: 10.5, letterSpacing: 0.8 }}>
          한국어 번역
        </T>
        <T v="body" style={{ fontSize: 15.5, lineHeight: 26 }}>
          잊어버리는 것은 기억력이 나쁘다는 신호가 아닙니다. 따라서 학습자에게 진짜 중요한 질문은 ‘복습을 할지 말지’가 아니라 ‘언제 복습할지’입니다.
        </T>
      </View>

      <View style={[styles.tutorHint, { backgroundColor: c.surface2, borderColor: c.line, borderLeftWidth: 3, borderLeftColor: c.brand }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name="bulb-outline" size={14} color={c.brand} />
          <T v="caption" color={c.brandInk} style={{ fontFamily: font.semibold }}>
            과외 해설
          </T>
        </View>
        <T v="small" color={c.ink}>
          망각은 실패가 아니라 뇌의 정상적인 정리 과정이에요. 핵심은 복습 여부가 아니라 ‘타이밍’입니다.
        </T>
      </View>
    </View>
  );

  const copyCol = (
    <View style={{ gap: space.lg, flex: 1, maxWidth: 500, width: "100%" }}>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: c.brand }]}>
          <Icon name="book" size={16} color="#FFFFFF" />
        </View>
        <T v="h2">Lamplight</T>
        <Chip text="iPad · Mac · Mobile" color={c.brandInk} bg={c.brandSoft} />
      </View>

      <View style={{ gap: space.sm }}>
        <T v="display" style={{ fontSize: wide ? 36 : 29, lineHeight: wide ? 46 : 38 }}>
          영어 논문,{"\n"}한 문단씩 번역하고{"\n"}내 지식으로
        </T>
        <T color={c.ink2}>PDF를 올리면 문단별 전문 번역과 쉬운 과외 해설이 바로 붙어요. 다 읽고 나면 4단계 백지복습과 플래시카드로 장기 기억까지 완성합니다.</T>
      </View>

      <View style={{ gap: space.md }}>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <View style={[styles.pointIcon, { backgroundColor: c.surface2 }]}>
              <Icon name={p.icon} size={18} color={c.brandInk} />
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
        {serverConfigured && <Button title="이메일로 시작하기" kind="brand" onPress={() => router.push("/sign-in")} />}
        <Button
          title="지금 바로 체험하기"
          icon="sparkles"
          kind={serverConfigured ? "secondary" : "brand"}
          onPress={() => {
            tap();
            enterDemo();
            router.replace("/library");
          }}
        />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={[styles.root, wide && styles.rootWide]} bounces={false}>
        {wide ? (
          <View style={styles.splitRow}>
            {copyCol}
            <View style={{ flex: 1, maxWidth: 460 }}>{previewCard}</View>
          </View>
        ) : (
          <View style={{ width: "100%", maxWidth: 480, gap: space.xl }}>
            {copyCol}
            {previewCard}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.xl, alignItems: "center", flexGrow: 1, justifyContent: "center" },
  rootWide: { paddingVertical: space.xxl, paddingHorizontal: space.xxl },
  splitRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 48, maxWidth: 1060, width: "100%" },
  brand: { flexDirection: "row", alignItems: "center", gap: space.sm },
  logo: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  point: { flexDirection: "row", alignItems: "center", gap: space.md },
  pointIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  previewCard: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  previewTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  enBox: { borderRadius: radius.sm, borderLeftWidth: 3, paddingHorizontal: space.md, paddingVertical: 10 },
  tutorHint: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 4 },
});
