# LLM cost report - 2026-12-28

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.5
- Max threshold USD: 0.7
- Pro policy: disabled
- Request count: 9
- Prompt tokens: 211232
- Output tokens: 7771
- Thinking tokens: 12798
- Cached tokens: 4944
- Total tokens: 231801
- Estimated cost USD: 0.22112945
- Cost coverage: 100% (9/9)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | fact-checker attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 114729 | 1963 | 6228 | 2048 | MEDIUM | 0 | no | 0.116763 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 22717 | 1063 | 1010 | 2048 | MEDIUM | 0 | no | 0.02481150 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21381 | 1122 | 1038 | 2048 | MEDIUM | 0 | no | 0.02413575 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 17080 | 1113 | 1263 | 2048 | MEDIUM | 0 | no | 0.021720 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 9068 | 1104 | 0 | 2048 | MEDIUM | 0 | no | 0.010941 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 10175 | 1101 | 1944 | 2048 | MEDIUM | 3962 | no | 0.01637565 | - |
| gemini | intro-letter | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 2912 | 183 | 0 | 0 | LOW | 982 | no | 0.00220740 | - |
| gemini | intro-letter-review | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 1106 | 19 | 448 | 2048 | MEDIUM | 0 | no | 0.00258075 | - |
| gemini | post-generation public quality judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 12064 | 103 | 867 | 1024 | 1024 | 0 | no | 0.00159440 | - |

## Warnings

- none
