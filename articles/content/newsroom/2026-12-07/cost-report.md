# LLM cost report - 2026-12-07

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.5
- Max threshold USD: 0.7
- Pro policy: disabled
- Request count: 32
- Prompt tokens: 2325756
- Output tokens: 77310
- Thinking tokens: 96364
- Cached tokens: 62661
- Total tokens: 2499430
- Estimated cost USD: 2.071151

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| gemini | reporter attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 168894 | 4115 | 0 | 512 | LOW | 0 | no | 0.142102 |
| gemini | background-context attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 99809 | 3824 | 0 | 0 | LOW | 0 | no | 0.089197 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 173502 | 5753 | 2635 | 1024 | MEDIUM | 0 | no | 0.073021 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 54727 | 301 | 0 | 1024 | MEDIUM | 0 | no | 0.017171 |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 89713 | 14256 | 0 | 1024 | MEDIUM | 0 | no | 0.120745 |
| gemini | editor attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 17949 | 330 | 797 | 1024 | 1024 | 0 | no | 0.002246 |
| gemini | fact-checker attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 101076 | 1252 | 1551 | 2048 | MEDIUM | 0 | no | 0.086318 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 22103 | 1146 | 1388 | 2048 | MEDIUM | 0 | no | 0.026080 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13766 | 1086 | 1514 | 2048 | MEDIUM | 0 | no | 0.020074 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21658 | 869 | 1606 | 2048 | MEDIUM | 0 | no | 0.025525 |
| gemini | editor repair attempt 1/2 | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 92825 | 550 | 23683 | 1024 | MEDIUM | 0 | no | 0.160493 |
| gemini | editor repair attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 18002 | 330 | 741 | 1024 | 1024 | 0 | no | 0.002229 |
| gemini | fact-checker repair attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 169255 | 1443 | 2812 | 2048 | MEDIUM | 0 | no | 0.142898 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 22139 | 1220 | 2030 | 2048 | MEDIUM | 0 | no | 0.028792 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13766 | 1073 | 2045 | 2048 | MEDIUM | 11946 | no | 0.013953 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21658 | 1022 | 1290 | 2048 | MEDIUM | 19759 | no | 0.011576 |
| gemini | reporter attempt 2/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 170825 | 9567 | 0 | 512 | LOW | 0 | no | 0.163995 |
| gemini | background-context attempt 2/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 99977 | 3887 | 0 | 0 | LOW | 0 | no | 0.089559 |
| gemini | editorial-plan attempt 2/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 177930 | 2053 | 0 | 1024 | MEDIUM | 0 | no | 0.058512 |
| gemini | editorial-plan attempt 2/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 55141 | 277 | 0 | 1024 | MEDIUM | 0 | no | 0.017235 |
| gemini | editor attempt 2/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 117626 | 12627 | 0 | 1024 | MEDIUM | 0 | no | 0.135571 |
| gemini | editor attempt 2/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 17310 | 329 | 829 | 1024 | 1024 | 0 | no | 0.002194 |
| gemini | fact-checker attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 130070 | 1068 | 3044 | 2048 | MEDIUM | 0 | no | 0.112973 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21683 | 1119 | 3458 | 2048 | MEDIUM | 0 | no | 0.033426 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13332 | 964 | 9851 | 2048 | MEDIUM | 0 | no | 0.050555 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21334 | 1219 | 2052 | 2048 | MEDIUM | 0 | no | 0.028267 |
| gemini | editor repair attempt 2/2 | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 123548 | 1048 | 23443 | 1024 | MEDIUM | 0 | no | 0.184502 |
| gemini | editor repair attempt 2/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 17351 | 329 | 760 | 1024 | 1024 | 0 | no | 0.002171 |
| gemini | fact-checker repair attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 202410 | 1124 | 3444 | 2048 | MEDIUM | 0 | no | 0.168937 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21711 | 924 | 2760 | 2048 | MEDIUM | 0 | no | 0.030098 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 13332 | 982 | 1316 | 2048 | MEDIUM | 11519 | no | 0.010841 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 21334 | 1223 | 3315 | 2048 | MEDIUM | 19437 | no | 0.019898 |

## Warnings

- Estimated LLM cost 2.07115101 USD reached NEWSROOM_WARN_COST_USD 0.5 USD.
- Estimated LLM cost 2.07115101 USD reached NEWSROOM_MAX_COST_USD 0.7 USD. This PR is warning-only.
