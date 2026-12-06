# 뉴스레터 품질 리포트 - 2026-12-07

## Gate Result

- Quality score: 70
- Quality threshold: 60
- Max score: 100
- Result: NEEDS_FIX
- Summary: Resolve source gaps, fact-check must-fix items, composition blockers, and any article the fact-checker marked not useful to a Camera HAL SW engineer before publishing.

## Publication Mode

- publication_mode: n/a
- homepage_visibility: n/a
- content_quality_score: 70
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
- article_count_with_hal_signal_capsule: 3
- article_count_without_hal_signal_capsule: 0
- generic_signal_hard_blocker_count: 0
- hal_signal_hard_blocker_count: 0
- hard_blocker_reason_code_counts: {}
- hal_impact_axis_counts: {"framework_hal_contract":3,"stream_buffer_metadata":3,"camerax_app_compatibility":3,"thermal_power_memory_pressure":1,"cts_vts_its_cdd":1}
- actionability_level_counts: {"owner_metric_log":2,"measurable_test":1}
- effective_actionability_level_counts: {"owner_metric_log":2,"measurable_test":1}

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | HAL Signal Capsule | hard_blocker_reason_codes |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | complete | none |
| 2 | CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, thermal_power_memory_pressure, camerax_app_compatibility | complete | none |
| 3 | 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | complete | none |

## Fact Check And Source Integrity

- Fact-check status: PASS
- Must-fix count: 0
- Source-gap count: 0
- Stale claim status: PASS
- Stale claim removals: 0
- Stale claim hard failures: 0
- Source integrity violation count: 0
- Blocking deduction count: 3
- Blocking deduction categories: linked-evidence-overclaim
- Hard fail count: 3
- Soft deduction count: 6

## Claim Binding

- Claim validation status: available
- Claim coverage: bound_claims=13; total_claims=13
- Derived evidence mapping count: 0
- Overclaim risk: low
- Uncovered fact count: 0

| Article | Claim | Type | Status | Impact | Risk | Reason codes | Evidence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | claim-samsung-hdr-1: AndroidX Gerrit change 4478356 (revision c938f9d71669299b941489aa88941b59c5d92aa6)이 androidx-main... | fact | bound | camera_framework_behavior | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | claim-samsung-hdr-2: HdrRepeatingRequestFailureQuirk.kt가 camera-video에서 camera-core로 이동하고 Build.BRAND 또는 Build.MANUFAC... | fact | bound | camera_framework_behavior | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | claim-samsung-hdr-3: HdrVideoAspectRatioWorkaround는 고속(HIGH_SPEED) 세션이 아니고 10비트 HDR 스트림이며 동일 종횡비의 Preview가 없을 때 VideoC... | fact | bound | stream_buffer_metadata | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | claim-samsung-hdr-4: 8비트 Dolby Vision 및 SDR_SMPTE_2094_50은 이번 surface processing 강제 우회 대상에서 제외되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:a64a4e2ffe46018625bf | https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356 |
| CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | claim-buffer-evict-1: AndroidX Gerrit change 4481959 (revision 10264049d13a2f6b0020ae837d9aa130aa6e7906)이 androidx-main... | fact | bound | camera_framework_behavior | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |
| CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | claim-buffer-evict-2: ImageReaderImageSource.kt에 onOverCapacity 콜백이 추가되어, 이미지 카운트가 maxImages를 초과하고 evictable 이미지가 있을 때 ... | fact | bound | stream_buffer_metadata | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |
| CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | claim-buffer-evict-3: FrameBufferImpl.kt에 trimFirstFor(streamId)가 추가되어 OutputStatus.AVAILABLE 상태이고 앱 외부 사용 참조가 없는 프레임만 ... | fact | bound | stream_buffer_metadata | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |
| CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | claim-buffer-evict-4: 진행 중인(PENDING) 프레임이나 앱이 tryAcquire 등으로 참조를 보유한 프레임은 축출 대상에서 제외됩니다. | fact | bound | stream_buffer_metadata | low | none | source-body:4562706f2e5c1b3ea29b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959 |
| 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | claim-flash-outdated-1: AndroidX Gerrit change 4456609 (revision d7092ed4c9eb6f9293588673cf6dc8f488a58cde)이 androidx-main... | fact | bound | camera_framework_behavior | low | none | source-body:93ed8072851dea74ed51 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609 |
| 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | claim-flash-outdated-2: UseCaseCameraRequestControl.kt에서 requestTemplate은 mergeTemplate()으로 즉시 평가하지만, sessionConfigOption... | fact | bound | stream_buffer_metadata | low | none | source-body:93ed8072851dea74ed51 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609 |
| 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | claim-flash-outdated-3: CapturePipeline.kt의 submitRequestInternal에서 pre-capture 작업 완료 직후 params.sessionConfigOptions()를 호... | fact | bound | stream_buffer_metadata | low | none | source-body:93ed8072851dea74ed51 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609 |
| 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | claim-flash-outdated-4: LowLightBoostControl.kt에서 불완전했던 getFlashOverrideAeMode() 수동 오버라이드 메서드가 제거되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:93ed8072851dea74ed51 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609 |
| 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | claim-flash-outdated-5: 카메라 그래프가 닫혔거나 세션 공급자가 null을 반환하면 캡처가 ERROR_CAMERA_CLOSED로 안전하게 실패 처리됩니다. | fact | bound | camera_framework_behavior | low | none | source-body:93ed8072851dea74ed51 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609 |

### Uncovered Facts

- none

## Article Structure Contract

- Complete article sections: 3
- Incomplete article sections: 0

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | public-limitation |
| 2 | CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, thermal_power_memory_pressure, camerax_app_compatibility | medium | public-limitation |
| 3 | 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | medium | public-limitation |

## Article Gate Results

| # | Result | Repair action | Headline | relevance_bucket | editorial_priority | primary_camera | driver | soc | publishable_scope | binding_status | binding_source | metadata_source | missing_score_fields | count_reason | exclusion_reason_if_not_counted | Hard fail reasons | Soft deductions |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FAIL | repair-section | 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 2 | FAIL | repair-section | CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 3 | FAIL | repair-section | 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |

## Hard Fails

- 8 pt [linked-evidence-overclaim] 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선: Article describes unresolved linked evidence as confirmed detail.

## Soft Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened, reader_perspective.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 1 pt [image-fallback] 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대: Article image uses a local fallback visual.
- 1 pt [image-fallback] CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선: Article image uses a local fallback visual.
- 1 pt [image-fallback] 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선: Article image uses a local fallback visual.

## Unpublishable Articles

- #2 [confidence: high] 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선: 토치-as-flash 및 저조도 부스트 환경에서 발생하는 정지 캡처 메타데이터 불일치 및 타임아웃 문제를 프레임워크 3A 지연 평가 관점에서 명확히 규명함. / 버그 수정의 원리와 계층 한계는 정확히 다루었으나, 공개 본문에 독자가 관찰할 수 있는 구체적인 현장 점검 조건과 관찰 대상 신호가 결여되어 있습니다. / https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609: 'Pass a lazy sessionConfigOptions: () -> Config? supplier to CapturePipeline.submitStillCaptures and evaluate it once in CapturePipelineImpl.submitRequestInternal right after pre-capture completes'와 FlashTest/LowLightBoostDeviceTest 연동 검증에서 다룬 바와 같이, 토치 플래시(FLASH_TYPE_USE_TORCH_AS_FLASH)나 저조도 부스트 활성화 상태에서 캡처 요청 시 CONTROL_AE_MODE가 CONTROL_AE_MODE_ON으로 인입되는지 콜백을 통해 확인하는 구체적인 점검 조건과 관찰 대상 신호가 공개 본문에서 누락되었습니다. / public_verification: 상위 프레임워크의 세션 옵션 생성 흐름을 점검해 볼 수 있다는 일반적인 권고만 있을 뿐, 독자가 수행할 재현 조건(예: 토치 플래시 설정 후 촬영)과 관찰할 구체적인 신호(캡처 콜백 메타데이터의 CONTROL_AE_MODE 확인 등)가 누락되었습니다. / diagnostic_attribution: 본문에서 점검을 권유하고 있으나 독자가 관찰할 조건과 신호가 분리되어 제시되지 않고 단순한 점검 권고 문장에 그쳐 검증 제안 요건을 충족하지 못합니다.

## Top Deduction Categories

- editorial-story (3)
- image-fallback (3)
- linked-evidence-overclaim (3)

## Candidate Exclusion Summary

- none

## Prose Style (reference only)

- 평균 문장 길이: 79.9자 (문장 43개)
- 120자 초과 문장: 4개 (9.3%)
- 목적절로 시작한 lead: 0/3
- 번역투 후보: ~에 대해 0, ~를 통해 1, ~에 있어 0, ~되어진다 0, ~을 위해 2, 연결어미 뒤 쉼표 6
- 이 지표는 참고용이며 발행 판정과 점수에 영향을 주지 않습니다.

## Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened, reader_perspective.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 8 pt [linked-evidence-overclaim] 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선: Article image uses a local fallback visual.
