// Hand-written explanations for the demo document, in the same shape the server
// makes with Claude. Used when the app runs without a server (체험 모드).
import type { Lang, PageExplanation } from "../../../supabase/functions/_shared/types.ts";

type Both = Record<Lang, PageExplanation>;

export const DEMO_EXPLANATIONS: Both[] = [
  {
    ko: {
      importance: 4,
      gist: "시험 전날 몰아서 보는 cramming보다, 시간을 두고 여러 번 나눠 복습하는 게 더 오래 기억된다는 spacing effect를 소개해요.",
      simple:
        "많은 학생이 시험 전날 밤에 같은 노트를 몇 시간씩 읽어요. 열심히 한 느낌은 들지만, 이 글은 그게 가장 비효율적인 공부법 중 하나라고 말해요.\n\n대신 이 글이 소개하는 건 spacing effect(공부를 여러 번에 나눠서 하면 더 오래 기억하는 현상)예요. 한 번에 길게 보는 것보다, 짧게 여러 번 간격을 두고 보는 쪽이 오래 남아요.\n\nIntroduction에서는 먼저 '잊어버리는 건 기억력이 나빠서가 아니다'라고 해요. 뇌가 중요해 보이지 않는 정보를 정리하는 자연스러운 과정이에요. 그래서 진짜 질문은 '복습을 할까 말까'가 아니라 '언제 할까'예요.",
      context: "글 전체의 질문을 던지는 첫 페이지예요. 2쪽에서 spacing effect가 정확히 뭔지, 왜 효과가 있는지 설명해요.",
      example: "친구 전화번호를 한 자리에서 열 번 외우는 것보다, 아침·점심·저녁에 한 번씩 떠올려 보면 다음 주에도 기억나는 것과 비슷해요.",
      terms: [
        { term: "spacing effect", meaning: "같은 시간을 공부해도 여러 번에 나눠 하면 더 오래 기억하는 현상" },
        { term: "cramming", meaning: "시험 직전에 몰아서 하는 벼락치기" },
        { term: "review", meaning: "이미 배운 내용을 다시 보는 복습" },
      ],
      highlights: [
        { phrase: "people remember information longer when they review it in several short sessions spread over time", kind: "definition", note: "spacing effect의 정의예요. 글 전체가 이 한 문장을 풀어서 설명해요." },
        { phrase: "it is one of the least efficient ways to learn", kind: "claim", note: "벼락치기를 직접 비판하는 문장이에요. 이 글이 바꾸고 싶은 습관이에요." },
        { phrase: "The question for learners is therefore not whether to review, but when", kind: "claim", note: "이 글의 핵심 질문이에요. 다음 쪽부터 '언제'에 대한 답이 나와요." },
      ],
    },
    en: {
      importance: 4,
      gist: "The paper introduces the spacing effect: reviewing in several short sessions over time works better than cramming.",
      simple:
        "Many students read the same notes for hours the night before an exam. It feels productive, but the paper says it is one of the least efficient ways to learn.\n\nInstead, it introduces the spacing effect (you remember longer when you split your study into several sessions with gaps between them).\n\nThe introduction also says forgetting is normal. The brain clears out information that does not seem important. So the real question is not whether to review, but when.",
      context: "This first page sets up the question. Page 2 explains what the spacing effect is and why it works.",
      example: "If you try to remember a friend's phone number once in the morning, once at lunch and once at night, you will still know it next week.",
      terms: [
        { term: "spacing effect", meaning: "remembering longer when the same study time is split into several sessions" },
        { term: "cramming", meaning: "studying everything at once, right before a test" },
        { term: "review", meaning: "looking at material you have already learned again" },
      ],
      highlights: [
        { phrase: "people remember information longer when they review it in several short sessions spread over time", kind: "definition", note: "This defines the spacing effect. The whole paper explains this one sentence." },
        { phrase: "it is one of the least efficient ways to learn", kind: "claim", note: "A direct criticism of cramming, the habit the paper wants to change." },
        { phrase: "The question for learners is therefore not whether to review, but when", kind: "claim", note: "The paper's key question. The next pages answer 'when'." },
      ],
    },
  },
  {
    ko: {
      importance: 5,
      gist: "공부 시간이 같아도 간격을 두고 나누면 더 오래 기억되고, retrieval practice와 같이 하면 효과가 가장 커요.",
      simple:
        "spacing effect의 내용은 간단해요. 총 공부 시간이 같아도 여러 번에 나누고 사이에 쉬는 날을 두면 더 오래 기억돼요. 하루 저녁 두 시간보다, 나흘에 걸친 두 시간이 보통 더 나아요.\n\n왜 그럴까요? 이유는 두 가지예요. 첫째, 간격이 있으면 조금 잊어버려요. 그 상태에서 다시 떠올리려면 뇌가 더 애써야 하는데, 이 수고 덕분에 기억이 더 단단해져요. 둘째, 다른 날 공부하면 내용이 여러 context(공부할 때의 상황)와 연결돼서 나중에 꺼낼 길이 많아져요.\n\n마지막으로 spacing은 retrieval practice(책을 덮고 기억에서 꺼내 보는 연습)와 같이 할 때 가장 잘 통해요. 다시 읽기는 쉽게 느껴지지만, 그 '술술 읽히는 느낌'이 실제로 아는 것과는 다를 수 있다고 경고해요.",
      context: "1쪽의 '언제 복습할까'라는 질문에 대한 원리를 설명해요. 3쪽은 이 원리를 예시 연구로 보여 줘요.",
      example: "레시피를 한 번에 세 번 읽는 것보다, 오늘 읽고 이틀 뒤에 레시피 없이 기억나는 대로 써 보면 훨씬 오래 남아요. 조금 잊은 뒤에 애써 떠올리는 게 핵심이에요.",
      terms: [
        { term: "retrieval practice", meaning: "다시 읽는 대신 기억에서 내용을 직접 꺼내 보는 연습" },
        { term: "rereading", meaning: "같은 글을 다시 읽는 것. 편하지만 효과는 작아요" },
        { term: "fluency", meaning: "글이 술술 읽혀서 이미 안다고 느끼는 것 (실제 실력과 다를 수 있음)" },
        { term: "context", meaning: "공부할 때의 상황: 장소, 시간, 기분 같은 것" },
      ],
      highlights: [
        { phrase: "the same total study time produces better long-term memory when it is divided into separate sessions", kind: "definition", note: "spacing effect를 정확하게 정의한 문장이에요." },
        { phrase: "this extra effort makes the memory more durable", kind: "claim", note: "간격이 효과 있는 첫 번째 이유예요. '조금 잊었다가 애써 떠올리기'가 핵심이에요." },
        { phrase: "trying to recall the material from memory instead of simply rereading it", kind: "definition", note: "retrieval practice의 뜻이에요. spacing과 같이 해야 효과가 커져요." },
      ],
    },
    en: {
      importance: 5,
      gist: "The same study time works better when it is split into sessions with gaps, especially when combined with retrieval practice.",
      simple:
        "The spacing effect is simple: with the same total study time, splitting it into separate sessions with gaps gives better long-term memory. Two hours over four days usually beats two hours in one evening.\n\nThere are two reasons. First, a gap lets you forget a little. Rebuilding the memory then takes more effort, and that effort makes the memory stronger. Second, studying on different days links the material to different contexts, so you have more ways to find it later.\n\nSpacing works best with retrieval practice (recalling the material from memory instead of rereading). Rereading feels easy, but that easy feeling can be misleading.",
      context: "Page 1 asked when to review. This page explains the principle. Page 3 shows it with an example study.",
      example: "Read a recipe today, then two days later write it down from memory. You will remember it much longer than if you read it three times in a row.",
      terms: [
        { term: "retrieval practice", meaning: "recalling material from memory instead of reading it again" },
        { term: "rereading", meaning: "reading the same text again; easy but not very effective" },
        { term: "fluency", meaning: "the feeling that a text is easy, which can make you think you know it" },
        { term: "context", meaning: "the situation you study in: place, time, mood" },
      ],
      highlights: [
        { phrase: "the same total study time produces better long-term memory when it is divided into separate sessions", kind: "definition", note: "The exact definition of the spacing effect." },
        { phrase: "this extra effort makes the memory more durable", kind: "claim", note: "The first reason spacing works: forget a little, then work to recall." },
        { phrase: "trying to recall the material from memory instead of simply rereading it", kind: "definition", note: "What retrieval practice means. Spacing works best with it." },
      ],
    },
  },
  {
    ko: {
      importance: 4,
      gist: "가상의 예시에서, 나눠서 공부한 그룹은 일주일 뒤 단어를 74% 기억했고 몰아서 공부한 그룹은 52%였어요.",
      simple:
        "원리를 숫자로 보여 주는 쪽이에요. 페이지에도 적혀 있듯이 실제 연구가 아니라 이해를 돕기 위한 가상의 예시예요.\n\n학생 60명을 30명씩 두 그룹으로 나눠요. 두 그룹 모두 단어 40개를 총 60분 공부해요. massed group(몰아서 하는 그룹)은 월요일에 60분을 한 번에, spaced group(나눠서 하는 그룹)은 월·수·금에 20분씩 공부해요. 둘 다 flashcard로 스스로 시험을 봐요.\n\n일주일 뒤 깜짝 시험에서 spaced group은 74%, massed group은 52%를 기억했어요. 재미있는 건 공부 직후에는 massed group이 더 자신 있어 했다는 점이에요. 벼락치기는 다음 날 아침 시험에는 도움이 될 수 있지만, 일주일이면 많이 사라져요.",
      context: "2쪽에서 설명한 원리를 숫자로 보여 줘요. 4쪽은 이걸 실제 공부 계획에 어떻게 쓰는지 알려 줘요.",
      example: "새 학기에 친구 이름 30개를 첫날 한 번에 외운 사람보다, 첫날·셋째 날·다섯째 날에 짧게 다시 불러 본 사람이 2주 뒤에도 더 많이 기억해요.",
      terms: [
        { term: "massed group", meaning: "공부 시간을 한 번에 몰아서 쓴 그룹" },
        { term: "spaced group", meaning: "같은 시간을 여러 날에 나눠 쓴 그룹" },
        { term: "flashcard", meaning: "앞면에 문제, 뒷면에 답을 적은 카드" },
        { term: "recall", meaning: "기억에서 떠올려 맞히는 것" },
      ],
      highlights: [
        { phrase: "three 20-minute sessions on Monday, Wednesday and Friday", kind: "method", note: "spaced group의 공부 방법이에요. 총 시간은 massed group과 같은 60분이에요." },
        { phrase: "the spaced group recalls 74% of the words on average, while the massed group recalls 52%", kind: "result", note: "이 예시의 핵심 결과예요. 같은 시간을 썼는데 22%p 차이가 나요." },
        { phrase: "the massed group actually felt more confident", kind: "claim", note: "자신감과 실제 기억이 다를 수 있다는 점이에요. 2쪽의 fluency 경고와 이어져요." },
      ],
    },
    en: {
      importance: 4,
      gist: "In a made-up example, the group that spaced its study recalled 74% of the words a week later; the group that crammed recalled 52%.",
      simple:
        "This page shows the idea with numbers. As the page says, it is an imagined example, not a real study.\n\nSixty students are split into two groups of 30. Both study 40 words for 60 minutes in total. The massed group studies once for 60 minutes on Monday. The spaced group studies 20 minutes on Monday, Wednesday and Friday. Both use flashcards to test themselves.\n\nOne week later, the spaced group recalls 74% and the massed group 52%. Interestingly, right after studying, the massed group felt more confident. Cramming can help for a test the next morning, but much of it is gone within a week.",
      context: "It turns the principle from page 2 into numbers. Page 4 shows how to use it in a study plan.",
      example: "Someone who repeats 30 new classmates' names on day 1, day 3 and day 5 will remember more of them two weeks later than someone who memorised them all on day 1.",
      terms: [
        { term: "massed group", meaning: "the group that studied all at once" },
        { term: "spaced group", meaning: "the group that split the same time over several days" },
        { term: "flashcard", meaning: "a card with a question on the front and the answer on the back" },
        { term: "recall", meaning: "bringing something back from memory" },
      ],
      highlights: [
        { phrase: "three 20-minute sessions on Monday, Wednesday and Friday", kind: "method", note: "How the spaced group studied. The total time is the same 60 minutes." },
        { phrase: "the spaced group recalls 74% of the words on average, while the massed group recalls 52%", kind: "result", note: "The key result: same time, 22 points apart." },
        { phrase: "the massed group actually felt more confident", kind: "claim", note: "Feeling confident is not the same as remembering. This links to the warning on page 2." },
      ],
    },
  },
  {
    ko: {
      importance: 3,
      gist: "하루 뒤, 사흘 뒤, 일주일 뒤에 짧게 복습하라고 조언하고, spacing도 이해를 대신하지는 못한다고 정리해요.",
      simple:
        "4장은 바로 써먹을 수 있는 조언이에요. 처음 배운 다음 날 한 번, 사흘 뒤 한 번, 일주일 뒤 한 번 복습하라는 rule of thumb(대략 잘 맞는 경험 법칙)을 줘요. 잘 떠올릴수록 다음 간격을 더 길게 잡아도 돼요.\n\n또 짧게, 집중해서 하라고 해요. 20분 동안 active recall(보지 않고 떠올리기)을 하는 게 한 시간 동안 그냥 읽는 것보다 나을 때가 많아요. 여러 주제를 섞어 공부하면, 문제마다 어떤 개념을 써야 할지 스스로 판단하게 돼서 도움이 돼요.\n\n5장은 한계를 짚어요. spacing은 계획이 필요하고, 이해를 대신하지 못해요. 처음부터 이해 못 한 내용은 아무리 잘 나눠 봐도 기억에 남지 않아요. 그래도 대부분의 학생에게 가장 돈 안 드는 개선은, 이미 쓰고 있는 공부 시간을 나눠 쓰는 거예요.",
      context: "2쪽의 원리와 3쪽의 예시를 실제 공부 계획으로 바꾸는 마지막 쪽이에요. 글 전체의 결론이 여기 있어요.",
      example: "월요일에 배운 내용이면 화요일, 목요일, 다음 주 월요일에 15분씩 노트를 덮고 핵심을 써 보는 식이에요.",
      terms: [
        { term: "rule of thumb", meaning: "정확한 공식은 아니지만 대체로 잘 맞는 경험 법칙" },
        { term: "active recall", meaning: "보지 않고 스스로 떠올려 보는 공부법 (retrieval practice와 같은 뜻)" },
        { term: "passive reading", meaning: "떠올려 보지 않고 눈으로 읽기만 하는 것" },
      ],
      highlights: [
        { phrase: "review new material one day after first learning it, then after three days, then after a week", kind: "method", note: "바로 따라 할 수 있는 복습 일정이에요." },
        { phrase: "Twenty minutes of active recall is often worth more than an hour of passive reading", kind: "claim", note: "짧게 떠올려 보는 게 길게 읽기만 하는 것보다 낫다는 조언이에요." },
        { phrase: "material that was never understood cannot be remembered well", kind: "claim", note: "spacing의 한계예요. 먼저 이해가 돼야 기억도 남아요." },
      ],
    },
    en: {
      importance: 3,
      gist: "Review after one day, three days and a week, keep sessions short, and remember that spacing does not replace understanding.",
      simple:
        "Section 4 gives practical advice. A rule of thumb (a rough guide that usually works): review new material one day after learning it, then after three days, then after a week. When recall goes well, the next gap can be longer.\n\nKeep sessions short and focused. Twenty minutes of active recall is often worth more than an hour of just reading. Mixing topics also helps, because you have to decide which idea fits each question.\n\nSection 5 names the limits. Spacing needs planning and cannot replace understanding. But for most learners, the cheapest improvement is to spread out the hours they already study.",
      context: "The last page turns the principle (page 2) and the example (page 3) into a study plan. The paper's conclusion is here.",
      example: "If you learn something on Monday, spend 15 minutes on Tuesday, Thursday and next Monday writing the main points from memory.",
      terms: [
        { term: "rule of thumb", meaning: "a rough guide that usually works" },
        { term: "active recall", meaning: "bringing information back without looking (same as retrieval practice)" },
        { term: "passive reading", meaning: "reading without trying to recall anything" },
      ],
      highlights: [
        { phrase: "review new material one day after first learning it, then after three days, then after a week", kind: "method", note: "A review schedule you can follow straight away." },
        { phrase: "Twenty minutes of active recall is often worth more than an hour of passive reading", kind: "claim", note: "Short active recall beats long passive reading." },
        { phrase: "material that was never understood cannot be remembered well", kind: "claim", note: "The limit of spacing: you must understand first." },
      ],
    },
  },
];
