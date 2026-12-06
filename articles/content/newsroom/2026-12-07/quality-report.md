# 뉴스레터 품질 리포트 - 2026-12-07

## Gate Result

- Quality score: 95
- Quality threshold: 60
- Max score: 100
- Result: PASS
- Summary: Safety checks passed and the fact-checker found every article useful to a Camera HAL SW engineer. Editor review is ready.

## Publication Mode

- publication_mode: n/a
- homepage_visibility: n/a
- content_quality_score: 95
- camera_relevance_score: n/a
- publication_mode_decision: n/a
- fallback_only: false
- camera_anchor_count: n/a
- fallback_public_ready: false

## Composition

- Main article count: 5
- Briefing count: 3
- Structured camera article count: 5
- Legacy regex camera article count: 5
- Expanded-scope article count: 5
- direct_aosp_camera count: 5
- camera_driver_image_pipeline count: 0
- android count: 0
- android_multimedia_camera_output count: 0
- soc_platform_signal count: 0
- cpp_ai_tooling_fallback count: 0
- generic_tech_watchlist count: 0
- primary_camera_stack_count: 5
- supporting_main_article_count: 0
- forbidden_main_article_count: 0
- fallback_relevance_count: 0
- publishable_scope_count: 5
- composition_mode: NORMAL
- Newsletter Policy gate: main articles: 1-5; review gate primary camera stack articles: disabled; Publish-ready gate primary camera stack articles: disabled; Publish-ready gate direct AOSP Camera or driver/image pipeline articles: disabled; Publish-ready gate supporting main articles max: 1; forbidden main buckets: generic_tech_watchlist; quality threshold: 60
- Relevance bucket counts: {"direct_aosp_camera":5,"camera_driver_image_pipeline":0,"android":0,"android_supporting":0,"cpp_ai_tooling_fallback":0,"generic_tech_watchlist":0}
- Topic tier distribution (relevance_bucket): {"direct_camera":5,"supporting":0,"fallback":0,"watchlist":0}
- AI article count: 0
- Underfilled/composition failure: none

## HAL Signal Quality

- strong_signal_count: 5
- usable_signal_count: 0
- weak_signal_count: 0
- watchlist_only_count: 0
- blocked_source_gap_count: 0
- article_count_with_hal_signal_capsule: 5
- article_count_without_hal_signal_capsule: 0
- generic_signal_hard_blocker_count: 0
- hal_signal_hard_blocker_count: 0
- hard_blocker_reason_code_counts: {}
- hal_impact_axis_counts: {"stream_buffer_metadata":4,"performance_latency_frame_drop":2,"cts_vts_its_cdd":1,"camerax_app_compatibility":2}
- actionability_level_counts: {"owner_metric_log":5}
- effective_actionability_level_counts: {"owner_metric_log":5}

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | HAL Signal Capsule | hard_blocker_reason_codes |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | strong_signal | owner_metric_log | owner_metric_log | stream_buffer_metadata, performance_latency_frame_drop | complete | none |
| 2 | CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | strong_signal | owner_metric_log | owner_metric_log | cts_vts_its_cdd | complete | none |
| 3 | 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유 | strong_signal | owner_metric_log | owner_metric_log | camerax_app_compatibility, stream_buffer_metadata | complete | none |
| 4 | 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리 | strong_signal | owner_metric_log | owner_metric_log | camerax_app_compatibility, stream_buffer_metadata | complete | none |
| 5 | ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임 | strong_signal | owner_metric_log | owner_metric_log | stream_buffer_metadata, performance_latency_frame_drop | complete | none |

## Fact Check And Source Integrity

- Fact-check status: PASS
- Must-fix count: 0
- Source-gap count: 0
- Stale claim status: PASS
- Stale claim removals: 0
- Stale claim hard failures: 0
- Source integrity violation count: 0
- Blocking deduction count: 0
- Blocking deduction categories: none
- Hard fail count: 0
- Soft deduction count: 5

## Claim Binding

- Claim validation status: available
- Claim coverage: bound_claims=18; total_claims=18
- Derived evidence mapping count: 0
- Overclaim risk: low
- Uncovered fact count: 0

| Article | Claim | Type | Status | Impact | Risk | Reason codes | Evidence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-1: Google이 Android 17 QPR2(SDK 37.2)를 AOSP에 공개했다. | fact | bound | camera_framework_behavior | low | none | source-body:b4cbc99c9b914673b924 | https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-2: SDK 37.2에서 OutputConfiguration에 getPhysicalCameraId()가 추가됐다. | fact | bound | camera_framework_behavior | low | none | source-body:e98d54b6bbbd17b87862 | https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-3: 물리 카메라를 지정하지 않은 출력에서 getPhysicalCameraId()는 null을 반환한다. | fact | bound | camera_framework_behavior | low | none | source-body:df8ed41e8d57a383a0ea | https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-4: SDK 37.2에서 SurfaceView에 registerOnJankDataListener()가 추가됐다. | fact | bound | performance_latency_thermal | low | none | source-body:cfe5a9be7e31241ba2a2 | https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-5: SurfaceControl에도 registerOnJankDataListener()가 추가됐다. | fact | bound | performance_latency_thermal | low | none | source-body:3b1686b381b264bd5def | https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl |
| Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | fact-1-6: 목표 표시 시각이나 특정 VsyncId가 설정된 경우에 지연 데이터가 생성된다. | fact | bound | performance_latency_thermal | low | none | source-body:b4cbc99c9b914673b924 | https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-1: CTS 소스 태그는 android-cts-17.2_r1이다. | fact | bound | cts_vts_its_cdd | low | none | source-body:29fc6dbc8df857a8fb66 | https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1 |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-2: VTS 소스 태그는 android-vts-17.2_r1이다. | fact | bound | cts_vts_its_cdd | low | none | source-body:cc43aaa8e056b38af603 | https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1 |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-3: CTS와 CTS Verifier 17.2 R1은 ARM과 x86용으로 제공된다. | fact | bound | cts_vts_its_cdd | low | none | source-body:34c39b37c8a70be80ce4 | https://source.android.com/docs/compatibility/cts/downloads |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-4: Android 17 QPR2의 CTS Verifier 호스트 테스트에는 Python 3.12 이상이 필요하다. | fact | bound | cts_vts_its_cdd | low | none | source-body:69745fd69be20b3d9bd9 | https://source.android.com/docs/whatsnew/android-17-release |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-5: CTS 17.2 R1에 CtsCameraTestCases 모듈이 있다. | fact | bound | cts_vts_its_cdd | low | none | source-body:882ddb017d55fcffce09 | https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp |
| CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | fact-2-6: VTS 17.2 R1에 VtsAidlHalCameraProvider_TargetTest 모듈이 있다. | fact | bound | cts_vts_its_cdd | low | none | source-body:c89ba3b03b2cd8dcfec9 | https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp |
| 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유 | fact-3-1: ImageCapture에서 torch-as-flash 촬영이 일부 Samsung Exynos 850 기기에서 실패하거나 시간 초과로 끝날 수 있었다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:6d8dda91fac41edcf7c2 | https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456 |
| 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유 | fact-3-2: CapturePipelineImpl.submitRequestInternal은 촬영 준비가 끝난 뒤 sessionConfigOptions를 읽는다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:6d8dda91fac41edcf7c2 | https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456 |
| 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리 | fact-4-1: CameraX는 삼성 기기의 HDR 녹화에서 화면비가 다른 반복 스트림과 인코더 출력을 함께 쓸 때 발생하는 실패를 다룬다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리 | fact-4-2: 10비트 HDR 녹화에서 화면비가 일치하는 Preview가 없으면 Surface 처리를 강제하며 고속 세션은 제외한다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임 | fact-5-1: 반복 스트림에서 외부 보유 이미지와 FrameBuffer가 함께 ImageReader의 maxImages 한도에 도달할 수 있다. | fact | bound | stream_buffer_metadata | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |
| ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임 | fact-5-2: trimFirstFor는 해당 스트림에서 PENDING 상태이거나 앱이 이미지를 함께 보유하는 프레임을 건너뛴다. | fact | bound | stream_buffer_metadata | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |

### Uncovered Facts

- none

## Article Structure Contract

- Complete article sections: 5
- Incomplete article sections: 0

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | pass | present | stream_buffer_metadata, performance_latency_frame_drop | present | none |
| 2 | CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | pass | present | cts_vts_its_cdd | present | none |
| 3 | 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유 | pass | present | camerax_app_compatibility, stream_buffer_metadata | present | none |
| 4 | 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리 | pass | present | camerax_app_compatibility, stream_buffer_metadata | present | none |
| 5 | ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임 | pass | present | stream_buffer_metadata, performance_latency_frame_drop | present | none |

## Article Gate Results

| # | Result | Repair action | Headline | relevance_bucket | editorial_priority | primary_camera | driver | soc | publishable_scope | binding_status | binding_source | metadata_source | missing_score_fields | count_reason | exclusion_reason_if_not_counted | Hard fail reasons | Soft deductions |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS | preserve | Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법 | direct_aosp_camera | 1 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |
| 2 | PASS | preserve | CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건 | direct_aosp_camera | 1 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual.; image-fallback: Article image uses a local fallback visual. |
| 3 | PASS | preserve | 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유 | direct_aosp_camera | 1 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual.; image-fallback: Article image uses a local fallback visual. |
| 4 | PASS | preserve | 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리 | direct_aosp_camera | 1 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual.; image-fallback: Article image uses a local fallback visual. |
| 5 | PASS | preserve | ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임 | direct_aosp_camera | 1 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual.; image-fallback: Article image uses a local fallback visual. |

## Hard Fails

- none

## Soft Deductions

- 1 pt [image-fallback] Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법: Article image uses a local fallback visual.
- 1 pt [image-fallback] CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건: Article image uses a local fallback visual.
- 1 pt [image-fallback] 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유: Article image uses a local fallback visual.
- 1 pt [image-fallback] 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리: Article image uses a local fallback visual.
- 1 pt [image-fallback] ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임: Article image uses a local fallback visual.

## Unpublishable Articles

- none

## Top Deduction Categories

- image-fallback (5)

## Candidate Exclusion Summary

- none

## Prose Style (reference only)

- 평균 문장 길이: 56.7자 (문장 70개)
- 120자 초과 문장: 1개 (1.4%)
- 목적절로 시작한 lead: 0/5
- 번역투 후보: ~에 대해 0, ~를 통해 0, ~에 있어 0, ~되어진다 0, ~을 위해 0, 연결어미 뒤 쉼표 0
- 이 지표는 참고용이며 발행 판정과 점수에 영향을 주지 않습니다.

## Deductions

- 1 pt [image-fallback] Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법: Article image uses a local fallback visual.
- 1 pt [image-fallback] CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건: Article image uses a local fallback visual.
- 1 pt [image-fallback] 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유: Article image uses a local fallback visual.
- 1 pt [image-fallback] 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리: Article image uses a local fallback visual.
- 1 pt [image-fallback] ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임: Article image uses a local fallback visual.
