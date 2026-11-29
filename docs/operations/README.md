# 🛠️ 운영 안내

> **한 줄 요약** — 자주 하는 운영 작업(수동 실행, PR review, release, artifact review)만 짧게 정리한 문서입니다.

이 문서는 자주 하는 운영 작업만 짧게 정리합니다. 전체 pipeline과 gate(검증 관문) 계약은 [NEWSROOM_WORKFLOW.md](../NEWSROOM_WORKFLOW.md)를 기준으로 확인하세요.

> 💡 Gemini/LLM prompt 위치와 stage별 목적은 [Newsroom LLM Prompt Reference](./NEWSROOM_LLM_PROMPTS.md)를 확인합니다.

## 🚀 주간호 시작

매주 월요일 09:17 KST에 `1-00 Start the weekly issue (Mondays or on demand)` 워크플로가 기사 후보 수집, 추가 출처 탐색, 한글판 편집 PR 작성을 차례로 실행합니다. 전체 흐름을 수동으로 시작하려면 GitHub Actions에서 같은 워크플로를 선택하고 `Run workflow`를 누릅니다.

한글판 편집 PR은 사람이 검토해 발행을 승인하면 머지합니다. 한글판이 `main`에 반영되면 `1-04 Auto after Korean merge - Open English PR for review` 워크플로가 영문 번역 PR을 만듭니다. 이 PR도 사람이 별도로 검토합니다. GitHub Pages는 배포 대상 파일이 `main`에서 바뀔 때 자동으로 배포되므로 영문 PR을 검토하는 동안에도 한글판이 공개될 수 있습니다.

### 한 단계만 수동으로 실행

개별 단계를 다시 실행하려면 GitHub Actions에서 해당 워크플로를 고르고 `Run workflow`를 누릅니다.

- 기사 후보 수집은 `1-01 Auto - Collect news` 워크플로를 실행합니다.
- 추가 출처 탐색은 `1-02 Auto - Find more sources` 워크플로를 실행합니다.
- 기존 후보로 한글판 편집 PR을 다시 만들려면 `1-03 Auto - Open Korean PR for review` 워크플로를 실행합니다.

출처 탐색과 편집 PR을 수동으로 실행할 때는 다음 입력과 산출물을 확인합니다.

- Stage 2/3 manual run의 `newsletter_date`는 선택 입력(optional)입니다. 비워두면 workflow 실행 시점의 KST 날짜(`YYYY-MM-DD`)로 정해지고, 정해진 날짜는 workflow log에 출력됩니다.
- 특정 날짜를 다시 생성하려면 `newsletter_date`만 입력합니다. candidate artifact는 이제 path input으로 받지 않습니다. 대신 `merged-candidates.json` → `manual-candidates.json` → legacy `candidates.json` 순서로 자동 선택합니다.
- Stage 3 manual final generation의 기본 입력은 `llm_model=""`입니다. 이 기본 실행은 code default stage model을 primary로 씁니다.

> ⚠️ Gemini Pro 계열 모델명은 `llm_model`, `llm_fallback_models`, stage별 model variable 어디에 넣어도 `doctor:config` 단계에서 실패합니다.

- 실행이 끝나면 `cost-report.md`, `summary-cache-report.md`, `retry-history.md`에서 비용과 retry(재시도) 범위를 확인합니다.

## 모델 경로 비교 평가

변경 전 경로와 후보 경로에 같은 기사 ID와 순서, 출처 스냅샷 및 근거 ID를 사용합니다. 평가표에 기준 커밋, 입력·프롬프트 해시, 샘플링 설정, 실행 ID 및 시각을 기록합니다. 모델 외 설정이 다르면 비교 결과에 표시합니다. 새로 생성한 결과, 애플리케이션 캐시에서 재사용한 결과, 강제로 fallback을 유도한 결과는 각각 독립된 실행으로 기록합니다. 공급자가 보고한 캐시 토큰은 해당 실행의 토큰 사용량에 포함합니다.

실행마다 별도 폴더에 최종 `.tmp/newsroom-cost-report.json`, 해당 실행의 한글판 `issue.json`, `.tmp/translation/translation-cost-report.json`을 파일명 그대로 복사해 보존합니다. 아래 명령은 폴더 안에서 번역 JSON의 `source_hash`를 한글판 바이트와 대조한 뒤, 실행 ID와 방식(`fresh`, `cached_replay`, `forced_fallback`)을 붙여 단계별·구간별 알려진 추정 비용, 응답 수, 토큰과 개별 호출을 표준 출력에 씁니다. 번역 JSON이 없을 때 `translation_report_present=false`이면 합계에서 번역 비용은 미확인입니다.

```powershell
node src/generator/publish/summarize-evaluation-cost.js fresh run-a .tmp/run-a
```

- JSON과 같은 실행의 `cost-report.md`는 동일한 호출을 기록합니다. 최종 JSON에 이미 합쳐진 post-generation judge 비용과 generate 직후의 중간 비용을 최종 합계에 다시 더하면 중복됩니다. judge를 다시 실행하면 이전 judge 호출은 최종 JSON에서 교체되므로, 실제로 실행한 각 호출의 비용을 계산하려면 덮어쓰기 전 파일을 따로 보존합니다. 과거 번역에 Markdown 비용 리포트만 있으면 같은 한글판 해시에 연결된 리포트인지 확인한 뒤 수동으로 한 번만 더합니다.
- `recorded_responses`는 응답을 받은 호출 수입니다. 전체 호출 수와 실패 사유는 실행 로그 및 `generation-status.json`, `retry-history.json`에서 대조합니다. 비용이나 사용량이 없으면 `null` 또는 미확인으로 기록합니다. 알려진 응답 비용의 합계가 0이어도 누락된 호출이 있으면 실제 비용은 미확인 상태입니다.
- `requested_model`은 요청에 사용한 모델입니다. 공급자가 응답에서 알려준 실제 모델 버전과 측정한 지연 시간은 각각 `reported_model_version`, `latency_ms`에 기록합니다. 과거 리포트나 공급자 응답에 해당 정보가 없으면 두 필드는 `null`입니다. `requested_at`은 호출 시작 시각으로만 사용합니다.
- 1차 초안에서 기사별 근거 일치, 주장의 적용 범위, Camera HAL 진단 가치, 품질 검사 결과를 검토합니다. 최종 결과에서는 보완·수리·재판정 뒤의 품질과 추가 비용을 기록하고, 첫 초안과 최종 결과의 판정 차이를 적습니다. API 재시도(`api_attempt`), 편집·품질 재시도(`quality_attempt`), fallback은 서로 다른 항목입니다. 한 응답이 API 재시도와 fallback에 모두 해당하면 두 건수에는 표시하되 총비용에는 한 번만 포함합니다.

| 실행 ID / 경로 | 단계 / 시도 | 요청 모델 | 공급자 응답 버전 | 결과 / 근거 | 입력·출력·thinking·캐시 토큰 | 알려진 비용 / 미확인 호출 | 지연 시간 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

### 기사별 원문 검토와 보정 기록

- `fact-check-report-attempt-N.json`의 `article_quality[].source_review`에서 기사별 원문 검토를 확인합니다. `material_omissions`는 본문에서 빠진 설명을, `unaddressed_source_conflicts`는 해결되지 않은 상충 근거를 기록합니다. `verified_source_gap_review`가 있으면 원문으로 검증한 출처 메모 판정입니다. `locator_only=true`와 `locator_issues`는 인용 위치를 검증하지 못한 상태를 표시합니다. 인용 위치만 틀리면 해당 조건에서 같은 기사와 원문을 한 차례 더 검토할 수 있으며, 검증이 끝내 실패한 기사는 통과로 집계하지 않습니다.
- `retry-history.json`의 `repair_plan`과 `repair_actions`에서 대상 기사와 선택한 보정 경로를 확인합니다. 상세 산출물을 보존한 실행에서는 `editor-repair-patches-attempt-N.json`에서 요청한 기사 인덱스와 필드를, `editor-repair-attempt-N.json`에서 보정 뒤 원고를 확인합니다. 일부 기사를 고치는 요청은 해당 기사의 직접 근거, 교차 인용 출처와 같은 기사 그룹의 자료를 사용합니다. 지정 범위를 벗어난 패치가 섞이면 해당 응답 전체를 거부합니다.
- 비용 JSON의 호출 `stage_id`로 `article_source_review`, `editor.repair`, `fact_checker.repair`, `post_generation_quality_judge`를 구분합니다. 인용 위치 재검토와 최초 원문 검토는 모두 `article_source_review`에 기록됩니다. 평가에서 두 비용을 나눌 때는 개별 요청과 일치하는 응답 기록을 사용합니다. 같은 요청의 이전 응답을 재사용했으면 원래 취득 비용과 새 호출 비용을 각각 기록합니다.

## 🔎 PR Review Flow

PR을 검토할 때는 상단 요약부터 본 뒤 필요하면 artifact로 내려갑니다.

- PR body의 새 editor-facing 요약은 [Newsroom PR Report 읽는 법](./NEWSROOM_PR_REPORT.md)을 기준으로 확인합니다.
- `01`, `02`, `03` PR은 모두 상단의 `최종 판단`, `이번 PR 요약`, `반드시 확인할 항목`, `주요 결과`를 먼저 봅니다. PR body에는 원본 key/value report를 길게 붙이지 않습니다. `상세 report`에는 artifact 경로(pointer)와 최소한의 원인만 적습니다.
- `final_publish_ready=false`는 AI 자동 발행 기준을 충족하지 못했다는 뜻입니다. `review_publication_ready=true`이고 `homepage_visible_after_merge=true`인 PR은 편집장이 merge해서 공개 승인할 수 있습니다.
- `diagnostics_only=true`인 PR은 public newsletter files가 없습니다. 그래서 merge해도 홈페이지에 표시되지 않습니다. PR body의 missing public files reason(공개 파일이 없는 이유)을 먼저 확인합니다.

> 📌 `2-01 Auto - Check site and images (PRs and main)` (`.github/workflows/site-01-validate.yml`) 워크플로는 quality/fact-check 문제는 차단하지 않는 알림(non-blocking annotation)으로 보고하고, structural validation(구조 검증)만 차단(blocking)으로 처리합니다.

<details>
<summary>PR body에서 확인할 항목 자세히 보기</summary>

- PR body에서 `final_publish_ready`, `review_publication_ready`, `diagnostics_only`, article count, labels, selection diagnostics를 먼저 확인합니다.
- 더 자세한 맥락이 필요하면 `editor-in-chief-brief.md`, `quality-report.md`, `fact-check-report.md` 같은 artifact를 직접 봅니다. 이 세부 내용은 PR body에 다시 적지 않습니다.
- `fact-check-report.md`에 해결되지 않은(unresolved) `must_fix`가 있으면 발행 가능한 PR로 보지 않습니다.
- `quality-report.md`에서는 hard blocker(반드시 막아야 하는 문제)와 soft deduction(점수만 깎는 문제)을 나눠서 봅니다.
- source gap, duplicate source URL, missing action item, weak Camera HAL perspective는 발행 전에 고쳐야 합니다.

</details>

## 📦 Release Flow

발행 상태 라벨의 의미와 release 절차입니다.

- `publish-ready`: `has_ai_publish_ready=true`인 상태로, AI가 자동 발행할 수 있다는 뜻입니다.
- `review-only`: AI 자동 발행 기준에 못 미쳐 editor review(편집자 검토)가 필요하다는 넓은 신호입니다.
- `review-only-publication`: public files는 있지만 편집장 검토가 필요한 상태입니다.
- `diagnostics-only`: public files가 없어 공개 승인 대상이 아닌 상태입니다.

절차는 다음과 같습니다.

- 자동 발행 가능한 PR인지는 `publish-ready` 상태와 PR body의 `final_publish_ready=true`로 확인합니다.
- `needs-fix`와 `review-only-publication`이 함께 붙은 PR은, quality/fact-check annotation과 review artifact를 검토한 뒤 편집장이 merge해서 공개 승인합니다.
- `npm.cmd run test`와 `npm.cmd run validate`가 통과한 PR만 merge합니다.
- merge하면 GitHub Pages가 `main` 기준 public newsletter를 반영합니다.

> ⚠️ workflow는 generated issue를 `main`에 직접 push하거나 auto-merge하지 않습니다.

## 🏷️ Publication Quality Annotation

`annotate-publication-quality.js`는 어떤 public issue를 검사할지 입력에 따라 결정합니다.

- `node src/generator/publish/annotate-publication-quality.js --date YYYY-MM-DD`는 지정한 그 public issue만 검사합니다.
- 변경된 public issue의 date가 어떤 public issue와 매칭되면, `--latest`가 있어도 그 date만 검사합니다.
- 변경된 public issue가 없을 때 가장 최신 public issue 1개만 검사하려면 `node src/generator/publish/annotate-publication-quality.js --latest`를 명시해야 합니다.
- 명시한 target도, 변경된 public issue도 없으면, 조용히 최신본으로 넘어가지(fallback) 않고 실패합니다.
- 과거 issue 전체를 검사하는 것은 `node src/generator/publish/annotate-publication-quality.js --all`에서만 합니다.

## 배포 후 모바일 화면 검사

`2-02 Auto - Deploy site when site files change on main` 워크플로는 Pages 배포 성공 후 `verify-deployed-layout` job에서 실제 배포 URL을 Chromium의 320×900 화면으로 검사합니다. 배포한 revision의 모든 한글·영문 뉴스레터를 수집하므로 최신 주간호, 이전 주간호, 날짜 형식의 과거 호가 자동으로 포함됩니다.

각 페이지에서 언어 메뉴를 열고 닫으며 메뉴와 두 언어 선택지가 화면 안에 있고 클릭 가능한지 확인합니다. 기사 이미지와 fallback 이미지의 로딩, 이미지 개수, 본문 너비 일치와 16:9 비율도 확인합니다. 실제 사이트 검사에서는 외부 이미지를 모의 응답으로 바꾸지 않습니다.

검사 실패는 workflow 실패로 표시되며 이미 완료된 배포를 자동으로 되돌리지는 않습니다. `deployed-layout-320px` artifact의 `results.json`과 실패 화면을 확인한 뒤 수정 PR을 배포합니다. 재검사는 실패한 job만 다시 실행하면 됩니다. 기존 PR 검증의 로컬 320·390·1280px 회귀 검사도 유지됩니다.

## 🔬 Artifact Review Order

> 💡 artifact는 아래 순서로 보면 결론(PR body)에서 근거(상세 report)로 자연스럽게 내려갑니다.

1. PR body와 labels
2. `articles/content/newsroom/YYYY-MM-DD/editor-in-chief-brief.md`
3. `articles/content/newsroom/YYYY-MM-DD/fact-check-report.md`
4. `articles/content/newsroom/YYYY-MM-DD/quality-report.md`
5. `articles/content/newsroom/YYYY-MM-DD/retry-history.md`
6. `articles/content/newsroom/YYYY-MM-DD/selection-diagnostics.md`
7. `articles/content/newsroom/YYYY-MM-DD/selection-report.md`
8. `articles/newsletters/YYYY-MM-DD/newsletter.md`

> 📌 `shortlisted-candidates.json`과 `article-capsules.json`은 debug_heavy 등급이라 PR diff에 들어가지 않습니다. 대신 GitHub Actions artifact `newsroom-final-debug-<run_id>`에 보존됩니다.

<details>
<summary>Heavy Artifact 접근 방법</summary>

PR diff에서 `debug_heavy`/`transient_attempt` 등급 산출물(artifact)이 안 보이는 것은 의도된 동작입니다. 보려면 둘 중 하나를 합니다.

- Actions artifact `newsroom-final-debug-<run_id>`를 다운로드합니다.
- 또는 `articles/content/newsroom/YYYY-MM-DD/artifact-manifest.json`의 `retained_heavy_artifacts[]`를 봅니다. 각 항목에 `path`, `size`, `sha256`, `retention_grade`, `retention_location`이 적혀 있습니다.

</details>

## 🩺 소스 품질 진단

> 💡 후보가 부족한 원인을 source/parser/gate/source discovery 관점으로 보려면 [소스 품질 진단 리포트](./SOURCE_QUALITY_DIAGNOSIS.md)를 확인하세요. 이 리포트는 참고용(advisory) artifact라서 publish/readiness gate를 바꾸지 않습니다.
