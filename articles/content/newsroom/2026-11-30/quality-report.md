# 뉴스레터 품질 리포트 - 2026-11-30

## Gate Result

- Quality score: 94
- Quality threshold: 60
- Max score: 100
- Result: PASS
- Summary: Safety checks passed and the fact-checker found every article useful to a Camera HAL SW engineer. Editor review is ready.

## Publication Mode

- publication_mode: n/a
- homepage_visibility: n/a
- content_quality_score: 94
- camera_relevance_score: n/a
- publication_mode_decision: n/a
- fallback_only: false
- camera_anchor_count: n/a
- fallback_public_ready: false

## Composition

- Main article count: 3
- Briefing count: 3
- Structured camera article count: 3
- Legacy regex camera article count: 3
- Expanded-scope article count: 3
- direct_aosp_camera count: 3
- camera_driver_image_pipeline count: 0
- android count: 0
- android_multimedia_camera_output count: 0
- soc_platform_signal count: 0
- cpp_ai_tooling_fallback count: 0
- generic_tech_watchlist count: 0
- primary_camera_stack_count: 3
- supporting_main_article_count: 0
- forbidden_main_article_count: 0
- fallback_relevance_count: 0
- publishable_scope_count: 3
- composition_mode: NORMAL
- Newsletter Policy gate: main articles: 1-5; review gate primary camera stack articles: disabled; Publish-ready gate primary camera stack articles: disabled; Publish-ready gate direct AOSP Camera or driver/image pipeline articles: disabled; Publish-ready gate supporting main articles max: 1; forbidden main buckets: generic_tech_watchlist; quality threshold: 60
- Relevance bucket counts: {"direct_aosp_camera":3,"camera_driver_image_pipeline":0,"android":0,"android_supporting":0,"cpp_ai_tooling_fallback":0,"generic_tech_watchlist":0}
- Topic tier distribution (relevance_bucket): {"direct_camera":3,"supporting":0,"fallback":0,"watchlist":0}
- AI article count: 0
- Underfilled/composition failure: none

## HAL Signal Quality

- strong_signal_count: 3
- usable_signal_count: 0
- weak_signal_count: 0
- watchlist_only_count: 0
- blocked_source_gap_count: 0
- article_count_with_hal_signal_capsule: 0
- article_count_without_hal_signal_capsule: 3
- generic_signal_hard_blocker_count: 0
- hal_signal_hard_blocker_count: 3
- hard_blocker_reason_code_counts: {"hal_signal_capsule_missing":3}
- hal_impact_axis_counts: {"camerax_app_compatibility":3,"framework_hal_contract":3,"stream_buffer_metadata":3,"cts_vts_its_cdd":2,"performance_latency_frame_drop":1,"thermal_power_memory_pressure":1}
- actionability_level_counts: {"measurable_test":2,"owner_metric_log":1}
- effective_actionability_level_counts: {"measurable_test":2,"owner_metric_log":1}

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | HAL Signal Capsule | hard_blocker_reason_codes |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다 | strong_signal | measurable_test | measurable_test | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd | missing why_now, reader_owners, check_within_2_weeks, impact_axes, do_not_overstate | hal_signal_capsule_missing |
| 2 | Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰 | strong_signal | owner_metric_log | owner_metric_log | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata, performance_latency_frame_drop | missing why_now, reader_owners, check_within_2_weeks, impact_axes, do_not_overstate | hal_signal_capsule_missing |
| 3 | CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건 | strong_signal | measurable_test | measurable_test | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, thermal_power_memory_pressure | missing why_now, reader_owners, check_within_2_weeks, impact_axes, do_not_overstate | hal_signal_capsule_missing |

## Fact Check And Source Integrity

- Fact-check status: PASS
- Must-fix count: 0
- Source-gap count: 0
- Stale claim status: UNKNOWN
- Stale claim removals: 0
- Stale claim hard failures: 0
- Source integrity violation count: 0
- Blocking deduction count: 0
- Blocking deduction categories: none
- Hard fail count: 0
- Soft deduction count: 6

## Claim Binding

- Claim validation status: available
- Claim coverage: bound_claims=6; total_claims=6
- Derived evidence mapping count: 0
- Overclaim risk: low
- Uncovered fact count: 0

| Article | Claim | Type | Status | Impact | Risk | Reason codes | Evidence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다 | fact-1-1: CameraControls3A.update3A에 frameLimit와 timeLimitNs가 추가됐다. | fact | bound | camera_framework_behavior | low | none | source-body:62fb691fedba2ba36553 | https://github.com/androidx/androidx/commit/c17191741ee62079d3eefa513b03bd49121fb71d |
| 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다 | fact-1-2: setTorchOnAsync, setTorchOffAsync, update3aRegions에 경과 시간 제한을 적용한다. | fact | bound | camera_framework_behavior | low | none | source-body:24faeb8e03fb96720d81 | https://github.com/androidx/androidx/commit/75d4f1d3b49c5690d78b9cb202026420128fe98e |
| Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰 | fact-2-1: Xiaomi 14T Pro와 Redmi K70 Ultra에서 DisableAbortCapturesOnStopQuirk를 적용해 세션 중지 중 stopRepeating()과 a... | fact | bound | camera_framework_behavior | low | none | source-body:9f383140f6895fa7bae7 | https://github.com/androidx/androidx/commit/99d24a0ce3ef87d71a96338559b9c190f3d4285d |
| Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰 | fact-2-2: UseCaseCombinationTest는 잔여 프레임에 5초, 유휴 확인에 2초, 재개 프레임에 최대 15초를 허용한다. | fact | bound | camera_framework_behavior | low | none | source-body:278c3acce33681da8ace | https://github.com/androidx/androidx/commit/9f78b3400f8fd9e89e92061ca06c588ba5e6c89e |
| CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건 | fact-3-1: ImageSourceConfig.enablePipelineMemoryReservation의 기본값은 true다. | fact | bound | camera_framework_behavior | low | none | source-body:15f27aa125ab9fa1145f | https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096 |
| CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건 | fact-3-2: FrameGraphResourceTrimmerImpl은 관리되는 ImageSource가 없는 스트림을 계산에서 제외한다. | fact | bound | camera_framework_behavior | low | none | source-body:15f27aa125ab9fa1145f | https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096 |

### Uncovered Facts

- none

## Article Structure Contract

- Complete article sections: 3
- Incomplete article sections: 0

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다 | pass | present | present | present | none |
| 2 | Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰 | pass | present | present | present | none |
| 3 | CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건 | pass | present | present | present | none |

## Article Gate Results

| # | Result | Repair action | Headline | relevance_bucket | editorial_priority | primary_camera | driver | soc | publishable_scope | binding_status | binding_source | metadata_source | missing_score_fields | count_reason | exclusion_reason_if_not_counted | Hard fail reasons | Soft deductions |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS | preserve | 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다 | direct_aosp_camera | 3 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |
| 2 | PASS | preserve | Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰 | direct_aosp_camera | 3 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |
| 3 | PASS | preserve | CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건 | direct_aosp_camera | 3 | true | false | false | true | bound | reporter_candidate | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |

## Hard Fails

- none

## Soft Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, reader_perspective.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, action_hint.
- 1 pt [image-fallback] 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다: Article image uses a local fallback visual.
- 1 pt [image-fallback] Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰: Article image uses a local fallback visual.
- 1 pt [image-fallback] CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건: Article image uses a local fallback visual.

## Unpublishable Articles

- none

## Top Deduction Categories

- editorial-story (3)
- image-fallback (3)

## Candidate Exclusion Summary

- none

## Prose Style (reference only)

- 평균 문장 길이: 57.5자 (문장 31개)
- 120자 초과 문장: 1개 (3.2%)
- 목적절로 시작한 lead: 0/3
- 번역투 후보: ~에 대해 0, ~를 통해 0, ~에 있어 0, ~되어진다 0, ~을 위해 0, 연결어미 뒤 쉼표 1
- 이 지표는 참고용이며 발행 판정과 점수에 영향을 주지 않습니다.

## Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, reader_perspective.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, action_hint.
- 1 pt [image-fallback] 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다: Article image uses a local fallback visual.
- 1 pt [image-fallback] Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰: Article image uses a local fallback visual.
- 1 pt [image-fallback] CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건: Article image uses a local fallback visual.
