import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IconButton, T } from "../components/ui";
import { space, useColors } from "../theme";

// Draft only. The final privacy policy and terms must be written (and checked
// by a professional) before release, and published on a web page as the
// App Store and Google Play require.
const SECTIONS = [
  ["초안 안내", "이 내용은 출시 전 초안이에요. 정식 출시 전에 전문가 검토를 받은 문서로 바뀌어요."],
  ["무엇을 모으나요", "로그인용 이메일, 올린 PDF에서 뽑은 글과 페이지 이미지, AI가 만든 설명, 질문과 답, 사용량 기록(토큰 수)을 저장해요."],
  ["어디로 보내나요", "설명과 답을 만들 때 문서의 글(필요하면 페이지 이미지)을 Anthropic의 Claude API로 보내요. 저장은 Supabase 서버에 해요."],
  ["누가 보나요", "올린 문서와 설명은 본인만 볼 수 있어요. 다른 사용자와 공유하지 않고, AI 학습에 쓰지 않아요."],
  ["지우기", "문서는 언제든 지울 수 있고, 설정에서 계정을 삭제하면 모든 문서와 기록이 지워져요."],
  ["올려도 되는 문서", "본인이 이용할 권리가 있는 문서만 올려 주세요. 권리자의 삭제 요청이 오면 확인 후 지울 수 있어요."],
  ["AI 설명", "설명은 AI가 만들어 틀릴 수 있어요. 중요한 내용은 원문으로 확인해 주세요."],
];

export default function Legal() {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", padding: space.sm }}>
        <IconButton name="close" label="닫기" onPress={() => router.back()} />
        <T v="h2">개인정보처리방침 · 이용약관 (초안)</T>
      </View>
      <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.xl, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {SECTIONS.map(([h, b]) => (
          <View key={h} style={{ gap: space.sm }}>
            <T v="h2">{h}</T>
            <T color={c.ink2}>{b}</T>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
