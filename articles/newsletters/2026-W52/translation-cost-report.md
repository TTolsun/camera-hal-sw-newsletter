# LLM cost report - 2026-12-21

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.15
- Max threshold USD: 0.25
- Pro policy: disabled
- Request count: 2
- Prompt tokens: 11803
- Output tokens: 3361
- Thinking tokens: 0
- Cached tokens: 3859
- Total tokens: 15164
- Estimated cost USD: 0.01885117
- Cost coverage: 100% (2/2)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 5681 | 3271 | 0 | 0 | LOW | 3859 | no | 0.01392217 | - |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6122 | 90 | 0 | 0 | LOW | 0 | no | 0.004929 | - |

## Warnings

- none
