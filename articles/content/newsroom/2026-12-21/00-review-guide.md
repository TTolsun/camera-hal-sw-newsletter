# 산출물 리뷰 가이드 - 2026-12-21

## 요약

- seed_used: false
- public_output_expected: true
- status: PASS
- present: 53/95
- missing_required: 0
- attention_required: 3

## 읽는 순서

1. 편집장 브리프
2. Seed 근거 요약
3. 최종 기사 / 공개 출력
4. 사실성 / 품질 / HAL 게이트
5. 후보 선정 진단
6. 필요 시 확인
7. 디버그 근거
8. 미분류 산출물

## 편집장 브리프

- `articles/content/newsroom/2026-12-21/00-review-guide.md` - changed
- `articles/content/newsroom/2026-12-21/editor-in-chief-brief.md` - changed

## 최종 기사 / 공개 출력

- `articles/data/newsletters.json` - present
- `articles/data/homepage-headline.json` - changed
- `articles/newsletters/2026-W52/index.html` - changed
- `articles/newsletters/2026-W52/newsletter.md` - changed
- `state/article-exposure-history.json` - changed
- `articles/content/audit/historical-archive-status.json` - present
- `articles/newsletters/2026-W52/issue.json` - changed
- `articles/content/audit/newsletter-provenance-ledger.md` - present
- `articles/data/newsletters-weekly.json` - changed
- `articles/sitemap.xml` - present

## 사실성 / 품질 / HAL 게이트

- `articles/content/newsroom/2026-12-21/fact-check-report.md` - changed
- `articles/content/newsroom/2026-12-21/quality-report.md` - changed
- `articles/content/newsroom/2026-12-21/hal-signal-quality-report.md` - changed
- `articles/content/newsroom/2026-12-21/stale-claim-report.md` - changed

## 후보 선정 진단

- `articles/content/newsroom/2026-12-21/selection-diagnostics.md` - present
- `articles/content/newsroom/2026-12-21/selection-report.md` - present
- `state/quirk-ledger.json` - present

## 필요 시 확인

- `articles/content/newsroom/2026-12-21/release-qa-report.md` - changed
- `articles/content/newsroom/2026-12-21/retry-history.md` - changed

## 디버그 근거

- `articles/content/newsroom/2026-12-21/news-candidates.md` - present
- `articles/content/collected-news/2026-12-21/collection-intent.json` - present (seed_artifact_present_without_seed)
- `articles/content/collected-news/2026-12-21/manual-candidates.json` - changed
- `articles/content/collected-news/2026-12-21/candidates.json` - present
- `articles/content/collected-news/2026-12-21/raw-candidate-manifest.json` - changed
- `articles/content/newsroom/2026-12-21/generation-status.json` - present
- `articles/content/newsroom/2026-12-21/reporter-candidates.json` - changed
- `articles/content/newsroom/2026-12-21/editor-draft.json` - changed
- `articles/content/newsroom/2026-12-21/editor-draft.md` - changed
- `articles/content/newsroom/2026-12-21/fact-check-report.json` - changed
- `articles/content/newsroom/2026-12-21/quality-report.json` - changed
- `articles/content/newsroom/2026-12-21/hal-signal-quality-report.json` - changed
- `articles/content/newsroom/2026-12-21/stale-claim-report.json` - changed
- `articles/content/newsroom/2026-12-21/retry-history.json` - changed
- `articles/content/newsroom/2026-12-21/shortlisted-candidates.json` - changed
- `articles/content/newsroom/2026-12-21/selection-report.json` - present
- `articles/content/newsroom/2026-12-21/article-capsules.json` - changed
- `articles/content/newsroom/2026-12-21/background-context.json` - changed
- `articles/content/newsroom/2026-12-21/cost-report.md` - changed
- `articles/content/newsroom/2026-12-21/summary-cache-report.md` - present
- `articles/content/newsroom/2026-12-21/summary-cache-report.json` - present
- `articles/content/newsroom/2026-12-21/editor-draft-attempt-1.json` - present
- `articles/content/newsroom/2026-12-21/editor-draft-attempt-1.md` - present
- `articles/content/newsroom/2026-12-21/editor-public-article-judge-attempt-1.json` - changed
- `articles/content/newsroom/2026-12-21/fact-check-report-attempt-1.json` - present
- `articles/content/newsroom/2026-12-21/fact-check-report-attempt-1.md` - present
- `articles/content/newsroom/2026-12-21/quality-report-attempt-1.json` - present
- `articles/content/newsroom/2026-12-21/quality-report-attempt-1.md` - present
- `articles/content/newsroom/2026-12-21/reporter-candidates-attempt-1.json` - present
- `articles/content/newsroom/2026-12-21/artifact-manifest.json` - changed

## 미분류 산출물

- `articles/content/newsroom/2026-12-21/coverage-reconciliation.json` - present
- `articles/content/newsroom/2026-12-21/editorial-plan.json` - present

## 주의 필요

- `articles/content/collected-news/2026-12-21/collection-intent.json`: seed_artifact_present_without_seed - Seed artifact exists even though runContext.seedUsed=false.
