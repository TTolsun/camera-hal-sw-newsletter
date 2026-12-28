# LLM cost report - 2026-12-28

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.15
- Max threshold USD: 0.25
- Pro policy: disabled
- Request count: 4
- Prompt tokens: 22379
- Output tokens: 6357
- Thinking tokens: 0
- Cached tokens: 0
- Total tokens: 28736
- Estimated cost USD: 0.040623
- Cost coverage: 100% (4/4)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 7134 | 4205 | 0 | 0 | LOW | 0 | no | 0.02111925 | - |
| gemini | translate attempt 1/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8163 | 177 | 0 | 0 | LOW | 0 | no | 0.006786 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3926 | 1924 | 0 | 0 | LOW | 0 | no | 0.01015950 | - |
| gemini | translate attempt 2/2 | translate | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3156 | 51 | 0 | 0 | LOW | 0 | no | 0.00255825 | - |

## Warnings

- none
