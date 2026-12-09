# 다시 읽지 않는 가정통신문 · School Notice Changes

[English](#english)

## 무엇을 돕나요?

학교가 가정통신문을 다시 보내면, 스크린리더 사용자는 바뀐 부분을 찾으려고 두 공지를 처음부터 다시 읽어야 할 수 있습니다. 이 앱은 두 공지의 바뀐 문장을 나란히 보여 주고, 우리 아이 학년·반이 명시된 변경을 먼저 읽을 수 있게 합니다. 참여 여부를 대신 결정하거나 학교의 공식 안내를 대체하지 않습니다.

## 사용법과 접근성

1. 원래 공지와 수정 공지를 평문으로 각각 붙여 넣습니다. 앱에 있는 합성 예제로도 시험할 수 있습니다.
2. 아이의 학년과 반을 고르고 **두 판 비교**를 누릅니다.
3. 결과 제목과 건수를 확인합니다. **우리 아이 학년·반 변경**, **전교 공통 및 기타 변경** 순서입니다. 각 목록에서 각각 선택한 학년·반만 명시된 카드와 전교가 명시된 카드가 먼저 나오고, 같은 조건의 카드는 원문 순서를 유지합니다. 대상이 불명확하면 **대상이 적혀 있지 않음**으로 표시합니다.
4. **다른 학년 변경 N개, 펼치기**는 Enter나 Space로 엽니다. 접힌 카드를 삭제하지 않습니다. **원문/수정본 근거 문장**으로 간 뒤 Tab을 눌러 **변경 카드로 돌아가기**를 선택하면 출발한 카드로 돌아옵니다. 다른 학년의 원래·수정 근거 영역은 별도 이름으로 구분됩니다.

## 기술과 개인정보

문장 정렬, 한정된 한국어 대상 규칙, 변경 부분 강조를 브라우저에서 결정적으로 처리합니다. 같은 입력과 학년·반은 같은 결과를 냅니다. 날짜·시각·숫자·장소에서 바뀐 부분을 강조하고, 조건이 있는 카드에는 **조건 있음**이라고 표시합니다. HTML·CSS·JavaScript 정적 앱입니다. 공지와 선택값은 페이지 메모리에서만 처리하며 서버나 외부 모델로 보내지 않습니다. 백엔드, 계정, 데이터베이스, API 키가 필요 없습니다. 게시 호스트가 일반 접속 로그를 남기는지는 호스트 정책에 따릅니다.

## 평가 결과 · Evaluation results

감독이 독립 봉인 세트를 각 버전에서 한 번 평가한 결과입니다. 서로 다른 세트와 기준이므로 하나의 개선률로 읽으면 안 됩니다. / One supervisor-run evaluation per independently sealed set. The sets and metrics differ; these are not one trend line.

| 봉인 평가 / Sealed evaluation | 결과 / Reported result | 판정 / Outcome |
| --- | --- | --- |
| v1 (24쌍 / pairs, 288 selections) | 자동 확정 / automatic resolution **0/231 (0%)** (기준 / target 75%); 중요 ‘변경 없음’ 오보 / critical false no-change **0/67**; 확정 0건으로 정밀도 산출 불가 / no confirmations, precision undefined; 확인 필요 / review needed **278/288** | 불합격 / Failed |
| v2 (36쌍 / pairs, 432 selections) | 중요 변경 누락 / critical misses **6/303** (실제 4건, 정답 표기 모호 2건 / 4 confirmed misses, 2 ambiguous annotations); 관련 문장 재현 / recall **587/593 (98.99%)**; 무관 제거 / irrelevant removal **311/523 (59.5%)** | 세 기준 미달 / All three gates missed |
| v3 (`9d35564`, 36쌍 / pairs, 432 selections) | 중요 변경 누락 / critical misses **0/233**; 관련 문장 재현 / recall **569/569 (100%)**; 무관 제거 / irrelevant removal **210/703 (29.9%)** (기준 / target **90%**) | 안전 2항목 통과, 전체 불합격 / Two safety gates passed; overall failed |
| v4 (`21b7b44`, 12쌍 / pairs, 144 selections, 한 문단 / single paragraph) | **G1** 중요 변경 누락 / critical misses **0/25** (기준 / target 0); **G2** 기본 순서 재현 / default recall **156/156 (100%)** (target 100%); **G3** 기본 순서 무관 문장 / irrelevant sentences in default **선택당 1.90개 / 1.90 per selection** (target ≤0.5; **93** wording edits); **G4** 첫 카드 관련 비율 / relevant first card **55/68 (80.9%)** (target ≥90%) | G1·G2 통과, G3·G4 미달, 전체 불합격 / G1 and G2 passed; G3 and G4 failed; overall failed |

**한계:** v3·v4의 안전 지표는 통과했지만 다른 공지에서도 빠짐이 없다는 뜻은 아닙니다. 대상이 애매하면 접지 않아 다른 학년 문장이 섞일 수 있습니다. v3 사후 집계는 비교당 수정 공지 6.75문장, 전체 변경 3.03문장, 표시 1.95카드, 관련 변경 1.32개였습니다. 단위가 다른 보조 수치이며 실제 청취 시간 절약을 측정한 것은 아닙니다. 헤드리스 Chromium과 axe 검사는 했지만 실제 VoiceOver 청취 검증은 아직 하지 않았습니다. 봉인 공지·정답·원본 로그는 이 브랜치에 포함하지 않습니다.

## 로컬 실행 · Run locally

Node.js 22 이상 / Node.js 22 or later. No npm packages need to be installed.

```sh
npm test
npm run build
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

[로컬 앱 열기 / Open the local app](http://127.0.0.1:8000/). `dist/`의 5개 파일만 정적 호스팅에 배포합니다. / Publish only the five files in `dist/`. 공개 브랜치의 테스트는 자체 포함 검증만 실행합니다. / Tests here are the self-contained public subset. [개발 증거 / Development evidence](agent-logs/development-evidence.md) · [MIT License](LICENSE)

## English

**Problem.** When a school revises a notice, a screen-reader user may have to reread both copies to find a changed time, location, or eligibility rule. This app places changed sentences side by side and prioritizes changes that name the selected grade or class. It does not decide what a family should do or replace the official notice.

**Use and accessibility.** Paste the original and revised Korean notices as plain text, select the grade and class, and choose **두 판 비교** (compare both versions). Results have headings and counts. Changes explicitly for the selected grade/class come first; clearly schoolwide changes precede unspecified or ambiguous ones in the second group. Ties retain source order. Explicitly other-grade changes remain available through a native disclosure; open it with Enter or Space. Activate either source-evidence link, then use Tab to reach the return button and jump back to the invoking card. Other-grade evidence regions have distinct names. Unspecified audience and conditional changes are labeled.

**Design and privacy.** Deterministic sentence alignment and bounded Korean audience rules run in browser memory. This static HTML, CSS, and JavaScript app does not send notices or selected classes to a server or external model. No backend, account, database, or API key is needed. A hosting provider may have its own access-log policy.

**Limits.** See the shared evaluation table above. The safety metrics passed on both v3 and v4, not on every possible notice. Ambiguous text stays visible; irrelevant material can still appear early. The v3 post-hoc averages per comparison were 6.75 sentences in the full revision, 3.03 changed sentences, 1.95 displayed cards, and 1.32 relevant changes. They use different units and do not measure listening time. Headless Chromium and axe were exercised; live VoiceOver listening has not yet been verified. Sealed inputs, answer keys, and raw logs are not published.
