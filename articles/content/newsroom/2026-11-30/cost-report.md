# LLM cost report - 2026-11-30

## Summary

- Enforcement: warning-only
- Pricing source: https://ai.google.dev/gemini-api/docs/pricing
- Warning threshold USD: 0.5
- Max threshold USD: 0.7
- Pro policy: disabled
- Request count: 41
- Prompt tokens: 2330012
- Output tokens: 124129
- Thinking tokens: 110122
- Cached tokens: 97422
- Total tokens: 2564263
- Estimated cost USD: 2.035931

## Calls

| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| gemini | reporter attempt 1/2 | reporter | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 135410 | 4664 | 513 | 512 | 512 | 0 | no | 0.053566 |
| gemini | background-context attempt 1/2 | reporter | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 74034 | 2389 | 0 | 0 | 0 | 0 | no | 0.028183 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 140041 | 12514 | 994 | 1024 | 1024 | 0 | no | 0.075782 |
| gemini | editorial-plan attempt 1/2 | editorialPlan | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 122526 | 1160 | 844 | 1024 | 1024 | 0 | no | 0.041768 |
| gemini | editor attempt 1/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 102393 | 16958 | 0 | 1024 | MEDIUM | 0 | no | 0.140387 |
| gemini | editor attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-2.5-flash | gemini-2.5-flash-lite | 1 | 21589 | 520 | 772 | 1024 | 1024 | 0 | no | 0.002676 |
| gemini | fact-checker attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 104827 | 1920 | 0 | 2048 | MEDIUM | 0 | no | 0.085820 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 9694 | 1138 | 3615 | 2048 | MEDIUM | 0 | no | 0.025094 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8241 | 1263 | 1691 | 2048 | MEDIUM | 0 | no | 0.017258 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8254 | 1369 | 3021 | 2048 | MEDIUM | 0 | no | 0.022653 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20340 | 1124 | 3722 | 2048 | MEDIUM | 0 | no | 0.033427 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15482 | 1155 | 2635 | 2048 | MEDIUM | 0 | no | 0.025824 |
| gemini | editor repair attempt 1/2 | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 102306 | 1150 | 15607 | 1024 | MEDIUM | 0 | no | 0.139568 |
| gemini | editor repair attempt 1/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-2.5-flash | gemini-2.5-flash-lite | 1 | 21699 | 520 | 781 | 1024 | 1024 | 0 | no | 0.002690 |
| gemini | fact-checker repair attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 166823 | 1793 | 4140 | 2048 | MEDIUM | 0 | no | 0.147366 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 9858 | 983 | 0 | 2048 | MEDIUM | 0 | no | 0.011080 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8241 | 1242 | 5226 | 2048 | MEDIUM | 6551 | no | 0.026014 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8254 | 1289 | 2151 | 2048 | MEDIUM | 6563 | no | 0.014660 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20340 | 1171 | 2133 | 2048 | MEDIUM | 18450 | no | 0.015191 |
| gemini | article-source-review attempt 1/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15482 | 1260 | 2627 | 2048 | MEDIUM | 13639 | no | 0.016981 |
| gemini | reporter attempt 2/2 | reporter | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 137716 | 4463 | 513 | 512 | 512 | 8131 | no | 0.051559 |
| gemini | background-context attempt 2/2 | reporter | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 73963 | 1869 | 0 | 0 | 0 | 0 | no | 0.026861 |
| gemini | editorial-plan attempt 2/2 | editorialPlan | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 139970 | 10590 | 1021 | 1024 | 1024 | 16245 | no | 0.066632 |
| gemini | editorial-plan attempt 2/2 | editorialPlan | gemini-2.5-flash | gemini-2.5-flash | code_default | gemini-2.5-flash-lite | gemini-2.5-flash | 1 | 77726 | 1052 | 902 | 1024 | 1024 | 0 | no | 0.028203 |
| gemini | editor attempt 2/2 | editor | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 113646 | 17216 | 0 | 1024 | MEDIUM | 0 | no | 0.149794 |
| gemini | editor attempt 2/2 semantic repair | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 127692 | 17680 | 4920 | 1024 | MEDIUM | 0 | no | 0.180519 |
| gemini | editor attempt 2/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-2.5-flash | gemini-2.5-flash-lite | 1 | 21935 | 525 | 767 | 1024 | 1024 | 0 | no | 0.002710 |
| gemini | fact-checker attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 104908 | 1677 | 0 | 2048 | MEDIUM | 0 | no | 0.084970 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 10012 | 937 | 873 | 2048 | MEDIUM | 0 | no | 0.014297 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8641 | 1054 | 1823 | 2048 | MEDIUM | 0 | no | 0.017270 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8664 | 1047 | 1185 | 2048 | MEDIUM | 0 | no | 0.014868 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20640 | 852 | 1051 | 2048 | MEDIUM | 0 | no | 0.022616 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15794 | 1110 | 1731 | 2048 | MEDIUM | 0 | no | 0.022499 |
| gemini | editor repair attempt 2/2 | repair | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 99563 | 1137 | 30269 | 1024 | MEDIUM | 0 | no | 0.192445 |
| gemini | editor repair attempt 2/2 public article judge | judge | gemini-2.5-flash-lite | gemini-2.5-flash-lite | code_default | gemini-2.5-flash | gemini-2.5-flash-lite | 1 | 22036 | 525 | 793 | 1024 | 1024 | 0 | no | 0.002731 |
| gemini | fact-checker repair attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 167411 | 1490 | 8067 | 2048 | MEDIUM | 0 | no | 0.161397 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 10122 | 1017 | 1116 | 2048 | MEDIUM | 0 | no | 0.015590 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8641 | 1108 | 814 | 2048 | MEDIUM | 6937 | no | 0.009006 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 8664 | 1036 | 1404 | 2048 | MEDIUM | 6959 | no | 0.010951 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 20640 | 1056 | 1306 | 2048 | MEDIUM | 0 | no | 0.024338 |
| gemini | article-source-review attempt 2/2 | factcheck | gemini-3.8-flash | gemini-3.8-flash | code_default | gemini-2.5-flash, gemini-2.5-flash-lite | gemini-3.8-flash | 1 | 15794 | 1106 | 1095 | 2048 | MEDIUM | 13947 | no | 0.010685 |

## Warnings

- Estimated LLM cost 2.03593057 USD reached NEWSROOM_WARN_COST_USD 0.5 USD.
- Estimated LLM cost 2.03593057 USD reached NEWSROOM_MAX_COST_USD 0.7 USD. This PR is warning-only.
