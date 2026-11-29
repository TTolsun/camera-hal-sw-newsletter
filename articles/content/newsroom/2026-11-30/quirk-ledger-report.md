# 기기 우회 장부 (quirk ledger)

- 실행 날짜: 2026-11-30
- 조회 창: 2026-11-23 ~ 2026-11-29 (UTC, 제출일 기준)
- 상태: ok
- 항목 7건, 제외 0건 (쿼크 파일 변경 7건 중)
- 이 보고서는 shadow 산출물이며 공개 뉴스레터에 쓰이지 않는다. 기기 식별자는 커밋 메시지와 diff에 적힌 문자열이고, 영향 여부의 판정이 아니다.

| 제출일 | change | 제목 | 기기 식별자 | 우회 클래스 | Exynos |
| --- | --- | --- | --- | --- | --- |
| 2026-11-23 | [4425761](https://android-review.googlesource.com/c/platform/frameworks/support/+/4425761) | Filter unsupported camera video profile sizes | (식별자 없음, no_device) | CamcorderProfileResolutionQuirk(modified) | - |
| 2026-11-24 | [4430479](https://android-review.googlesource.com/c/platform/frameworks/support/+/4430479) | Enable audio timestamp quirk on Pixel 10 series | (식별자 없음, no_device) | AudioTimestampFramePositionIncorrectQuirk(modified) | - |
| 2026-11-25 | [4441297](https://android-review.googlesource.com/c/platform/frameworks/support/+/4441297) | Disable concurrent camera on OPPO Find N3 Flip | 코드: PHT110 / 커밋 메시지: SM-F946U1, SM-F956U1 | ConcurrentCameraUnsupportedQuirk(added) | - |
| 2026-11-25 | [4464428](https://android-review.googlesource.com/c/platform/frameworks/support/+/4464428) | Disable ZSL on Xiaomi Redmi Note 12 tapas devices | (식별자 없음, no_device) | ZslDisablerQuirk(modified) | - |
| 2026-11-26 | [4456588](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456588) | Add Extensions close-quirk probe and allowlist | 코드: a54x, b5q / 커밋 메시지: SM-A546E, SM-F731U1, SM-F966U, SM-F968U1, SM-S942U1 | CloseCameraDeviceOnCameraGraphCloseQuirk(modified) | 표시 (exynos, s5e8835) |
| 2026-11-26 | [4467545](https://android-review.googlesource.com/c/platform/frameworks/support/+/4467545) | Disable ZSL on Xiaomi Redmi Note 12 topaz devices | (식별자 없음, no_device) | ZslDisablerQuirk(modified) | - |
| 2026-11-26 | [4469443](https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443) | Disable abortCaptures on stop on Xiaomi 14T Pro | (식별자 없음, no_device) | DisableAbortCapturesOnStopQuirk(modified) | - |
