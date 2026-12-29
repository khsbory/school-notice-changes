# 다시 읽지 않는 가정통신문 · School Notice Changes

[English](#english)

## 무엇을 돕나요?

학교가 가정통신문을 다시 보내면, 스크린리더 사용자는 바뀐 부분을 찾으려고 두 공지를 처음부터 다시 읽어야 할 수 있습니다. 이 앱은 두 공지의 바뀐 문장을 나란히 보여 주고, 우리 아이 학년·반이 명시된 변경을 먼저 읽을 수 있게 합니다. 참여 여부를 대신 결정하거나 학교의 공식 안내를 대체하지 않습니다.

## 사용법과 접근성

1. 원래 공지와 수정 공지를 평문으로 각각 붙여 넣거나, 각 칸 옆의 **PDF에서 불러오기**로 텍스트가 들어 있는 PDF를 선택합니다. 파일은 앱에 함께 제공되는 pdf.js가 브라우저 안에서 읽습니다. 스캔 이미지처럼 읽을 수 있는 텍스트가 없으면 붙여넣기 안내가 나옵니다. 앱에 있는 합성 예제로도 시험할 수 있습니다.
2. 아이의 학년과 반을 고르고 **두 판 비교**를 누릅니다.
3. 결과 제목과 건수를 확인합니다. **우리 아이 학년·반 변경**, **전교 공통 및 기타 변경** 순서입니다. 각 목록에서 각각 선택한 학년·반만 명시된 카드와 전교가 명시된 카드가 먼저 나오고, 같은 조건의 카드는 원문 순서를 유지합니다. 대상이 불명확하면 **대상이 적혀 있지 않음**으로 표시합니다.
4. **다른 학년 변경 N개**는 Enter나 Space로 펼치거나 접습니다. 이름은 그대로이고, 펼침·접힘 상태는 브라우저가 전달합니다. 접힌 카드를 삭제하지 않습니다. **원문/수정본 근거 문장**으로 간 뒤 Tab을 눌러 **변경 카드로 돌아가기**를 선택하면 출발한 카드로 돌아옵니다. 다른 학년의 원래·수정 근거 영역은 별도 이름으로 구분됩니다.

## 기술과 개인정보

문장 정렬, 한정된 한국어 대상 규칙, 변경 부분 강조를 브라우저에서 결정적으로 처리합니다. 같은 입력과 학년·반은 같은 결과를 냅니다. 날짜·시각·숫자·장소에서 바뀐 부분을 강조하고, 조건이 있는 카드에는 **조건 있음**이라고 표시합니다. HTML·CSS·JavaScript 정적 앱입니다. 공지와 선택값은 페이지 메모리에서만 처리하며 서버나 외부 모델로 보내지 않습니다. 백엔드, 계정, 데이터베이스, API 키가 필요 없습니다. 게시 호스트가 일반 접속 로그를 남기는지는 호스트 정책에 따릅니다.

## 평가 결과 · Evaluation results

감독이 독립 봉인 세트를 각 버전에서 한 번 평가한 결과입니다. **각 평가는 당시 커밋 기준**이며 서로 다른 세트와 기준을 하나의 개선률로 읽으면 안 됩니다. v3·v4는 개발에 참여하지 않은 LLM 위원 Grok·Kimi·Gemini(Neon)가 합성 공지와 정답 주석을 작성했습니다. / Each official evaluation used its own pinned commit and independently sealed set. These are not one trend line. Grok, Kimi, and Gemini (Neon), LLM reviewers not involved in implementation, authored the synthetic v3 and v4 notices and annotations.

| 봉인 평가 / Sealed evaluation | 결과 / Reported result | 판정 / Outcome |
| --- | --- | --- |
| v1 (24쌍 / pairs, 288 selections) | 자동 확정 / automatic resolution **0/231 (0%)** (기준 / target 75%); 중요 ‘변경 없음’ 오보 / critical false no-change **0/67**; 확정 0건으로 정밀도 산출 불가 / no confirmations, precision undefined; 확인 필요 / review needed **278/288** | 불합격 / Failed |
| v2 (36쌍 / pairs, 432 selections) | 중요 변경 누락 / critical misses **6/303** (실제 4건, 정답 표기 모호 2건 / 4 confirmed misses, 2 ambiguous annotations); 관련 문장 재현 / recall **587/593 (98.99%)**; 무관 제거 / irrelevant removal **311/523 (59.5%)** | 세 기준 미달 / All three gates missed |
| v3 (`9d35564`, 36쌍 / pairs, 432 selections) | 중요 변경 누락 / critical misses **0/233**; 관련 문장 재현 / recall **569/569 (100%)**; 무관 제거 / irrelevant removal **210/703 (29.9%)** (기준 / target **90%**) | 안전 2항목 통과, 전체 불합격 / Two safety gates passed; overall failed |
| v4 (`21b7b44`, 12쌍 / pairs, 144 selections, 한 문단 / single paragraph) | **G1** 중요 변경 누락 / critical misses **0/25** (기준 / target 0); **G2** 기본 순서 재현 / default recall **156/156 (100%)** (target 100%); **G3** 기본 순서 무관 문장 / irrelevant sentences in default **선택당 1.90개 / 1.90 per selection** (target ≤0.5; **93** wording edits); **G4** 첫 카드 관련 비율 / relevant first card **55/68 (80.9%)** (target ≥90%) | G1·G2 통과, G3·G4 미달, 전체 불합격 / G1 and G2 passed; G3 and G4 failed; overall failed |

**사후 참고 — 공식 점수와 별개:** v3 자료를 당시 출품 엔진 `21b7b44`로 다시 돌리면, 예전 필터 결과로는 누락 0/233·재현 569/569·제거 210/703(29.9%), 해당 버전의 기본 목록(1·2단)으로는 누락 0/233·재현 569/569·제거 104/703(14.8%)입니다. 두 결과 모두 이미 소진된 v3 자료에 대한 재실행이며 공식 v3·v4 점수를 바꾸지 않습니다.

**한계:** v3·v4의 안전 지표는 통과했지만 다른 공지에서도 빠짐이 없다는 뜻은 아닙니다. 대상이 애매하면 접지 않아 다른 학년 문장이 섞일 수 있습니다. v3 사후 집계는 비교당 수정 공지 6.75문장, 전체 변경 3.03문장, 표시 1.95카드, 관련 변경 1.32개였습니다. 단위가 다른 보조 수치이며 실제 청취 시간 절약을 측정한 것은 아닙니다. 공개 자료는 개발용 합성 공지와 이미 소진된 v3·v4로 한정하며, 원본 작업 로그는 포함하지 않습니다.

학년 바로 뒤에 조사가 오지 않는 문장(예: ‘5학년 진로 체험은 …’)은 학년을 인식하지 못해 **전교 공통 및 기타 변경** 묶음에 표시될 수 있습니다. 이 경우 문장을 숨기지 않습니다. 이를 고치려던 규칙은 장소나 행사를 말하는 문장을 잘못 접어, 그 규칙을 빼고 출품본을 만들어 냈습니다.

## VoiceOver 점검 뒤 수정 · Post-evaluation accessibility repair

공식 v4 평가(`21b7b44`) 뒤 실제 Mac VoiceOver 점검에서 제목·소제목 아래 변경이 학년별로 분류되지 않는 회귀와, 근거에서 돌아올 때의 잘못된 음성 안내를 발견했습니다. 수정 커밋 [`6e44c7f`](https://github.com/khsbory/school-notice-changes/commit/6e44c7f576cec12584cb891072d47ae396e4c650)은 제목 범위 상속을 복구하고, 돌아가기 버튼을 없애기 전에 원래 근거 링크로 초점을 옮깁니다. 수정 후 실제 VoiceOver 재점검은 별도입니다.

After the official v4 evaluation, a Mac VoiceOver check uncovered a title-scope regression and an incorrect return announcement. The repair above restores title-scope inheritance and focuses the invoking evidence link before removing the return button. Live VoiceOver re-testing is separate.

**사후 참고 (수정 후, 봉인 아님) / Post-hoc only (after repair, not a sealed result):** 소진된 v4 자료를 수정 엔진으로 다시 실행했을 때 G1 **0/25**, G2 **156/156**, G3 **264/144 (선택당 1.83개 / per selection)**, G4 **55/68 (80.9%)**였습니다. 공식 평가표는 바꾸지 않았습니다. / The official table above remains unchanged.

## 로컬 실행 · Run locally

Node.js 22.13 이상(22.x) 또는 24 이상 권장 / Node.js 22.13+ on the 22.x line, or Node.js 24+, recommended. Install the pinned dependencies before building.

```sh
npm ci --ignore-scripts
npm test
npm run eval:dev
npm run eval:sealed
npm run build
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

[로컬 앱 열기 / Open the local app](http://127.0.0.1:8000/). `npm test`는 Node 시험을 실행합니다. `eval:dev`는 [N01–N12와 정답](fixtures/README.md), [별도 개발용 16쌍과 주석](evaluator/dev-phase3.json)을 사용합니다. `eval:sealed`는 입력과 엔진의 SHA-256을 확인하고, 한 문단 입력에서 [공식 v3 결과](evaluation/sealed/v3/RESULT_9d35564.md)와 [공식 v4 결과](evaluation/sealed/v4/RESULT_21b7b44.md)의 핵심 점수를 재현합니다. 배포물에는 `dist/`의 정적 파일과 pdf.js 배포용 파일만 들어가며 개발·채점 자료는 포함하지 않습니다. / Only the static `dist/` output is hosted, including the bundled pdf.js assets. [개발 증거 / Development evidence](agent-logs/development-evidence.md) · [MIT License](LICENSE)

공개 저장소의 첫 커밋과 첫 AWS Amplify 공개 배포는 모두 한국시간 2026년 12월 10일로, 미국 태평양시간 12월 7일 대회 개시 이후입니다.

## English

**Problem.** When a school revises a notice, a screen-reader user may have to reread both copies to find a changed time, location, or eligibility rule. This app places changed sentences side by side and prioritizes changes that name the selected grade or class. It does not decide what a family should do or replace the official notice.

**Use and accessibility.** Paste original and revised notices as plain text, select the grade and class, and choose **Compare notices** (English) or **두 판 비교** (Korean). Results have headings and counts. Changes explicitly for the selected grade/class come first. In the English general group, mentions of the selected audience come before unscoped material and mentions of other audiences. Ties retain source order. Toggle the other-grades disclosure with Enter or Space. Its name stays the same; the browser exposes the expanded or collapsed state. Activate either source-evidence link, then use Tab to reach the return button and jump back to the invoking card. Other-grade evidence regions have distinct names. Unspecified audience and conditional changes are labeled.

**Design and privacy.** Deterministic sentence alignment and bounded English and Korean audience rules run in browser memory. This static HTML, CSS, and JavaScript app does not send notices or selected classes to a server or external model. No backend, account, database, or API key is needed. A hosting provider may have its own access-log policy.

**PDF import.** Each notice field has an **Import from PDF** (PDF에서 불러오기) button. Bundled pdf.js reads the text layer locally without sending the file elsewhere. If it cannot read text, use the paste option instead; there is no OCR for scans.

The public repository’s first commit and the first public AWS Amplify deployment both date to December 10, 2026 (KST), after the contest opened on December 7 (PST).

**Audience limitation.** If a Korean particle does not immediately follow the grade (e.g., ‘5학년 진로 체험은 …’, “the Grade 5 career activity…”), the app may not recognize the grade and may show the sentence under schoolwide and other changes rather than hiding it. We left the proposed rule out of the submission build because it incorrectly collapsed some sentences about places or events.

**Reproduction and limits (Korean history).** `npm test` runs the Node suite. `npm run eval:dev` uses 12 legacy and 16 later synthetic development pairs with annotations. The Korean v3 and v4 results from `npm run eval:sealed` use their original engine revisions. A separate post-hoc v3 replay using the 21b7b44 engine's legacy projection produces 0/233 misses, 569/569 recall, and 210/703 removal (29.9%); with the default tiers of 21b7b44 it produces 0/233 misses, 569/569 recall, and 104/703 removal (14.8%). Neither replaces the historical result. The safety metrics passed on both official v3 and v4 sets, not on every possible notice. Ambiguous text stays visible; irrelevant material can still appear early. The v3 post-hoc volume averages (6.75 full revision sentences, 3.03 changed sentences, 1.95 displayed cards, and 1.32 relevant changes) use different units and do not measure listening time. The replay archives exclude private authoring logs.


### English edition

The interface supports English and Korean. Set `?lang=en` or `?lang=ko`, or use the language link. Without an override, Korean browser locales select Korean and other locales select English. The notice text determines the parsing rules independently of the interface. English notices support grade declarations from Kindergarten through Grade 6, numbered class declarations, inherited audience headings, and conditional sentence labels. Ambiguous audiences remain visible. The English synthetic field-trip example demonstrates grade-specific, schoolwide, and collapsed other-grade changes.

The English development suite uses synthetic pairs in `fixtures/english-development.json` and focused tests in `test/english-phase2.test.js`. Sealed scores v1–v4 were measured on Korean notices (봉인 수치 v1~v4는 한국어로 잰 값입니다). The following English results are from separate, frozen sets, not a rerun after tuning on the same questions.

| English sealed evaluation | Pairs | Critical misses | Default recall | Relevant first card | Irrelevant changes per selection | Verdict |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| [A (`fcc060f`)](evaluation/sealed/en/RESULT_A_fcc060f.md) | 28 | 8/307 | 497/505 (98.4%) | 234/260 (90.0%) | 463/336 (1.38) | Failed |
| [B (`5adff53`)](evaluation/sealed/en/RESULT_B_5adff53.md) | 28 | 0/275 | 530/530 (100%) | 230/247 (93.1%) | 508/336 (1.51) | Passed the preset English gates |
| [C (`c9ccbea`)](evaluation/sealed/en/RESULT_C_c9ccbea.md) | 28 | 0/290 | 547/547 (100%) | 225/241 (93.4%) | 451/336 (1.34) | Passed the original gates and the new heading checks |

The recall and miss totals count labeled changes paired with grade/class selections, not notices or people. The irrelevance metric is reported but is not an English release gate; 1.51 remains above the earlier 0.5 Korean target. Neon and DeepSeek wrote the synthetic pairs in separate sessions that were not given the app code. Both models had advised on the English rules beforehand, and before round C a separate DeepSeek advisory session had read and run them. The two new DeepSeek sessions that wrote C received no rule files and made no tool calls. No real school notices or parent research were used in this evaluation.

In A, a schoolwide change could be folded under an unrelated grade when a clock abbreviation obscured a sentence boundary. B leaves structurally ambiguous text visible. After B passed, an AI agent ran the app with VoiceOver on a Mac. The supervising agent reviewed the speech log and found a misleading zero in the first heading. A follow-up audit found it in 105 of 111 B selections with grade/class-specific changes. C tests the revised heading: 140/140 first-group cards named the selected grade or class in the text or its notice heading, and 0/336 selections showed `(0)` or a categorical absence claim. In 102/136 selections with a grade/class-specific change, the first group contained at least one such change. The first group is not exhaustive; check the other visible changes too.

`npm run eval:sealed` prints the unchanged Korean v3/v4 JSON record first, then English A/B/C. Use `npm run eval:sealed -- --ko-only` for Korean only, or `node evaluation/sealed/en/run.mjs` for English only. The [English reproduction archive](evaluation/sealed/en/README.md) pins all three engines and replays C's heading scorer on the original browser capture. None of these evaluation files is shipped in `dist/`.

The English rules are bounded. A room or teacher name alone cannot establish a grade. Unrecognized or ambiguous audience wording is kept visible. Sentence boundaries and conditional language use heuristics. Mixed-language notices containing Hangul use the Korean rules.

Browser checks use `test/browser_ui.py`, including the bilingual reading order, keyboard navigation, and offline axe audits. These are not VoiceOver measurements. On `5adff53`, before the heading fix, the AI agent’s English VoiceOver check found a relevant first card and successful evidence-link return in 6/6 synthetic pairs each. Five of the six produced the misleading zero heading. This does not measure listening time.
