# 기기 우회 장부 (quirk ledger)

- 실행 날짜: 2026-12-07
- 조회 창: 2026-11-30 ~ 2026-12-06 (UTC, 제출일 기준)
- 상태: ok
- 항목 3건, 제외 3건 (쿼크 파일 변경 6건 중)
- 이 보고서는 shadow 산출물이며 공개 뉴스레터에 쓰이지 않는다. 기기 식별자는 커밋 메시지와 diff에 적힌 문자열이고, 영향 여부의 판정이 아니다.

| 제출일 | change | 제목 | 기기 식별자 | 우회 클래스 | Exynos |
| --- | --- | --- | --- | --- | --- |
| 2026-12-02 | [4451658](https://android-review.googlesource.com/c/platform/frameworks/support/+/4451658) | Workaround AAC encoder priming delay | (식별자 없음, no_device) | AudioEncoderPrimingDelayQuirk(added) | - |
| 2026-12-02 | [4478356](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356) | Apply HDR repeating request workaround to Samsung | (식별자 없음, no_device) | HdrRepeatingRequestFailureQuirk(added), HdrRepeatingRequestFailureQuirk(deleted) | - |
| 2026-12-02 | [4478358](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478358) | Match metering stream aspect ratio to HDR video | (식별자 없음, no_device) | HdrRepeatingRequestFailureQuirk(modified) | - |

## 제외된 변경

- 3631911 (outside_window): Run ktfmt on all files
- 4485477 (noise_subject): Merge empty history for sparse-16984267-L91400030242277975
- 4485117 (noise_subject): Merge empty history for sparse-16959360-L59700030241433056
