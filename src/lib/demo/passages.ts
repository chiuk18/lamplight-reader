// Complete hand-written paragraph-by-paragraph translations and tutor explanations
// for the entire 4-page demo paper (including headings + every body paragraph).
export const DEMO_PASSAGES: Array<{ start: string; translate: string; explain: string }> = [
  {
    start: "Spacing Out Study Sessions",
    translate: "공부 간격 벌리기: 짧게 반복하는 복습이 벼락치기를 이기는 이유",
    explain: "논문의 제목이에요. 핵심 주제인 '분산 학습(spacing)'이 한 번에 몰아 공부하는 벼락치기보다 왜 우월한지를 설명하는 글임을 한눈에 보여 줍니다.",
  },
  {
    start: "Demo document written",
    translate: "이 앱을 위해 쓴 체험용 문서입니다. 3장의 연구는 이해를 돕기 위해 구성한 예시입니다.",
    explain: "앱의 논문 번역·해설·백지복습 기능을 체험해 볼 수 있도록 구성된 샘플 문서 안내입니다.",
  },
  {
    start: "Abstract",
    translate: "초록 (Abstract)",
    explain: "논문 전체의 문제의식·핵심 주장·구성 순서를 한 문단으로 압축해 보여주는 요약 섹션입니다.",
  },
  {
    start: "Many students prepare",
    translate:
      "많은 학생이 시험 전날 밤 같은 노트를 몇 시간씩 반복해 읽으며 시험을 준비합니다. 이 습관은 생산적으로 느껴지지만, 실제로는 가장 비효율적인 학습법 중 하나입니다. 이 글에서는 '간격 효과(spacing effect)'를 설명합니다. 한 번의 긴 공부보다 시간 간격을 두고 여러 번 짧게 복습할 때 정보를 훨씬 오래 기억한다는 발견입니다. 간격 효과가 작동하는 원리를 짚고, 간단한 예시 연구를 살펴본 뒤, 바쁜 학습자를 위한 실용적인 조언을 제시합니다.",
    explain:
      "시험 전날 몰아서 읽는 벼락치기(cramming)는 효율이 가장 낮고, 같은 시간을 여러 번 나눠 복습하는 분산 학습(spacing)이 장기 기억에 압도적으로 유리하다는 핵심 주장을 제시합니다. 마지막 문장은 글 전체의 목차(원리 → 예시 → 실천법)를 미리 알려줍니다.",
  },
  {
    start: "1. Introduction",
    translate: "1. 서론 (Introduction)",
    explain: "왜 우리가 배운 내용을 자꾸 잊어버리는지, 망각을 바라보는 관점부터 바로잡으며 본론을 엽니다.",
  },
  {
    start: "Forgetting is not a sign",
    translate:
      "잊어버리는 것은 기억력이 나쁘다는 신호가 아닙니다. 중요해 보이지 않는 정보를 뇌가 정리하는 지극히 정상적인 방식입니다. 무언가를 한 번 읽으면 대부분은 며칠 안에 사라집니다. 하지만 같은 내용으로 돌아올 때마다 기억은 더 단단해지고 더 천천히 사라집니다. 따라서 학습자에게 진짜 중요한 질문은 '복습을 할지 말지'가 아니라 '언제 복습할지'입니다.",
    explain:
      "망각은 실패가 아니라 뇌의 자연스러운 정리 과정입니다. 핵심 결론은 '복습 여부'가 아니라 '복습 타이밍(when)'이 기억의 수명을 결정한다는 점입니다.",
  },
  {
    start: "2. What the spacing effect is",
    translate: "2. 간격 효과란 무엇인가",
    explain: "간격 효과의 정확한 정의와, 뇌과학·인지심리학적으로 왜 효과가 큰지 두 가지 메커니즘을 설명하는 핵심 장입니다.",
  },
  {
    start: "The spacing effect describes",
    translate:
      "간격 효과(spacing effect)는 단순한 패턴을 말합니다. 총 공부 시간이 똑같더라도, 사이에 간격을 둔 여러 번의 세션으로 나누면 장기 기억이 훨씬 좋아집니다. 똑같은 노력을 들여도 나흘에 걸쳐 나눠 한 두 시간이 하루 저녁에 몰아 한 두 시간보다 보통 더 뛰어납니다.",
    explain:
      "핵심 조건은 '총 공부 시간이 같다'는 점입니다. 더 오래 공부하라는 뜻이 아니라, 같은 2시간을 쪼개서 배치하기만 해도 장기 기억(long-term memory)이 극적으로 좋아집니다.",
  },
  {
    start: "Researchers explain this",
    translate:
      "연구자들은 이 현상을 두 가지 원리로 설명합니다. 첫째, 간격이 있으면 약간의 망각이 일어납니다. 조금 잊은 상태에서 다시 복습하면 뇌가 기억을 재구성하기 위해 더 많은 노력을 기울여야 하고, 바로 이 추가 노력이 기억을 훨씬 오래가게 만듭니다. 둘째, 서로 다른 날에 공부하면 내용이 다양한 맥락(context)과 연결되어 나중에 그 기억을 꺼낼 단서가 더 많아집니다.",
    explain:
      "분산 학습이 강한 두 가지 이유: ① 약간 잊었을 때 애써 떠올리는 '인출 노력' 자체가 기억을 강화하고, ② 다른 날·다른 환경(context)에서 공부할수록 기억을 꺼내는 '손잡이'가 늘어납니다.",
  },
  {
    start: "Spacing works best",
    translate:
      "간격 효과는 인출 연습(retrieval practice)과 함께할 때 가장 강력합니다. 인출 연습이란 단순히 다시 읽는 대신 기억 속에서 내용을 직접 떠올려 보려는 노력입니다. 책을 덮고 요점을 적어 보거나 연습 문제를 푸는 것이 모두 인출입니다. 눈으로 다시 읽는 것은 더 쉽게 느껴지지만, 그 '술술 읽히는 느낌(fluency)'은 알고 있다는 착각일 수 있습니다.",
    explain:
      "언제 공부할지(spacing)만큼 어떻게 공부할지(retrieval practice)가 중요합니다. 다시 읽을 때 술술 읽히는 유창성 착각(fluency illusion)에 속지 말고, 백지복습처럼 직접 떠올려 봐야 진짜 기억이 됩니다.",
  },
  {
    start: "3. A simple example study",
    translate: "3. 간단한 예시 연구",
    explain: "앞 장의 인지 원리가 실제 시험 점수 차이로 어떻게 나타나는지 구체적인 숫자로 보여주는 장입니다.",
  },
  {
    start: "To make the idea concrete",
    translate:
      "이 개념을 구체적으로 보여 주기 위해, 새 단어 40개를 외워야 하는 학생 60명의 학급을 상상해 봅시다. 학급은 30명씩 두 그룹으로 나뉘며, 두 그룹 모두 총 60분 동안 똑같이 공부합니다.",
    explain:
      "통제된 비교 실험 설정입니다. 단어 수(40개)와 총 공부 시간(60분)을 완전히 동일하게 맞춰서, 오직 '시간 배분 방식'만의 차이를 측정합니다.",
  },
  {
    start: "The massed group studies",
    translate:
      "집중 학습 그룹(massed group)은 월요일에 60분짜리 한 번의 세션으로 단어 40개를 모두 공부합니다. 분산 학습 그룹(spaced group)은 같은 단어를 월요일·수요일·금요일에 20분씩 세 번 나누어 공부합니다. 매 세션마다 두 그룹 모두 플래시카드를 사용해 스스로 시험을 봅니다.",
    explain:
      "공부 도구(플래시카드 자가 테스트)까지 동일하게 통제했습니다. 유일한 변수는 '월요일 60분 몰아치기' vs '월·수·금 20분씩 3회 분산' 하나뿐입니다.",
  },
  {
    start: "One week after the last",
    translate:
      "마지막 공부 일주일 뒤, 모든 학생이 같은 깜짝 시험을 봅니다. 이 예시에서 분산 학습 그룹은 평균 74%의 단어를 기억해 냈고, 집중 학습 그룹은 52%를 기억했습니다. 흥미롭게도 공부 직후에는 오히려 집중 학습 그룹이 더 큰 자신감을 보였습니다.",
    explain:
      "핵심 결과: 일주일 뒤 분산 그룹이 무려 22%p 더 높았습니다(74% vs 52%). 반대로 직후 자신감은 몰아치기 그룹이 더 높았는데, 이는 2장에서 경고한 '유창성 착각'을 숫자로 입증합니다.",
  },
  {
    start: "This pattern is typical",
    translate:
      "이런 패턴은 매우 전형적입니다. 벼락치기(cramming)는 바로 다음 날 아침 시험에는 도움이 될 수 있지만, 배운 내용의 상당 부분은 일주일 안에 사라집니다. 분산 학습은 하는 동안에는 더 느리고 어렵게 느껴지지만, 훨씬 더 많은 지식을 오래 남깁니다.",
    explain:
      "단기 암기(내일 시험)와 장기 기억(일주일·한 학기 뒤)의 차이를 정리합니다. 공부할 때 약간 벅차고 느리게 느껴지는 감각이 오히려 장기 기억이 쌓이고 있다는 좋은 신호입니다.",
  },
  {
    start: "4. Practical advice",
    translate: "4. 실전 적용 조언",
    explain: "이론을 실제 일상 공부 스케줄에 바로 적용할 수 있는 구체적 행동 지침 3가지를 제시하는 마무리 장입니다.",
  },
  {
    start: "Start reviewing early",
    translate:
      "일찍 복습을 시작하세요. 유용한 경험 법칙(rule of thumb)은 새 내용을 배운 하루 뒤, 그다음 사흘 뒤, 그다음 일주일 뒤에 복습하는 것입니다. 성공적으로 떠올릴 때마다 다음 복습 간격을 점차 더 길게 늘려도 됩니다.",
    explain:
      "가장 실용적인 복습 주기 공식: 1일 → 3일 → 7일 → 점진적 확장. 바로 이 앱의 플래시카드 간격 반복(SRS) 알고리즘이 자동으로 계산해 주는 원리입니다.",
  },
  {
    start: "Keep sessions short",
    translate:
      "공부 세션은 짧고 집중도 높게 유지하세요. 20분의 능동적 회상(active recall)이 한 시간의 수동적 읽기(passive reading)보다 훨씬 값진 경우가 많습니다. 한 번에 여러 주제를 섞어 공부(interleaving)하는 것도 도움이 되는데, 각 문제에 어떤 개념을 적용해야 할지 스스로 판단하게 만들기 때문입니다.",
    explain:
      "시간의 길이보다 '능동적 인출(active recall)'의 밀도가 핵심입니다. 한 가지 주제만 기계적으로 반복하기보다 여러 주제를 섞어(interleaving) 푸는 편이 실전 응용력을 키웁니다.",
  },
  {
    start: "5. Limits and conclusion",
    translate: "5. 한계점과 결론",
    explain: "분산 학습의 한계와 핵심 원칙(이해 선행 후 분산 복습)을 정리하며 논문을 마무리하는 결론 장입니다.",
  },
  {
    start: "Spacing is not magic",
    translate:
      "분산 학습은 마법이 아닙니다. 계획이 필요하며, 내용 이해 자체를 대신해 주지는 못합니다. 애초에 이해하지 못한 내용은 아무리 일정을 잘 짜도 기억에 남지 않습니다. 그럼에도 대부분의 학습자에게 가장 비용이 적게 드는 개선책은, 이미 공부에 쓰고 있는 시간을 그저 나누어 배치하는 것입니다.",
    explain:
      "논문의 균형 잡힌 결론과 한계점입니다. '이해가 선행된 뒤 분산 복습'이 원칙이며, 추가 시간을 들이지 않고 배치만 바꿔도 가장 가성비 높게 학습 효율을 높일 수 있다는 메시지로 마무리합니다.",
  },
];

export function demoPassage(text: string, mode: "explain" | "translate", lang: "ko" | "en"): string {
  const clean = text.trim();
  const hit = DEMO_PASSAGES.find((p) => clean.toLowerCase().startsWith(p.start.toLowerCase()));
  if (lang === "en") {
    return mode === "translate"
      ? clean
      : hit
        ? `Key takeaway: ${hit.explain}`
        : "Connect Supabase + Claude for full English plain-language rewrites of every paragraph.";
  }
  if (!hit) {
    return mode === "translate"
      ? clean
      : "이 문단의 핵심 내용을 원문 맥락과 함께 정리해 보세요.";
  }
  return mode === "translate" ? hit.translate : hit.explain;
}
