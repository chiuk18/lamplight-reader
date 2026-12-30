import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon, T } from "../components/ui";
import { useApp } from "../lib/store";
import { space, useColors } from "../theme";

// Shown once before the first upload. Apple's App Review Guideline 5.1.2(i)
// asks apps to say where personal data goes when it is sent to a third-party AI
// and to get the person's explicit permission first.
const ITEMS = [
  { icon: "cloud-upload-outline", title: "올린 문서는 설명을 만들 때만 써요", body: "문서의 글과 페이지 이미지를 Anthropic의 AI(Claude)에 보내서 설명을 만들어요." },
  { icon: "lock-closed-outline", title: "내 문서는 나만 봐요", body: "올린 문서와 설명은 다른 사용자에게 보이지 않고, 언제든 지울 수 있어요." },
  { icon: "document-lock-outline", title: "올릴 권리가 있는 문서만 올려 주세요", body: "저작권이 있는 자료는 이용 권한이 있을 때만 올려 주세요. 설정에서 이용약관을 볼 수 있어요." },
] as const;

export default function Consent() {
  const c = useColors();
  const { giveConsent, clearPendingUpload } = useApp();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.xl, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <View style={{ gap: space.sm, marginTop: space.lg }}>
          <T v="display">문서를 올리기 전에</T>
          <T color={c.ink2}>한 번만 확인할게요. 세 가지만 알아 두시면 돼요.</T>
        </View>
        {ITEMS.map((i) => (
          <View key={i.title} style={styles.row}>
            <View style={[styles.tile, { backgroundColor: c.surface2 }]}>
              <Icon name={i.icon} size={20} color={c.ink} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T v="h2">{i.title}</T>
              <T v="small" color={c.ink2}>
                {i.body}
              </T>
            </View>
          </View>
        ))}
        <Button title="개인정보처리방침과 이용약관 보기" kind="ghost" onPress={() => router.push("/legal")} />
      </ScrollView>
      <View style={{ padding: space.xl, gap: space.sm, maxWidth: 560, width: "100%", alignSelf: "center" }}>
        <Button
          title="동의하고 계속하기"
          onPress={async () => {
            await giveConsent();
            router.back();
          }}
        />
        <Button
          title="나중에"
          kind="ghost"
          onPress={() => {
            clearPendingUpload();
            router.back();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
});
