# 기기 우회 장부 (quirk ledger)

- 실행 날짜: 2026-12-14
- 조회 창: 2026-12-07 ~ 2026-12-13 (UTC, 제출일 기준)
- 상태: ok
- 항목 4건, 제외 2건 (쿼크 파일 변경 6건 중)
- 이 보고서는 shadow 산출물이며 공개 뉴스레터에 쓰이지 않는다. 기기 식별자는 커밋 메시지와 diff에 적힌 문자열이고, 영향 여부의 판정이 아니다.

| 제출일 | change | 제목 | 기기 식별자 | 우회 클래스 | Exynos |
| --- | --- | --- | --- | --- | --- |
| 2026-12-09 | [4497636](https://android-review.googlesource.com/c/platform/frameworks/support/+/4497636) | Use limited range for SDR OpenGL video recording | (식별자 없음, no_device) | MediaCodecDefaultDataSpaceQuirk(modified) | - |
| 2026-12-11 | [4492057](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492057) | [Cleanup] Wire extensionMode across CameraX | (식별자 없음, no_device) | SurfaceViewNotSupportedInExtensionSessionQuirk(modified), SurfaceViewNotSupportedInExtensionSessionQuirk(modified) | - |
| 2026-12-11 | [4492059](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492059) | [Cleanup] Remove SessionProcessor & config store | (식별자 없음, no_device) | DisableAbortCapturesOnStopWithSessionProcessorQuirk(modified), SurfaceViewNotSupportedInExtensionSessionQuirk(modified), SurfaceViewNotSupportedInExtensionSessionQuirk(modified) | - |
| 2026-12-11 | [4504813](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813) | Disable abortCaptures on stop for Realme C53 | 코드: RMX3762 | DisableAbortCapturesOnStopQuirk(modified) | - |

## 제외된 변경

- 4495021 (noise_subject): Merge empty history for sparse-17028640-L88200030245663477
- 3631911 (outside_window): Run ktfmt on all files
