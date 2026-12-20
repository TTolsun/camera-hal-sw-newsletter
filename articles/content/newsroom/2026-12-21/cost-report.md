# LLM cost report - 2026-12-21

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.5
- Max threshold USD: 0.7
- Pro policy: disabled
- Request count: 23
- Prompt tokens: 310778
- Output tokens: 29700
- Thinking tokens: 20533
- Cached tokens: 0
- Total tokens: 361011
- Estimated cost USD: 0.39278495
- Cost coverage: 100% (23/23)
- Requests excluded from cost: 0
- Exclusion reasons: none

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
| gemini | reporter attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 43785 | 3805 | 0 | 512 | LOW | 0 | no | 0.04710750 | - |
| gemini | background-context attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 14128 | 1932 | 0 | 0 | LOW | 0 | no | 0.017841 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 7903 | 1601 | 0 | 1024 | MEDIUM | 0 | no | 0.011931 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 2116 | 1473 | 1654 | 1024 | MEDIUM | 0 | no | 0.01331325 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 11371 | 546 | 1348 | 1024 | MEDIUM | 0 | no | 0.01563075 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 16178 | 3036 | 0 | 1024 | MEDIUM | 0 | no | 0.02351850 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 908 | 525 | 1050 | 1024 | MEDIUM | 0 | no | 0.00658725 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3476 | 1640 | 0 | 1024 | MEDIUM | 0 | no | 0.008757 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13772 | 889 | 4396 | 1024 | MEDIUM | 0 | no | 0.03014775 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15972 | 3222 | 0 | 1024 | MEDIUM | 0 | no | 0.02406150 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 902 | 546 | 1272 | 1024 | MEDIUM | 0 | no | 0.007494 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3487 | 1540 | 226 | 1024 | MEDIUM | 0 | no | 0.00923775 | - |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13703 | 910 | 0 | 1024 | MEDIUM | 0 | no | 0.01368975 | - |
| gemini | editor attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 20031 | 512 | 1020 | 1024 | 1024 | 0 | no | 0.00261590 | - |
| gemini | fact-checker attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 79387 | 1881 | 0 | 2048 | MEDIUM | 0 | no | 0.066594 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6142 | 1060 | 2923 | 2048 | MEDIUM | 0 | no | 0.01954275 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 11664 | 1053 | 1162 | 2048 | MEDIUM | 0 | no | 0.01705425 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8329 | 929 | 1263 | 2048 | MEDIUM | 0 | no | 0.01446675 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8409 | 1125 | 998 | 2048 | MEDIUM | 0 | no | 0.014268 | - |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13460 | 1182 | 1764 | 2048 | MEDIUM | 0 | no | 0.02114250 | - |
| gemini | intro-letter | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 3055 | 153 | 0 | 0 | LOW | 0 | no | 0.002865 | - |
| gemini | intro-letter-review | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 1224 | 19 | 645 | 2048 | MEDIUM | 0 | no | 0.003408 | - |
| gemini | post-generation public quality judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 11376 | 121 | 812 | 1024 | 1024 | 0 | no | 0.00151080 | - |

## Warnings

- none
