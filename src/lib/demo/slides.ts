import type { RecallPlan } from "../../../supabase/functions/_shared/recall.ts";
import type { DocMap, Lang, PageExplanation, PageTranslation, TextItem } from "../../../supabase/functions/_shared/types.ts";

export const DEMO_SLIDES_ID = "demo-bonds-slides";

export interface DemoSlidePage {
  page_no: number;
  width: number;
  height: number;
  text: string;
  items: TextItem[];
}

export const SLIDE_DOC_MAP: DocMap = {
  title: "Valuing Bonds & Yield Curves (재무관리 강의 슬라이드)",
  summary:
    "University corporate finance lecture slides explaining coupon bond cash flows, pull-to-par & sawtooth price dynamics over time, yield to maturity (YTM) and interest-rate sensitivity, and credit spreads across corporate yield curves.",
  outline: [
    { page: 1, heading: "1. Cash Flows of a Coupon Bond" },
    { page: 2, heading: "2. The Effect of Time on Bond Prices" },
    { page: 3, heading: "3. Yield to Maturity & Interest Rate Risk" },
    { page: 4, heading: "4. Corporate Yield Curves by Credit Rating" },
  ],
  snippets: [
    "Cash Flows of a Coupon Bond: 5-year, $1,000 face value bond, 7% annual coupon rate paid semiannually ($35 every 6 months, $1,035 at year 5).",
    "The Effect of Time on Bond Prices: Sawtooth dirty price pattern and Pull to Par convergence to 100% of face value at maturity.",
    "Yield to Maturity (YTM) & Interest Rate Risk: Bond pricing equation, inverse price-yield relationship, and longer maturity rate sensitivity.",
    "Corporate Yield Curves by Credit Rating: Treasury vs AAA vs BBB yield curves and Credit Spread (+2.35% at 20-year maturity).",
  ],
};

export const SLIDE_PAGES: DemoSlidePage[] = [
  {
    page_no: 1,
    width: 1280,
    height: 960,
    text: [
      "Cash Flows of a Coupon Bond",
      "5-year, $1,000 face value (par) bond",
      "7% annual coupon rate, paid semiannually",
      "Investors receive fixed coupons plus principal at maturity",
      "CPN = (Coupon Rate × Face Value) / Number of Coupon Payments per Year",
      "Notice: What is the bond's price today? Depends on the market yield (YTM).",
    ].join("\n"),
    items: [
      { s: "Cash Flows of a Coupon Bond", x: 0.043, y: 0.046, w: 0.56, h: 0.042, eol: true },
      { s: "5-year, $1,000 face value (par) bond", x: 0.068, y: 0.135, w: 0.39, h: 0.025, eol: true },
      { s: "7% annual coupon rate, paid semiannually", x: 0.068, y: 0.185, w: 0.45, h: 0.025, eol: true },
      { s: "Investors receive fixed coupons plus principal at maturity", x: 0.068, y: 0.235, w: 0.60, h: 0.025, eol: true },
      { s: "CPN = (Coupon Rate × Face Value) / Number of Coupon Payments per Year", x: 0.072, y: 0.734, w: 0.74, h: 0.025, eol: true },
      { s: "Notice: What is the bond's price today? Depends on the market yield (YTM).", x: 0.072, y: 0.786, w: 0.66, h: 0.024, eol: true },
    ],
  },
  {
    page_no: 2,
    width: 1280,
    height: 960,
    text: [
      "The Effect of Time on Bond Prices",
      "10% Coupon Bond (Premium)",
      "5% Coupon Bond (Par, YTM = 5%)",
      "3% Coupon Bond (Discount)",
      "Zero-Coupon Bond",
      "Pull to Par (100%)",
    ].join("\n"),
    items: [
      { s: "The Effect of Time on Bond Prices", x: 0.043, y: 0.046, w: 0.62, h: 0.042, eol: true },
      { s: "10% Coupon Bond (Premium)", x: 0.20, y: 0.29, w: 0.28, h: 0.024, eol: true },
      { s: "5% Coupon Bond (Par, YTM = 5%)", x: 0.24, y: 0.425, w: 0.34, h: 0.024, eol: true },
      { s: "3% Coupon Bond (Discount)", x: 0.24, y: 0.585, w: 0.28, h: 0.024, eol: true },
      { s: "Zero-Coupon Bond", x: 0.24, y: 0.735, w: 0.22, h: 0.024, eol: true },
      { s: "Pull to Par (100%)", x: 0.72, y: 0.238, w: 0.17, h: 0.024, eol: true },
    ],
  },
  {
    page_no: 3,
    width: 1280,
    height: 960,
    text: [
      "Yield to Maturity (YTM) & Interest Rate Risk",
      "P = CPN / (1+y) + CPN / (1+y)² + ··· + (CPN + FV) / (1+y)ⁿ",
      "Price (P) and YTM (y) move in opposite directions",
      "Discount bond: Coupon Rate < YTM → P < FV",
      "Premium bond: Coupon Rate > YTM → P > FV",
      "Longer maturity = higher rate sensitivity",
      "Quick Check Example: 1-Year Zero-Coupon Bond, Face Value = $1,000, Market Price today = $952.38, YTM = ($1,000 / $952.38) - 1 = 5.00%.",
    ].join("\n"),
    items: [
      { s: "Yield to Maturity (YTM) & Interest Rate Risk", x: 0.043, y: 0.046, w: 0.74, h: 0.042, eol: true },
      { s: "P = CPN / (1+y) + CPN / (1+y)² + ··· + (CPN + FV) / (1+y)ⁿ", x: 0.074, y: 0.21, w: 0.78, h: 0.028, eol: true },
      { s: "Price (P) and YTM (y) move in opposite directions", x: 0.068, y: 0.338, w: 0.46, h: 0.024, eol: true },
      { s: "Discount bond: Coupon Rate < YTM → P < FV", x: 0.068, y: 0.393, w: 0.44, h: 0.024, eol: true },
      { s: "Premium bond: Coupon Rate > YTM → P > FV", x: 0.068, y: 0.448, w: 0.44, h: 0.024, eol: true },
      { s: "Longer maturity = higher rate sensitivity", x: 0.068, y: 0.503, w: 0.40, h: 0.024, eol: true },
      { s: "Quick Check Example: 1-Year Zero-Coupon Bond, Face Value = $1,000, Market Price today = $952.38, YTM = ($1,000 / $952.38) - 1 = 5.00%.", x: 0.072, y: 0.66, w: 0.43, h: 0.026, eol: true },
    ],
  },
  {
    page_no: 4,
    width: 1280,
    height: 960,
    text: [
      "Corporate Yield Curves by Credit Rating",
      "Credit Spread (+2.35%)",
      "Corporate BBB (Higher Default Risk)",
      "Corporate AAA (Prime Investment Grade)",
      "Government Treasury (Risk-Free Benchmark)",
    ].join("\n"),
    items: [
      { s: "Corporate Yield Curves by Credit Rating", x: 0.043, y: 0.046, w: 0.72, h: 0.042, eol: true },
      { s: "Credit Spread (+2.35%)", x: 0.67, y: 0.35, w: 0.2, h: 0.024, eol: true },
      { s: "Corporate BBB (Higher Default Risk)", x: 0.53, y: 0.60, w: 0.32, h: 0.022, eol: true },
      { s: "Corporate AAA (Prime Investment Grade)", x: 0.53, y: 0.65, w: 0.35, h: 0.022, eol: true },
      { s: "Government Treasury (Risk-Free Benchmark)", x: 0.53, y: 0.70, w: 0.37, h: 0.022, eol: true },
    ],
  },
];

export const SLIDE_EXPLANATIONS: Record<number, Record<Lang, PageExplanation>> = {
  1: {
    ko: {
      importance: 5,
      gist: "이표채(Coupon Bond)는 만기 전까지 정해진 이자($35)를 주기적으로 받고, 마지막 만기 시점에 이자와 원금($1,000)을 한꺼번에 돌려받는 구조예요.",
      visualGuide:
        "표와 화살표 타임라인을 함께 보세요. 가로축은 0.5년(6개월) 단위 시간이고, 파란 화살표 9개는 6개월마다 들어오는 고정 이자 $35를 뜻해요. 마지막 5년차(Year 5)만 주황색 화살표가 유독 크고 노란 칸($1,035)으로 강조되어 있는데, 마지막 이자 $35에 원금 $1,000이 한꺼번에 더해지기 때문이에요.",
      hiddenLogic:
        "슬라이드에는 '7% coupon rate'라고만 적혀 있는데 표에는 왜 $70가 아니라 $35가 찍혔을까요? 교수님이 생략한 핵심은 '연이율(annual) 표기 관행'이에요. 채권 이자율은 항상 연 단위로 표시하지만, 실제 지급이 semiannual(반기, 연 2회)이면 2로 나눠서 6개월마다 $35씩 총 10번 받게 돼요. 또 Year 0 칸이 비어 있는 이유는, 오늘 채권을 얼마에 살지(Price)는 이자율 7%가 아니라 시장 금리(YTM)에 따라 달라지기 때문이에요.",
      formulaSteps:
        "① 1년 이자 총액 = 액면가 $1,000 × 연 7% = $70\n② 반기 지급(연 2회)이므로 1회 이자 CPN = $70 ÷ 2 = $35\n③ 총 지급 횟수 = 5년 × 연 2회 = 10회 (0.5년, 1년 … 5년)\n④ 만기(5년차) 현금흐름 = 마지막 이자 $35 + 원금 $1,000 = $1,035",
      examPoint:
        "시험 단골 함정: 'semiannual' 조건을 놓쳐서 CPN을 $70로 계산하거나 지급 횟수 n을 5로 넣는 실수가 가장 많아요. 반기 지급이면 CPN은 ÷2, 기간 n은 ×2, 할인율 YTM도 ÷2를 반드시 맞춰야 해요!",
      simple:
        "이 슬라이드는 채권(Bond)을 샀을 때 앞으로 내 통장에 언제 얼마가 들어오는지(Cash Flow)를 한눈에 보여줘요. 채권은 쉽게 말해 기업이나 정부에 돈을 빌려주고 받는 차용증이에요.\n\n약속된 조건은 딱 세 가지예요: 원금(Face Value = $1,000), 연 이자율(Coupon Rate = 7%), 그리고 만기(5년). 이 조건은 채권이 발행되는 순간 고정되기 때문에, 앞으로 시장 금리가 오르든 내리든 내 통장에 들어오는 현금흐름($35 × 9번 + $1,035)은 절대 바뀌지 않아요.\n\n대신 아래쪽 파란 박스가 던지는 질문이 핵심이에요. '그럼 이 약속을 오늘 얼마에 사야 적당할까?' 이 질문이 바로 다음 슬라이드(2~3쪽)에서 배울 채권 가격과 YTM으로 이어져요.",
      context:
        "채권 가치평가의 출발점이에요. 여기서 확정한 현금흐름($35와 $1,035)을 3쪽의 공식으로 현재가치(Present Value)로 할인해 오늘 가격을 구하게 돼요.",
      example:
        "친구에게 100만 원을 5년간 빌려주면서 '6개월마다 이자 3만 5천 원씩 주고, 5년 뒤 마지막 날엔 이자 3만 5천 원과 원금 100만 원을 같이 갚아줘'라고 계약서를 쓴 것과 똑같아요.",
      terms: [
        { term: "Face Value (Par Value)", meaning: "액면가. 만기일에 돌려받기로 약속된 원금(보통 $1,000)." },
        { term: "Coupon Rate", meaning: "표면이자율. 액면가 기준으로 매년 지급하는 약속된 이자 비율." },
        { term: "Semiannual", meaning: "반기 지급(연 2회). 미국·호주 등 대부분 회사채·국채의 표준 지급 방식." },
        { term: "Maturity", meaning: "만기. 마지막 이자와 원금을 모두 상환받고 계약이 끝나는 시점." },
      ],
      highlights: [
        {
          phrase: "7% annual coupon rate, paid semiannually",
          kind: "method",
          note: "연 7%를 연 2회 나눠 지급하므로 6개월마다 $35씩 총 10회 수령한다는 뜻이에요.",
        },
        {
          phrase: "CPN = (Coupon Rate × Face Value) / Number of Coupon Payments per Year",
          kind: "definition",
          note: "매 회차 받는 쿠폰 이자액을 구하는 핵심 공식이에요.",
        },
      ],
    },
    en: {
      importance: 5,
      gist: "A coupon bond pays fixed periodic interest ($35 every 6 months) and returns the full principal ($1,000) together with the final coupon ($1,035) at maturity.",
      visualGuide:
        "Read the table and timeline together: each blue arrow marks a fixed $35 coupon every 0.5 years, while the tall amber arrow at Year 5 ($1,035) combines the final $35 coupon plus the $1,000 face value repayment.",
      hiddenLogic:
        "Why is each payment $35 instead of $70 when the coupon rate is 7%? Coupon rates are always quoted annually, so 'semiannual' means dividing the annual $70 coupon by 2 across 10 periods. Year 0 is blank because today's purchase price depends on market yield (YTM), not the coupon rate alone.",
      formulaSteps:
        "1) Annual coupon = $1,000 × 7% = $70\n2) Semiannual coupon (CPN) = $70 / 2 = $35\n3) Total periods = 5 years × 2 = 10 payments\n4) Year 5 total cash flow = $35 coupon + $1,000 face value = $1,035",
      examPoint:
        "Classic exam trap: forgetting to halve the annual coupon AND double the number of periods when coupons are paid semiannually.",
      simple:
        "This slide maps out the exact cash flows promised by a 5-year, $1,000 bond with a 7% semiannual coupon. Once issued, these dollar payouts never change even if market interest rates move.\n\nNotice the teaser at the bottom: knowing the cash flows is step one; pricing them today requires the market yield (YTM), covered on slide 3.",
      context: "Sets up the fixed cash-flow timeline that slide 3 discounts into today's bond price.",
      example: "Lending a friend $1,000 for 5 years where they pay you $35 every 6 months and return $1,035 on the final day.",
      terms: [
        { term: "Face Value (Par)", meaning: "Principal amount repaid at maturity (typically $1,000)." },
        { term: "Coupon Rate", meaning: "Stated annual interest rate paid as a percentage of face value." },
        { term: "Semiannual", meaning: "Paid twice per year (every 6 months)." },
      ],
      highlights: [
        { phrase: "7% annual coupon rate, paid semiannually", kind: "method", note: "Halves the annual coupon to $35 and doubles the payment count to 10." },
      ],
    },
  },
  2: {
    ko: {
      importance: 5,
      gist: "시장 금리(YTM=5%)가 변하지 않아도 시간이 흘러 만기에 가까워지면, 모든 채권 가격은 톱니 모양을 그리며 액면가(100%)로 수렴해요(Pull to Par).",
      visualGuide:
        "이 그래프는 시험에 정말 자주 나오는데 두 가지 패턴만 읽으면 완벽히 이해돼요!\n1) 전체 추세(회색 실선): 가로축은 경과 시간(0→30년), 세로축은 액면가 대비 가격(%)이에요. 시장 금리가 5%일 때, 이자를 10%나 주는 파란 채권(Premium)은 177%에서 출발해 점점 내려가고, 3%만 주는 노란 채권(Discount)과 무이표채(보라색)는 100% 아래에서 출발해 점점 올라가서, 결국 30년차 만기에 4개 선이 모두 100%(주황 점)에서 만나요!\n2) 왜 톱니바퀴(Sawtooth)처럼 들쑥날쑥할까? 이자 지급일이 다가올수록 '곧 받을 이자(경과이자)'가 가격에 쌓여 비스듬히 올라갔다가, 이자를 딱 지급하는 날 그만큼 가격이 수직으로 뚝 떨어지기 때문이에요. 이자가 없는 보라색 Zero-Coupon 채권만 톱니가 전혀 없이 매끈한 곡선인 걸 확인해 보세요!",
      hiddenLogic:
        "슬라이드엔 제목과 그래프만 덩그러니 있고 설명이 한 줄도 없어요! 숨은 논리는 이거예요: 시장 이자가 5%인데 10% 이자를 주는 채권이 비싼(Premium) 이유는 '남들보다 매년 5%씩 더 받는 보너스' 때문이죠. 그런데 만기가 다가올수록 그 보너스를 받을 수 있는 남은 횟수가 점점 줄어들어요. 그러니 비싸게 살 이유도 사라져 가격이 100%로 떨어지는 거예요. 반대로 3% 할인채(Discount)는 싸게 샀지만 만기엔 무조건 100%를 돌려받으니 시간이 갈수록 가격이 100%로 올라가요.",
      formulaSteps:
        "• 시장 금리(YTM) = 5% 고정 가정\n• 10% 채권(Coupon > YTM): Premium(할증) → 177%에서 만기 시 100%로 하락\n• 5% 채권(Coupon = YTM): Par(액면) → 매년 100% 유지(이자 직전만 105%)\n• 3% & 0% 채권(Coupon < YTM): Discount(할인) → 만기 시 100%로 상승\n• 톱니 낙폭 크기 = 지급되는 쿠폰 이자액(10%채권 톱니가 3%채권보다 3배 이상 큼)",
      examPoint:
        "교수님 단골 질문: 'Zero-Coupon Bond 곡선에만 왜 톱니 모양이 없는가?' → 중간에 지급하는 쿠폰 이자가 0원이라 이자락(가격 급락)이 발생하지 않기 때문이에요!",
      simple:
        "이 슬라이드는 '시장 금리가 그대로여도 시간만 흐르면 채권 가격이 어떻게 변하는가'를 한 장의 그래프로 압축했어요.\n\n핵심 개념은 딱 두 단어예요: Pull to Par(액면가 수렴). 만기 날이 되면 채권 발행자는 무조건 액면가 100%만 갚아주기 때문에, 처음에 177%에 거래되던 비싼 채권도, 23%에 거래되던 초저가 무이표채도 만기 직전엔 결국 100%로 모여들어요.\n\n또 하나 기억할 점은 파란색·빨간색·노란색 선이 지그재그 톱니 모양을 그리는 이유예요. 실제 거래 가격(Dirty Price)에는 다음 이자일까지 쌓인 경과이자가 포함돼서 올라갔다가, 이자가 통장에 꽂히는 순간 그만큼 가격이 떨어지는 거예요.",
      context:
        "1쪽에서 정의한 쿠폰 이자가 시간에 따라 채권 가격에 어떤 흔적(톱니)을 남기는지 시각적으로 보여주며, 3쪽의 할인채/할증채 공식으로 바로 연결돼요.",
      example:
        "만기 때 무조건 100만 원을 주는 상품권을 생각해 보세요. 지금 80만 원에 샀든 120만 원에 샀든, 교환 날짜가 내일로 다가오면 누구나 딱 100만 원 근처로 거래하게 되는 것과 같아요.",
      terms: [
        { term: "Pull to Par", meaning: "만기가 다가올수록 할인채·할증채 모두 가격이 액면가(100%)로 수렴하는 현상." },
        { term: "Premium Bond", meaning: "표면이자율이 시장금리보다 높아 액면가보다 비싸게(100% 초과) 거래되는 채권." },
        { term: "Discount Bond", meaning: "표면이자율이 시장금리보다 낮아 액면가보다 싸게(100% 미만) 거래되는 채권." },
        { term: "Zero-Coupon Bond", meaning: "중간 이자 없이 할인된 가격에 사서 만기에 액면가만 받는 무이표채." },
      ],
      highlights: [
        { phrase: "Pull to Par (100%)", kind: "result", note: "만기 시점에는 모든 채권 가격이 액면가 100%로 수렴한다는 핵심 법칙이에요." },
        { phrase: "Zero-Coupon Bond", kind: "example", note: "쿠폰 지급이 없어 톱니 모양 없이 매끈하게 상승하는 대조군이에요." },
      ],
    },
    en: {
      importance: 5,
      gist: "Even when market yields stay fixed at 5%, every bond's price converges toward 100% of face value at maturity (Pull to Par), with coupon payments creating a sawtooth pattern.",
      visualGuide:
        "Look for two patterns: (1) All four curves converge to the orange dot at 100% at Year 30—10% premium bonds fall toward 100 while 3% and zero-coupon discount bonds rise toward 100. (2) Each sawtooth jump is accrued interest building up before a coupon date, followed by a sudden vertical drop right when the coupon is paid—which is why the zero-coupon curve has NO teeth.",
      hiddenLogic:
        "A 10% bond trades above par only because of its extra +5% annual coupons over the 5% market rate. As maturity nears, fewer extra coupons remain, so its premium shrinks to zero at Year 30.",
      formulaSteps:
        "At constant YTM = 5%: Coupon > YTM → Premium (>100) falls to 100; Coupon < YTM → Discount (<100) rises to 100; Sawtooth drop size equals the coupon amount.",
      examPoint: "Exam favorite: Why is the zero-coupon line smooth while coupon bonds have a sawtooth shape? No interim coupon drops!",
      simple:
        "This chart isolates the pure effect of passing time on bond prices assuming YTM stays constant at 5%. All bonds are pulled to par (100%) by maturity.\n\nNotice also that higher-coupon bonds have taller sawtooth jumps because each coupon drop is larger.",
      context: "Visually bridges slide 1's fixed coupons and slide 3's formal pricing equation.",
      example: "A voucher redeemable for $100 next year may trade at $90 today, but one day before redemption it trades right near $100.",
      terms: [
        { term: "Pull to Par", meaning: "Convergence of a bond's market price to its face value as maturity approaches." },
        { term: "Premium Bond", meaning: "Bond trading above face value because its coupon exceeds YTM." },
      ],
      highlights: [
        { phrase: "Pull to Par (100%)", kind: "result", note: "Core takeaway: all bonds converge to 100% of face value at maturity." },
      ],
    },
  },
  3: {
    ko: {
      importance: 5,
      gist: "채권 가격은 미래 현금흐름의 현재가치 합이므로, 시장 금리(YTM)가 오르면 채권 가격은 반대로 떨어지며 만기가 길수록 하락 폭이 훨씬 커요.",
      visualGuide:
        "오른쪽 아래 그래프를 꼭 보세요! 가로축은 시장 금리(YTM %), 세로축은 채권 가격($)이에요. 두 선 모두 오른쪽 아래로 내려가는 우하향 곡선(금리↑ → 가격↓)인데, 주황색 '20년 만기 장기채'가 파란색 '3년 만기 단기채'보다 훨씬 가파르게 꺾여 있죠? 금리가 똑같이 1% 올라도 장기채 투자자가 훨씬 큰 가격 손실을 입는다는 뜻(금리 위험 = Interest Rate Risk)이에요.",
      hiddenLogic:
        "왜 금리가 오르면 기존 채권 가격이 떨어질까요? 공식을 외우기 전에 직관으로 이해하세요! 내가 연 5% 주는 채권을 들고 있는데, 오늘 은행/시장이 새 채권에 연 7%를 주기 시작했어요. 그럼 누가 내 5%짜리 헌 채권을 제값($1,000) 주고 사겠어요? 내 채권을 팔려면 가격을 깎아줘서(할인, $934.58) 새 투자자도 결국 7% 수익을 얻게 맞춰줘야 해요! 그리고 만기가 20년이나 남았으면 '손해 보는 2% 차이'를 20년 동안이나 감수해야 하니 가격을 훨씬 더 크게 깎아야 하는 거예요.",
      formulaSteps:
        "① 채권 가격 공식: P = CPN/(1+y) + CPN/(1+y)² + … + (CPN+FV)/(1+y)ⁿ\n   • P = 오늘 채권 가격, CPN = 회당 이자, FV = 액면가, y = 만기수익률(YTM), n = 남은 기간\n   • y가 분모에 있으므로 y가 커지면(금리 상승) P는 무조건 작아짐!\n② 왼쪽 파란 박스 예제 풀이:\n   • 1년 뒤 $1,000을 주는 무이표채를 오늘 $952.38에 매수\n   • YTM = ($1,000 ÷ $952.38) − 1 = 1.05 − 1 = 5.00%\n   • 만약 시장 금리(YTM)가 7%로 오르면? P = $1,000 ÷ 1.07 = $934.58로 하락!",
      examPoint:
        "핵심 암기 공식: Coupon Rate < YTM이면 Discount(P < FV), Coupon Rate > YTM이면 Premium(P > FV). 그리고 '만기가 길수록(Longer maturity) + 쿠폰이 낮을수록(Lower coupon)' 금리 변동에 따른 가격 민감도가 커요!",
      simple:
        "이 슬라이드는 채권 파트의 심장인 '가격-수익률 반비례 법칙'과 '금리 위험(Interest Rate Risk)'을 공식과 그래프로 동시에 정리해 줘요.\n\n채권의 가격(P)은 1쪽에서 확인한 모든 미래 현금흐름을 시장의 요구수익률(YTM, y)로 할인해서 더한 값이에요. y가 분모에 들어가 있기 때문에 시장 금리가 오르면 채권 가격은 즉각 떨어지고, 금리가 내리면 가격은 올라가요.\n\n특히 만기(n)가 길수록 분모의 (1+y)ⁿ 거듭제곱 효과가 눈덩이처럼 커지기 때문에, 20년 장기채는 금리 변동에 훨씬 민감하게 출렁여요.",
      context:
        "1~2쪽의 현금흐름과 가격 움직임을 수학 공식으로 완성했고, 이제 4쪽에서는 '왜 기업마다 요구하는 YTM(y) 자체가 다른지(신용위험)'로 넘어가요.",
      example:
        "시중 예금 금리가 3%일 때 5%짜리 고정 적금 통장은 프리미엄을 주고라도 사고 싶지만, 시중 금리가 7%로 뛰면 5% 고정 통장은 오히려 손해라서 싸게 팔아야만 거래되는 것과 똑같아요.",
      terms: [
        { term: "Yield to Maturity (YTM)", meaning: "만기수익률. 오늘 시장 가격에 채권을 사서 만기까지 보유할 때 얻는 연평균 수익률." },
        { term: "Interest Rate Risk", meaning: "시장 금리 변동에 따라 보유 중인 채권 가격이 출렁이는 위험." },
        { term: "Present Value", meaning: "미래에 받을 돈을 할인율로 나눠 계산한 오늘 시점의 가치." },
      ],
      highlights: [
        { phrase: "Price (P) and YTM (y) move in opposite directions", kind: "claim", note: "채권 투자의 제1원칙: 금리와 채권 가격은 항상 반대로 움직여요." },
        { phrase: "Longer maturity = higher rate sensitivity", kind: "result", note: "만기가 길수록 분모의 거듭제곱 효과로 금리 변동 시 가격 변동폭이 훨씬 커져요." },
      ],
    },
    en: {
      importance: 5,
      gist: "Because bond price equals discounted future cash flows, price and YTM move inversely—and longer-maturity bonds react far more steeply to rate shifts.",
      visualGuide:
        "In the bottom-right chart, both curves slope downward (higher YTM → lower price), but the amber 20-year bond is dramatically steeper than the blue 3-year bond, illustrating higher interest-rate risk.",
      hiddenLogic:
        "When market rates rise from 5% to 7%, an existing 5% bond becomes less attractive, so its price must fall until a new buyer earns 7%. With 20 years of below-market coupons locked in, the required price discount is far larger than for a 3-year bond.",
      formulaSteps:
        "1-Year Zero-Coupon check: YTM = ($1,000 / $952.38) − 1 = 5.00%. If YTM jumps to 7%, new price P = $1,000 / 1.07 = $934.58.",
      examPoint: "Memorize: Coupon < YTM → Discount (P < FV); Coupon > YTM → Premium (P > FV); longer maturity → higher rate sensitivity.",
      simple:
        "The pricing equation discounts every coupon and the final face value by (1+y)^t. Since y is in the denominator, higher yields mechanically reduce present value.\n\nThe compounding exponent n explains why long-term bonds experience much sharper price swings when interest rates move.",
      context: "Formalizes slides 1–2 mathematically and leads into slide 4 on why different borrowers face different YTMs.",
      example: "A fixed 5% deposit voucher loses resale value the moment banks start offering 7% on new deposits.",
      terms: [
        { term: "Yield to Maturity (YTM)", meaning: "Total annualized return if a bond is bought today and held to maturity." },
        { term: "Interest Rate Risk", meaning: "Sensitivity of a bond's market price to changes in interest rates." },
      ],
      highlights: [
        { phrase: "Price (P) and YTM (y) move in opposite directions", kind: "claim", note: "Core inverse relationship of fixed-income valuation." },
      ],
    },
  },
  4: {
    ko: {
      importance: 5,
      gist: "신용등급이 낮아 부도 위험이 큰 회사채(BBB)일수록 투자자가 국채보다 더 높은 금리(Credit Spread)를 요구하므로 수익률 곡선이 더 위에 그려져요.",
      visualGuide:
        "세 개의 선을 위에서 아래로 비교해 보세요! 가로축은 만기(1~30년), 세로축은 만기수익률(YTM %)이에요.\n• 맨 아래 노란선: 미국 국채(Treasury) — 부도 위험이 사실상 0인 기준선(Risk-Free Benchmark).\n• 가운데 파란선: 초우량 회사채(AAA) — 국채보다 살짝 위(+0.4~1.0%).\n• 맨 위 초록선: 일반 투자등급 회사채(BBB) — 부도 위험이 더 커서 가장 높은 금리!\n20년 만기 지점의 빨간 양방향 화살표(+2.35%)가 바로 BBB 회사채(5.35%)와 국채(3.0%)의 금리 격차인 'Credit Spread(신용 스프레드)'예요.",
      hiddenLogic:
        "슬라이드엔 그래프만 있고 두 가지 중요한 유추 포인트가 숨어 있어요!\n1) 왜 모든 선이 오른쪽으로 갈수록 우상향할까? 보통 만기가 길수록 앞으로 인플레이션이나 금리 변동 위험이 커지므로 투자자가 장기 채권에 더 높은 금리를 요구하기 때문이에요(정상 수익률 곡선).\n2) 정말 중요한 함정! BBB 회사채의 YTM이 5.35%라고 해서 실제로 5.35%를 '평균적으로 다 번다'는 뜻이 아니에요! YTM은 '부도가 안 날 때 약속된 수익률'일 뿐이고, 실제로는 일부 기업이 부도나기 때문에 기대수익률(Expected Return)은 YTM보다 항상 낮아요.",
      formulaSteps:
        "• Credit Spread(신용 스프레드) = 회사채 YTM − 동일 만기 국채 YTM\n• 20년 만기 기준 예시: BBB YTM(5.35%) − 국채 YTM(3.00%) = +2.35% (235 bps)\n• 관계식: 부도 위험↑ → Credit Spread↑ → 회사채 YTM↑ → 채권 가격↓",
      examPoint:
        "최고난도 단골 시험 문제: '부도 위험이 있는 회사채에서 YTM과 기대수익률(Expected Return) 중 무엇이 더 큰가?' → 정답은 항상 YTM > Expected Return! YTM은 부도 없을 때의 최선(약속) 수익률이기 때문이에요.",
      simple:
        "지금까지는 '채권의 약속이 100% 지켜진다'고 가정했지만, 현실의 기업은 망할 수도 있어요(Default Risk). 이 슬라이드는 신용등급에 따라 시장이 요구하는 금리(YTM)가 어떻게 계단처럼 올라가는지 보여줘요.\n\n투자자 입장에서는 국가에 빌려줄 때(3.0%)보다 부도 가능성이 있는 BBB 등급 기업에 빌려줄 때 훨씬 더 높은 보상(5.35%)을 요구할 수밖에 없어요. 이 추가 보상 폭(+2.35%)이 바로 금융 뉴스에서 매일 나오는 신용 스프레드(Credit Spread)예요.\n\n경기가 나빠지면 기업 부도 공포가 커지면서 이 빨간 화살표(Credit Spread)가 확 벌어지고, 경기가 좋으면 좁아지는 특징이 있어요.",
      context:
        "3쪽의 YTM 개념을 현실 세계의 위험(부도 위험과 만기 구조)으로 확장하며 이번 강의(Valuing Bonds)를 마무리해요.",
      example:
        "신용점수 950점인 친구에게 돈을 빌려줄 땐 연 3%만 받아도 안심이지만, 사업이 불안한 지인에게 빌려줄 땐 떼일 위험을 감안해 연 5.35%를 요구하는 것과 같아요. 그 차이 2.35%가 신용 스프레드예요.",
      terms: [
        { term: "Credit Spread (Default Spread)", meaning: "회사채 수익률과 동일 만기 국채 수익률의 차이. 부도 위험에 대한 추가 보상." },
        { term: "Yield Curve", meaning: "만기(1년~30년)에 따른 채권 수익률(YTM)을 연결한 곡선." },
        { term: "Investment Grade", meaning: "투자적격등급(AAA~BBB). 이 아래(BB 이하)부터는 투기등급(Junk Bond)으로 손실률이 급증함." },
        { term: "Default Risk", meaning: "채권 발행 기업이 이자나 원금을 제때 갚지 못할 부도 위험." },
      ],
      highlights: [
        { phrase: "Credit Spread (+2.35%)", kind: "result", note: "국채 대비 BBB 회사채가 추가로 부담해야 하는 부도 위험 프리미엄이에요." },
        { phrase: "Government Treasury (Risk-Free Benchmark)", kind: "definition", note: "모든 회사채 금리를 비교하는 기준이 되는 무위험 국채 수익률 곡선이에요." },
      ],
    },
    en: {
      importance: 5,
      gist: "Riskier corporate borrowers (BBB) must offer higher yields above risk-free Treasury bonds—the gap between curves is the Credit Spread.",
      visualGuide:
        "Compare the three curves top-to-bottom across 1–30 year maturities: Green (BBB corporate) sits highest, Blue (AAA prime corporate) sits in the middle, and Gold (Treasury benchmark) is lowest. The red double arrow at Year 20 highlights the +2.35% Credit Spread (5.35% − 3.00%).",
      hiddenLogic:
        "Two hidden takeaways: (1) All curves slope upward because longer maturities carry higher inflation and rate uncertainty. (2) Crucially, a corporate bond's YTM is its *promised* return assuming no default—its true *expected* return is strictly lower than YTM whenever default probability is positive.",
      formulaSteps: "Credit Spread = Corporate YTM − Matched-Maturity Treasury YTM = 5.35% − 3.00% = +2.35% (235 bps).",
      examPoint: "Classic exam question: For a risky corporate bond, is YTM greater than, equal to, or less than Expected Return? Strictly greater (YTM > E[r])!",
      simple:
        "Real corporate bonds can default, so investors demand extra yield above government bonds of the same maturity. That vertical gap is the credit spread.\n\nNotice how spreads widen further for lower ratings (BBB vs AAA), and in recessions spreads expand sharply as default fears rise.",
      context: "Extends slide 3's YTM formula into real-world credit risk and term structure.",
      example: "Charging a risky borrower 5.35% interest when a completely safe borrower pays 3.00%—the extra 2.35% is the credit spread.",
      terms: [
        { term: "Credit Spread", meaning: "Extra yield above a same-maturity Treasury bond compensating for default risk." },
        { term: "Yield Curve", meaning: "Plot of bond YTMs across different times to maturity." },
      ],
      highlights: [
        { phrase: "Credit Spread (+2.35%)", kind: "result", note: "Quantifies the default-risk premium demanded on 20-year BBB debt." },
      ],
    },
  },
};

export const SLIDE_PASSAGES: Record<number, Record<Lang, PageTranslation>> = {
  1: {
    ko: {
      page: 1,
      lang: "ko",
      items: [
        {
          index: 0,
          translation: "이표채(Coupon Bond)의 현금흐름",
          explanation: "채권 투자자가 만기까지 어떤 시점에 얼마의 현금을 받는지 구조를 정리하는 슬라이드예요.",
        },
        {
          index: 1,
          translation: "만기 5년, 액면가(Par Value) $1,000 채권",
          explanation: "5년 뒤 만기일에 돌려받기로 약속된 원금이 $1,000이라는 뜻이에요. 실제 오늘 사는 가격(Market Price)은 $1,000과 다를 수 있어요.",
        },
        {
          index: 2,
          translation: "연 표면이자율(Coupon Rate) 7%, 반기(연 2회) 지급",
          explanation: "표기는 연 7%지만 6개월마다 절반씩 지급하므로 1회 지급액은 $1,000 × 7% ÷ 2 = $35이고, 5년간 총 10번 받아요.",
        },
        {
          index: 3,
          translation: "투자자는 고정된 쿠폰 이자를 주기적으로 받고, 만기 시점에 원금을 함께 수령한다.",
          explanation: "그래서 타임라인 마지막 5년차(Year 5)만 $35가 아니라 '$35 + $1,000 = $1,035'가 되는 거예요.",
        },
        {
          index: 4,
          translation: "쿠폰 지급액(CPN) = (표면이자율 × 액면가) ÷ 연간 쿠폰 지급 횟수",
          explanation: "연 1회면 ÷1, 반기(semiannual)면 ÷2, 분기(quarterly)면 ÷4로 나누는 만능 공식이에요.",
        },
        {
          index: 5,
          translation: "참고: 그럼 이 채권의 오늘 가격은 얼마일까? 시장 수익률(YTM)에 따라 결정된다.",
          explanation: "현금흐름은 이미 고정됐지만, 오늘의 시장 금리에 따라 이 채권을 비싸게 살지 싸게 살지가 달라진다는 핵심 예고편이에요.",
        },
      ],
    },
    en: {
      page: 1,
      lang: "en",
      items: [
        { index: 0, translation: "Cash Flows of a Coupon Bond", explanation: "Maps out every payment a bondholder receives until maturity." },
        { index: 1, translation: "5-year bond with a $1,000 face value repaid at maturity.", explanation: "Face value is the promised principal, not necessarily today's market price." },
        { index: 2, translation: "7% annual coupon rate paid twice a year ($35 every 6 months).", explanation: "Semiannual means dividing the annual $70 coupon by 2 across 10 periods." },
        { index: 3, translation: "Fixed coupons arrive every period, plus the $1,000 principal at Year 5 ($1,035 total).", explanation: "Explains the large final payment on the timeline." },
        { index: 4, translation: "Coupon per period = (Annual Coupon Rate × Face Value) / Payments per Year.", explanation: "Core formula to avoid annual vs semiannual mistakes." },
        { index: 5, translation: "Today's price depends on the prevailing market yield (YTM).", explanation: "Bridges directly to pricing on slides 2–3." },
      ],
    },
  },
  2: {
    ko: {
      page: 2,
      lang: "ko",
      items: [
        {
          index: 0,
          translation: "시간의 경과가 채권 가격에 미치는 영향",
          explanation: "시장 금리가 5%로 고정돼 있어도 시간이 지남에 따라 4종류 채권 가격이 어떻게 변하는지 보여주는 핵심 그래프예요.",
        },
        {
          index: 1,
          translation: "10% 이표채 (할증채, Premium Bond)",
          explanation: "시장 금리(5%)보다 이자를 2배나 많이 주니 처음엔 177%로 비싸게 거래되지만, 남은 보너스 횟수가 줄며 만기엔 100%로 내려와요.",
        },
        {
          index: 2,
          translation: "5% 이표채 (액면채, Par Bond, YTM = 5%)",
          explanation: "주는 이자(5%)와 시장 금리(5%)가 똑같아서 이자 지급 직후엔 항상 100%를 유지하고, 이자 직전에만 경과이자만큼 살짝 올라요.",
        },
        {
          index: 3,
          translation: "3% 이표채 (할인채, Discount Bond)",
          explanation: "시장(5%)보다 이자가 적으니 싸게(약 69%) 거래되다가, 만기 원금 100% 수령이 가까워질수록 가격이 서서히 올라가요.",
        },
        {
          index: 4,
          translation: "무이표채 (Zero-Coupon Bond)",
          explanation: "중간 이자가 전혀 없어 톱니 모양(이자락 급락) 없이 바닥(23%)에서 100%까지 매끈하게 우상향해요.",
        },
        {
          index: 5,
          translation: "액면가 수렴 현상 (Pull to Par, 100%)",
          explanation: "만기 시점에는 모든 채권이 원금 100%만 갚고 끝나므로, 출발점이 달랐던 4개 곡선이 모두 Year 30에서 100으로 모이게 돼요.",
        },
      ],
    },
    en: {
      page: 2,
      lang: "en",
      items: [
        { index: 0, translation: "The Effect of Time on Bond Prices", explanation: "Shows price paths over 30 years at constant 5% YTM." },
        { index: 1, translation: "10% Coupon Bond trading at a premium above 100%.", explanation: "Gradually declines toward 100 as fewer high coupons remain." },
        { index: 2, translation: "5% Coupon Bond trading at par (100%) when YTM = 5%.", explanation: "Stays flat at 100 right after each coupon drop." },
        { index: 3, translation: "3% Coupon Bond trading at a discount below 100%.", explanation: "Rises steadily toward 100 as maturity approaches." },
        { index: 4, translation: "Zero-Coupon Bond with no interim coupons.", explanation: "Smooth upward curve with no sawtooth coupon drops." },
        { index: 5, translation: "Pull to Par: all bonds converge to 100% at maturity.", explanation: "The unifying rule shown by the orange convergence dot." },
      ],
    },
  },
  3: {
    ko: {
      page: 3,
      lang: "ko",
      items: [
        {
          index: 0,
          translation: "만기수익률(YTM)과 금리 위험(Interest Rate Risk)",
          explanation: "채권 가격 공식과 금리 변동에 따른 가격 민감도를 정리한 슬라이드예요.",
        },
        {
          index: 1,
          translation: "채권 가격 P = 각 회차 쿠폰 이자와 만기 원금을 (1+y)로 할인해 모두 더한 현재가치",
          explanation: "분모에 시장 수익률 y가 들어가기 때문에, y가 커질수록 채권 가격 P는 수학적으로 반드시 작아져요.",
        },
        {
          index: 2,
          translation: "채권 가격(P)과 만기수익률(y)은 항상 반대 방향으로 움직인다.",
          explanation: "금리 상승 → 기존 채권 가격 하락, 금리 하락 → 기존 채권 가격 상승! 시험의 절대 법칙이에요.",
        },
        {
          index: 3,
          translation: "할인채(Discount Bond): 표면이자율 < YTM → 가격 < 액면가",
          explanation: "시장 금리보다 이자를 덜 주니 액면가보다 싸게 할인해서 팔아야 투자자가 사 준다는 뜻이에요.",
        },
        {
          index: 4,
          translation: "할증채(Premium Bond): 표면이자율 > YTM → 가격 > 액면가",
          explanation: "시장 금리보다 이자를 더 주니 웃돈(프리미엄)을 얹어 액면가보다 비싸게 거래돼요.",
        },
        {
          index: 5,
          translation: "만기가 길수록 금리 변화에 대한 가격 민감도가 더 크다.",
          explanation: "오른쪽 아래 그래프에서 주황색 20년 채권이 파란색 3년 채권보다 훨씬 가파르게 기울어진 이유예요.",
        },
        {
          index: 6,
          translation: "간단 확인 예제: 액면가 $1,000, 1년 무이표채가 오늘 $952.38이면 YTM = 5.00% (금리가 7%로 뛰면 가격은 $934.58로 하락)",
          explanation: "($1,000 ÷ $952.38) − 1 = 0.05(5%). 반대로 y=7%를 분모에 넣으면 $1,000 ÷ 1.07 = $934.58로 바로 확인돼요.",
        },
      ],
    },
    en: {
      page: 3,
      lang: "en",
      items: [
        { index: 0, translation: "Yield to Maturity (YTM) & Interest Rate Risk", explanation: "Links bond pricing algebra to rate sensitivity." },
        { index: 1, translation: "Bond price equals the present value of all future coupons and face value discounted at y.", explanation: "With y in the denominator, higher yields lower prices." },
        { index: 2, translation: "Bond price and YTM always move inversely.", explanation: "Fundamental rule of fixed-income markets." },
        { index: 3, translation: "Discount bond occurs when Coupon Rate < YTM (P < FV).", explanation: "Must sell at a discount to match market yields." },
        { index: 4, translation: "Premium bond occurs when Coupon Rate > YTM (P > FV).", explanation: "Commands a premium for paying above-market coupons." },
        { index: 5, translation: "Longer maturity means steeper price sensitivity to rate changes.", explanation: "Visualized by the steeper 20-year amber curve." },
        { index: 6, translation: "1-Year Zero-Coupon example: $952.38 today gives 5% YTM; at 7% YTM, price drops to $934.58.", explanation: "Concrete numeric check of inverse pricing." },
      ],
    },
  },
  4: {
    ko: {
      page: 4,
      lang: "ko",
      items: [
        {
          index: 0,
          translation: "신용등급별 회사채 수익률 곡선(Corporate Yield Curves)",
          explanation: "같은 만기라도 국채·AAA·BBB 등급에 따라 요구 수익률(YTM)이 어떻게 벌어지는지 보여주는 그래프예요.",
        },
        {
          index: 1,
          translation: "신용 스프레드(Credit Spread): +2.35% (20년 만기 기준)",
          explanation: "20년 만기 BBB 회사채(5.35%)와 무위험 국채(3.00%) 사이의 수익률 격차로, 부도 위험에 대한 추가 보상이에요.",
        },
        {
          index: 2,
          translation: "BBB 회사채 (초록선 — 상대적으로 높은 부도 위험)",
          explanation: "투자적격등급의 하단에 속해 부도 가능성이 더 높으므로 세 곡선 중 가장 높은 금리를 요구받아요.",
        },
        {
          index: 3,
          translation: "AAA 회사채 (파란선 — 최우량 투자적격등급)",
          explanation: "재무가 매우 탄탄한 대기업이지만 국가(국채)보다는 미세한 부도 위험이 있어 국채보다 살짝 위에 위치해요.",
        },
        {
          index: 4,
          translation: "국채 수익률 곡선 (노란선 — 무위험 기준선, Risk-Free Benchmark)",
          explanation: "부도 위험이 사실상 0인 기준선이에요. 모든 회사채의 Credit Spread는 이 노란선과의 수직 거리로 측정해요.",
        },
      ],
    },
    en: {
      page: 4,
      lang: "en",
      items: [
        { index: 0, translation: "Corporate Yield Curves by Credit Rating", explanation: "Compares yields across maturities and default risk tiers." },
        { index: 1, translation: "Credit Spread of +2.35% at the 20-year maturity.", explanation: "Extra return required above risk-free Treasuries." },
        { index: 2, translation: "BBB Corporate curve (higher default risk, highest yield).", explanation: "Lower credit quality pushes yields higher." },
        { index: 3, translation: "AAA Corporate curve (prime investment grade).", explanation: "Small spread over Treasuries for top-rated companies." },
        { index: 4, translation: "Government Treasury curve (risk-free benchmark).", explanation: "Baseline curve from which credit spreads are measured." },
      ],
    },
  },
};

export const SLIDE_RECALL: Record<Lang, RecallPlan> = {
  ko: {
    title: "Valuing Bonds & Yield Curves",
    sections: [
      {
        title: "1. 이표채 현금흐름 & Pull to Par",
        pages: [1, 2],
        cloze: [
          {
            sentence: "7% annual coupon rate, paid semiannually",
            answer: "semiannually",
            page: 1,
          },
          {
            sentence: "CPN = (Coupon Rate × Face Value) / Number of Coupon Payments per Year",
            answer: "Face Value",
            page: 1,
          },
        ],
        points: [
          {
            id: "s1p1",
            cue: "연 7% 표면이자율, 액면가 $1,000 채권을 반기(semiannual) 지급할 때 회당 이자와 만기 현금흐름은?",
            text: "반기 지급이므로 연 이자 $70을 2로 나눈 $35를 6개월마다 10회 받고, 마지막 5년차에는 원금 $1,000을 더해 $1,035를 받아요.",
            keywords: ["35", "1035|1,035", "반기|semiannual"],
            page: 1,
            quote: "7% annual coupon rate, paid semiannually",
          },
          {
            id: "s1p2",
            cue: "시간이 흐르면서 채권 가격 그래프에 '톱니 모양'이 생기고 결국 100%로 모이는 이유는?",
            text: "만기 시 무조건 액면가 100%를 상환하므로 모든 채권이 100%로 수렴(Pull to Par)하며, 이자 지급 직전 경과이자가 쌓였다 지급 직후 빠져나가며 톱니 모양이 생겨요.",
            keywords: ["pull to par|액면가 수렴|100", "톱니|경과이자|쿠폰"],
            page: 2,
            quote: "Pull to Par (100%)",
          },
        ],
      },
      {
        title: "2. YTM·금리위험 & Credit Spread",
        pages: [3, 4],
        cloze: [
          {
            sentence: "Price (P) and YTM (y) move in opposite directions",
            answer: "opposite",
            page: 3,
          },
          {
            sentence: "Longer maturity = higher rate sensitivity",
            answer: "maturity",
            page: 3,
          },
        ],
        points: [
          {
            id: "s2p1",
            cue: "시장 금리(YTM)와 채권 가격의 관계, 그리고 만기가 길수록 위험이 커지는 이유는?",
            text: "가격과 YTM은 반비례하며, 만기가 길수록 분모 (1+y)ⁿ의 할인 효과가 커져 같은 금리 변동에도 가격이 훨씬 크게 출렁여요.",
            keywords: ["반비례|반대|opposite", "만기|maturity|민감도"],
            page: 3,
            quote: "Price (P) and YTM (y) move in opposite directions",
          },
          {
            id: "s2p2",
            cue: "신용 스프레드(Credit Spread)란 무엇이며, 부도 위험 채권에서 YTM과 기대수익률 중 어느 쪽이 큰가?",
            text: "Credit Spread는 동일 만기 회사채와 국채의 YTM 차이(부도 위험 프리미엄)이며, YTM은 부도 없을 때 약속된 수익률이므로 항상 기대수익률보다 커요.",
            keywords: ["credit spread|신용 스프레드", "국채|부도", "기대수익률|expected"],
            page: 4,
            quote: "Credit Spread (+2.35%)",
          },
        ],
      },
    ],
  },
  en: {
    title: "Valuing Bonds & Yield Curves",
    sections: [
      {
        title: "1. Coupon Cash Flows & Pull to Par",
        pages: [1, 2],
        cloze: [
          { sentence: "7% annual coupon rate, paid semiannually", answer: "semiannually", page: 1 },
        ],
        points: [
          {
            id: "s1p1",
            cue: "How much is each semiannual coupon and final payment on a 5-year, $1,000, 7% bond?",
            text: "$35 every 6 months for 10 periods, and $1,035 at Year 5 ($35 coupon + $1,000 face value).",
            keywords: ["35", "1035|1,035", "semiannual"],
            page: 1,
            quote: "7% annual coupon rate, paid semiannually",
          },
          {
            id: "s1p2",
            cue: "Why do coupon bond prices form a sawtooth converging to 100%?",
            text: "Accrued interest rises before each coupon and drops on payment day, while Pull to Par forces every bond to 100% at maturity.",
            keywords: ["pull to par|100", "sawtooth|coupon|accrued"],
            page: 2,
            quote: "Pull to Par (100%)",
          },
        ],
      },
      {
        title: "2. YTM, Rate Risk & Credit Spreads",
        pages: [3, 4],
        cloze: [
          { sentence: "Price (P) and YTM (y) move in opposite directions", answer: "opposite", page: 3 },
        ],
        points: [
          {
            id: "s2p1",
            cue: "How do bond price and YTM move, and why are longer maturities riskier?",
            text: "Price and YTM move inversely, and longer maturities compound discounting over more years, increasing price sensitivity.",
            keywords: ["opposite|inverse", "longer|maturity|sensitivity"],
            page: 3,
            quote: "Price (P) and YTM (y) move in opposite directions",
          },
          {
            id: "s2p2",
            cue: "What is a Credit Spread, and how does YTM compare to Expected Return for corporate bonds?",
            text: "Credit spread is Corporate YTM minus matched Treasury YTM; YTM exceeds expected return whenever default risk exists.",
            keywords: ["spread", "treasury|default", "expected"],
            page: 4,
            quote: "Credit Spread (+2.35%)",
          },
        ],
      },
    ],
  },
};
