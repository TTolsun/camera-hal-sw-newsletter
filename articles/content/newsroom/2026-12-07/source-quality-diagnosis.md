# 소스 품질 진단 리포트

Date: 2026-12-07

## 요약

- 원본 후보 수: 50
- 보고된 사용 가능 후보 수: 12 (선정 단계와 출처 정책의 추가 차단은 아래에서 확인)
- Primary Camera Stack 후보 수: 11
- Android multimedia camera output 후보 수: 0
- 주요 진단: 파서 추출 실패, 소스 풀 부족 위험
- 결론: 수집·분류·탐색 단계의 점검 신호가 있습니다. 이 신호만으로 특정 주제의 실제 뉴스 부족 여부를 판단할 수 없습니다.
- 병합 레코드 / 고유 URL: 75 / 75
- 링크 파생 신규 URL / 발행 가능 후보: 25 / 0
- 결정론적 선택 / 본문 반영 / hard-blocked group / 명시적 강등: 5 / 3 / 0 / 2

## 진단 플래그

| 진단 항목 | 내부 키 | 상태 | 근거 |
| --- | --- | --- | --- |
| 실제 뉴스 부족 | `actual_news_shortage` | false | 진단 신호 없음 |
| 파서 추출 실패 | `parser_extraction_failure` | true | source-discovery feedback reports parser_gap_count=1. |
| 소스 풀 부족 위험 | `source_gap_risk` | true | android-developers-blog has source coverage risk: source_gap_count=7. |
| 분류 체계 누락 | `taxonomy_missing` | false | 진단 신호 없음 |
| Fallback 기사만 남음 | `fallback_only_composition` | false | 진단 신호 없음 |

## 소스별 진단

| 소스 | 원본 후보 | 원시 자격 후보 | 입력 단계 진단 사유 | 권장 조치 |
| --- | --- | --- | --- | --- |
| Android Developers Blog | 8 | 1 | reference_only; missing_date_evidence; Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material. | 소스 풀 보강 검토 |
| lore.kernel.org linux-media list | 8 | 5 | primary_confirmation_missing; finalSelectionEligibility=exclude; main_eligible=false | 소스 풀 보강 검토 |
| libcamera Patchwork (patch review) | 8 | 4 | primary_confirmation_missing; reference_only; main_eligible=false | 소스 풀 보강 검토 |
| Claude Code Changelog | 4 | 0 | reference_only; main_eligible=false; source_gap_risk=true | 소스 풀 보강 검토 |
| Android Developers Latest Updates | 2 | 1 | reference_only; No RSS item, no published date, no concrete release/API/behavior change detected.; briefing_only=true | 소스 풀 보강 검토 |
| OpenAI News | 2 | 0 | reference_only; main_eligible=false; source_gap_risk=true | 소스 풀 보강 검토 |
| Codex Releases | 1 | 0 | reference_only; Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material.; briefing_only=true | 소스 풀 보강 검토 |
| Raspberry Pi libcamera Releases | 1 | 0 | outside_main_window; reference_only; No RSS item, no published date, no concrete release/API/behavior change detected. | 소스 풀 보강 검토 |
| Android NDK Releases | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Anthropic News | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| AOSP Site Updates | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Claude Blog | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| ISO C++ Blog | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| libcamera Documentation | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| LLVM Project Blog | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Reddit r/Android | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Reddit r/androiddev | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Reddit r/artificial | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Reddit r/Camera | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Reddit r/cpp | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |

## 후보별 날짜·정책·추출 근거

수집·병합 입력의 기록을 분석한 표이며 최종 탈락 목록이 아닙니다. 후속 근거 검증으로 일부 입력 차단이 해소될 수 있습니다. 같은 후보에 여러 사유가 함께 적용될 수 있으며 기간 초과와 출처 정책 차단은 파서 실패를 뜻하지 않습니다.

| 소스 | 후보 | 날짜 | 선정 기간 | Gerrit 상태 | 입력 진단 사유 | 입력 출처 차단 |
| --- | --- | --- | --- | --- | --- | --- |
| lore-linux-media-list | [PATCH v6 0/3] arm64: dts: qcom: msm8953: enable CAMSS and front camera on Xiaomi Mi A1 | 2026-12-04T13:50:16Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v6 0/3] Add CAMSS support for Qualcomm Hawi and Maili | 2026-12-03T08:17:50Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v4 00/14] media: qcom: camss: Report the hardware SOF timestamp | 2026-12-03T16:53:43Z | primary |  | primary_confirmation_missing | source_gap_risk, cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v8 00/23] Add CAMSS support for SM8750 and Eliza | 2026-12-02T10:00:02Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| chromeos-gerrit-camera-changes | camera: Lazily initialize root_gpu_resources_ when opening a camera device - chromiumos/platform2 | 2026-11-04 | reference | MERGED | outside_main_window |  |
| android-developers-blog | Android 17 QPR2 is live in AOSP | 2026-12-03 | primary |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Vulkan: The Essential Standard for High-Performance Android Gaming | 2026-12-02 | primary |  | reference_only | source_gap_risk, reference_only |
| androidx-gerrit-heifwriter-changes | Add testHeicFallbackAvailable to HeifWriterTest - platform/frameworks/support | 2026-11-09 | reference | MERGED | outside_main_window |  |
| androidx-gerrit-heifwriter-changes | Add testAvifEncoderAvailable to AvifWriterTest - platform/frameworks/support | 2026-11-09 | reference | MERGED | outside_main_window |  |
| android-developers-blog | What's new in the Jetpack Compose November '26 release | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| camerax-release-notes | CameraX Release Notes - CameraX 1.7.0-rc02 | November 04, 2026 | reference |  | outside_main_window |  |
| android-developers-latest-updates | 1.4.0-alpha07 | November 18, 2026 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Elevating apps: New adaptive quality standards on Google Play | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Elevating games: New large screens and foldables quality standards on Google Play | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Ship smarter keep rules: How library providers can unblock app-level DEX code optimization | 2026-11-17 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Expanding Android developer verification in 2027 | 2026-11-19 | fallback |  | reference_only | source_gap_risk, reference_only |
| lore-linux-media-list | [PATCH v6 0/2] media: Add ISX031 sensor support | 2026-12-04T05:10:41Z | primary |  | primary_confirmation_missing | source_gap_risk, cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v3 2/2] media: i2c: add isx031 sensor driver | 2026-12-01T11:04:26Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v2 00/11] media: stm32: dcmipp: addition of ISP params & statistics | 2026-12-04T13:43:57Z | primary |  | primary_confirmation_missing | source_gap_risk, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v9,1/6] libcamera: software_isp: Add support for monochrome formats - Shader | 2026-12-06 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v4,1/2] libcamera: sensor: camera_sensor_properties: Add Samsung S5K5E8 | 2026-12-04 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v2,1/4] libcamera: v4l2_videodevice: streamOff(): Handle device disconnection | 2026-12-02 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v2 0/2] media: i2c: Add os05e10 camera sensor driver | 2026-12-04T13:28:57Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| patchwork-libcamera-patches | [v2,1/6] libcamera: egl: Add GL extension & version checks | 2026-12-04 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v4,1/4] utils: tuning: Add softisp script | 2026-12-02 | primary |  | primary_confirmation_missing, reference_only | source_gap_risk, reference_only, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v3] libcamera: pipeline: virtual: Make copy of request's buffer map | 2026-12-01 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v1,1/9] v4l2: v4l2_camera: Avoid a level of indirection | 2026-12-01 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v1,1/5] pipeline: rpi: vc4: Memory map the Unicam image buffers | 2026-12-02 | primary |  | primary_confirmation_missing, reference_only | source_gap_risk, reference_only, trend_reference_project, cross_check_required_but_missing |
| raspberrypi-libcamera-releases | Raspberry Pi libcamera Releases - v0.8.0+rpt20261104 | 2026-11-04 | reference |  | outside_main_window, reference_only | source_gap_risk, reference_only, trend_reference_project |
| claude-code-changelog | Claude Code v2.1.335 | 2026-12-03T00:17:36Z | primary |  | reference_only | source_gap_risk, reference_only |
| claude-code-changelog | Claude Code v2.1.334 | 2026-12-01T22:12:28Z | primary |  | reference_only | source_gap_risk, reference_only |
| openai-news | Momentic builds software tests that adapt as products change | Wed, 02 Dec 2026 00:00:00 GMT | primary |  | reference_only | source_gap_risk, reference_only |
| claude-code-changelog | Claude Code v2.1.337 | 2026-12-04T19:25:32Z | primary |  | reference_only | source_gap_risk, reference_only |
| codex-releases | Codex rust-v0.174.0 | 2026-12-04T02:05:06Z | primary |  | reference_only | source_gap_risk, reference_only |
| android-developer-newsletter | Camera2Interop |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | CameraXViewfinder |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | FocusState |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | Quality.QHD |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | GroupableFeatures.QHD_RECORDING |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | ConcurrentCamera.setCompositionSettings(List ) |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | CompositionSettings.Builder |  | unknown |  | missing_date_evidence |  |
| android-developer-newsletter | ImageAnalysis.OUTPUT_IMAGE_FORMAT_PRIVATE |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/all/20261201110235.3327189-1-huynhtuankiet33@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261127134507.125513-1-hikmahgumelar@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261125123146.379057-1-hikmahgumelar@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261123152722.168879-1-hikmahgumelar@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261123123546.152162-1-hikmahgumelar@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261123110805.119610-1-hikmahgumelar@gmail.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261106-hawi-maili-camss-v4-0-d528c7a797b4@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/all/20261125-hawi-maili-camss-v5-0-1483b7f68dce@oss.qualcomm.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261125-hawi-camss-v5-0-d48c4feb1c2e@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261125-camss-hw-ts-v2-0-24c955e43d75@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261123-camss-hw-ts-v1-0-7b62dda6d7a9@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261114-add-support-for-camss-on-sm8750-v7-0-8ff2a11835f6@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20260721-add-support-for-camss-on-sm8750-v6-0-a5f841061d18@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| android-developers-blog | I3235c |  | unknown |  | missing_date_evidence |  |
| android-developers-blog | b/575161911 |  | unknown |  | missing_date_evidence |  |
| android-developers-blog | b/573671138 |  | unknown |  | missing_date_evidence |  |

## 수집 요청 실패

후보가 0건이라는 사실만으로 새 소식이 없었다고 판단하지 않습니다. 아래는 수집기가 기록한 요청 실패이며, 기록이 없다고 모든 요청의 성공이 보장되는 것은 아닙니다.

| 소스 | 오류 |
| --- | --- |
| ISO C++ Blog | 403 Forbidden |
| libcamera Documentation | 404 Not Found |
| LLVM Project Blog | 404 Not Found |
| 요즘IT | 405 Not Allowed |
| Reddit r/androiddev | 404 Not Found |
| Reddit r/Android | 429 Too Many Requests |
| Reddit r/artificial | 429 Too Many Requests |
| Reddit r/cpp | 429 Too Many Requests |
| Reddit r/linux | 429 Too Many Requests |
| Reddit r/Camera | 429 Too Many Requests |

## 권장 조치

| 권장 조치 | 내부 값 | 대상 | 근거 | 심각도 |
| --- | --- | --- | --- | --- |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Android Developers Blog | Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | libcamera Patchwork (patch review) | main_eligible=false | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Claude Code Changelog | main_eligible=false | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | lore.kernel.org linux-media list | finalSelectionEligibility=exclude | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | OpenAI News | main_eligible=false | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Android Developers Latest Updates | No RSS item, no published date, no concrete release/API/behavior change detected. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Codex Releases | Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Raspberry Pi libcamera Releases | No RSS item, no published date, no concrete release/API/behavior change detected. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Android NDK Releases | REVIEW_SOURCE_OR_PARSER | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Anthropic News | REVIEW_SOURCE_OR_PARSER | medium |

## 경고

| 유형 | 메시지 | Source artifact | 심각도 |
| --- | --- | --- | --- |
| missing_optional_artifact | articles/content/newsroom/2026-12-07/evidence-pack-summary.json not found; partial diagnosis will continue. | articles/content/newsroom/2026-12-07/evidence-pack-summary.json |  |

