# LLM cost report - 2026-12-14

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.5
- Max threshold USD: 0.7
- Pro policy: disabled
- Request count: 31
- Prompt tokens: 1410438
- Output tokens: 89210
- Thinking tokens: 81803
- Cached tokens: 7871
- Total tokens: 1581451
- Estimated cost USD: 1.547571

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| gemini | reporter attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 120919 | 7809 | 0 | 512 | LOW | 0 | no | 0.119973 |
| gemini | background-context attempt 1/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15060 | 1719 | 0 | 0 | LOW | 0 | no | 0.017741 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 129062 | 3229 | 0 | 1024 | MEDIUM | 0 | no | 0.046791 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-3.5-flash-lite | gemini-3.5-flash-lite | code_default | gemini-2.5-flash-lite | gemini-3.5-flash-lite | 1 | 51348 | 267 | 1235 | 1024 | MEDIUM | 0 | no | 0.019159 |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 82102 | 19099 | 2422 | 1024 | MEDIUM | 0 | no | 0.142280 |
| gemini | editor attempt 1/2 semantic repair | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 110953 | 19096 | 27721 | 1024 | MEDIUM | 0 | no | 0.258779 |
| gemini | editor attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 19832 | 521 | 779 | 1024 | 1024 | 0 | no | 0.002503 |
| gemini | fact-checker attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 93899 | 1742 | 3703 | 2048 | MEDIUM | 0 | no | 0.090843 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8028 | 1239 | 0 | 2048 | MEDIUM | 0 | no | 0.010667 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 9945 | 1205 | 3032 | 2048 | MEDIUM | 0 | no | 0.023348 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20340 | 1204 | 1593 | 2048 | MEDIUM | 0 | no | 0.025744 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 10973 | 1083 | 3492 | 2048 | MEDIUM | 0 | no | 0.025386 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6378 | 1127 | 6165 | 2048 | MEDIUM | 0 | no | 0.032128 |
| gemini | editor repair attempt 1/2 | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 90082 | 562 | 7440 | 1024 | MEDIUM | 0 | no | 0.097569 |
| gemini | editor repair attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 19968 | 521 | 879 | 1024 | 1024 | 7871 | no | 0.001848 |
| gemini | fact-checker repair attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 158325 | 1785 | 2584 | 2048 | MEDIUM | 0 | no | 0.135128 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8266 | 1075 | 1868 | 2048 | MEDIUM | 0 | no | 0.017236 |
| gemini | reporter attempt 2/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 126433 | 2027 | 0 | 512 | LOW | 0 | no | 0.102426 |
| gemini | background-context attempt 2/2 | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 14929 | 4022 | 0 | 0 | LOW | 0 | no | 0.026279 |
| gemini | editor attempt 2/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 39571 | 4078 | 736 | 1024 | MEDIUM | 0 | no | 0.047731 |
| gemini | editor attempt 2/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 51929 | 4703 | 4136 | 1024 | MEDIUM | 0 | no | 0.072093 |
| gemini | editor attempt 2/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 40605 | 3715 | 587 | 1024 | MEDIUM | 0 | no | 0.046586 |
| gemini | editor attempt 2/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 20478 | 525 | 840 | 1024 | 1024 | 0 | no | 0.002594 |
| gemini | fact-checker attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 96807 | 2297 | 7565 | 2048 | MEDIUM | 0 | no | 0.109588 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 6378 | 1069 | 0 | 2048 | MEDIUM | 0 | no | 0.008792 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 10548 | 1112 | 864 | 2048 | MEDIUM | 0 | no | 0.015321 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20975 | 1150 | 1503 | 2048 | MEDIUM | 0 | no | 0.025680 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 11607 | 949 | 1418 | 2048 | MEDIUM | 0 | no | 0.017581 |
| gemini | intro-letter | reporter | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 1196 | 171 | 0 | 0 | LOW | 0 | no | 0.001538 |
| gemini | intro-letter-review | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-3.5-flash-lite, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 1185 | 19 | 452 | 2048 | MEDIUM | 0 | no | 0.002655 |
| gemini | post-generation public quality judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-3.5-flash-lite | gemini-2.5-flash-lite | 1 | 12317 | 90 | 789 | 1024 | 1024 | 0 | no | 0.001583 |

## Warnings

- Estimated LLM cost 1.54757146 USD reached NEWSROOM_WARN_COST_USD 0.5 USD.
- Estimated LLM cost 1.54757146 USD reached NEWSROOM_MAX_COST_USD 0.7 USD. This PR is warning-only.
