// Hand-written answers for the demo's "쉽게 풀기" and "번역" buttons,
// keyed by the start of each paragraph. The server makes these with Claude.
export const DEMO_PASSAGES: Array<{ start: string; translate: string; explain: string }> = [
  {
    start: "Demo document written",
    translate: "이 앱을 위해 쓴 체험용 문서다. 3장의 연구는 지어낸 예시다.",
    explain: "이 문서가 실제 논문이 아니라 앱을 보여 주려고 만든 예시라는 안내예요. 3장의 숫자도 가상의 예시라서, 실제 연구 결과로 인용하면 안 돼요.",
  },
  {
    start: "Many students prepare",
    translate:
      "많은 학생이 시험 전날 밤 같은 노트를 몇 시간씩 읽으며 시험을 준비한다. 이 습관은 생산적으로 느껴지지만, 가장 비효율적인 학습법 중 하나다. 이 짧은 글에서는 spacing effect(간격 효과)를 설명한다. 한 번의 긴 공부보다, 시간 간격을 두고 여러 번 짧게 복습할 때 정보를 더 오래 기억한다는 발견이다. spacing이 효과 있는 이유를 설명하고, 간단한 예시 연구를 보여 주고, 바쁜 학습자를 위한 실용적인 조언을 제시한다.",
    explain:
      "Abstract(초록)는 글 전체를 미리 요약한 부분이에요. 핵심은 하나예요. 시험 전날 몰아서 읽는 cramming은 비효율적이고, 같은 시간을 여러 번에 나눠 복습하는 spacing이 훨씬 오래 남는다는 거예요. 마지막 문장은 이 글이 이유, 예시, 실천 조언 순서로 진행된다는 지도예요.",
  },
  {
    start: "Forgetting is not a sign",
    translate:
      "잊어버리는 것은 기억력이 약하다는 신호가 아니다. 중요해 보이지 않는 정보를 뇌가 정리하는 정상적인 방식이다. 무언가를 한 번 읽으면 대부분은 며칠 안에 사라진다. 하지만 같은 내용으로 돌아올 때마다 기억은 더 강해지고 더 천천히 사라진다. 따라서 학습자에게 중요한 질문은 복습을 할지 말지가 아니라, 언제 할지다.",
    explain:
      "잊어버리는 건 정상이라는 말로 시작해요. 한 번 읽은 건 며칠이면 대부분 사라지지만, 다시 볼 때마다 기억이 단단해지고 잊는 속도도 느려져요. 그래서 이 문단의 결론은 '복습은 당연히 해야 하고, 진짜 질문은 타이밍'이라는 거예요. 다음 장이 그 타이밍에 대한 답이에요.",
  },
  {
    start: "The spacing effect describes",
    translate:
      "spacing effect는 단순한 패턴을 말한다. 총 공부 시간이 같아도, 사이에 간격을 둔 여러 번의 공부로 나누면 장기 기억이 더 좋아진다. 노력은 똑같아도, 나흘에 걸친 두 시간이 보통 하루 저녁의 두 시간보다 낫다.",
    explain:
      "spacing effect의 정의예요. 포인트는 '총 시간이 같다'는 조건이에요. 더 오래 공부하라는 게 아니라, 같은 두 시간을 하루에 몰지 말고 며칠에 나누라는 거예요. long-term memory(장기 기억)는 며칠, 몇 주 뒤에도 남아 있는 기억을 말해요.",
  },
  {
    start: "Researchers explain this",
    translate:
      "연구자들은 이것을 두 가지로 설명한다. 첫째, 간격이 있으면 약간의 망각이 일어난다. 조금 잊은 뒤에 복습하면 뇌가 기억을 다시 세우려고 더 애써야 하고, 이 추가 노력이 기억을 더 오래가게 만든다. 둘째, 다른 날에 공부하면 내용이 서로 다른 context(맥락)와 연결되어, 나중에 그것을 찾아낼 길이 더 많아진다.",
    explain:
      "spacing이 효과 있는 이유 두 가지예요. 첫째, 조금 잊었다가 떠올리려고 애쓰는 과정 자체가 기억을 튼튼하게 만들어요. 둘째, 여러 날 공부하면 장소나 기분 같은 context가 다양해져서, 나중에 기억을 꺼낼 '손잡이'가 많아져요.",
  },
  {
    start: "Spacing works best",
    translate:
      "spacing은 retrieval practice(인출 연습)와 함께할 때 가장 효과가 좋다. retrieval practice란 단순히 다시 읽는 대신 기억에서 내용을 떠올려 보려고 애쓰는 것이다. 책을 덮고 요점을 적어 보거나 연습 문제를 푸는 것이 모두 retrieval이다. 다시 읽기는 더 쉽게 느껴지지만, 그 fluency(술술 읽히는 느낌)는 착각일 수 있다.",
    explain:
      "언제 공부하느냐(spacing)만큼 어떻게 공부하느냐도 중요하다는 문단이에요. 노트를 다시 읽는 것보다 책을 덮고 떠올려 보는 retrieval practice가 훨씬 효과적이에요. 다시 읽을 때 '아는 것 같은' 느낌이 드는 건 글이 익숙해서일 뿐, 실제로 기억하는 건 아닐 수 있어요.",
  },
  {
    start: "To make the idea concrete",
    translate: "이 생각을 구체적으로 보여 주기 위해, 새 영어 단어 40개를 외워야 하는 학생 60명의 반을 상상해 보자. 반은 30명씩 두 그룹으로 나뉜다. 두 그룹 모두 총 60분 동안 공부한다.",
    explain: "가상 실험의 설정이에요. 중요한 건 두 그룹의 조건을 같게 맞췄다는 점이에요. 단어 수도 같고, 총 공부 시간도 60분으로 같아요. 그래야 결과 차이가 '나눠서 했는지'에서만 온다고 말할 수 있어요.",
  },
  {
    start: "The massed group studies",
    translate:
      "massed group(집중 학습 그룹)은 월요일에 60분짜리 한 번의 공부로 단어 40개를 모두 공부한다. spaced group(분산 학습 그룹)은 같은 단어를 월요일, 수요일, 금요일에 20분씩 세 번 공부한다. 매번 두 그룹 모두 flashcard를 쓰고 스스로 시험을 본다.",
    explain:
      "두 그룹의 차이는 시간을 쓰는 방식 하나뿐이에요. massed group은 60분을 한 번에, spaced group은 20분씩 세 번 나눠요. 공부 방법(flashcard로 스스로 시험)은 같게 맞췄어요. 그래서 이 실험은 '나눠서 하기' 효과만 비교할 수 있어요.",
  },
  {
    start: "One week after the last",
    translate:
      "마지막 공부 일주일 뒤, 모든 학생이 같은 깜짝 시험을 본다. 이 예시에서 spaced group은 평균 74%의 단어를 기억해 내고, massed group은 52%를 기억해 낸다. 하지만 공부 직후에는 오히려 massed group이 더 자신 있어 했다.",
    explain:
      "결과예요. 일주일 뒤 spaced group이 22%p 더 많이 기억했어요. 흥미로운 건 공부 직후의 '자신감'은 massed group이 더 높았다는 점이에요. 느낌과 실제 기억이 다를 수 있다는 2장의 fluency 경고를 숫자로 보여 줘요.",
  },
  {
    start: "This pattern is typical",
    translate:
      "이런 패턴은 흔하다. cramming은 다음 날 아침 시험에는 도움이 될 수 있지만, 배운 것의 상당 부분은 일주일 안에 사라진다. spacing은 하는 동안에는 더 느리게 느껴지지만, 훨씬 많은 지식을 남긴다.",
    explain: "벼락치기의 장단점을 정리해요. 내일 시험만 보면 cramming도 통할 수 있어요. 하지만 다음 주, 다음 학기까지 남기고 싶다면 spacing이 맞아요. 느리게 느껴지는 건 효과가 없다는 뜻이 아니에요.",
  },
  {
    start: "Start reviewing early",
    translate:
      "일찍 복습을 시작하라. 유용한 rule of thumb(경험 법칙)은 새로운 내용을 처음 배운 하루 뒤, 그다음 사흘 뒤, 그다음 일주일 뒤에 복습하는 것이다. 성공적으로 떠올릴 때마다 다음 간격을 더 길게 잡아도 된다.",
    explain:
      "바로 쓸 수 있는 복습 일정이에요. 배운 다음 날, 사흘 뒤, 일주일 뒤. 잘 떠오르면 간격을 더 늘려도 돼요. Anki 같은 앱이 자동으로 해 주는 게 바로 이 방식이에요.",
  },
  {
    start: "Keep sessions short",
    translate:
      "공부 시간은 짧고 집중되게 유지하라. 20분의 active recall(능동적 회상)이 한 시간의 passive reading(수동적 읽기)보다 가치 있는 경우가 많다. 한 번에 여러 주제를 섞는 것도 도움이 될 수 있는데, 각 문제에 어떤 개념이 적용되는지 스스로 판단하게 만들기 때문이다.",
    explain:
      "길게보다 짧고 능동적으로 하라는 조언이에요. 20분 동안 보지 않고 떠올려 보는 게 한 시간 눈으로 읽는 것보다 나아요. 여러 주제를 섞으면 '이 문제엔 어떤 개념을 써야 하지?'를 스스로 고르게 돼서 실전 시험에 더 가까워져요.",
  },
  {
    start: "Spacing is not magic",
    translate:
      "spacing은 마법이 아니다. 계획이 필요하고, 이해를 대신하지 못한다. 처음부터 이해하지 못한 내용은 어떻게 일정을 짜든 잘 기억될 수 없다. 그래도 대부분의 학습자에게 가장 돈이 안 드는 개선은, 이미 공부에 쓰는 시간을 나눠 쓰는 것이다.",
    explain:
      "결론과 한계예요. spacing은 이해를 대신하지 못하니, 먼저 이해하고 그다음 나눠서 복습해야 해요. 그래도 공부 시간을 늘리지 않고 배치만 바꾸면 되니, 가장 쉽게 해 볼 수 있는 개선이라는 게 이 글의 마무리예요.",
  },
];

export function demoPassage(text: string, mode: "explain" | "translate", lang: "ko" | "en"): string {
  const hit = DEMO_PASSAGES.find((p) => text.startsWith(p.start));
  if (lang === "en") {
    return mode === "translate"
      ? "In demo mode the plain-English rewrite is only shown in Korean. Once the server is connected, every paragraph gets one."
      : "In demo mode this answer is only shown in Korean. Once the server is connected, every paragraph gets one.";
  }
  if (!hit) return "체험 모드에서는 본문 문단만 풀이와 번역이 준비돼 있어요.";
  return mode === "translate" ? hit.translate : hit.explain;
}
