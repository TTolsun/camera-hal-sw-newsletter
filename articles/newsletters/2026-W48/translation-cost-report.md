# LLM cost report - 2026-11-23

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.15
- Max threshold USD: 0.25
- Pro policy: disabled
- Request count: 4
- Prompt tokens: 17849
- Output tokens: 4941
- Thinking tokens: 0
- Cached tokens: 0
- Total tokens: 22790
- Estimated cost USD: 0.03191550
- Cost coverage: 100% (4/4)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 5620 | 3231 | 0 | 0 | LOW | 0 | no | 0.01633125 | - |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6164 | 216 | 0 | 0 | LOW | 0 | no | 0.005433 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3441 | 1442 | 0 | 0 | LOW | 0 | no | 0.00798825 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 2624 | 52 | 0 | 0 | LOW | 0 | no | 0.002163 | - |

## Warnings

- none
