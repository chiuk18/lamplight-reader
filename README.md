# Lamplight (AI 논문 읽기 · 백지복습 앱)

영어 PDF(논문·보고서·교재)를 페이지마다 쉬운 한국어/영어로 풀어 주고, 4단계 백지복습과 Anki 스타일 플래시카드로 장기 기억까지 완성하는 **iPad · Mac · iOS · Android · Web** 크로스플랫폼 앱.

Expo SDK 58(React Native + Expo Router) + Supabase + Claude API. AI는 서버(Edge Function)에서만 호출하며 API 키는 앱에 포함되지 않습니다.

## 주요 기능
- **iPad · Mac 3-패널 워크스페이스**:
  - 왼쪽: 접이식 **문서 지도(Document Map) · 섹션 목차 · 문서 내 텍스트 검색 · 북마크 & 메모** 사이드바
  - 가운데: 가상화(Virtualized)된 **원문 PDF 보기**(크로스플랫폼 확대/축소, 야간/세피아 눈부심 완화 틴트) ↔ **읽기 보기**(문단 재구성, 글꼴/크기/줄간격 실시간 조절)
  - 오른쪽: 원문과 나란히 보는 **AI 튜터 해설 | AI 질문** 분할 패널 (마크다운 렌더링, 페이지 점프 칩, 원탭 플래시카드 저장)
- **모바일 몰입형 리더**: 탭으로 풀스크린 몰입 모드 전환, 하단 튜터 시트 4단 스냅(숨김/미리보기/절반/전체), 문단 선택 플로팅 패널과 겹침 방지
- **서재 대시보드**: 이어읽기 히어로 카드, 오늘의 복습 카드 수 & 연속 학습일(스트릭) 허브, 검색·필터(읽는 중/완독)·정렬, 문서 이름 변경/삭제 메뉴, Mac/Web PDF 드래그&드롭 업로드
- **4단계 백지복습 (`review/[id]`)**: Lv.1 빈칸 채우기 → Lv.2 질문에 답하기 → Lv.3 제목만 보고 → Lv.4 완전 백지. 입력 자동 임시 저장(초안 복구), 섹션별 난이도 자동 조절, 오답 자동 플래시카드화, `⌘+Enter` 바로 채점
- **플래시카드 & 관리 (`cards`)**: 4단계 간격 반복 평가(다시 10분 / 어려움 / 알았어요 / 쉬움), 카드 전체 검색·수정·삭제·직접 추가, 원문 페이지 점프, Mac/iPad 단축키(`Space`, `1~4`)
- **테마 & 수익화 준비**: 시스템/라이트/세피아/다크 4모드, Pro 페이월(`/paywall`, 월간/연간 비교·구매 복원·RevenueCat/Stripe 어댑터), 실시간 사용량 미터(`/settings`)

## Mac · iPad 키보드 단축키
- `←` / `→` 또는 `K` / `J`: 이전/다음 페이지
- `1` / `2`: 원문 보기 / 읽기 보기 전환
- `M`: 목차·검색 사이드바 열기/닫기
- `⌘F` / `Ctrl+F`: 문서 내 텍스트 검색
- `B`: 현재 페이지 북마크
- `+` / `-`: PDF 확대·축소 또는 읽기 글자 크기 조절
- `Space` / `1~4`: 플래시카드 뒤집기 & 난이도 평가
- `⌘Enter`: 백지복습 바로 채점

## 실행 및 빌드
```bash
npm install
npm run typecheck         # TypeScript 타입 검사
npx expo start            # 개발 서버 (iOS/iPadOS/Android/Web)
npm run export:web        # 프로덕션 웹 번들 빌드 (dist/)
```

## 서버 연결 (Supabase + Claude API)
1. Supabase 프로젝트 생성 → `npx supabase link --project-ref <ref>`
2. 마이그레이션 적용: `npx supabase db push` (`init.sql`, `recall.sql`, `enhancements.sql`)
3. 시크릿 설정 및 Edge Function 배포:
   ```bash
   npx supabase secrets set ANTHROPIC_API_KEY=<내 API key>
   npx supabase functions deploy api
   ```
4. `.env.example`을 `.env`로 복사해 `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (및 선택적으로 RevenueCat/Stripe 키) 입력
