// Hand-written recall review for the demo document, in the same shape the server
// makes with Claude. Used in demo mode, where answers are graded by keywords.
import type { RecallPlan } from "../../../supabase/functions/_shared/recall.ts";
import type { Lang } from "../../../supabase/functions/_shared/types.ts";

const TITLE = "Spacing Out Study Sessions";

const CLOZE = [
  [
    { sentence: "This habit feels productive, but it is one of the least efficient ways to learn.", answer: "least efficient", page: 1 },
    { sentence: "Forgetting is not a sign of a weak memory.", answer: "Forgetting", page: 1 },
    { sentence: "The question for learners is therefore not whether to review, but when.", answer: "when", page: 1 },
  ],
  [
    { sentence: "Two hours spread across four days usually beats two hours in a single evening, even though the effort is identical.", answer: "four days", page: 2 },
    { sentence: "First, a gap allows some forgetting to happen.", answer: "forgetting", page: 2 },
    { sentence: "Spacing works best when it is combined with retrieval practice, which means trying to recall the material from memory instead of simply rereading it.", answer: "retrieval practice", page: 2 },
    { sentence: "Rereading feels easier, but that feeling of fluency can be misleading.", answer: "fluency", page: 2 },
  ],
  [
    { sentence: "The massed group studies all 40 words in one 60-minute session on Monday.", answer: "massed group", page: 3 },
    { sentence: "In this example, the spaced group recalls 74% of the words on average, while the massed group recalls 52%.", answer: "74%", page: 3 },
    { sentence: "Right after studying, however, the massed group actually felt more confident.", answer: "more confident", page: 3 },
  ],
  [
    { sentence: "A useful rule of thumb is to review new material one day after first learning it, then after three days, then after a week.", answer: "three days", page: 4 },
    { sentence: "Twenty minutes of active recall is often worth more than an hour of passive reading.", answer: "active recall", page: 4 },
    { sentence: "Spacing is not magic.", answer: "magic", page: 4 },
  ],
];

type P = { cue: string; text: string; keywords: string[]; page: number; quote: string };

const POINTS: Record<Lang, P[][]> = {
  ko: [
    [
      { cue: "시험 전날 몰아서 읽는 cramming에 대해 이 글은 뭐라고 하나요?", text: "열심히 한 느낌은 들지만, 가장 비효율적인 공부법 중 하나라고 해요.", keywords: ["cramming|벼락치기|몰아서|전날|한 번에", "비효율|효율|inefficient|efficient|안 좋|나쁜|별로"], page: 1, quote: "it is one of the least efficient ways to learn" },
      { cue: "spacing effect는 어떤 현상인가요?", text: "한 번에 길게 보는 것보다, 시간 간격을 두고 여러 번 짧게 복습할 때 더 오래 기억하는 현상이에요.", keywords: ["나눠|나누|여러 번|간격|spread|several|분산", "오래|longer|long|기억"], page: 1, quote: "people remember information longer when they review" },
      { cue: "이 글은 잊어버리는 것(forgetting)을 어떻게 보나요?", text: "기억력이 나빠서가 아니라, 뇌가 중요해 보이지 않는 정보를 정리하는 자연스러운 과정이에요.", keywords: ["자연|정상|normal|natural|당연", "정리|clears|중요|important|버리"], page: 1, quote: "It is the normal way the brain clears out information" },
      { cue: "그래서 공부하는 사람에게 진짜 질문은 뭔가요?", text: "복습을 할지 말지가 아니라, 언제 복습할지예요.", keywords: ["언제|when|타이밍|시기|시점"], page: 1, quote: "not whether to review, but when" },
    ],
    [
      { cue: "spacing effect를 숫자 예로 설명하면?", text: "같은 2시간이라도 하루 저녁에 몰아서 하는 것보다 4일에 나눠서 하는 쪽이 보통 더 오래 남아요.", keywords: ["2시간|두 시간|two hours|같은 시간|total", "4일|나흘|four days|나눠|여러 날"], page: 2, quote: "Two hours spread across four days usually beats two hours" },
      { cue: "간격을 두면 왜 더 잘 기억되나요? (첫 번째 이유)", text: "조금 잊었다가 다시 떠올리려고 더 애쓰는 과정이 기억을 더 튼튼하게 만들어요.", keywords: ["잊|forget", "애쓰|노력|힘들|harder|effort|다시 떠올|rebuild", "튼튼|강해|오래|durable|strong"], page: 2, quote: "a gap allows some forgetting to happen" },
      { cue: "두 번째 이유는요?", text: "여러 날에 걸쳐 공부하면 내용이 서로 다른 context(상황)와 연결돼서, 나중에 떠올릴 길이 많아져요.", keywords: ["context|맥락|상황|환경", "다른 날|여러 날|different|날마다|요일|여러 번"], page: 2, quote: "links the material to different contexts" },
      { cue: "spacing과 같이 쓰면 가장 좋은 공부 방법은?", text: "retrieval practice(기억에서 꺼내 보기)예요. 다시 읽는 대신 책을 덮고 써 보거나 문제를 풀어요.", keywords: ["retrieval|인출|떠올|꺼내|기억해 내|recall|백지", "다시 읽|rereading|덮|문제|써|test"], page: 2, quote: "combined with retrieval practice" },
    ],
    [
      { cue: "예시 연구에서 두 그룹은 어떻게 공부했나요?", text: "둘 다 총 60분인데, massed 그룹은 월요일에 한 번에 60분, spaced 그룹은 월·수·금에 20분씩 세 번 했어요.", keywords: ["60분|60 minutes|한 시간|60", "20분|세 번|3번|three|월수금|월 수 금|나눠"], page: 3, quote: "three 20-minute sessions on Monday, Wednesday and Friday" },
      { cue: "일주일 뒤 깜짝 시험 결과는?", text: "spaced 그룹은 단어의 74%, massed 그룹은 52%를 기억했어요.", keywords: ["74", "52"], page: 3, quote: "the spaced group recalls 74% of the words on average" },
      { cue: "공부 직후에는 어느 그룹이 더 자신 있었나요?", text: "오히려 massed 그룹이 더 자신 있었어요. 몰아서 하면 다음 날 시험엔 도움이 되지만 일주일 안에 많이 사라져요.", keywords: ["massed|몰아서|한 번에|벼락|cramming", "자신|confident|확신|자신감"], page: 3, quote: "the massed group actually felt more confident" },
    ],
    [
      { cue: "복습 간격은 어떻게 잡으라고 하나요?", text: "처음 배운 다음 날, 3일 뒤, 일주일 뒤에 복습하고, 잘 떠올릴수록 다음 간격을 늘려요.", keywords: ["다음 날|하루|1일|one day|첫날", "3일|사흘|three days|삼일", "일주일|7일|week|한 주"], page: 4, quote: "one day after first learning it, then after three days" },
      { cue: "한 번 복습할 때는 어떻게 하라고 하나요?", text: "짧고 집중해서요. 20분 active recall이 1시간 그냥 읽기보다 나을 때가 많아요.", keywords: ["20분|짧게|짧|short|집중", "active recall|떠올|recall|기억해 내|인출|꺼내"], page: 4, quote: "Twenty minutes of active recall is often worth more" },
      { cue: "여러 주제를 섞어서 공부하면 왜 좋나요?", text: "문제마다 어떤 개념을 써야 하는지 스스로 골라야 해서 도움이 돼요.", keywords: ["섞|mix|여러 주제|다른 주제", "고르|골라|결정|decide|판단|구별"], page: 4, quote: "Mixing several topics in one session can also help" },
      { cue: "spacing의 한계는?", text: "계획이 필요하고, 이해를 대신하지는 못해요. 이해 안 된 내용은 아무리 나눠서 봐도 잘 기억되지 않아요.", keywords: ["계획|planning|plan", "이해|understanding|understand"], page: 4, quote: "it does not replace understanding" },
    ],
  ],
  en: [
    [
      { cue: "What does the paper say about cramming the night before?", text: "It feels productive, but it is one of the least efficient ways to learn.", keywords: ["cramming|night before|all at once|hours", "inefficient|efficient|bad|worst"], page: 1, quote: "it is one of the least efficient ways to learn" },
      { cue: "What is the spacing effect?", text: "People remember longer when they review in several short sessions spread over time.", keywords: ["spread|several|short sessions|spaced|gaps", "longer|long|remember"], page: 1, quote: "people remember information longer when they review" },
      { cue: "How does the paper see forgetting?", text: "Not as a weak memory, but as the normal way the brain clears out unimportant information.", keywords: ["normal|natural", "clear|important|unimportant"], page: 1, quote: "It is the normal way the brain clears out information" },
      { cue: "So what is the real question for learners?", text: "Not whether to review, but when.", keywords: ["when|timing"], page: 1, quote: "not whether to review, but when" },
    ],
    [
      { cue: "Give the paper's number example of spacing.", text: "Two hours spread across four days usually beats two hours in one evening.", keywords: ["two hours|2 hours|same time", "four days|4 days|spread"], page: 2, quote: "Two hours spread across four days usually beats two hours" },
      { cue: "Why does a gap help? (first reason)", text: "A little forgetting makes the brain work harder to rebuild the memory, which makes it last.", keywords: ["forget", "harder|effort|rebuild|work", "durable|stronger|last"], page: 2, quote: "a gap allows some forgetting to happen" },
      { cue: "And the second reason?", text: "Studying on different days links the material to different contexts, giving more ways to find it later.", keywords: ["context", "different days|different|days"], page: 2, quote: "links the material to different contexts" },
      { cue: "What works best together with spacing?", text: "Retrieval practice: recalling from memory instead of rereading.", keywords: ["retrieval|recall|test yourself", "reread|close the book|write|questions"], page: 2, quote: "combined with retrieval practice" },
    ],
    [
      { cue: "How did the two groups study?", text: "Both studied 60 minutes: massed in one session on Monday, spaced in three 20-minute sessions.", keywords: ["60 minutes|60|one hour", "20 minutes|20-minute|three|monday wednesday friday"], page: 3, quote: "three 20-minute sessions on Monday, Wednesday and Friday" },
      { cue: "What were the test results a week later?", text: "Spaced group 74%, massed group 52%.", keywords: ["74", "52"], page: 3, quote: "the spaced group recalls 74% of the words on average" },
      { cue: "Which group felt more confident right after studying?", text: "The massed group, even though it remembered less a week later.", keywords: ["massed|cramming", "confident|confidence"], page: 3, quote: "the massed group actually felt more confident" },
    ],
    [
      { cue: "When should you review?", text: "One day after learning, then after three days, then after a week, with longer gaps as recall succeeds.", keywords: ["one day|1 day|next day", "three days|3 days", "week|7 days"], page: 4, quote: "one day after first learning it, then after three days" },
      { cue: "How should one review session look?", text: "Short and focused: 20 minutes of active recall often beats an hour of passive reading.", keywords: ["20 minutes|short|focused", "active recall|recall"], page: 4, quote: "Twenty minutes of active recall is often worth more" },
      { cue: "Why mix several topics in one session?", text: "It forces you to decide which idea applies to each question.", keywords: ["mix|several topics|different topics", "decide|choose|which idea"], page: 4, quote: "Mixing several topics in one session can also help" },
      { cue: "What are the limits of spacing?", text: "It needs planning and does not replace understanding.", keywords: ["plan|planning", "understand|understanding"], page: 4, quote: "it does not replace understanding" },
    ],
  ],
};

const TITLES: Record<Lang, string[]> = {
  ko: ["Abstract · 1. Introduction", "2. What the spacing effect is", "3. A simple example study", "4. Practical advice · 5. Limits"],
  en: ["Abstract · 1. Introduction", "2. What the spacing effect is", "3. A simple example study", "4. Practical advice · 5. Limits"],
};

export function demoRecallPlan(lang: Lang): RecallPlan {
  return {
    title: TITLE,
    sections: TITLES[lang].map((title, s) => ({
      title,
      pages: [s + 1],
      cloze: CLOZE[s],
      points: POINTS[lang][s].map((p, i) => ({ id: `p${s}_${i}`, ...p })),
    })),
  };
}
