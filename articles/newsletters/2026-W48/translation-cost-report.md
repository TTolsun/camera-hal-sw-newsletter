# LLM cost report - 2026-11-23

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.15
- Max threshold USD: 0.25
- Pro policy: disabled
- Request count: 4
- Prompt tokens: 17836
- Output tokens: 4941
- Thinking tokens: 0
- Cached tokens: 0
- Total tokens: 22777
- Estimated cost USD: 0.03190575
- Cost coverage: 100% (4/4)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 5620 | 3178 | 0 | 0 | LOW | 0 | no | 0.01613250 | - |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6112 | 249 | 0 | 0 | LOW | 0 | no | 0.00551775 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3474 | 1462 | 0 | 0 | LOW | 0 | no | 0.008088 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 2630 | 52 | 0 | 0 | LOW | 0 | no | 0.00216750 | - |

## Warnings

- none
