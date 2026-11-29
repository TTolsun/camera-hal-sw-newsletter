# 소스 품질 진단 리포트

Date: 2026-11-30

## 요약

- 원본 후보 수: 50
- 보고된 사용 가능 후보 수: 12 (선정 단계와 출처 정책의 추가 차단은 아래에서 확인)
- Primary Camera Stack 후보 수: 12
- Android multimedia camera output 후보 수: 0
- 주요 진단: 소스 풀 부족 위험
- 결론: 수집·분류·탐색 단계의 점검 신호가 있습니다. 이 신호만으로 특정 주제의 실제 뉴스 부족 여부를 판단할 수 없습니다.
- 병합 레코드 / 고유 URL: 54 / 54
- 링크 파생 신규 URL / 발행 가능 후보: 4 / 0
- 결정론적 선택 / 본문 반영 / hard-blocked group / 명시적 강등: 5 / 5 / 0 / 0

## 진단 플래그

| 진단 항목 | 내부 키 | 상태 | 근거 |
| --- | --- | --- | --- |
| 실제 뉴스 부족 | `actual_news_shortage` | false | 진단 신호 없음 |
| 파서 추출 실패 | `parser_extraction_failure` | false | 진단 신호 없음 |
| 소스 풀 부족 위험 | `source_gap_risk` | true | android-developers-blog has source coverage risk: source_gap_count=7. |
| 분류 체계 누락 | `taxonomy_missing` | false | 진단 신호 없음 |
| Fallback 기사만 남음 | `fallback_only_composition` | false | 진단 신호 없음 |

## 소스별 진단

| 소스 | 원본 후보 | 원시 자격 후보 | 입력 단계 진단 사유 | 권장 조치 |
| --- | --- | --- | --- | --- |
| Android Developers Blog | 8 | 1 | reference_only; Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material.; briefing_only=true | 소스 풀 보강 검토 |
| lore.kernel.org linux-media list | 8 | 5 | primary_confirmation_missing; reference_only; main_eligible=false | 소스 풀 보강 검토 |
| libcamera Patchwork (patch review) | 8 | 2 | primary_confirmation_missing; reference_only; main_eligible=false | 소스 풀 보강 검토 |
| Android Developers Latest Updates | 3 | 0 | reference_only; No RSS item, no published date, no concrete release/API/behavior change detected.; briefing_only=true | 소스 풀 보강 검토 |
| Claude Code Changelog | 3 | 1 | reference_only; Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material.; briefing_only=true | 소스 풀 보강 검토 |
| Raspberry Pi libcamera Releases | 2 | 1 | outside_main_window; reference_only; No RSS item, no published date, no concrete release/API/behavior change detected. | 소스 풀 보강 검토 |
| Media3 Release Notes | 1 | 0 | reference_only; Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material.; briefing_only=true | 소스 풀 보강 검토 |
| Android NDK Releases | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Anthropic News | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| AOSP Site Updates | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Claude Blog | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
| Codex Releases | 0 | 0 | 입력 후보 없음; 실제 뉴스 유무 미확인 | 소스 풀 보강 검토 |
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
| camerax-release-notes | CameraX Release Notes - CameraX 1.7.0-rc02 | November 04, 2026 | reference |  | outside_main_window |  |
| android-developers-latest-updates | 1.7.0 | November 18, 2026 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-latest-updates | 1.3.0-beta02 | November 18, 2026 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-latest-updates | 1.4.0-alpha07 | November 18, 2026 | fallback |  | reference_only | source_gap_risk, reference_only |
| lore-linux-media-list | [PATCH v5 0/7] Enable front and rear cameras on Xiaomi Mi A1 (tissot) | 2026-11-27T13:45:24Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v4 0/7] arm64: dts: qcom: msm8953-xiaomi-tissot: enable front and rear cameras | 2026-11-25T12:32:32Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH 03/24] media: uapi: Add a control ID base for Mali-C720 ISP | 2026-11-24T17:08:12Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH 0/5] media: qcom: camss: fix Titan 17x VFE-Lite, buffer flushing, and CSID RAW10 | 2026-11-27T20:26:30Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v5 0/3] Add CAMSS support for Qualcomm Hawi and Maili | 2026-11-25T08:43:13Z | primary |  | primary_confirmation_missing | cross_check_required_but_missing |
| lore-linux-media-list | [BUG] int3472-tps68470: no board-data for MSI Prestige 13 AI+ Evo A2VMG (MS-13Q3), OV5675 camera never powered | 2026-11-29T04:49:11Z | primary |  | primary_confirmation_missing | source_gap_risk, cross_check_required_but_missing |
| lore-linux-media-list | [PATCH v3 0/8] media: qcom: camss: Report the hardware SOF timestamp | 2026-11-27T16:11:56Z | primary |  | primary_confirmation_missing | source_gap_risk, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v2,1/2] libcamera: sensor: camera_sensor_properties: Add Samsung S5K5E8 | 2026-11-29 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [RFC,v1] libcamera: pipeline: simple: Handle failed capture better | 2026-11-26 | primary |  | primary_confirmation_missing | trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [1/6] libcamera: egl: Add GL extension & version checks | 2026-11-26 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v1] libcamera: geometry: Mark `SizeRange` constructors constexpr | 2026-11-24 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [RFC,v1] libcamera: base: signal: Fix invalid casts | 2026-11-24 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [1/3] libcamera: camera: Make `disconnected_` atomic | 2026-11-23 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v1] ipa: rkisp1: Handle missing histogram | 2026-11-24 | primary |  | primary_confirmation_missing | source_gap_risk, trend_reference_project, cross_check_required_but_missing |
| raspberrypi-libcamera-releases | Raspberry Pi libcamera Releases - libcamera v0.8.0 | 2026-11-01 | reference |  | outside_main_window | trend_reference_project |
| libcamera-upstream-releases | v0.8.0 | 2026-11-01T07:25:30+00:00 | reference |  | outside_main_window | trend_reference_project |
| raspberrypi-libcamera-releases | Raspberry Pi libcamera Releases - v0.8.0+rpt20261104 | 2026-11-04 | reference |  | outside_main_window, reference_only | source_gap_risk, reference_only, trend_reference_project |
| chromeos-gerrit-camera-changes | camera: usb: Release V4L2 buffers on StreamOn() failure - chromiumos/platform2 | 2026-11-04 | reference | MERGED | outside_main_window |  |
| chromeos-gerrit-camera-changes | camera: Lazily initialize root_gpu_resources_ when opening a camera device - chromiumos/platform2 | 2026-11-04 | reference | MERGED | outside_main_window |  |
| chromeos-gerrit-camera-changes | camera: diagnostics: Fix integer overflow and session poisoning - chromiumos/platform2 | 2026-11-03 | reference | MERGED | outside_main_window |  |
| android-developers-blog | What's new in the Jetpack Compose November '26 release | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Elevating apps: New adaptive quality standards on Google Play | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Elevating games: New large screens and foldables quality standards on Google Play | 2026-11-18 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Ship smarter keep rules: How library providers can unblock app-level DEX code optimization | 2026-11-17 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Powering Seamless Player Sign-In: Introducing the Open-Source Sign in with Google Plugin for Unity | 2026-11-10 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Expanding Android developer verification in 2027 | 2026-11-19 | fallback |  | reference_only | source_gap_risk, reference_only |
| android-developers-blog | Beyond the app: Expanding buyer reach across new surfaces with Google Play | 2026-11-16 | fallback |  | reference_only | source_gap_risk, reference_only |
| lore-linux-media-list | [PATCH v6 2/3] dt-bindings: phy: qcom,x1e80100-csi2-phy: Add Hawi and Maili compatibles | 2026-11-27T11:44:24Z | primary |  | primary_confirmation_missing, reference_only | source_gap_risk, reference_only, cross_check_required_but_missing |
| patchwork-libcamera-patches | [v3,1/5] ipa: rpi: cam_helper: Add Mira016 cam helper | 2026-11-24 | primary |  | primary_confirmation_missing, reference_only | source_gap_risk, reference_only, trend_reference_project, cross_check_required_but_missing |
| androidx-media3-release-notes | Media3 Release Notes - Media3 1.12.0-rc01 | November 25, 2026 | primary |  | reference_only | source_gap_risk, reference_only |
| claude-code-changelog | Claude Code v2.1.331 | 2026-11-23T21:34:41Z | primary |  | reference_only | source_gap_risk, reference_only |
| claude-code-changelog | Claude Code v2.1.332 | 2026-11-25T01:32:14Z | primary |  | reference_only | source_gap_risk, reference_only |
| kernel-org-releases | https://lore.kernel.org/r/20261106-hawi-maili-camss-v4-0-d528c7a797b4@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/all/20261125-hawi-maili-camss-v5-0-1483b7f68dce@oss.qualcomm.com/ |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261125-camss-hw-ts-v2-0-24c955e43d75@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |
| kernel-org-releases | https://lore.kernel.org/r/20261123-camss-hw-ts-v1-0-7b62dda6d7a9@oss.qualcomm.com |  | unknown |  | missing_date_evidence |  |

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
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | lore.kernel.org linux-media list | main_eligible=false | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Android Developers Latest Updates | No RSS item, no published date, no concrete release/API/behavior change detected. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Claude Code Changelog | Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Raspberry Pi libcamera Releases | No RSS item, no published date, no concrete release/API/behavior change detected. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Media3 Release Notes | Generic technology item without article-level camera, driver, SoC, or native tooling evidence; keep as watchlist/briefing material. | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Android NDK Releases | REVIEW_SOURCE_OR_PARSER | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | Anthropic News | REVIEW_SOURCE_OR_PARSER | medium |
| 소스 풀 보강 검토 | `REVIEW_SOURCE_GAP` | AOSP Site Updates | REVIEW_SOURCE_OR_PARSER | medium |

## 경고

| 유형 | 메시지 | Source artifact | 심각도 |
| --- | --- | --- | --- |
| missing_optional_artifact | articles/content/newsroom/2026-11-30/evidence-pack-summary.json not found; partial diagnosis will continue. | articles/content/newsroom/2026-11-30/evidence-pack-summary.json |  |

