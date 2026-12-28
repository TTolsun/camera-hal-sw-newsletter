# Camera HAL SW 뉴스레터 Newsroom workflow

이 문서는 AOSP Camera / Camera Driver / SoC Platform 뉴스레터를, 사람의 수작업을 최소화하면서 주 1회(월요일) 만들어 내는 역할 기반(role-based) workflow를 설명합니다. 즉 후보 수집부터 LLM 작성, 검증, 검토용 PR 생성까지 각 단계를 어떤 역할이 맡는지 정리합니다.

## 사건별 편집 평가

### 매주 독자 의견 반영

예약 실행에서도 비교표와 점검 항목을 작성한다. 원문에 확인된 적용 범위가 두 가지 이상이고 판단에 영향을 줄 때만 `### 버전 비교` 아래에 열 이름과 각 행을 빈 줄로 구분한 평문 문단으로 적는다. 셀은 ` · `로 나눈다. `### 실무 체크리스트`에서는 각 문단에 점검 조건과 관찰할 결과를 적고 실제 수행 여부를 구분한다. HTML과 Markdown 출력기가 표와 목록을 만든다. 영문판에서는 `Version comparison`과 `Practical checklist`를 사용하며 행과 열의 수, 셀별 기술 표기와 점검 항목을 대조한다.

사건별 선별은 비교 검토 후 별도 전환하는 기능이다. `NEWSROOM_ISSUE_PLANNING=true`로 평가할 수 있다. 수집기는 공식 보안 공지와 검증 가능한 정식 빌드, 테스트 실패 판정·자동화 재개 같은 개발 도구 변경을 먼저 검토한다. `candidate_triage.review_trace`에서 관심 소재와 기간 내 릴리스의 최초 탈락 지점을 확인한다. 검증 순서에 우선권을 줘도 원문 확인 한도와 발행 자격 검사는 그대로 적용한다.

공식 GKI 빌드는 해당 주에 공개된 정식 태그, 브랜치, 버전과 날짜가 원문 표에서 재확인될 때 참고란에만 쓸 수 있다. 주요 기사 및 과거 누락 기사 보충 대상에서는 제외한다. 단일 기기별 예외는 순위를 낮추고, 공통 코드 경로 또는 심각한 보안 영향이 확인되면 별도로 평가한다.

매주 독자 의견을 직접 입력할 필요는 없다. 검토를 마친 피드백만 `src/shared/data/editorial-feedback.json` 배열에 PR로 반영한다. 한 번만 대조할 개인 원고는 저장소 밖의 JSON 배열을 사용한다. 로컬 수집과 생성에 같은 파일 경로를 `NEWSROOM_REVIEW_INPUT`으로 전달한다. 원고 전문, 개인정보, 인증 정보는 넣지 않는다.

```json
[
  {
    "url": "https://example.org/releases/1.2.3",
    "version": "1.2.3",
    "reviewed": "2026-01-05",
    "scope": "issue",
    "kind": "missed",
    "reason": "test_failure"
  }
]
```

- `url`은 수집된 공식 원문 주소다. 같은 페이지에 여러 버전이 있으면 `version`에 수집기의 `version_or_release`를 넣는다. 주소가 일치하지 않으면 `no_source_match`로 남긴다. 원문이 없을 때는 출처 등록이나 기존 seed 검증을 먼저 거친다.
- `reviewed`는 발행 기준일이다. `issue`는 해당 호에만, `ongoing`은 그 날짜 이후 일치하는 항목에 적용한다. 같은 범위에 여러 의견이 있으면 마지막 의견을 적용한다.
- `kind`에는 `interest`, `missed`, `skip`을 쓴다. `reason`은 `patch_scope`, `integration`, `test_failure`, `workflow_resume`, `device_quirk`, `other` 중에서 고른다. 원고가 제시한 의견은 근거를 대신할 수 없다.
- 생성 후 `shortlisted-candidates.json`의 `issue_decisions`에서 실제 주요 기사와 참고 항목, 보류 이유, 요청 소재별 판단을 확인한다. 편집 PR의 독자 관점 검토에는 첫 기사와 대안, 출처별 건수, 보류한 관심 소재를 표시한다.

### 기존 경로와 비교

03 실행은 승인된 후보 파일을 사용해 기존 선별과 사건별 선별을 비교한다. `npm.cmd run newsroom:shadow`는 모델이나 외부 사이트를 호출하지 않는다. 결과는 디버그 산출물의 `.tmp/weekly-shadow.json`에만 저장한다. 이 파일의 `main`은 선별 단계의 주요 기사 후보다. 실제 발행 여부는 별도 발행 검증에서 결정한다. 비교 실행 실패는 평가 자료 누락으로 처리한다.

로컬에서는 `NEWSLETTER_DATE`와 `NEWSROOM_CANDIDATE_INPUT_MODE=artifact`를 설정하고 같은 명령을 실행한다. 날짜별 검토 JSON을 명령 끝에 추가하면 후보 수집 누락과 선별 누락을 구분한다. 각 날짜의 배열에는 사건 식별자 `id`, 중요도 `priority`(`required`, `optional`, `exclude`), 공식 주소 배열 `urls`, 판단 이유 `reason`을 기록한다. 수집본에 존재하지 않는 사건도 포함한다. 필수 사건이 없는 주의 포착률은 미평가로 남는다.

`reviewed`는 해당 날짜의 검토 기록이 있는지 나타낸다. 검토자가 빈 배열을 제출한 경우에도 값은 `true`다. 필수 사건 중 적격 후보에 포함된 비율은 `recall`로, 주요 기사로 선정된 비율은 `selection_recall`로 구분한다. 주소를 대조할 때는 선별 단계와 같은 정규화 규칙을 적용한다.

고정 입력 재생은 `npm.cmd run newsroom:replay -- 검토파일.json`으로 실행한다. `--planned`는 사건별 선별을 사용하고 `--holdout`은 설계 확정 후 평가용 두 주를 포함한다. 실행 중인 코드의 정책과 재생 옵션을 반영한 정책 해시, 주별 입력 해시를 대조한다. 실제 기사 비교는 격리된 체크아웃에서만 같은 원문과 예산으로 수행한다. 새 경로에는 `NEWSROOM_ISSUE_PLANNING=true`를 지정한다. 발행 PR과 운영 상태에 평가 결과를 반영하지 않는다.

운영 전환 검토에는 연속 두 주의 결과가 필요하다. 각 비교 파일의 사본에 다음 검토 기록을 추가한다.

- `generation_review`에 동일한 `input_sha256`, 검토 자료 경로 `artifact`, 출처 오류와 과장 건수 `source_errors`, `overclaims`, 품질과 예산 판정 `gates_passed`, `budget_passed`를 기록한다. 읽기 요청 수와 바이트, 모델 호출·토큰·비용·재시도·시간의 증감을 비교한 자료를 첨부한다.
- `generation_review.baseline_usage`와 `generation_review.planned_usage`에는 각각 `requests`, `bytes`, `model_calls`, `tokens`, `cost_usd`, `retries`, `duration_ms`를 숫자로 기록한다.
- `reader_review.engineer`와 `reader_review.lead`에 서로 다른 익명 식별자 `reader_id`, 첫 화면을 30초 읽고 독립적으로 답한 `answer`, 근거 위치 `passage`, 오해 건수 `misunderstandings`를 남긴다. 달라진 판단은 `reader_review.changed_decision`에 적는다.
- 두 주의 입력 해시는 달라야 하고 선별 정책과 주요 모듈의 해시 `selection_sha256`는 같아야 한다. 기존 방식이 포착한 필수 사건을 새로 놓치거나 기존 주요 기사였던 필수 사건이 선정에서 빠지면 재검토한다.

`npm.cmd run newsroom:shadow -- --evaluate 첫주.json 다음주.json`은 검토 기록이 부족하거나 안전·예산 기준을 넘으면 실패한다. 검토를 통과해도 자동 전환하지 않는다. 편집자가 근거를 확인하고 별도 PR에서 기본값을 변경한다. 오류가 생기면 발행을 중단하고 `NEWSROOM_ISSUE_PLANNING=false`로 기존 선별을 복구한 뒤 같은 후보로 검증을 다시 실행한다. 수집기나 원문 검사 자체의 결함은 해당 변경을 되돌리는 별도 PR로 복구한다.

## 품질 게이트

newsroom pipeline은 실행마다 `articles/content/newsroom/YYYY-MM-DD/quality-report.json`과 `quality-report.md`를 만듭니다. 어떤 호가 발행 준비(publish-ready) 상태가 되려면, deterministic score(결정론적 점수)가 `src/shared/config/newsletter-policy.json`의 `qualityGatePolicy.threshold` 이상이어야 합니다.

이 threshold를 낮춘 것은 LLM 비용과 false negative(잘못된 탈락)를 줄이기 위한 운영 튜닝일 뿐, 품질 검증을 건너뛰는 것이 아닙니다. 점수가 threshold를 넘더라도, source gap(출처 공백), fact-check `must_fix`, 발행에 치명적인 deduction(감점)이 있으면 publish-ready로 보지 않습니다.

draft가 gate를 통과하지 못하면 generator가 재시도합니다.

- 재시도 횟수는 `NEWSROOM_MAX_QUALITY_RETRIES` 값만큼이며 기본값은 `1`입니다.
- 이미 article quality check를 통과한 section은 그대로 보존합니다.
- 재시도 한 번에서 repair(수리) 또는 replace(교체)할 section 수는 `NEWSROOM_MAX_SECTION_REPAIRS=1`로 제한합니다.
- `retry-history.json`과 `retry-history.md`에 locked article, failed section, repair policy, skipped repair section을 남깁니다.
- Gemini API의 retry 최대 대기 시간 기본값은 `GEMINI_RETRY_MAX_DELAY_MS=300000`입니다(300000ms = 5분).

quality gate는 AOSP Camera / Camera Driver / SoC Platform relevance, evidence specificity, engineering depth, actionability, source integrity, article composition을 점검합니다.

판정 결과는 두 종류로 나뉩니다.

- hard fail(즉시 차단): source 없음, source gap, duplicate main article, invalid/broken source URL, underfilled article count, 확장 범위(expanded scope)와의 연결이 없는 generic AI/main article이 여기에 해당합니다. 이 경우 점수가 충분해도 Hard blocker result: NEEDS_FIX 또는 `publish_ready=false`를 강제합니다.
- soft deduction(감점): actionability 부족, 약한 설명, local fallback image처럼 단독으로 발행을 막기보다는 개선 권고에 가까운 항목입니다. 점수와 report에 남깁니다. 단, 이렇게 감점된 뒤에도 Quality score가 정해진 threshold 미만이면 통과하지 못합니다.

`quality-report.json`의 `article_results`는 기사별로 `PASS` / `DEMOTE` / `FAIL`, hard fail reason, soft deduction, repair action을 표시합니다. 재시도 후에도 점수가 낮거나 blocker가 남으면, weekly workflow는 review PR을 만들고 `needs-fix`로 표시할 수 있습니다. 여기서 중요한 점은, 검토용 PR이 만들어졌다는 사실과 발행 가능 품질을 통과했다는 사실은 별개라는 것입니다. `publish-ready` 라벨과 PR body의 `final_publish_ready=true`가 둘 다 있을 때만 발행 가능한 이슈로 취급합니다.

workflow의 `create-newsroom-pr` job은 후보 수집, LLM 생성, 검증, review PR 생성을 담당합니다. 검토 가능한 `articles/content/newsroom/YYYY-MM-DD/` artifact와 PR body가 만들어지면, fact-check나 quality가 실패하더라도 이 job 자체는 성공할 수 있습니다. 반대로 치명적 생성 오류(fatal generation error)로 review artifact가 아예 없으면 job은 실패합니다.

publish/deploy gate는 다음 조건이 모두 충족될 때만 통과합니다: `final_publish_ready=true`, fact-check `PASS`, quality `PASS`, policy minimum article count(정책상 최소 기사 수), 발행 가능한 `composition_mode`, source integrity, stale claim 없음.

PR label은 상태를 구분해서 보여 줍니다.

- `needs-fix`: 편집장의 수리 또는 검토가 필요한 PR.
- `fallback-composition`: direct camera/driver 후보가 부족해 SoC/platform/tooling fallback을 썼지만 아직 `publish-ready`는 아닌 PR에만 붙는 진단(diagnostics) label.
- `thin-week`: 자동 발행 대상이 아닌, 신호가 얇은(thin) 주간 검토 경로.
- `publish-ready`: 최종 발행 gate를 통과한 PR에만 사용.

summary cache는 restore(복원)와 save(저장)를 분리하고, save를 `if: always()`로 실행합니다. 이렇게 하면 실패한 run 이후 재시도 비용이 줄어듭니다.

## Story Contract v2 운영 계약

새 기사는 `public_contract_version="story-v2"`, `generation_contract_version=2`,
`public_article.story_contract_version=2`를 함께 사용합니다. 과거 v1 발행본의 검증과
렌더링은 계속 지원하며, 기존 산출물의 버전을 일괄 변경하지 않습니다. 서로 다른 버전
패밀리를 한 주간호에 병합하거나 미지원 버전을 렌더링하면 실패합니다.

본문 형식과 작성 기준은 [뉴스레터 템플릿](NEWSLETTER_TEMPLATE.md), 작성 예시는
[수동 품질 예시](golden-examples/MANUAL_QUALITY_NEWSLETTER.md), 프롬프트 계약은
[LLM 프롬프트 운영 문서](operations/NEWSROOM_LLM_PROMPTS.md)를 따릅니다.

### 본문 검증과 수리

`public_article.body_markdown`은 평문 문단과 선택적인 소제목을 담습니다.
`public-body-markdown.js`의 정규화·파서·lint가 렌더링과 수리 주소의 공통 기준입니다.
HTML은 파싱한 텍스트를 이스케이프하며 임의 HTML이나 인라인 Markdown을 해석하지 않습니다.
`camera_hal_takeaway`와 출처는 본문 밖의 별도 계약으로 유지합니다.

수리 가능한 lint 위반은 품질 리포트의 `story-body` blocking 감점으로 기록합니다.
`reason_code`로 수리 정책을 선택하며, 사유에는 위반 구문 이름을 포함합니다.
블록 수리는 `/public_article/body_markdown/blocks/{i}`를 사용하고 `body_blocks` 미리보기로
대상을 확인합니다. 수리 후 lint와 기사 정체성 검사를 다시 수행합니다. 블록 수리가 실패하면
전체 본문 교체로 자동 전환하지 않고 해당 기사를 강등합니다. 전체 필드 교체는 허용된
구조 수리 경로에만 적용합니다. 필수 필드가 없는 v2 기사는 결정론적 문장 합성으로 채우지
않으며, 강등 후 기사 수가 정책 하한에 못 미치면 발행을 차단합니다.

출처 연결, 사실 확인, 주장 근거, 내부 문구 유출 검사는 v2 본문에도 적용합니다.
서사형 훅이나 소제목을 허용한다는 지침은 그 안의 사실 주장을 검증에서 면제하지 않습니다.

편집 출력에서는 같은 기사의 사실 필드와 출처 제목에 있는 모델명·버전 표기도 대조합니다.
원문 표기가 공개 산문에 없고 하이픈·슬래시를 공백으로 바꾼 형태만 있으면
`sections.identifier_notation` 의미 검증 오류로 기록하고 기존 제한된 semantic repair로
넘깁니다. 오류에는 기사 번호, 산문 필드, 원문 표기와 관측 표기가 포함됩니다.
검사기는 공개 문장을 직접 치환하지 않습니다. 수리 전에 사실·출처 제목의 표기를 고정해
모든 semantic repair와 public article judge 수리 결과를 기사 정체성에 맞춰 다시 검사합니다.
정규화가 보충한 표기도 포함하므로, 근거 표기를 바꿔 검사를 피할 수 없습니다.
원문이 두 표기를 모두 사용하거나 같은 기사의 공개 산문에 원문 표기가 남아 있으면
이 검사로 차단하지 않습니다. 일반적인 합성어, 날짜, 분수와 URL도 비교 대상에서 제외합니다.
공개 `source_subtitle`과 `source_links[].title`도 검사하되, 복사된 출처 라벨의 원문 표기가
작성한 산문의 오류를 숨기지 않도록 따로 대조합니다. fact claim은 원문 표기의 단서로만
쓰며, 공백 표기도 출처가 지원한다는 예외의 근거로 사용하지 않습니다.

### 주간 출력과 에디터 레터

병합·중복 제거·제한·최종 정렬을 마친 기사의 공개 headline, lead, camera_hal_takeaway로
`intro_letter`를 생성합니다. 기사들을 묶어 소개하는 연결 문장은 허용하지만, lead나 takeaway
문장을 그대로 옮기지 않도록 지시합니다(같은 페이지의 기사 요약과 본문에 이미 나오기 때문입니다).
채택은 두 단계입니다.

1. `lintIntroLetter`(결정론): 기사 커버리지, 공개 입력에 없는 기술 식별자, 내부 문구 유출,
   길이와 문장 수를 검사합니다.
2. `intro_letter_review` 단계(사실 확인, factcheck model group): 같은 공개 headline·lead·takeaway와
   레터를 받아 문장마다 근거를 판정합니다. 기사에 없는 사실·수치, 상태를 바꾼 표현(제안을 병합·배포로),
   조건을 뺀 확정 표현, 근거 없는 공통 추세, 사내 성과 같은 확인할 수 없는 효과가 하나라도 있으면
   거부합니다. `supported`가 정확히 true이고 근거 없는 문장이 없을 때만 통과이며, 검토자가 없거나
   오류·형식 위반이면 통과시키지 않습니다.

생성 지시문은 검사와 같은 상수에서 가져온 문장 수(2~5문장)와 글자 수(700자 이내) 상한을 알려 주고,
기사가 많으면 성격이 같은 기사를 한 문장에 묶도록 지시합니다.
둘 중 하나라도 실패하면 1회 재생성하고, 그래도 실패하면 제목에서 파생한 `weeklySummaryText`를
사용합니다. 재생성 호출에는 직전 응답이 버려진 이유(검사 실패 항목이나 근거 없는 문장)를
`previous_attempt_problems`로 함께 넘깁니다. 한 번 시도하면 생성 1회와 사실 확인 1회, 최대 두 번 시도하므로 LLM 호출은 최대 4회입니다.

저장된 레터는 검사 통과와 `intro_letter_source_hash` 일치를 모두 만족해야 재사용합니다.
생성 당시 사실 확인을 통과했고 hash가 공개 입력이 같음을 보장하므로, 재사용할 때는 사실 확인을 다시 부르지 않습니다.
이 hash는 최종 순서의 기사 identity, 공개 headline·lead·takeaway·정규화한 본문·출처를
포함하고 이미지와 발행 시각은 제외합니다. 기사 변경이나 hash 누락으로 재사용할 수 없고
재생성도 실패하면 레터와 hash를 함께 제거합니다. 순수 페이지 렌더링은 LLM을 호출하지
않습니다. 결과는 `intro_letter_status`와 `intro_letter_reason`에 남습니다.

홈페이지 표시용 `reader_brief`는 최종 렌더용 summary와 공개 기사 표시 helper로 만드는
결정론적 ReaderBriefV1입니다. 주간 index entry에 저장하며 issue.json에는 중복 저장하지
않습니다. 기존 `briefing`과 index `summary`는 제목 목록을 유지합니다. 유효한 번역은 영문
entry에도 별도 projection을 만들며 원문 변경으로 번역이 무효화되면 함께 제거합니다.
이미지 repair는 같은 identity의 item.image를 갱신하며 prose hash를 변경하지 않습니다.
이미지 필드만 바꾸는 repair는 저장된 기사 순서·제목·briefing을 유지하며, hash 도입 전
발행된 intro와 그 summary도 그대로 보존합니다. 이 호환 경로는 새 발행이나 공개 기사
수정에서 hash가 없는 레터를 재사용하는 예외가 아닙니다. 저장된 hash가 불일치하면
이미지 repair에서도 레터를 무효화합니다.

주간 산출물 쓰기가 실패하면 `weekly_output_status=failed`와 사유를 기록하고 발행을
차단합니다. 품질 검사 자체가 PASS여도 `final_publish_ready=false`, `validate_ok=false`로
처리합니다. 후속 산출물 판정도 이 실패를 존중하므로 기존의 정상 주간 페이지나 일자별
파일이 남아 있어도 새 실행을 발행 가능으로 승격하지 않습니다. 검토 자료가 있으면 진단
전용 PR을 만들 수 있으며, 실패한 실행의 일자별 인덱스 노출은 제거합니다.
`not_attempted`는 편집 검토 경로에서 쓰기를 시도하지 않았다는 뜻입니다. 주간 출력이
완료된 `written` 상태에서 부가 병합 리포트만 실패했다면 사유만 남기며, 이를 주간 출력
실패로 취급하지 않습니다.

### 계약 변경 시 운영 검증

스키마·작성 프롬프트·수리 허용 필드는 같은 변경에서 검토합니다. 스키마 변경 시
`schema-01-editor-acceptance.yml`로 설정된 세 모델의 실제 API 수용성을 확인합니다.
모델 수용성은 실행 시점의 결과이므로 harness를 유지합니다.

계약 버전 전환은 주 경계에서 진행하며 다음을 확인합니다.

- 본문 lint 실패, 블록 수리 성공, 수리 실패 후 기사 강등을 계약 테스트로 재현합니다.
- 과거 v1 `issue.json`을 변경 전후 렌더러에 동일하게 입력해 HTML·Markdown을 바이트로 비교합니다.
- `npm.cmd run test`와 `npm.cmd run validate`를 실행합니다.
- 첫 실행의 SHA, 주간 출력 상태, 에디터 레터 상태와 공개 페이지 HTTP 응답을 확인합니다.
  브라우저에서 소제목·시그니처 박스·레터의 실제 표시도 검수합니다.
- `retry-history.json`의 첫 시도에서 `(markdown_active_character)` 감점을 `dedupe_key`별로
  셉니다. 문자 개수가 아니라 블록·줄 단위이며, 수리 후 잔여 위반과 강등 건수는 따로 기록합니다.
  한 위치에서는 첫 위반 구문만 보고될 수 있으므로 감점 0건을 모든 수리 경로의 실측으로
  해석하지 않습니다.

롤백은 운영 `main`에서 즉시 실행하지 않습니다. 별도 브랜치에서 producer 전환과 그 위에
쌓인 후속 수정의 의존 관계를 확인하고, 역순으로 되돌린 뒤 전체 검증을 통과시킨 PR로
진행합니다. v2 수용 코드는 과거 발행본을 위해 유지합니다. 이미 v2로 발행한 주에 v1을
병합하지 않으며, 기존 주간호의 계약 마커를 바꿔 혼합 주 가드를 우회하지 않습니다.

## 목표

목표는 단순히 날짜별 newsletter 파일을 자동 생성하는 것이 아닙니다. 최신 소식을 수집하고, Camera HAL 엔지니어 관점으로 해석하고, 검증 가능한 초안을 PR로 남기는 것입니다. 사용자는 최종 편집장으로 PR을 승인하거나 수정 요청합니다.

```text
source registry
  -> candidate collector
  -> deterministic shortlist and final article selection
  -> LLM reporter (default: Gemini)
  -> LLM editor (default: Gemini)
  -> LLM fact checker (default: Gemini)
  -> static artifact writer
  -> npm run validate:post-generation
  -> newsletter/YYYY-MM-DD PR
```

## LLM provider 운영

기본 provider는 `gemini`입니다. 예약 자동 실행(scheduled run)은 `runtime-config.js`의 `DEFAULT_RUNTIME_CONFIG`에 정의된 provider/model/fallback model을 기본으로 씁니다. Stage 3은 Reporter, Editor, Fact-check, Repair, Judge에 해당하는 repo variable이 설정돼 있으면 그 단계의 기본값을 덮어씁니다. 예약 실행은 `LLM_PROVIDER`, `LLM_MODEL`, `LLM_FALLBACK_MODELS` repo variable을 읽지 않습니다.

`llm_provider`, `llm_model`, `llm_fallback_models` input이 `LLM_PROVIDER`, `LLM_MODEL`, `LLM_FALLBACK_MODELS` runtime env로 전달되는 경우는 `workflow_dispatch` 수동 실행뿐입니다. stage별 selector는 다음과 같습니다.

- Stage 1 source collection: 후보 1차 선별(`candidate_triage` stage, #1258) 한 번만 LLM을 호출하며 항상 code default provider/model을 씁니다. `llm_provider` selector는 없습니다.
- Stage 2 source discovery: `llm_provider`와 `llm_model`을 제공합니다. 단계별 모델과 공용 fallback repo variable을 전달하지 않습니다.
- Stage 3 final generation: `llm_provider`, `llm_model`, `llm_fallback_models`를 모두 제공합니다. `NEWSROOM_EDITORIALPLAN_MODEL`은 로컬 CLI 환경변수입니다.
- Stage 4 translation: 수동 입력 `translate_model`만 모델 환경변수 `NEWSROOM_TRANSLATE_MODEL`로 전달합니다.

이슈 초안에 나오는 `llm_api_provider`는 예시 이름이며, 현재 공개 workflow 계약은 `llm_provider`입니다.

provider별 자격 요건은 다음과 같습니다.

- `LLM_PROVIDER=gemini`: `GEMINI_API_KEY`만 있으면 됩니다.
- `LLM_PROVIDER=openapi`: 예약된(reserved) provider enum입니다. 전용 구현 PR이 나오기 전까지는 `provider_not_implemented`로 fail-fast합니다.

token은 GitHub Secrets에서만 읽고, log, artifact, PR body 어디에도 출력하지 않습니다.

## Role 1. Candidate Collector

- `src/shared/data/news-sources.json`의 enabled source를 읽습니다.
- JSON registry가 없을 때만 `docs/NEWS_SOURCES.md`의 `- Name: URL` 형식을 fallback으로 사용합니다.
- RSS 또는 HTML page에서 후보를 수집하고 `articles/content/collected-news/YYYY-MM-DD/candidates.json`을 생성합니다.
- media/community/candidate-only source는 최종 기사로 올리기 전에 공식 출처 교차 확인이 필요합니다.

이월 후보는 직전 취재 주차의 정기 실행 병합 파일을 우선합니다. 병합 파일이 없으면 직전 성공 기록에 연결된 원본과 매니페스트의 경로, 날짜, 해시, 이월 건수와 잘림 여부를 대조합니다. 수동 실행에서는 빈 목록만 인정합니다. 원본이 손상됐거나 예상 파일이 없으면 편집자 검토 대상으로 남깁니다.

### Reddit Data API 설정

[Reddit의 이용 승인 정책](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy)에 따라 Devvit 외부에서 GitHub Actions로 뉴스레터의 프로젝트 링크를 탐색하는 용도에 대한 명시적 승인이 필요합니다. [Data API 안내](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki)에서 신청 경로를 확인합니다. 이 수집기는 승인된 기밀 클라이언트의 앱 전용 OAuth `client_credentials`를 사용합니다.

1. 승인 후 저장소의 Actions Secrets에 `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_CONTACT`를 설정합니다. 연락처는 `u/`를 뺀 Reddit 사용자명입니다. Actions Variables에 `REDDIT_API_APPROVED=true`를 설정하면 수집 단계에만 전달됩니다. 로컬 실행에서는 같은 이름의 환경 변수를 사용합니다.
2. 수집은 등록된 여섯 커뮤니티의 검색 조건에 맞춰 최신순으로 각 100건씩 최대 네 페이지를 확인합니다. 주간 범위는 시작 시각을 포함하고 종료 시각을 제외합니다. 요청 사이에 최소 2초를 두며 잔여 한도가 없거나 429를 받으면 `Retry-After`와 `X-Ratelimit-Reset` 중 더 늦은 시각까지 기다립니다. 대기 정보가 없으면 60초를 적용합니다. 65초 이내인 경우에만 실행 전체에서 한 번 재시도하고, 한도 초과가 지속되면 후속 요청을 보류합니다.
3. `candidates.json`의 `reddit_discovery.sources`에서 `not_checked`, `failed`, `partial`, `searched`와 사유를 확인합니다. 승인이나 인증 정보가 없으면 Reddit 요청은 0건이며 누락 여부는 미확인입니다. 검색 성공도 모든 게시물을 확인했다는 의미는 아닙니다.
4. 게시물과 작성자 정보는 보관하지 않습니다. 등록한 프로젝트 도메인의 링크에서 쿼리와 프래그먼트를 지우고 같은 주에 독립 수집한 날짜 근거가 있는 공식 후보와 대조합니다. 일치한 후보는 검토 순서에만 반영합니다. 독립 수집 목록에 없는 링크는 `unmatched_project_links`에 최대 50개를 남기고 자동으로 접속하거나 발행하지 않습니다.

## Role 2. LLM Reporter

공식 Gerrit의 병합된 카메라 변경은 날짜와 수집 기간을 확인한 뒤 커밋 설명에서 장애 원인과 결과를 함께 찾습니다. 요청 간 설정 충돌, 세션 설정을 합칠 때 사라진 사용자 설정, 재시도 후 결과 식별자가 맞지 않아 촬영이 멈추는 경우가 해당합니다. 한 출처에서 자동 검토 대상이 상한을 넘으면 장애 근거가 구체적인 변경부터 검토 대상을 확보합니다. 명시적인 검토 요청과 기존 출처별 상한은 유지하며, 본문 편성 단계에서는 기존 자격 기준을 통과한 후보의 순위를 정할 때 이 근거를 사용합니다.

AI·개발 생산성 기사는 이번 주 공식 1차 자료에서 개발자가 확인할 수 있는 작업 변화를 찾습니다. 예를 들어 기본 설정 변경에 대응하는 명령이나 되돌리는 방법, 테스트 실패 감지 방식의 변화가 해당합니다. 모델 출시와 성능 홍보만으로는 자리를 배정하지 않습니다. 기존 메인 기사 자격을 통과한 후보 중 근거가 가장 강한 한 건을 전체 기사 상한 안에서 편성하고, 적합한 후보가 없으면 기존 기사 순서를 유지합니다. 컴파일러와 네이티브 개발 도구의 기존 독립 편성 규칙은 유지합니다.

Claude Code와 Codex 릴리스가 선정되면 같은 주에 수집한 해당 업체의 공식 발표와 블로그에서 추가 모델명과 버전이 일치하는 메인 적격 후보를 찾습니다. 한 건으로 좁혀지고 릴리스 원문에서도 모델 추가를 확인한 경우에만 남은 수집 예산으로 연결합니다. 발표는 별도 기사로 세지 않습니다. Anthropic, Claude Blog, OpenAI, Google DeepMind의 모델 관련 글 자체가 생산성 기사로 선정되면 해당 원문 안에서 근거를 찾습니다.

코딩 시험의 표 머리글과 조건, 기본 설정 그래프의 제목과 설명, 실제 장애 분석과 대형 저장소 및 회귀 테스트 사례를 함께 검토합니다. 로고가 인용문에 붙어 있는 경우에만 회사명을 연결합니다. 토큰 단가, 작업당 비용과 출력량은 구별하고 다른 시험 버전의 실행 환경 연구는 배경으로만 사용합니다. 자료가 없거나 모델이 다르면 해당 비교를 생략합니다.

`shortlisted-candidates.json`의 `productivity_review`에는 판단 근거와 결정론적 선별 결과가 남습니다. `outside_shortlist`는 초기 취재 목록 상한 밖의 순위입니다. 선정된 기사는 원래 순위와 관계없이 실제 취재 입력에 포함합니다. 최종 편성은 원문 검증과 편집 계획을 거친 뒤 `coverage-reconciliation.json`에서 확인합니다.

LLM을 호출하기 전에, `src/generator/select/newsroom-selection.js`가 deterministic(결정론적)으로 후보를 정리합니다. 순서는 다음과 같습니다.

1. `articles/content/collected-news/YYYY-MM-DD/candidates.json`을 읽고 source-gap/watch/reference 후보를 제거합니다.
2. URL과 거의 같은 제목(near-duplicate title)을 dedupe합니다.
3. 자격을 갖춘(eligible) 후보를 점수화한 뒤 `articles/content/newsroom/YYYY-MM-DD/shortlisted-candidates.json`을 작성합니다.

LLM prompt에는 후보 전체가 아니라 `articles/content/newsroom/YYYY-MM-DD/article-capsules.json`의 compact capsule(압축 캡슐)만 전달합니다.

shortlist는 기본 8-12개 수준이고 hard cap(상한)은 12개입니다. 핵심은 **LLM이 아니라 local selector(결정론적 코드)가 main article 후보를 정한다**는 점입니다. selector는 LLM reporter/editor prompt가 돌기 전에 deterministic scoring으로 후보를 줄이고, `src/shared/config/newsletter-policy.json`이 정한 final main article input을 고릅니다.

scoring은 다음을 함께 봅니다: `direct_aosp_camera`, `camera_driver_image_pipeline`, `cpp_ai_tooling_fallback`, `android`, `generic_tech_watchlist` bucket 분류와 더불어 구체 evidence, 최신성, 실무 actionability, source reliability.

다음은 main article에서 제외되거나 크게 감점됩니다: source gap, 날짜 근거 없음, dated evidence 없는 watch page, 구체 API/component 근거 없음.

추가 규칙:

- SoC/CPU/GPU/NPU/ISP/power/thermal/performance 기사는 정책상 supporting main bucket일 때만 main article 보강에 쓸 수 있습니다.
- `generic_tech_watchlist`는 main article로 올리지 않고 briefing/watchlist로 둡니다.
- 자격을 갖춘 비중복(non-duplicate) final input이 정책상 article count range를 못 채우면, 생성은 일찍 실패하고 `articles/content/newsroom/YYYY-MM-DD/recovery-prompt.md`를 남깁니다.

- 수집 후보 중 AOSP Camera, Camera HAL, Camera Driver, V4L2/libcamera, ISP/image sensor, Android platform camera-adjacent, SoC platform, C++, LLVM/Clang/GCC, AI workflow와 관련된 항목을 점수화합니다.
- source name, source URL, candidateOnly, requiresCrossCheck, imageCandidates를 유지합니다.
- 출력: `articles/content/newsroom/YYYY-MM-DD/reporter-candidates.json`.
- `article-capsules.json`은 title, url, source, published_date, topic_type, component, what_changed, why_hal_engineer_cares, evidence, risk, score를 중심으로 한 compact prompt 입력입니다. stage별로 전달하는 capsule이 다릅니다: reporter stage에는 상위 shortlist capsule 8-12개, editor/fact-check/repair/completion stage에는 최종 선택된(final-selected) 또는 필요한 completion capsule만 전달합니다.

LLM reporter는 수집된 후보 전체가 아니라 deterministic shortlist만 받습니다. 요약, tag, evidence field를 보강할 수는 있지만, local이 정한 `selected=true` final article decision은 반드시 그대로 유지해야 합니다.

## Role 3. LLM Editor

- 한국어 newsletter 초안을 작성합니다.
- 각 주요 기사는 확인한 사실, 배경지식, Camera HAL 관점, Action Item, Sources를 포함합니다.
- 이미지 URL을 새로 만들지 않고 collector가 제공한 `imageCandidates`에서만 선택합니다.
- 출력: `articles/content/newsroom/YYYY-MM-DD/editor-draft.json`, `articles/content/newsroom/YYYY-MM-DD/editor-draft.md`.

editor는 deterministic final article input과 locked/retry context만 받습니다. retry가 필요할 때의 처리 방식은 다음과 같습니다.

- 통과한 section은 lock(고정)하고, repair prompt는 실패한 section만 다시 생성하도록 요청합니다.
- source gap이나 자격 없는 source(ineligible source)는 다시 쓰지(rewrite) 않고 demote(강등) 또는 replace(교체) 대상으로 처리합니다.
- weak HAL relevance와 duplicate는 replace 대상, missing actionability와 required/evidence 부족은 같은 출처 안에서 고치는 same-source section repair 대상으로 나눕니다.
- retry artifact에는 `locked_sections`, `failed_sections`, `regenerated_sections`, `repair_plan`, `skipped_repair_plan`, 그리고 거부된 retry output을 기록합니다.

## Role 4. LLM Fact Checker

- 출처 누락, 과장 표현, 사실과 해석 혼동, Action Item 누락, Camera HAL 관점 약화를 확인합니다.
- `NEEDS_FIX`와 `must_fix`가 있으면 workflow의 최종 gate가 실패해야 합니다.
- 출력: `articles/content/newsroom/YYYY-MM-DD/fact-check-report.json`, `articles/content/newsroom/YYYY-MM-DD/fact-check-report.md`.

### 편집 검토에서 놓친 근거 찾기

최종 `quality-report.json`의 `editorial_evidence`에서 기사별 점검 근거와 출처별 탈락 단계를 확인합니다. `briefing`의 `cited`는 검토자가 공개 문단을 지정했다는 뜻입니다. 인과관계의 정확성은 연결된 원문과 다시 대조합니다. `review_flags`는 성능 효과, 하드웨어 원인 귀속, 내부 처리 정보 노출, 번역투를 다시 읽어 볼 단서입니다. 이 지표는 발행 점수와 재시도 판정을 바꾸지 않습니다.

출처별로 `fetch_failed`, `extraction_issues`, `filter_counts`, `outcomes` 순서로 살펴봅니다. 수집 실패와 날짜 추출 실패를 먼저 확인하고, 1차 선별에서 빠진 후보와 최종 지면에서 빠진 후보를 구별합니다. 수집 건수가 0이어도 해당 주에 변경이 없었다고 단정할 수 없습니다.

기본 편집 순서는 본문 자격이 있는 후보 중 공식 발표일과 카메라 서비스의 CVE 및 수정 근거를 갖춘 보안 공지를 일반 단신보다 먼저 검토합니다. 같은 등급 안의 정책 순서와 기사 수 제한은 유지합니다. 최근 주간호의 공통 용어는 중복 확인에만 쓰고 새 사건을 설명하는 근거는 해당 원문에서 찾습니다.

## Role 5. Artifact Writer

- Pages 조립기(`node src/generator/publish/assemble-site.js --out _site`)가 공개 주간 색인과 `homepage-headline.json`의 현재 헤드라인을 읽어 `_site/data/homepage.json`과 `_site/data/homepage-en.json`을 생성하고 최신호를 홈 HTML에 미리 표시합니다. 로컬 미리보기는 조립한 디렉터리에서 실행합니다. 주제별로 전체 기사에서 최신순과 오래된순을 각각 추출하며 전체 목록은 아카이브에서 제공합니다. 용량 초과 시 조립을 중단합니다.
- 실행일을 발행 ISO 주로 해석해 `articles/newsletters/YYYY-Wnn/{newsletter.md,index.html,issue.json}`과 `articles/data/newsletters-weekly.json`을 기록합니다. 같은 주의 서로 다른 기사는 정책상 주간 상한 안에서 누적합니다.
- 새 실행은 날짜 공개 폴더·HTML·Markdown을 만들거나 `articles/data/newsletters.json`에 항목을 추가하지 않습니다. 기존 날짜 파일·인덱스·제공 중인 영어 URL은 보존합니다. newsroom/수집·품질·비용·리뷰 산출물은 계속 실제 실행일 `YYYY-MM-DD`를 사용하며, 보도 대상 주인 `coverage_week_key`와 발행 주를 혼용하지 않습니다.
- 새 상태는 `public_output_lane=weekly`, `legacy_dated_output_enabled=false`를 기록합니다. 품질·출처·이미지 계보·공개 LLM 판정은 날짜 인덱스 추가와 무관하게 실행일과 발행 주로 검사합니다. 실패 시 소유권과 Git revision이 일치하는 transaction baseline으로 주간 공개본·인덱스·헤드라인·노출 state를 복원하며, 새 주간호 누락을 이전 공개본이나 과거 날짜 retention으로 승인하지 않습니다.
- `articles/content/newsroom/YYYY-MM-DD/editor-in-chief-brief.md`, `00-review-guide.md`, `release-qa-report.md`, `artifact-manifest.json`을 생성합니다.
- `00-review-guide.md`는 아래 순서로 review artifact를 묶습니다.
  1. 편집장 브리프
  2. Seed 근거 요약
  3. 최종 기사 / 공개 출력
  4. 사실성 / 품질 / HAL 게이트
  5. 후보 선정 진단
  6. 필요 시 확인
  7. 디버그 근거
  8. 미분류 산출물
- `artifact-manifest.json`은 `schema_version=5`입니다. version 4에서 `committed_artifacts[]` 항목이, version 5에서 `files[]`와 `review_artifacts[]` 항목이 `size`·`sha256`을 버렸습니다 — 커밋되는 파일의 바이트 정본은 Git tree이므로 매니페스트는 두 번째 정본을 두지 않습니다. `files[]` 항목은 `path`만 담고 실제로 존재하는 파일만 넣습니다. review 순서, 빠진 예상 artifact(missing expected artifact), `review_blocking`, `review_attention_required` 같은 안내성(advisory) metadata는 `files[]`가 아니라 `review_artifacts[]`에 둡니다.
- `review_blocking`과 `review_attention_required`는 리뷰어 안내용 metadata입니다. 이 값은 deterministic publish gate, quality gate, source gate, public artifact readiness 판단을 변경하지 않습니다.
- `artifact-manifest.json`은 파일 이름 기준으로 manifest `files[]`에서 제외합니다 — 자기 자신뿐 아니라 **모든** artifact-manifest가 빠집니다. 자기 자신의 내용은 자기 안에 기록할 수 없고, 다른 날짜의 매니페스트는 이 실행의 리뷰 대상이 아닙니다. `00-review-guide.md`와 `release-qa-report.md`는 존재하면 `files[]`에 포함될 수 있지만 derived artifact라서 `missingRequired` 판단에는 사용하지 않습니다.
- Manifest surface는 두 가지입니다.
  - `articles/content/newsroom/YYYY-MM-DD/artifact-manifest.json`: date-scoped review package manifest입니다. `files[]`와 `review_artifacts[]`는 review inventory 기준으로 생성합니다.
  - snapshot root `artifact-manifest.json`: workflow snapshot manifest입니다. `.tmp/**`, cache, debug file 같은 snapshot file을 추가로 포함할 수 있으며 같은 `schema_version=5`와 review metadata field를 사용합니다. 이 manifest의 `files[]`도 `path`만 담습니다 — `size`·`sha256`을 읽는 소비자가 없었고(#1018), 이 배열에 섞이는 두 종류 어느 쪽도 사본을 둘 이유가 없기 때문입니다. 커밋되는 항목은 Git tree가 바이트 정본이라 매니페스트 사본이 곧 어긋나는 두 번째 정본이 됩니다. 커밋되지 않는 항목은 파일 자체가 이 매니페스트와 같은 `newsroom-final-debug-<run_id>` Actions artifact 안에 함께 들어가므로, 해시 사본이 따로 가리킬 정본이 없습니다. 어느 쪽인지는 경로 접두가 아니라 보존 등급이 가릅니다(`retentionCommitAllowlist`) — heavy 등급은 `articles/**` 아래에 있어도 커밋되지 않으므로 두 번째 갈래입니다. 그래서 해싱 대상도 heavy 등급(`debug_heavy`·`transient_attempt`) 파일로 좁혔습니다. heavy 목록만 `size`·`sha256`을 유지합니다 — 같은 모양이 커밋되는 date-scoped 매니페스트에도 실리는데 정작 그 파일은 PR diff에 없어서, 리뷰어가 Actions artifact에서 내려받은 파일이 그 실행의 것인지 확인할 수단이 이 값뿐입니다. 이 정리 이후 생성되는 매니페스트부터는 `schema_version=5`가 두 manifest surface에서 같은 `files[]` 모양 하나만 가리킵니다. 보존 기간(14일) 안에 남아 있는 기존 Actions artifact의 스냅샷 매니페스트는 여전히 `schema_version=5`에 `{path, size, sha256}`입니다.

### 결정론적 이미지 바인딩 repair

editor는 이미지의 권리나 관련성이 불확실하면 `selectedImage`를 비워 두고, renderer는 local fallback visual(로컬 대체 이미지)을 씁니다. 생성이 끝나면 workflow가 `npm run newsroom:repair-images -- --date <date>`를 실행합니다. 이 명령은 실행일 editor-draft의 유효한 `imageCandidates` 중 audit 규칙을 통과한 후보를 deterministic하게 binding하고 주간 공개본을 동기화합니다. 새 주간 전용 실행은 같은 날짜의 과거 HTML/Markdown이 있어도 덮어쓰거나 누락된 사본을 만들지 않습니다. lane 선언이 없는 과거 실행이나 날짜 출력 capability가 있는 legacy 실행의 기존 날짜 repair 호환 경로는 유지합니다. local fallback visual은 유효한 candidate가 정말로 하나도 없는 기사에만 남습니다.

repair는 같은 ISO week의 weekly 산출물도 함께 동기화합니다. 동작은 다음과 같습니다.

- weekly upsert는 identity가 같은 기사를 exact duplicate로 거부합니다. 따라서 단순 재실행만으로는 수리된 이미지가 weekly에 반영되지 않습니다.
- 그래서 repair는, identity가 일치하는 weekly section의 image field를 daily editor-draft 상태로 직접 복사합니다. 그런 다음 `articles/newsletters/<weeklyKey>/{index.html,newsletter.md,issue.json}`을 다시 만들고 `articles/data/newsletters-weekly.json` entry의 `article_images`를 갱신합니다.
- weekly artifact가 없으면 아무 일도 하지 않으며(no-op), 여러 번 실행해도 결과가 같습니다(idempotent).
- 수리 대상(repairable) 기사가 0인 날짜라도 `--date`로 실행하면 weekly 동기화는 항상 수행합니다. 덕분에 오래된(stale) weekly를 재실행으로 복구할 수 있습니다. (반면 `--all-repairable`은 repairable이 0인 날짜는 방문하지 않습니다.)
- `article_images`에 https 이미지가 하나도 없으면, site-root 기준 상대 경로(fallback) 1개를 넣어 둡니다. 이렇게 해서 홈페이지 Latest card가 항상 이미지를 갖도록 보장합니다.

## Role 6. Validator

`npm run validate`는 저장소 전체(repository-wide)의 safety gate입니다. Stage 3 final workflow에서 생성 직후에 도는 post-generation gate는 `npm run validate:post-generation`을 씁니다. 이 chain은 `validate:quality`를 다시 돌리지 않고, 대신 final Markdown/HTML public artifact를 `validate:llm-publication-quality`의 LLM API judge로 확인합니다.

주요 validate 단계는 다음과 같습니다.

- `npm run validate:config`: `src/shared/data/news-sources.json`의 구조, 필수 field, source ID, URL, category-to-section mapping, source entry 안의 중복 `section` 금지, canonical JSON formatting을 확인합니다.
- `npm run validate:site`: metadata, 파일 존재, TODO leak, 중복 날짜(duplicate date), required sections, source/reference, HTML class hook, anchor balance를 확인합니다.
  - 검증 대상(current/changed/generated)에 해당하는 artifact에 fact-check `must_fix`가 남아 있으면 hard fail입니다.
  - 같은 `must_fix`가 엄격 대상 밖의 과거(historical) artifact에서만 발견되면, 소급해서 hard fail 처리하지 않고 warning-only로만 기록합니다. 단 그래도 publish-ready로 보지는 않습니다.
- `npm run validate:images`: article image URL과 local fallback file의 존재를 확인합니다.
  - 외부 이미지가 404, timeout, invalid content-type 등으로 실패하더라도, local fallback이 있고 최종 `selectedImage`가 fallback 경로로 정리돼 있으면 warning only입니다.
  - 원본 URL은 `originalImage` 또는 `resolvedImage.originalUrl`에 보존합니다. fallback 파일이 없거나 깨진 외부 URL이 publish 산출물에 그대로 남은 경우에만 fail합니다.
- `npm run validate:quality`: deterministic quality report를 다시 계산해 다음을 차단합니다: 정책상 article count range 위반, Primary Camera Stack 필수 조건 미달, forbidden main bucket 포함, main section 간 source URL 중복, source 누락, Camera HAL perspective 누락, action item 부족, source-gap에 매핑된 candidate, dated evidence 없는 selected candidate. AI/C++ 기사는 정책상 supporting main bucket일 때만 보강 기사로 허용합니다.
- `npm run validate:post-generation`: Stage 3 final workflow에서 public newsletter files가 준비된 뒤에 도는 post-generation gate입니다. `validate:quality`는 포함하지 않고, `validate:llm-publication-quality`가 LLM API로 실제 렌더링된 public artifact를 검사합니다.
- `npm run validate:localization`: 유지 대상 문서와 표시용 JSON 값이 한국어 규칙을 지키는지 확인합니다.

## 편집자 승인 발행 정책

발행 상태를 나타내는 값들의 의미는 다음과 같습니다.

- `publish-ready`: AI가 자동으로 발행해도 되는 상태입니다. `has_ai_publish_ready=true`이고 **이미지 계보 감사 스텝(`audit-images`)이 성공했을 때만** 씁니다(#886). 감사 스텝은 실패해도 그 주 PR이 남도록 강등돼 있어서, 감사가 실패했거나 아예 돌지 않은 주에 이 label이 붙으면 강등이 곧 게이트 제거가 됩니다. 그래서 label 스크립트는 감사 outcome이 `success`인 경우만 통과로 봅니다 — `skipped`·`cancelled`는 통과가 아닙니다.
- `review_publication_ready=true`: `public_newsletter_ready=true`인 검증된 public issue가 있지만 `final_publish_ready=false`라서, 편집장이 검토한 뒤 merge해야만 공개할 수 있다는 뜻입니다. 이 값은 파일이 존재하는지(raw file existence)가 아니라 `resolve-reviewable-artifacts`의 public newsletter readiness 결과에서만 파생합니다.
- `diagnostics_only=true`: `review_pr_ready=true && public_newsletter_ready=false`인 진단 전용 PR입니다. merge해도 Newsletter 홈페이지에는 표시되지 않으며, public files가 왜 없는지를 PR body에 남겨야 합니다.
- `homepage_visible_after_merge=true`: 새 실행은 발행 주의 HTML·Markdown·issue.json, `newsletters-weekly.json`의 정규 주 키/경로, 홈과 두 인덱스 전역 계약 및 실제 실행일의 주간 쓰기 근거를 `resolve-reviewable-artifacts`가 재검증한 경우에만 설정합니다. 같은 주 재실행은 공개 바이트가 같아도 허용하지만, 다른 실행일의 성공 상태나 이전 주간호 존재만으로 준비를 승인하지 않습니다. lane 선언이 없는 과거 상태의 날짜 산출물·retention 검증은 유지합니다.
- `needs-fix`: 편집장 검토 또는 수정이 필요한 상태입니다. label 부착 규칙은 다음과 같습니다.
  - 자동 발행 기준을 통과하지 못한 editor review PR에는 넓은 의미의 신호인 `review-only`를 붙입니다.
  - 그중 public files가 준비된 review publication PR에는 `review-only-publication`을, public files가 없는 진단 PR에는 `diagnostics-only`를 함께 붙입니다.
  - 이 두 세부 label은 동시에 붙으면 안 됩니다.
- `final_publish_ready=false`: 자동 발행 기준을 못 채웠다는 뜻입니다. 다만 이 값 하나만으로 `review_publication_ready=true`인 PR의 공개 가능성을 막지는 않습니다.
- `2-01 Auto - Check site and images (PRs and main)` (`.github/workflows/site-01-validate.yml`): 구조 검증(structural validation)은 blocking으로 유지하고, quality/fact-check 문제는 발행을 막지 않는(non-blocking) annotation으로 보고합니다.

## URL Summary Cache

Reporter가 만든 summary record는 두 위치에 cache됩니다: `cache/news-summary/by-url/{sha256(normalized_url)}.json`과 `cache/news-summary/by-content/{content_hash}.json`. 이 cache file은 의도적으로 Git에 추적하지 않으며(untracked), CI에서는 `actions/cache`로 복원합니다.

cache hit 판정 순서는 다음과 같습니다.

- 먼저 같은 normalized URL이 있는지 확인합니다.
- URL이 다르더라도 `content_hash`가 같으면 by-content record를 재사용합니다.

`content_hash`는 title, summary, version/release, API/component, behavior evidence를 중심으로 계산하고 URL, published date, source metadata는 제외합니다. 따라서 published date나 source label만 바뀐 경우에는 summary를 다시 만들지 않고, freshness와 metadata만 현재 candidate를 기준으로 다시 판단합니다. 반대로 article evidence가 바뀌면 `content-hash-mismatch`로 보고 miss 처리합니다.

generator는 `articles/content/newsroom/YYYY-MM-DD/summary-cache-report.json`, `summary-cache-report.md`, `.tmp/summary-cache-report.json`에 cache hit/miss와 miss reason을 남깁니다. 이 report는 비용 분석용 debug artifact이며, generated cache file 자체는 `cache/news-summary/` 아래에 남아 PR diff에 포함되지 않습니다.

## Cost Report

생성기는 LLM 호출 비용을 `.tmp/newsroom-cost-report.json`과 `articles/content/newsroom/YYYY-MM-DD/cost-report.md`에 기록합니다. Gemini 비용은 응답의 사용량과 요청 시점의 로컬 가격표로 추정합니다. 실제 청구액은 공급자 명세에서 확인하세요.

공통 LLM 클라이언트가 `provider.execute`를 호출할 때마다 한 건으로 셉니다. 같은 모델로 재시도하거나 다른 모델로 전환한 시도도 각각 포함합니다. SDK 내부의 재시도는 별도로 세지 않습니다. JSON 파싱이 실패해도 응답에서 비용을 산정할 수 있으면 한 번 합산합니다. 응답을 받지 못하면 `response_received=false`로 기록하며, 호출 예산 리포트의 성공 응답 수에서는 제외합니다.

- 전체와 공급자별·단계별·모델별 측정률(`cost_coverage_percent`)은 비용을 산정한 시도 수(`measured_request_count`)를 전체 시도 수(`request_count`)로 나눈 백분율입니다. 호출이 없으면 비용과 측정률 모두 `n/a`입니다. 호출은 있지만 모두 미측정이면 비용은 `n/a`, 측정률은 0%입니다. 사용량이 확인된 0달러는 측정 건수에 포함합니다.
- 미측정 시도의 `estimated_cost_usd`는 `null`입니다. `unmeasured_reasons`에서 시간 초과(`timeout`), 할당량 오류(`quota_error`), 기타 API 오류(`api_error`), 사용량 누락·오류(`missing_usage`, `invalid_usage`), 가격 미등록(`unknown_pricing`), 계산 실패(`measurement_error`), 사유 불명(`unknown_cost`) 건수를 확인합니다.
- 일부만 측정되면 금액에 `(partial)`을 표시합니다. 비용 경고는 이 부분 합계에 기존 기준을 적용하며 발행을 차단하지 않습니다. 경고가 없어도 미측정 시도의 과금 여부는 알 수 없습니다.
- 토큰 수는 항목별로 확인된 값만 더합니다. 예를 들어 응답에 총 토큰 수만 있으면 총합에는 반영하지만 입력과 출력 토큰 수를 추정하지 않습니다. 해당 항목에 확인된 값이 한 건도 없으면 JSON에 `null`, 표에 `n/a`로 표시합니다.

post-generation judge(`npm run validate:post-generation`)는 generate와 다른 프로세스에서 돌기 때문에, judge 호출 뒤 판정 통과·실패와 관계없이 generate가 남긴 `.tmp/newsroom-cost-report.json`에 자기 호출을 더해 두 파일을 다시 씁니다. 같은 stage의 이전 judge 호출은 빼고 더하므로 다시 돌려도 쌓이지 않습니다. `.tmp` 리포트가 없거나 날짜가 다르면 judge 호출만으로 불완전한 리포트를 쓰지 않도록 건너뛰고 경고만 남깁니다.

Gemini request에는 stage별 thinking budget(추론 예산)과 temperature를 적용합니다. thinking budget 기본값은 stage별로 reporter `512`, editor/completion `1024`, repair `1024`, fact-check `2048`, judge `1024`, scoring `0`입니다. editor/fact-check/judge에서 thinking budget을 켜면 하루 약 12K thinking 토큰이 추가되는데, Gemini 2.5 가격 기준으로 수 센트 수준입니다. 이는 fact-check 정확도와 publication-ready 판정의 신뢰도가 올라가는 것으로 정당화됩니다. 비용이 예상을 넘으면 `GEMINI_THINKING_BUDGET_JUDGE=0` 같은 env override로 코드 변경 없이 바로 조정할 수 있습니다.

temperature 기본값도 stage별로 다릅니다: reporter `0.30`, editor `0.40`, fact-check `0.20`, repair `0.25`, judge `0.20`, source discovery `0.45`, 기타(default) `0.35`. `GEMINI_TEMPERATURE_*` 환경변수로 각 stage를 따로 조정할 수 있습니다(범위 0 이상 2 이하).

thinking budget과 temperature는 `GEMINI_THINKING_BUDGET_*`, `GEMINI_TEMPERATURE_*` 환경변수로 조정합니다. cost report의 call row에는 실제 response의 `thinking_tokens`와 함께 `thinking_budget_requested`, `thinking_budget_applied`, `thinking_level`이 남습니다. Gemini 3.x 호출은 budget 숫자를 보내지 않으므로 `thinking_budget_applied`가 `null`이고, `cost-report.md`의 Applied Budget 칸에는 실제로 보낸 `thinkingLevel`(예: `MEDIUM`)이 찍힙니다.

thinking 설정은 호출하는 모델의 패밀리(family)에 맞춰 다르게 전달됩니다.

- Gemini 3.x 호출: `thinkingBudget` 대신 `thinkingLevel`을 씁니다. budget 값을 `<=512`이면 LOW, `<=2048`이면 MEDIUM, `>2048`이면 HIGH로 번역합니다.
- `gemini-2.5-flash-lite`: budget을 유효 범위(512~24576)로 클램프(clamp)하고, budget이 0이면 thinkingConfig를 아예 생략합니다.
- `gemini-2.5/2.0-flash`: `thinkingBudget`을 그대로 사용합니다(0이면 off).

Gemini 3.x에서는 내부 `disabled` profile의 예산 0도 `thinkingLevel: LOW`로 전달합니다. `gemini-3.8-flash`는 LOW·MEDIUM·HIGH를 지원하며, `gemini-3.5-flash-lite`는 MINIMAL도 지원합니다. 현재 런타임은 두 모델에 공통으로 적용되는 LOW를 사용하며 추론 토큰이 발생할 수 있습니다. [Gemini thinking 규격](https://ai.google.dev/gemini-api/docs/thinking#thinking-levels)

`NEWSROOM_WARN_COST_USD`와 `NEWSROOM_MAX_COST_USD`는 비용 관찰용 기준값입니다. 현재 운영 기준으로 두 값을 넘어도 workflow를 실패시키지 않고 warning만 출력합니다. 이 리포트는 비용 발생 위치를 파악하기 위한 artifact이며, 품질 점수나 publish readiness 판단을 변경하지 않습니다.

`gemini-3.8-flash` 비용은 [공식 Standard 유료 요금](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.8-flash)을 적용합니다(2026-10-15 확인). 100만 토큰당 입력/출력·추론/캐시 입력 단가는 2026-12-31까지 각각 USD 0.75/3.75/0.075이며, 2027-01-01부터 1.50/7.50/0.15입니다. 요금 전환은 각 요청 시도의 시작 시각(`requested_at`)에 해당하는 UTC 날짜를 사용하며, 과거 사용량을 재계산할 때는 `estimateCallCost`의 `asOf` 인자에 당시 호출 시각을 지정합니다. 캐시 입력은 일반 입력 토큰에서 차감하고 별도 단가를 적용하며, 추론 토큰은 출력 요금으로 계산합니다. 이 추정치는 현재 동기 텍스트 호출의 토큰 요금이며 무료 할당량·세금·검색 도구 요금·명시적 캐시 저장료를 포함한 청구서 합계가 아닙니다. 미등록 모델은 기존처럼 비용 미상 경고를 남깁니다.

`gemini-3.5-flash-lite` 비용은 [공식 Standard 유료 요금](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite)을 적용합니다(2026-11-30 확인). 100만 토큰당 입력/출력·추론/캐시 입력 단가는 각각 USD 0.30/2.50/0.03입니다.

Stage별 기본 모델은 다음과 같습니다.

- 전역 기본값, editorial-plan / triage: `gemini-3.5-flash-lite`
- fact-checker / article source review: `gemini-3.8-flash`
- reporter / background-context / weekly-merge / intro-letter / editor / translate: `gemini-3.8-flash`
- repair: `gemini-3.8-flash` (editor와 같은 schema를 재생성하므로 editor 모델에 맞춤)
- public article judge / source discovery: `gemini-2.5-flash-lite`
- 공용 fallback: `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite` 순서이며 primary와 같은 모델은 fallback 목록에서 건너뜁니다.

source discovery(`newsletters-02-source-discovery-pr.yml`의 Gemini linked evidence 발견)는 후보를 새로 쓰지 않고 선별/판정만 하는 단계라서, 비용이 가장 낮은 `gemini-2.5-flash-lite`로 고정합니다. Gemini Pro 계열 모델명은 모든 public model override 경로에서 validation error로 차단합니다. 비용 리포트는 call 단위 `pro_model` audit marker를 유지하지만, 정상 run에서는 항상 `false`여야 하고 report 단위 정책은 `Pro policy: disabled`로 고정됩니다.

로컬 CLI와 Actions에서 시작한 프로세스의 런타임은 전달받은 환경변수에 아래 우선순위를 적용합니다.

1. `LLM_MODEL` 또는 `GEMINI_MODEL`이 지정되면 모든 stage의 primary model을 한꺼번에 override합니다.
2. 그렇지 않으면 `NEWSROOM_REPORTER_MODEL`, `NEWSROOM_EDITOR_MODEL`, `NEWSROOM_FACTCHECK_MODEL`, `NEWSROOM_REPAIR_MODEL`, `NEWSROOM_JUDGE_MODEL`, `NEWSROOM_EDITORIALPLAN_MODEL`, `NEWSROOM_SOURCEDISCOVERY_MODEL`, `NEWSROOM_TRANSLATE_MODEL`이 각자 해당 stage만 override합니다.
3. 비어 있는 stage는 code default를 씁니다.

`LLM_FALLBACK_MODELS` 또는 `GEMINI_FALLBACK_MODELS`는 모든 stage primary 뒤에 붙는 fallback chain입니다.

| 설정 | reporter | editor | factcheck | repair | judge | sourceDiscovery |
| --- | --- | --- | --- | --- | --- | --- |
| env 없음 | `gemini-3.8-flash` | `gemini-3.8-flash` | `gemini-3.8-flash` | `gemini-3.8-flash` | `gemini-2.5-flash-lite` | `gemini-2.5-flash-lite` |
| `NEWSROOM_EDITOR_MODEL=gemini-2.5-flash` | `gemini-3.8-flash` | `gemini-2.5-flash` | `gemini-3.8-flash` | `gemini-3.8-flash` | `gemini-2.5-flash-lite` | `gemini-2.5-flash-lite` |
| `LLM_FALLBACK_MODELS=gemini-2.5-flash-lite` | primary 실패 시 fallback | primary 실패 시 fallback | primary 실패 시 fallback | primary 실패 시 fallback | primary 실패 시 fallback | primary 실패 시 fallback |

fact-checker는 새 글을 쓰는 stage가 아닙니다. source gap, unsupported claim, dated evidence 누락, forbidden bucket, 과장된 HAL impact 같은 구조화된 위반(structured violation)을 탐지하는 stage입니다. source binding과 hard blocker의 최종 방어선은 deterministic validator이지만, 품질 판정 자체는 fact-checker(LLM)에 맡깁니다. fact-checker 기본 모델은 `gemini-3.8-flash`이며, 기본 thinking budget 2048은 모델 패밀리 규칙에 따라 `thinkingLevel: MEDIUM`으로 전달됩니다.

모델 선택의 나머지 이유는 다음과 같습니다.

- 문장 작성이 가장 복잡한 editor에는 `gemini-3.8-flash`(thinkingLevel MEDIUM)를 씁니다.
- 발행 구제(repair)는 editor와 같은 section 재생성 schema를 다루므로 같은 `gemini-3.8-flash`로 맞춥니다.
- `gemini-2.5-flash`는 이 복잡한 nested section schema를 serving 단계에서 거부합니다(HTTP 400, "schema produces a constraint that has too many states for serving"). 그래서 repair에는 쓸 수 없습니다.
- repair의 thinking은 model-family routing에 따라, 3.x에서는 thinkingBudget 1024가 thinkingLevel MEDIUM으로 번역됩니다.

## Final Cost Reduction Operating Model

현재 운영 모델은 비용을 낮추기 위해 품질 기준을 낮추지 않습니다. 비용 절감은 네 가지 장치로 이루어집니다.

- deterministic scoring이 LLM 호출 전에 Camera HAL / Android Camera 후보를 먼저 줄입니다.
- `article-capsules.json`이 full context 대신 compact capsule만 Gemini에 전달합니다.
- quality retry는 전체 뉴스레터 재생성이 아니라 실패 section repair 또는 replace로 제한합니다.
- scheduled run과 manual run은 Flash/Flash-Lite 및 stage별 code default를 기본으로 사용합니다. Stage 3 수동 실행에서 `llm_model`을 비워 두면 code default stage model이 사용되며, Gemini Pro 계열 모델명은 runtime validation에서 차단됩니다.

운영자가 비용 원인을 확인할 때는 아래 순서로 artifact를 봅니다.

| 확인 대상 | 위치 | 판단 기준 |
| --- | --- | --- |
| cost report(비용 리포트) | `.tmp/newsroom-cost-report.json`, `articles/content/newsroom/YYYY-MM-DD/cost-report.md` | stage/model/attempt별 estimated cost, `thinking_tokens`, `cached_tokens`, `pro_model=false` 유지 여부를 확인합니다. |
| selection report(기사 선정 리포트) | `articles/content/newsroom/YYYY-MM-DD/shortlisted-candidates.json`, `article-capsules.json`, PR 본문 selection diagnostics | 후보가 8-12개 수준으로 제한됐는지, generic AI/C++가 HAL 후보를 밀어내지 않았는지 확인합니다. |
| quality report(품질 리포트) | `articles/content/newsroom/YYYY-MM-DD/quality-report.json`, `quality-report.md` | hard fail과 soft deduction을 분리해 보고, `article_results`의 `PASS` / `DEMOTE` / `FAIL`과 repair action을 확인합니다. |
| generation status artifact(생성 상태 결과 파일) | `.tmp/newsletter-generation-status.json` | `publish_ready`, `quality_status`, `final_selected_article_count_for_gate`, failure reason을 확인합니다. |
| summary cache report(요약 cache 리포트) | `.tmp/summary-cache-report.json`, `articles/content/newsroom/YYYY-MM-DD/summary-cache-report.md` | cache hit/miss와 miss reason을 보고 반복 요약 비용을 확인합니다. |

## Safe Scheduled Defaults

예약 실행의 코드 기본값은 `DEFAULT_RUNTIME_CONFIG`에서 정해집니다. 기본 provider는 `LLM_PROVIDER=gemini`이며, Stage 3이 전달하는 단계별 repo variable은 해당 모델 기본값보다 우선합니다. Workflow YAML은 Pro 계열 fallback 모델을 자동으로 추가하지 않으며, runtime config는 Gemini Pro 계열 모델명을 모든 public model override 경로에서 차단합니다.

scheduled run(예약 자동 실행)의 안전 기본값은 아래와 같습니다. provider/model은 code default를 쓰고, 나머지는 workflow와 runtime config의 기본값을 그대로 씁니다.

```text
LOOKBACK_DAYS=35  # 워크플로 명시값. runtime 기본값도 35 (#574, 주 1회 전환)이며 scheduled run은 catch-up 풀(#483)을 위해 35일 윈도우를 사용
LLM_PROVIDER=gemini
LLM_MODEL unset
GEMINI_MODEL unset
NEWSROOM_REPORTER_MODEL=gemini-3.8-flash
NEWSROOM_EDITORIALPLAN_MODEL=gemini-3.5-flash-lite
NEWSROOM_TRANSLATE_MODEL=gemini-3.8-flash
NEWSROOM_EDITOR_MODEL=gemini-3.8-flash
NEWSROOM_FACTCHECK_MODEL=gemini-3.8-flash
NEWSROOM_REPAIR_MODEL=gemini-3.8-flash
NEWSROOM_JUDGE_MODEL=gemini-2.5-flash-lite
NEWSROOM_SOURCEDISCOVERY_MODEL=gemini-2.5-flash-lite
LLM_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-2.5-flash-lite
GEMINI_MAX_RETRIES=2
GEMINI_RETRY_DELAYS_MS=20000,10000
GEMINI_RETRY_MAX_DELAY_MS=300000
GEMINI_THINKING_BUDGET_REPORTER=512
GEMINI_THINKING_BUDGET_EDITOR=1024
GEMINI_THINKING_BUDGET_REPAIR=1024
GEMINI_THINKING_BUDGET_FACTCHECK=2048
GEMINI_THINKING_BUDGET_JUDGE=1024
GEMINI_THINKING_BUDGET_SCORING=0
GEMINI_TEMPERATURE_DEFAULT=0.35
GEMINI_TEMPERATURE_SOURCE_DISCOVERY=0.45
GEMINI_TEMPERATURE_REPORTER=0.30
GEMINI_TEMPERATURE_EDITOR=0.40
GEMINI_TEMPERATURE_FACTCHECK=0.20
GEMINI_TEMPERATURE_REPAIR=0.25
GEMINI_TEMPERATURE_JUDGE=0.20
NEWSROOM_MAX_QUALITY_RETRIES=1
NEWSROOM_MAX_SECTION_REPAIRS=1
NEWSROOM_WARN_COST_USD=0.5
NEWSROOM_MAX_COST_USD=0.7
```

manual high-quality run(수동 고품질 실행)의 기본 입력은 `llm_model=""`입니다. 이때 workflow는 `LLM_MODEL`을 전달하지 않으며 Stage 3이 전달한 단계별 repo variable 또는 코드 기본값을 씁니다. 수동 실행에서도 `llm_model`, `llm_fallback_models`, Stage 3이 전달하는 단계별 repo variable에 Gemini Pro 계열 모델명을 넣으면 `doctor:config` 단계에서 실패합니다.

## Seed Evidence Workflow Priority

Seed evidence workflow migration은 newsroom pipeline 안에서 P0급(P0-equivalent) 작업으로 취급합니다. 우선순위 관계는 다음과 같습니다.

- `seed evidence workflow migration > legacy compatibility cleanup`: seed evidence migration이 레거시 정리보다 우선합니다.
- `source/evidence/security/publish safety > seed evidence workflow migration`: 그러나 출처/근거/보안/발행 안전성은 seed evidence migration보다도 항상 우선하는 절대 기준입니다.

Legacy-pattern test failure(과거 패턴 때문에 나는 테스트 실패)는 다음 조건을 **모두** 만족할 때만 blocker에서 분리할 수 있습니다.

- Targeted seed evidence tests와 `npm.cmd run validate`가 통과합니다.
- 실패가 source integrity, URL safety, quality gate, selector gate, publish gate와 무관합니다.
- PR body에 affected test, failure reason, classification, follow-up이 기록됩니다.

다음 실패는 legacy 여부와 관계없이 blocker입니다.

- source-less article promotion
- `source_gap_risk` hard blocker bypass
- quality threshold, selector gate, publish gate relaxation
- private/internal URL fetch 또는 redirect-to-private fetch
- blocked/failed evidence가 article fact로 사용됨
- linked evidence 파생 후보가 selection 게이트(source binding, dated evidence)를 우회함
- Stage 3 seed crawling/fetch 재수행
- manual editorial field override
- broken evidence id mapping

PR마다 failure classification(실패 분류)을 다음 중 하나로 기록합니다: `A. New workflow blocker`, `B. Source / evidence / security blocker`, `C. Legacy-pattern compatibility failure`, `D. Snapshot/report formatting drift`, `E. Follow-up cleanup candidate`. 여기서 `A/B`는 항상 blocker이고, `C/D/E`만 위 조건을 충족할 때 후속 처리로 분리할 수 있습니다.

## Recovery Artifacts

`articles/content/newsroom/YYYY-MM-DD/recovery-prompt.md`는 deterministic selection, LLM JSON parsing, fact-check, quality, validation이 retry 후에도 끝내 실패할 때 작성됩니다. 이 파일에는 shortlist, selected input, failed section, quality deduction, fact-check finding, 그리고 그대로 다시 돌릴 수 있는 rerun command가 들어 있습니다.

이 파일은 **`debug_heavy`** 등급이라 Git에 커밋하지 않습니다. 실패한 run의 recovery-prompt를 보려면 다음 중 하나를 쓰세요.

- GitHub Actions artifact `newsroom-final-debug-<run_id>`에서 다운로드합니다.
- 해당 날짜의 `artifact-manifest.json` → `retained_heavy_artifacts`에서 path/sha256으로 찾습니다.

## GitHub Actions 운영

- `1-00`은 주간호 생성을 시작해 후보 수집(`1-01`), 출처 탐색(`1-02`), 편집 PR 작성(`1-03`)을 차례로 호출합니다. 한국어 주간호가 `main`에 반영되면 번역 워크플로(`1-04`)가 별도의 영문 PR을 준비합니다.
- `2-01`은 PR과 `main` 변경을 검증합니다. `2-02`는 배포 대상 파일이 `main`에서 바뀔 때 사이트를 배포하므로 한국어 호와 영문 호가 각각 머지된 시점에 실행될 수 있습니다.
- `3-01`은 편집 스키마를 변경할 때 담당자가 수동으로 실행하는 모델 호환성 검사입니다.

### 주간 RAW 후보 수집

`1-01 Auto - Collect news` (`.github/workflows/newsletters-01-source-collect-pr.yml`) workflow 자체에는 schedule이 없습니다. `workflow_dispatch`(수동)와 `workflow_call`(다른 workflow가 호출)만 있습니다. 예약 경로에서는 아래 00 orchestrator가 주 1회 월요일 09:17 KST에 이 workflow를 호출합니다.

```text
KST Mon 09:17 = UTC Mon 00:17
branch: newsroom-raw/YYYY-MM-DD
```

workflow는 `main`에 직접 push하지 않습니다. 수동 실행 시에는 RAW candidate 검토용 PR을 만듭니다.

### 3-stage RAW workflow

현재 schedule entrypoint는 `1-00 Start the weekly issue (Mondays or on demand)` (`.github/workflows/newsletters-00-orchestrator.yml`)입니다. cron(`17 0 * * 1`)을 가진 workflow는 00 하나뿐이고, 00이 collect(01) → discover(02) → generate(03)를 순서대로 호출합니다. 따라서 final newsletter generation도 예약 경로에서 자동 실행됩니다. 단, 그보다 먼저 `published-guard` job이 대상 날짜나 그 주가 main에 이미 발행돼 있는지 보고, 발행돼 있으면 세 단계를 모두 돌리지 않습니다(#1167, 자세한 내용은 `docs/workflows/RAW_TO_GENERATE_ARTIFACT_CONTRACT.md`). 각 단계를 따로 돌리려면 `workflow_dispatch`로 수동 실행합니다.

- `1-01 Auto - Collect news` (`.github/workflows/newsletters-01-source-collect-pr.yml`): `collect`만 실행해 `manual-candidates.json`, 호환용 `candidates.json`, `raw-candidate-manifest.json`을 만듭니다. `GEMINI_API_KEY`는 수집 step에만 주며 후보 1차 선별에만 씁니다. 키가 없거나 호출이 실패하면 키워드 순서로 폴백하고, 결과는 `candidates.json`의 `candidate_triage`에 남습니다.
- `1-02 Auto - Find more sources` (`.github/workflows/newsletters-02-source-discovery-pr.yml`): source discovery 전용 workflow입니다. 따라서 `NEWSROOM_ENABLE_GEMINI_SOURCE_DISCOVERY=true`로 고정 실행하고, 별도 toggle input은 없습니다. 동작 순서는 LLM credential preflight → seed evidence 확장(결정론) → linked evidence 선택(Gemini 호출은 이 하나) → seed·파생 후보를 `merged-candidates.json`에 반영, 입니다. Gemini가 URL을 제안하고 승격하던 제안 단계는 #1186에서 제거했습니다. (`NEWSROOM_ENABLE_GEMINI_SOURCE_DISCOVERY=false`로 자격 증명 없이 도는 disabled pass-through는 code 수준에서는 여전히 지원하지만, 이 workflow에서는 노출하지 않습니다.) workflow 02는 아래 파일들을 `merged-candidate-manifest.json`의 strict-check 필드에 기록합니다. `validateMergedManifestSchema`가 `llm_used=true` 또는 `merge_mode='gemini_source_discovery'` 조건에서 이 파일들의 존재를 필수로 검증하므로, 모두 Git에 커밋(`review_required_compact` 등급)해야 합니다:
  - `gemini-usage-report.json` (`usage_report` 필드)
  - `source-clusters.json` (`source_clusters` 필드)
  - `evidence-validation-report.json` (`evidence_validation_report` 필드)
  - `extracted-source-facts.json` (소스 사실 추출 결과)
- `1-03 Auto - Open Korean PR for review` (`.github/workflows/newsletters-03-editor-pr.yml`): `NEWSROOM_CANDIDATE_INPUT_MODE=artifact`로 approved candidate artifact만 읽고 `collect`를 재실행하지 않습니다.

Stage 2/3 manual run의 `newsletter_date`는 optional입니다. 비워두면 workflow 실행 시점의 KST 날짜(`YYYY-MM-DD`)로 resolve되며, resolved date는 workflow log에 출력됩니다.

### Secret

Repository Settings > Secrets and variables > Actions:

```text
GEMINI_API_KEY
```

`NEWSROOM_PR_TOKEN` (선택, 권장): newsletter PR(`newsletters-03-editor-pr.yml`)의 검증 workflow(`site-01-validate`)가 자동 실행되게 하려면 필요합니다. GitHub은 기본 `GITHUB_TOKEN`으로 만든 PR에는 `on: pull_request` workflow를 실행하지 않으므로(재귀 방지), 이 secret이 없으면 검증이 `action_required` 상태로 멈추고 사람이 Actions 탭에서 "Approve and run"을 눌러야 검증이 실행됩니다. fine-grained PAT(이 repository 대상, Contents read/write + Pull requests read/write) 또는 GitHub App token을 권장합니다. secret이 없으면 workflow는 기존 `GITHUB_TOKEN` 동작으로 폴백하므로 파이프라인이 깨지지는 않습니다. 이 토큰은 PR 생성에만 쓰며 자동 merge나 `main` 직접 push에는 쓰지 않습니다(PR 기반 발행 모델 유지).

선택 변수:

```text
GEMINI_MAX_RETRIES=2
GEMINI_RETRY_DELAYS_MS=20000,10000
GEMINI_RETRY_MAX_DELAY_MS=300000
# thinking budget 기본값은 코드(runtime-config.js)가 정본이며, 비워두면 코드 기본값을 사용합니다.
# 아래는 repo variable로 override할 때의 예시이며, 값은 코드 기본값과 동일합니다.
GEMINI_THINKING_BUDGET_REPORTER=512
GEMINI_THINKING_BUDGET_EDITOR=1024
GEMINI_THINKING_BUDGET_REPAIR=1024
GEMINI_THINKING_BUDGET_FACTCHECK=2048
GEMINI_THINKING_BUDGET_JUDGE=1024
GEMINI_THINKING_BUDGET_SCORING=0
NEWSROOM_MAX_QUALITY_RETRIES=1
NEWSROOM_MAX_SECTION_REPAIRS=1
NEWSROOM_WARN_COST_USD=0.5
NEWSROOM_MAX_COST_USD=0.7
```

### 수동 Final Generation 실행

GitHub Actions에서 `1-03 Auto - Open Korean PR for review` (`.github/workflows/newsletters-03-editor-pr.yml`) 워크플로를 선택하고 `Run workflow`를 누릅니다. 입력과 동작은 다음과 같습니다.

- `newsletter_date`는 optional입니다. 비워 두면 workflow 실행 시점의 KST 날짜(`YYYY-MM-DD`)로 resolve됩니다.
- 특정 날짜를 다시 생성하려면 `newsletter_date`만 입력하면 됩니다. candidate artifact path는 더 이상 input으로 받지 않습니다.
- Stage 3는 승인된 artifact를 `merged-candidates.json` → `manual-candidates.json` → legacy `candidates.json` 순서로 자동 선택합니다.
- `llm_provider`, `llm_model`, `llm_fallback_models`는 #368 기준으로 advanced manual override input(고급 수동 재정의 입력)으로 남겨 둡니다. 기본 수동 실행은 `llm_model=""`로 동작하며 code default stage model을 primary로 씁니다.
- `llm_model` 또는 `llm_fallback_models`에 Gemini Pro 계열 모델명을 넣으면 `doctor:config` 단계에서 실패합니다.

## Editor-in-Chief Review

PR에서 다음 항목을 확인합니다.

- 이번 주 핵심 메시지가 명확한가?
- Camera HAL 엔지니어가 읽을 이유가 있는가?
- 단순 요약이 아니라 HAL 관점의 해석과 Action Item이 있는가?
- Sources와 References가 충분한가?
- fact-check 결과에 unresolved `must_fix`가 없는가?
- article image가 source attribution과 fallback contract를 지키는가? (source attribution 캡션은 기사 출처에서 가져온 이미지에만 붙는다. fallback 이미지에 출처 캡션이 붙어 있으면 가짜 출처다.)

## Release

편집자가 PR을 승인하면 merge합니다. GitHub Pages는 `main` 기준으로 반영됩니다.

## Quality Gate Drift 계약

`qualityGatePolicy.hardFailConditions`는 `src/shared/config/newsletter-policy.json`에 있는 hard fail 목록(inventory)의 source of truth입니다. `score`는 숫자로 된 품질 점수일 뿐이고, hard fail blocker를 덮어쓸 수 없습니다. 즉 `score >= qualityGatePolicy.threshold`이더라도 다음 중 하나라도 있으면 그 이슈는 `publish-ready` / `final_publish_ready`가 아닙니다: blocking deduction, `source_gap`, fact-check `must_fix`, stale claim hard failure, strict mode에서 `quality-report.json`을 다시 계산했을 때의 drift.

<!-- NEWSLETTER_POLICY:BEGIN -->
<!-- This block is generated. Update src/shared/config/newsletter-policy.json, then run npm.cmd run sync:policy-docs. -->

### 뉴스레터 정책 (Newsletter Policy)

- 정본 출처(source of truth): `src/shared/config/newsletter-policy.json`
- 홈 미리보기는 주제와 정렬 방식별로 최대 6개를 표시합니다. 언어별 홈 JSON은 102400바이트 이하로 생성합니다.
- 주요 기사 수: 1-5
- Driver / image pipeline 주제는 주간호의 주요 기사와 참고 자료에서 제외합니다. HAL 동작을 설명하면서 Driver를 언급하는 경우는 허용합니다.
- 수집 선별: 독립 메인 주제(cpp_ai_tooling_fallback)의 자격을 갖춘 후보가 있으면 주제별 1건을 후속 선정 입력에 보존합니다. 상한이 찼을 때는 더 낮은 편집 우선순위 후보만 대체하며, 최종 기사 선정·품질 검증은 그대로 적용합니다.
- 주요 기사 편집 순서: `direct_aosp_camera` → `cpp_ai_tooling_fallback` → `android`. GCC·C++ 개발 도구와 AI 개발 도구는 같은 우선순위의 메인 기사이며, 보조 기사 상한에 포함하지 않습니다.
- 단일 기사 정책(one-article policy): 완전히 발행 가능한 주요 기사가 하나뿐이어도 공개 발행할 수 있습니다. 기사 수 상한은 위의 주요 기사 수(1-5)를 그대로 따릅니다.
- 기사 수만으로 단일 기사 호가 품질 저하 또는 검토 전용으로 분류되지는 않습니다. 단, 하드 품질 게이트는 그대로 적용됩니다.
- 보조 전용 정책(supporting-only policy): 보조 주요 버킷 기사 하나도 모든 하드 게이트를 통과하면 공개 가능 상태가 될 수 있습니다.
- 검토 게이트(review gate) Primary Camera Stack 기사: 단일 기사 정책으로 비활성화됨
- 발행 가능(publish-ready) Primary Camera Stack 기사: 단일 기사 정책으로 비활성화됨
- 발행 가능(publish-ready) direct AOSP Camera 또는 driver/image pipeline 기사: 단일 기사 정책으로 비활성화됨 (`direct_aosp_camera`, `camera_driver_image_pipeline` 버킷 대상)
- 발행 가능(publish-ready) 보조 주요 기사: 보조 주요 버킷 전체에서 최대 1개
- Primary Camera Stack 버킷: `direct_aosp_camera`, `camera_driver_image_pipeline`, `android`
- 독립 메인 기사 버킷: `cpp_ai_tooling_fallback`; 카메라 기사 수에는 포함하지 않으며 보조 기사 상한도 적용하지 않습니다.
- 보조 주요 버킷: `android_supporting`
- 금지 주요 버킷: `generic_tech_watchlist`; 후보 수만으로 이 버킷을 주요 기사로 승격하지 않습니다
- 후보 풀 사전점검(candidate pool preflight): 발행 가능 후보 최소 1개; 예비 후보는 진단용으로만 사용; camera stack 후보 최소 0개
- 선정 기간(selection windows): primary 7일; fallback 21일; reference 35일
- 선정 기간 적용(selection window enforcement): 주요 선정은 강제 적용되며, fallback 기간 후보는 primary 기간 선정이 부족할 때에만 승격됩니다.
- 지난 소식(Catch-up) 레인: 신규 선정이 3개 미만이면, 비어 있는 주요 슬롯을 `direct_aosp_camera`, `android` 버킷에서 최대 35일 이내의 미게재 릴리스로 채웁니다. 호당 최대 2개이며 각각 한 번씩만 게재하고, 신규 콘텐츠를 밀어내지 않습니다.
- 릴리스 캐치업(release-class) 레인: 릴리스 채널(collectionModeHint `release-note-watch`) 소스의 미게재 릴리스는, 신규 선정이 목표를 채운 주에도 주요 기사 최대치 아래 여유 슬롯을 호당 최대 1개까지 쓸 수 있습니다. 같은 품질 하한·중복·게재 이력 검사를 그대로 통과해야 하며, 신규 콘텐츠를 밀어내지 않습니다.
- 홈페이지 헤드라인 정책(homepage headline policy): linear decay; 일별 감쇠 2 point(s)/day; 교체 마진(replacement margin) 5; 최소 헤드라인 점수(minimum headline score) 40; 최신호 포함 필수(latest inclusion required) true; 이력 최대(history max) 50
- 발행 게이트(publish gate): PASS는 source gap이 없고, fact-check must_fix가 없으며, 차단성 감점(blocking deduction)이 없고, 모든 기사가 fact-checker에 의해 발행 가능으로 표시되어야 합니다. 수치 기반 품질 임계값은 없습니다.
- 편집 품질(editorial quality): fact-checker(LLM)가 각 기사를 Camera HAL SW 엔지니어에게 유용한지 기준으로 판정합니다(주제 무관 — C++, AI, Linux 기사라도 해당 엔지니어에게 도움이 되면 자격이 있습니다). 주제/깊이 휴리스틱은 결정론적 발행 게이트로 사용하지 않습니다.
- 하드 실패 조건은 계속 차단됩니다(hard fail conditions remain blocking): source-less main article; source candidate binding failure; missing dated evidence; source_gap_risk; fact-check must_fix; duplicate source URL; stale claim hard failure; undated watch/reference page promoted to main article; CameraX source extraction failure; blocked source quality; source quality drift

<!-- NEWSLETTER_POLICY:END -->

## Source quality and prompt contract

Source quality(출처 품질)는 수집 단계와 Stage 3 생성 단계 사이에, 실행 가능한 정책 계층을 한 겹 더 둡니다. 규칙은 다음과 같습니다.

- Candidate 수집은 article capsule을 만들기 전에 `src/shared/collect/source-quality-classifier.js`를 실행합니다.
- 새 candidate는 canonical `source_quality`를 포함하며, 평면 source quality 필드는 호환성 mirror입니다.
- `article-capsules.json`에는 `source_quality`, `main_article_readiness`, `do_not_claim[]`이 포함됩니다.
- `main_article_readiness`는 source readiness, HAL signal readiness, deterministic `selection_input_ready`를 결합합니다. `selection_ready`는 `selection_input_ready`의 deprecated 호환 alias입니다.
- HAL signal quality는 HAL signal layer가 소유하며, source quality는 `hal_impact_axes`를 재계산하지 않습니다.
- HAL/native workflow readiness는 `source-quality-classifier.js`가 아니라 HAL signal layer와 결합된 readiness object가 결정합니다.
- Prompt guardrail은 `main_article_source_allowed=false`를 hard blocker로 취급하며, 산문 추론으로 `main_article_source_blockers[]`를 재정의하는 것을 금지합니다.
- 새 Stage 3 main article은 URL 누락, canonical `source_quality` 누락, 미해소 `source_url_quality=unknown`, `source_quality_status=blocked`, `main_article_source_allowed=false`, `SOURCE_QUALITY_FIELD_DRIFT`가 있으면 실패합니다.
- source quality 필드가 없는 레거시 artifact는 rollout 중 경고를 출력합니다.
- Source effectiveness 및 PR body 요약은 source URL quality 분포, 상태 요약, blocker 요약, 선정 main 커버리지, main 자격 커버리지, 조건부 승격/차단 수, 미확인 수, drift 수, 레거시 경고 수를 노출합니다.
## Source snapshot / `effective_date`

`state/source-monitor-registry.json`에 등록된 monitored source(감시 대상 출처)는 bounded fetch(범위를 제한한 가져오기)로 관찰합니다. 이를 이전 snapshot인 `state/source-snapshots/<source_id>.json`과 비교해 `articles/content/source-events/YYYY-MM-DD/source-change-events.json`과 `.md`를 만듭니다. 이 경로는 검토용 review artifact일 뿐, public newsletter renderer가 직접 읽는 입력이 아닙니다.

날짜 관련 field는 서로 의미가 다르므로 구분해야 합니다.

- `published_date`: 원문 source가 명시한 실제 발행일입니다.
- `effective_date`: source change event를 판단할 때 쓰는 유효 날짜입니다. `Last updated`, structured modified date, sitemap `lastmod`, release row date, 또는 snapshot diff에서 얻습니다.
- `published_date`가 없는 문서는 "날짜 없는 정적 문서"로 보고 그 자체로는 main article로 승격하지 않습니다. 단, monitored source에서 만들어진 source change event가 source binding과 date quality를 통과하면 candidate가 될 수 있습니다.
- `detected_at`, `first_seen_at`, `last_seen_at`: pipeline이 관찰한 시점 또는 snapshot 상태입니다. 이 값들은 source의 실제 발행일이나 freshness(최신성) 근거가 아닙니다. 따라서 freshness/date-source/publish-ready evidence로 사용하지 않습니다.

`date_source`와 `date_confidence`는 `src/shared/common/date-signals.js`의 allowlist와 baseline을 따릅니다. `date_confidence >= 85`인 source date signal만, source relevance와 source binding이 함께 통과할 때 publish-ready date evidence 후보가 될 수 있습니다. `snapshot_detected_at`과 `content_hash_changed_without_date`는 editor review나 watchlist signal로만 다루며, publish-ready date evidence가 아닙니다.

Source monitor report는 `Source Snapshot Changes`, `Source Change Events`, `Evidence Identity / Duplicate Guard`, `Date Quality` 섹션을 포함합니다. Public newsletter artifact에는 raw snapshot state, previous/current diff payload, `processed_source_event_ids`, `processed_evidence_ids`를 노출하지 않습니다.

## Artifact Retention Policy

newsroom pipeline이 생성하는 artifact는 4가지 retention grade로 분류합니다.

| 등급 | 식별자 | Git 커밋 | 보존 위치 |
|------|--------|----------|-----------|
| Public Source of Truth | `public_source_of_truth` | 커밋 | Git |
| Review Required Compact | `review_required_compact` | 커밋 | Git |
| Debug Heavy | `debug_heavy` | 미커밋 | GitHub Actions artifact + manifest |
| Transient Attempt | `transient_attempt` | 미커밋 | GitHub Actions artifact + manifest |

`newsletters-03-editor-pr.yml`의 `peter-evans/create-pull-request` 스텝은 `add-paths` 허용목록을 써서 `public_source_of_truth`와 `review_required_compact` artifact만 커밋합니다. `debug_heavy`와 `transient_attempt` artifact는 커밋하지 않는 대신, full set을 `newsroom-final-debug-<run_id>` Actions artifact에 보존하고 `artifact-manifest.json`의 `retained_heavy_artifacts[]`에 path/size/sha256/retention_grade/retention_location을 기록합니다.

허용목록은 `src/generator/publish/print-retention-commit-allowlist.js`가 `retentionCommitAllowlist({root, date, runContext})`를 호출해 만듭니다. 그 날짜의 `generation-status.json`이 `public_output_expected: false`를 명시하는 진단 전용 실행이면 일간·주간 공개 페이지, `newsletters-weekly.json`, `sitemap.xml`을 목록에서 빼고, 뺀 경로를 로그와 run summary에 남깁니다(#1189). 보존 날짜 계약을 쓰는 과거 실행의 `newsletters.json`과 archive 상태 파일은 정당한 변경을 포함할 수 있어 목록에 남깁니다. 새 주간 전용 실행의 실패 정리는 보존 날짜 항목이나 archive 상태를 수정하지 않습니다. 그래서 PR diff에 `debug_heavy`/`transient_attempt` 파일이 보이지 않는 것은 의도된 동작입니다. heavy artifact를 확인하려면 Actions artifact `newsroom-final-debug-<run_id>`를 다운로드하거나 `artifact-manifest.json`의 `retained_heavy_artifacts`를 보세요.

이 정책은 발행 안전성·source binding·image lineage·review-publication state 판정을 약화하지 않습니다. validate:post-generation, resolve-reviewable-artifacts, pr-body 생성은 commit 스텝보다 **먼저** in-run working tree에서 돌기 때문에, add-paths 허용목록의 영향을 받지 않습니다.

`newsletters-01-source-collect-pr.yml`과 `newsletters-02-source-discovery-pr.yml`은 candidate JSON이 리뷰 대상이므로 이 허용목록 제한을 적용하지 않습니다.

`articles/content/collected-news/YYYY-MM-DD/`에 있는 파이프라인 입력 파일들(`candidates.json`, `manual-candidates.json`, `raw-candidate-manifest.json`, `merged-candidates.json`, `merged-candidate-manifest.json`, `collection-intent.json`, `seed-candidates.json`, `seed-evidence-pack.json`)은 workflow 01 → 02 → 03 사이를 넘겨주는 핸드오프 상태이므로 `review_required_compact` 등급입니다. 이 중 `seed-candidates.json`과 `seed-evidence-pack.json`은 seed_used=true 런에서 workflow 02가 만들며, `validateMergedManifestSchema`가 hash 일치를 strict-check하므로 반드시 커밋해야 합니다. `gemini-candidates.json`은 #1186이 제안 단계를 제거해 더는 만들지 않으므로 등급 목록과 `.gitignore`에서도 뺐습니다.

## 기기 우회 장부

워크플로 03은 생성 단계보다 먼저 `npm run report:quirk-ledger`로 AndroidX Gerrit(`platform/frameworks/support`, `status:merged dir:camera`)를 직접 조회해 `articles/content/newsroom/YYYY-MM-DD/quirk-ledger-report.json`·`.md`와 누적 상태 `state/quirk-ledger.json`(최근 12주)을 씁니다. 후보 풀이나 선정 규칙은 거치지 않습니다. 생성 단계는 이 state로 주간 페이지의 "이번 주 기기 우회" 표를 만듭니다(아래 공개 표).

- 조회 창은 실행일 기준 직전 완결 ISO 주이며 `COVERAGE_WEEK_KEY`가 우선합니다. 수동 실행은 `--since YYYY-MM-DD --until YYYY-MM-DD`(UTC 제출일, 양끝 포함)로 창을 줍니다.
- 쿼크 파일 경로 필터는 서버가 정규식 질의를 지원하지 않아 클라이언트에서 적용합니다. 제외 규칙은 제출일이 창 밖, 제목의 `Merge empty history`·`Snap for`·`ktfmt`·`Format all code`·`JSpecify`, 쿼크 파일 12개 이상 동시 변경(기계적 리팩터링)입니다.
- 기기 식별자는 커밋 메시지와 쿼크 파일 diff 추가 줄에 적힌 문자열만 씁니다. 못 뽑으면 빈 값이고, Exynos 표시는 텍스트에 `exynos` 또는 `s5ed+`가 있을 때만 붙습니다(걸린 문자열을 `exynos_evidence`에 남깁니다).
- 어떤 실패도 발행을 막지 않습니다. 조회·해석 실패는 보고서의 `status: failed`와 `diagnostics`로만 남고 종료 코드는 0이며, 그때 `state/quirk-ledger.json`은 바뀌지 않습니다. 워크플로 스텝도 `continue-on-error`입니다.
- state의 `queried_windows`는 조회를 마친 창 목록입니다. 항목이 없는 날이 "우회가 없었다"인지 "조회하지 않았다"인지 가리는 데 씁니다.

공개 표(#1387, `src/generator/render/device-workarounds.js`)는 다음 규칙을 따릅니다.

- 기기는 쿼크 코드 diff가 직접 적은 식별자(`source: diff_code`)만 싣습니다. 커밋 메시지·주석에만 나온 기기는 영향 판정이 아니라서 싣지 않고, 그런 기기만 있는 항목(`no_device` 포함)은 표에서 뺍니다. 제조사·Exynos 표시도 싣지 않습니다.
- 이번 대상 주에 공개 항목이 1건 이상일 때만 기사 목록 뒤에 표를 넣습니다. 데이터는 `issue.json`의 `device_workarounds`에 남아 재렌더가 같은 페이지를 만듭니다.
- 최근 4주 요약(공개 항목 수, 두 번 이상 나온 우회 클래스)은 `queried_windows`가 그 4주를 빠짐없이 덮을 때만 싣습니다. 정기 실행을 거치지 않은 주가 있으면 `--since`/`--until`로 그 주를 다시 조회해 채웁니다.
- 문장은 `locale/ko.js`·`en.js`의 고정 문구에 숫자와 이름만 채우므로 번역 overlay가 필요 없습니다. state가 없거나 깨지면 표만 빠지고 발행은 계속됩니다. 과거 호는 다시 렌더하지 않습니다.

## 공개 사이트의 영문 로케일

기본 언어는 한국어이며 헤더의 언어 선택 버튼에서 한국어와 English를 선택합니다. 영문 홈과 아카이브는 `articles/en/index.html`, `articles/en/archive.html`이며 배포 URL은 `/en/` 접두사를 사용합니다. 번역이 없는 호는 영문 아카이브에서 한국어 제목과 `Korean only` 배지를 표시하고 한국어 원문으로 연결합니다. 영문 홈은 한국어 홈과 같은 구조(헤드라인 블록, 전체 호 목록, 정렬·주제 필터)입니다. 헤드라인 블록은 헤드라인 기사가 실린 주간호의 `translation.en.json`에서 같은 기사(`id` = `article_identity_key`)의 번역 제목과 리드를 가져옵니다. 한국어 헤드라인 요약은 발행 전 후보 요약이라 번역 대상이 아니며, 영문판은 발행된 리드를 씁니다. 그 주간호에 영문판이 없으면 정적 브랜드 블록을 그대로 둡니다. "Read article →"는 영문 호 페이지로 연결하며, 영문 페이지의 기사 앵커는 영어 제목에서 만들어지므로 한국어 앵커를 붙이지 않습니다.

`buildHtml(issue, { locale: 'en' })`과 `buildMarkdown(issue, { locale: 'en' })`은 영문 UI를 렌더합니다. 생략하면 `ko`입니다. 공개 문구는 `src/generator/render/locale/ko.js`와 `en.js`에서 관리합니다. 내부 검토 보고서는 한국어를 유지합니다. 과거 발행 HTML은 다시 쓰지 않으며, 조립기는 배포용 사본에 공통 헤더 스크립트만 보강합니다. `data-alternate-href`가 없는 과거 호에서 영어를 선택하면, 주간호(`newsletters/YYYY-Wnn/`)는 같은 주의 영문 페이지로, 날짜 호는 영문 아카이브로 연결합니다. 주간호는 모두 영문판이 있기 때문입니다(아래 수동 번역 참고).

번역 입력은 `applyTranslation(issue, translation, { sourceText })`으로 적용합니다. `translation.en.json`은 `schemaVersion: 1`, `weekly_key`, `source_hash`, `title`, `summary`, `sections`, `watch_points`, `reference_articles`를 갖습니다. `source_hash`는 `sha256:` 접두사와 원본 UTF-8 파일 바이트 해시입니다. 실제 파일을 사용하는 호출부는 그 파일 내용을 `sourceText`로 전달해야 하며, 객체만 사용하는 테스트는 `translationSourceHash(issue)`를 사용합니다. 해시 불일치, ID 중복·누락, 개수 불일치, 허용되지 않은 필드는 오류입니다.

각 section overlay는 `id`, `headline`, `body_markdown`, `why_it_matters`를 제공하며, 원본에 리드나 출처 부제목이 있으면 `lead`와 `source_subtitle`도 번역해야 합니다. 원본 이미지 설명(`imageAlt`)이 한국어이면 `image_alt`로, 출처 제목이 한국어이면 `source_titles`(출처 URL → 제목)로 번역할 수 있습니다. `source_titles`의 키는 그 기사의 출처 URL이어야 합니다. 발행된 `issue.json`의 기사와 참고 기사에는 `id`가 없으므로, overlay의 `id`는 기사면 `sectionIdentity`가 만드는 식별자(`url:<정규화 URL>`), 참고 기사면 URL입니다. 원본에 `id`가 있으면 그 값을 씁니다. 참고 기사 overlay는 `id`, `title`을 제공하며 원본에 `note`가 있으면 함께 번역합니다. 브리핑은 번역된 기사 제목에서 만듭니다. URL·출처 이름·이미지·태그·날짜·기사 순서는 원본에서 복사하며 overlay가 변경할 수 없습니다.

두 발행 인덱스의 항목에는 선택 필드 `en: { title, summary, html, md }`를 둡니다. 경로는 `en/newsletters/<key>/index.html`과 `en/newsletters/<key>/newsletter.md`입니다. 필드가 없으면 미번역 상태이며 검증 오류가 아닙니다. 필드가 있으면 영문 파일의 존재, 구조, 표시값을 검증하고 sitemap에 영문 URL을 포함합니다. 새 호는 한국어·영어·기본 한국어의 hreflang을 제공하므로, 번역 PR 머지 전 영문 호 링크가 잠시 404가 되는 것은 허용합니다.

한국어 주간호가 `main`에 머지되면 `newsletters-04-translation-pr.yml`이 최신 호를 Gemini로 번역하고 별도의 번역 PR을 만듭니다. 번역 PR을 사람이 검토하고 머지하면 기존 Pages workflow가 영문판을 배포합니다. 번역 실패는 이미 발행된 한국어 호에 영향을 주지 않습니다.

### 주간호 영문판의 관리 계약

주간호 영문판은 커밋된 렌더 입력 `articles/newsletters/YYYY-Wnn/issue.json`과 그 옆의 `translation.en.json` 쌍으로 관리합니다. `issue.json`은 한국어 페이지를 만들 때 `buildHtml`에 들어간 객체이므로, 별도의 최종 입력을 복원할 필요가 없습니다. overlay의 `source_hash`는 `issue.json` 파일 바이트에 묶입니다. 영문 HTML만 따로 만들어 등록하는 방식은 허용하지 않습니다.

`node src/generator/render/english-edition.js [YYYY-Wnn ...]`가 이 쌍으로 `articles/en/newsletters/YYYY-Wnn/`의 `index.html`·`newsletter.md`를 렌더하고, `newsletters-weekly.json` 항목과 같은 날짜의 `newsletters.json` 항목에 같은 `en` 값을 넣은 뒤 sitemap을 다시 만듭니다. 인자가 없으면 overlay가 있는 모든 주간호를 처리합니다. 한국어 산출물은 읽기만 합니다.

`validate:site`와 `validate:localization`은 `en`이 있는 주간호마다 overlay가 있고 현재 `issue.json`에 적용되는지 검사합니다. `validate:translation-parity`는 영문 backing file, 해시, 한글 문장 잔존 여부, 출처 링크 집합도 검사하며 `validate`에 포함됩니다. 출처 링크는 현재 렌더러로 `issue.json`을 렌더한 결과와 비교하므로 과거 한국어 HTML에 없는 렌더러 기능 때문에 실패하지 않습니다. `en`이 없는 호는 미번역 목록으로만 표시합니다.

한국어 호를 정정하면 오래된 번역을 무효화합니다. 주간 생성·이미지 수리 경로는 변경된 원본에 대해 두 인덱스의 `en`, 영문 HTML·Markdown, overlay·비용 보고서를 제거하고 sitemap을 갱신합니다. 수동으로 `issue.json`을 고치면 무효화가 자동 실행되지 않으므로, 수정 후 같은 PR에서 `node src/generator/render/translation-state.js YYYY-Wnn`을 실행하고 삭제 파일도 포함한 뒤 `npm run validate`를 실행합니다. 이 단계를 생략하면 번역의 원본 해시가 어긋나 검증이 실패합니다. 한국어 정정 PR을 머지한 뒤 다시 번역할 수 있으며, 오래된 해시를 검증에서 허용하지 않습니다.

### 번역 실행과 검토

`npm run translate -- --auto`는 인덱스에서 최신 주간호 한 개만 확인하고, 번역이 없거나 원본 해시가 바뀐 경우에 처리합니다. 최신 호가 이미 번역되어 있으면 `nothing to translate`로 종료하며 과거 미번역 호를 자동으로 백필하지 않습니다. 수동 지정은 `npm run translate -- --weekly-key YYYY-Wnn`이며, `--force`는 기존 번역도 다시 생성합니다. `issue.json`이 없으면 명시적으로 실패하며 HTML이나 중간 초안을 대신 사용하지 않습니다.

과거 호의 번역을 무효화하면 자동 재번역되지 않고 "Korean only"로 남습니다. 정정 PR을 머지한 뒤 번역 workflow의 `workflow_dispatch`에서 `weekly_key`에 해당 주차를 지정하고 `force_retranslate`는 `false`로 두어 수동 실행합니다.

`translate` stage는 공통 `callLlmJson`을 사용합니다. 기본 모델은 `gemini-3.8-flash`이며 공용 fallback 순서를 따릅니다. 모델을 바꾸려면 `NEWSROOM_TRANSLATE_MODEL`로 설정합니다. Actions의 자동 실행은 코드 기본값을 사용하고, 수동 실행의 `translate_model` 입력만 모델을 바꿀 수 있습니다. API 키는 `GEMINI_API_KEY` Secret으로만 전달합니다.

번역 모델에는 표시 문장과 원본 용어를 전달합니다. 기사 ID 순서, URL 집합, 한글 잔존, 코드 식별자와 버전을 검사합니다. 같은 필드에서 CVE·SVE 번호, Android 버전 범위, API 레벨, 화면비와 UTC·KST 시각도 대조합니다. 한 문단에 Android 버전 범위가 하나로 명시되면 해당 문단의 보안 식별자와 연결해 비교합니다. 원문이 출력 형식별로 서로 다른 프로파일을 유지한다고 설명할 때는 모든 출력에 STANDARD가 적용된다고 잘못 옮기지 않았는지 검사합니다.

구조를 확인한 뒤에는 같은 번역 모델에 별도 대조 요청을 보냅니다. 호 제목·도입부와 각 기사의 제목·리드·점검 안내·본문을 한영으로 짝지어 읽고, 변경 주체와 적용 범위, 병합·배포 상태, 관찰과 추정의 구분, 수치, 문체를 검토합니다. 검토 결과는 해당 영문 필드 안에 실제로 있는 문구를 인용해야 합니다. 판정이 누락되거나 인용이 맞지 않으면 중단합니다.

규칙 검사와 한영 대조에서 발견한 문제를 모아 수정 요청을 **한 번** 보냅니다. 구조가 깨졌을 때만 호 전체를 다시 번역합니다. 나머지는 문제가 있는 기사 또는 호 단위 문구를 요청하며, 특정 필드에 한정된 지적이면 그 필드만 교체합니다. 조립한 결과에 전체 규칙 검사를 다시 적용하고 바뀐 기사나 호 문구를 한영으로 재검토합니다. 규칙 위반이나 의미 오류가 남으면 공개 파일과 PR을 만들지 않습니다. 문체(`fluency`)만 남으면 PR에 해당 위치를 표시합니다. 업로드 전 편집자가 의미와 문체를 최종 확인합니다.

기본 경로는 번역 1회와 대조 1회입니다. 재번역과 재검토가 모두 필요하면 최대 4회 요청하며 공급자의 통신 재시도는 별도입니다. 대조 비용도 번역 비용 보고서에 합산합니다. 과거 번역을 읽어 검증하거나 이미 번역된 최신 호를 건너뛸 때는 추가 모델 호출이 없습니다.

`translation.en.json`과 `translation-cost-report.md`는 해당 주간호의 `issue.json` 옆에 커밋합니다. 원문·번역 제목 대조표, 원본 해시, 실제 호출 모델, 추정 비용과 측정률, 검사 결과는 PR 본문에도 표시합니다. 번역 비용은 이번 실행의 번역과 한영 대조 호출만 집계합니다. CLI에서 번역이나 대조가 실패하면 `.tmp/translation/translation-cost-report.md`를 확인하세요. prompt와 응답은 `.tmp/translation/`에만 기록하며 Actions의 `translation-debug-<run_id>` artifact로 14일간 보존합니다.

번역 브랜치는 `newsroom-translation/<weekly_key>`입니다. 동일 원본 해시의 열린 번역 PR이 있으면 번역 API를 다시 호출하지 않습니다. `force_retranslate`는 이 생략을 해제합니다. 번역 후 PR을 만들기 전에 현재 `main`의 커밋과 원본 해시를 다시 확인하며, 변경되었으면 재실행을 요구합니다.

체크아웃, 열린 PR 조회, 원본 검증, 라벨 관리와 번역 브랜치 갱신에는 `github.token`을 사용합니다. PR을 만들 때만 `NEWSROOM_PR_TOKEN`을 우선합니다. 이 시크릿이 없거나 PR 목록 조회에서 HTTP 401·403·404가 반환되면 `github.token`을 사용합니다. 조회 성공은 쓰기 권한을 보장하지 않습니다. 인증 경고가 나오면 시크릿의 만료 여부와 저장소 접근 권한을 확인하세요. 기본 토큰으로 PR을 만들려면 저장소의 Actions 설정에서 PR 생성을 허용해야 합니다. 후속 PR 검증이 자동 실행되지 않을 수 있으므로 번역 workflow 자체에서 `npm run test && npm run validate`를 반드시 실행합니다.

2026-W19부터 2026-W39까지의 주간호는 원문과 대조하여 사람이 검토한 수동 번역입니다. 이 과거 호에는 `force_retranslate` 또는 CLI의 `--force`를 사용하지 않습니다. 사용하면 검토된 수동 번역을 아직 검토하지 않은 Gemini 번역으로 덮어씁니다. 날짜 호(`newsletters/YYYY-MM-DD/`)는 번역하지 않습니다.

### 원문 이미지 재확인

이미지 원문 요청은 회당 최대 12초, 이미지 응답 검증은 회당 최대 8초이며 기사별 수집 예산은 40초입니다. 네트워크 오류·타임아웃·408·429·5xx는 최대 두 번 시도하고, 404·비HTML·크기 제한 등 영구 실패는 원문 재요청하지 않습니다. 원문은 2 MiB까지만 읽습니다. 후보의 `image_collection`에 요청 결과, 추출 수, 이미지 검증 실패 이유와 최종 후보 수를 남깁니다.

최종 선정 기사가 대체 그림으로 처리되면 해당 원문에서 한 번 더 이미지 수집을 시도하고 `image_recovery`를 남깁니다. 이전 발행본 이미지는 사용하지 않습니다. 기존 이미지 출처 검증과 fallback은 유지하며, 이미지가 없거나 검증되지 않으면 기존 대체 그림으로 처리합니다.

Story v2의 기존 public article judge는 형식뿐 아니라 lead와 본문의 연결, 근거에 따른 전개, 기사 사이의 추상적 반복을 평가합니다. 서사 품질 실패는 `public_prose_pass=false`와 구체적인 수정 사유를 통해 기존 semantic repair로 처리합니다. 동일한 문단 개수 자체를 실패로 보거나 허구의 장면을 요구하지 않습니다.

생성 단계는 선정 이후 주요 후보부터 원문을 읽어 `article_source_reading.documents`로 reporter·editor·fact-checker에게 전달합니다. HTML 탐색 메뉴를 제거하고 본문·표·패치 diff를 보존하며, libcamera Patchwork는 Related 목록에 실제로 연결된 커버레터와 패치도 최대 5개 읽습니다. 실행당 최대 24개 출처 읽기, 수신 합계 6 MiB, HTML 문서당 발췌 16,000자로 제한하고 잘림·실패를 명시합니다. 같은 출처의 리다이렉트만 허용하고, 검수된 seed evidence는 다시 수집하지 않습니다. 추가 근거는 기존 evidence ID와 출처 연결 검사를 거치며 후보의 발행 자격·날짜·source quality를 승격하지 않습니다.

AOSP·ChromeOS Gerrit 변경은 PolyGerrit HTML 대신 공식 REST metadata와 revision별 base64 patch를 읽습니다. change 번호·project·수집 당시 `gerrit_commit_sha`가 일치해야 하며, revision이 달라졌으면 새 patch를 기존 후보의 근거로 붙이지 않습니다. 커밋 메시지와 diff는 HTML 제거를 거치지 않아 `handle<platform>` 같은 타입과 삭제·추가 행이 보존됩니다. metadata와 patch의 합계가 64,000자 이내일 때만 전체를 최대 16,000자씩 나누어 전달하며, 각 조각에 `revision`, `fetched_from`, `part`, `parts`를 남깁니다. 합계 상한 초과·잘못된 응답·읽기 실패는 `unavailable`로 남기고 부분 patch나 JavaScript 안내문으로 대체하지 않습니다. 같은 후보를 다시 읽으면 이전 원문 evidence ID를 교체하여 오래된 patch가 새 결과에 남지 않도록 합니다.

기사의 충실도는 유형별 핵심 변화와 적용 조건을 원문에 대조해 기존 `article_quality.publishable` 판정으로 검사합니다. 모든 기사에 같은 목차·표·체크리스트를 요구하지 않습니다. 사실 오류와 출처 모순은 fact-check에서, 핵심 내용을 빠뜨린 일반론이나 요약의 반복은 기사 품질에서 다룹니다. 짧은 근거를 억지로 늘리는 대신 편집 계획에서 short/reference를 제안합니다.

수정·보완 뒤 `article_source_review` 단계는 후보 요약·내부 claims를 제외하고 공개 본문과 원문만 다시 대조합니다. `source_review`에 핵심 변화, 본문 설명, 중요한 누락, 본문에서 다루지 않은 출처 충돌을 기록합니다. 문제가 남으면 발행 불가로 처리하며 앞선 검사의 거부 판정을 뒤집을 수 없습니다. 원문이 있는 기사에 검토 결과가 없거나 중복되면 실행을 중단합니다. 원문을 확보하지 못한 기사는 이 추가 검토를 수행했다고 기록하지 않고 기존 사실·출처·품질 검사를 유지합니다. 추가 LLM 호출 비용과 원문 수신 시간이 발생합니다.

작성·보완·수정·검수는 공통 기술 브리핑 기준을 사용합니다. 버그 수정 기사는 공개 본문에서 발생 조건과 변경 전후, 실제 변경 계층과 적용 범위, 확인 조건과 관찰 대상, 소스 병합과 릴리스·제품 반영의 차이를 설명합니다. 내부 체크리스트만으로 공개 설명을 대신하지 않습니다. 확인 제안과 수행한 시험을 구분하며, 상위 계층의 우회 조치를 HAL 근본 수정이나 모든 요청의 성공 보장으로 확대하지 않습니다.

### 한국어 기사와 소개글의 용어

주간 자동 생성과 로컬 생성은 모두 저장소의 [camera-sw-story-desk](../.agents/skills/camera-sw-story-desk/SKILL.md)를 읽습니다. 개인 Codex에 설치한 스킬은 필요하지 않습니다. 편집 계획과 독립 재검토에서는 Exynos Camera HAL 개발자가 제품팀과 재현 조건을 좁힐 수 있는지, Custom SoC 고객별 요구와 공통 구현을 구분할 수 있는지, AI가 만든 결과를 검증할 수 있는지 비교합니다. 독자의 업무 배경을 실제 제품 적용이나 고객사 사례의 근거로 쓰지 않습니다.

주제 분류와 발행 정책을 먼저 적용합니다. Driver 주제는 후보를 추릴 때 제외하고, 후보 보충·주간 누적·참고 자료 구성에서도 제외합니다. HAL 동작을 설명하는 글에 Driver라는 단어가 나와도 그 이유만으로 제외하지 않습니다. 수집 기록과 과거 발행본은 그대로 둡니다.

첫 작성에서 주 출처가 하나로 식별되고 허용 근거가 있는 기사는 원문의 데모나 재현 사례를 먼저 뽑습니다. 사례가 없으면 확인된 입력과 출력 또는 설계 선택에서 시작합니다. 이 장면을 첫 문장에 담고 동료에게 30초 안에 들려줄 설명을 씁니다. 기사마다 질문을 하나 고르고 답을 이해하는 데 필요한 배경과 판단을 바꿀 단서를 짚습니다. 집필할 때는 원자료와 대조해 도입에 실제 상황을, 요점에 업무상 의미를, 본문에 차이가 생기는 과정을 담습니다. 본문 작성·보완·수정과 소개글 생성에는 [camera-sw-writing](../.agents/skills/camera-sw-writing/SKILL.md)의 한국어 기사 작성 기준과 [humanizer](../.agents/skills/humanizer/SKILL.md)의 문장 점검·의미 보존 기준을 사용합니다. 원문 취재와 기술 검토에는 해당 단계의 기획 스킬 지침만 전달합니다. 두 독자 역할과 영어 번역에는 한국어 작성 지침을 주지 않습니다.

기사 제목과 변경 요약에 맞는 [교정 사례](../.agents/skills/camera-sw-writing/references/edits.json)가 있으면 집필·편집·수정 요청에 교정 전후와 이유를 함께 보냅니다. 사례는 문체만 안내합니다. 실제 기사나 생성 결과를 자동으로 예시에 추가하지 않습니다.

기술 검토자가 초안에서 원자료에 비해 강한 주장을 찾아 근거와 수정 의견을 남깁니다. 편집장은 이 의견과 원자료를 대조해 원고를 완성합니다. 이후 독자 역할의 모델에 서로 독립된 요청을 두 번 보냅니다. 첫 요청에서는 제목과 도입만 보고 이해한 상황과 더 읽고 싶은 이유를 말합니다. 둘째 요청에서는 요점을 포함한 공개 원고를 읽고 실제 사용 장면이 뒤늦게 나오는지 확인합니다. 가장 낯선 표현을 풀어 준 대목과 동료에게 전할 발견을 뒷받침하는 본문 구절을 각각 인용합니다. 두 요청 모두 기획 질문과 정답, 원자료, 다른 독자의 답변을 보여 주지 않습니다.

별도 평가 요청은 두 답변을 원자료와 대조하고 정확성 25점, 설명의 깊이 25점, 업무 관련성 20점, 한국어 가독성 15점, 흥미와 전개 15점으로 평가합니다. 점수는 편집 참고용입니다. 도입에서 핵심 사례가 사라지거나, 상황이나 용어가 불분명하거나, 설명이 반복되거나, 독자가 인용한 구절이 본문에 없거나, 근거가 부족하면 총점과 관계없이 해당 기사만 한 번 고쳐 다시 읽고 대조합니다.

기존 집필 외에 편집 모델로 기본 7회 일괄 요청하고 수정할 때 4회 더 요청합니다. 일부 기사만 누락되면 해당 단계에서 빠진 기사만 한 번 더 요청합니다. 잠금 기사와 품질 재시도는 이 절차에서 제외합니다. 재검토에서 반려되거나 본문 문법 검사에 실패하거나 표·체크리스트를 바꾼 수정본은 채택하지 않습니다. 이때 기존 초안이 원래의 편집 검증과 사실 확인을 받습니다. 기사 순서와 근거 연결, 발행 기준은 유지합니다.

독자가 확인한 표현은 [선호 용어](../.agents/skills/camera-sw-writing/references/preferences.json)에 적용 문맥과 예외를 함께 기록합니다. 카메라 영상에는 Preview를 쓰고 링크 미리보기는 그대로 둡니다. 품질 보고서의 `prose_style.terminology_hints`는 해당 표현을 다시 읽어 볼 기사 위치입니다. 원고를 일괄 치환하거나 발행 점수를 바꾸지 않습니다.

### 선행 변경과 배경 취재

`readArticleSources`는 원문과 기존 연관 자료를 먼저 읽고 남은 조회 예산으로 배경을 조사합니다. AndroidX의 경우 최근 게재 이력에서 제목 단어가 겹치는 이전 변경 한 건을 찾아 공식 Gerrit을 다시 읽습니다. 같은 브랜치에서 먼저 병합된 변경의 커밋 메시지에 동일한 버그 번호가 있어야 `previous_change`로 연결합니다. 연결은 동일 문제에 대한 취재 단서입니다. 두 패치의 직접적인 의존성이나 기술적 인과관계를 보장하지 않습니다.

관련 원문이 있을 때 Android Ultra HDR 파일 규격, GNU Bash 파이프 문서, libcamera Pipeline Handler 가이드에서 주제에 맞는 발췌를 찾습니다. `article_source_reading.background_documents`는 주 패치 조각과 분리하며, 별도 URL과 근거 ID를 기사 작성과 검토에 전달합니다. 누락은 `event_research.gaps`에서 확인합니다. 배경 자료로 현재 사건의 날짜, 배포, 기기 시험을 입증하거나 후보 자격을 바꾸지 않습니다.

원문 대조는 기사별로 분리하며, diff와 실패 테스트를 해석하는 `article_source_review` 단계는 fact-check 모델 그룹을 사용하고 fact-check sampling을 유지합니다. 일반 사실 검증과 repair/completion 사실 재검증도 기본적으로 `gemini-3.8-flash`를 사용합니다. `effect_boundaries`에는 원문의 입력·결과·예외와 공개 기사의 예상 결과를 각각 기록하여 대조합니다. 내부 `claim_type=limitation`은 공개 본문에서 한계 문장을 삭제하는 근거가 아닙니다. 기사별 모델 호출로 검수 비용과 시간이 늘어날 수 있습니다.

출처 검증 메모는 `Source URL`, `Evidence ID`, `Primary source`, `Linked evidence`를 별도 항목으로 기록합니다. URL과 ID가 한 항목에 합쳐졌으면 실제로 끝까지 읽은 동일 원문에 결속될 때만 분리합니다. Gerrit 원문의 병합 상태는 미확인 연결 링크의 상태와 구분합니다. 원문 메타데이터의 변경 번호·프로젝트·브랜치·병합 날짜에 정확히 일치하는 상태 표현만 기존 연결 근거 과장 검사에서 구분하며, 다른 링크 확인 주장이나 불일치·잘린 원문은 이 처리로 통과시키지 않습니다.

제한된 기사 수정 횟수는 발행 차단 사유에 우선 사용합니다. 같은 수정 유형에서는 공개 본문 검수 실패와 blocking deduction이 기본 이미지 등의 비차단 감점보다 먼저 선택됩니다. 출처 누락의 강등·교체 우선순위와 수정 횟수 제한은 유지하며, 수정한 기사도 동일한 검증을 다시 통과해야 합니다.

재시도 작성 대상과 전체 초안 검수 대상은 구분합니다. 사실 검증·수정 검수에는 새 작성 대상뿐 아니라 보존된 기사가 인용한 reporter 원문 근거도 전달합니다. 이 입력 보완은 후보의 선정 플래그나 발행 자격을 변경하지 않으며, reporter에 없는 URL의 근거를 생성하지 않습니다.

원문 검수는 `source_review.briefing_checks`에 `scope_and_behavior`, `public_verification`, `release_limitations`, `effect_boundaries`를 각각 기록합니다. 적용 가능한 기준은 해당 기사의 공개 문단 ID를 `evidence_passage_ids`로 참조해야 합니다. 코드는 참조가 실제로 존재하는지 확인하고 그 원문을 `verified_passages`에 기록합니다. 여러 문단을 모델이 하나의 인용으로 합치지 않으며, 미충족·누락·다른 기사의 문단·존재하지 않는 ID는 해당 기사를 발행 불가로 유지합니다. 이전 문자열 인용 형식은 실제 공개 문장과 정확히 일치할 때만 읽습니다. 설계 제안 등에서 비적용을 판단하면 이유를 남깁니다. 숫자 감점이 없어도 `article_quality.publishable=false`인 기사는 통과 기사로 고정하지 않고 기존 횟수 제한 안에서 수정 대상으로 삼습니다. 다음 작성 시도에는 출처 URL에 연결된 이전 본문과 검수 피드백을 전달합니다. 출처 누락과 발행 자격 위반에 대한 강등 우선순위는 유지합니다.
