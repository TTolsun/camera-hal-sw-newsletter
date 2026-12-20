# 뉴스레터 품질 리포트 - 2026-12-21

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

## 기사별 판단 근거와 출처별 수집 결과

참고용입니다. 재확인 표시는 원문 대조가 필요한 표현이며 오류 판정이나 발행 점수가 아닙니다.
수집 0건만으로 관련 변경이 없었다고 판단할 수 없습니다. 전체 출처별 결과는 JSON의 editorial_evidence에 있습니다.

- 1. https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01 · 공개 점검 근거 cited · 재확인 표시 없음
- 2. https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836 · 공개 점검 근거 cited · 재확인 표시 없음
- 3. https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417 · 공개 점검 근거 cited · 재확인 표시 없음
- 4. https://perfetto.dev/blog/perfetto-v60 · 공개 점검 근거 cited · 재확인 표시 없음
- 5. https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655 · 공개 점검 근거 cited · 재확인 표시 없음

| 출처 | 수집 | 선별 후 | 확인할 단계 |
| --- | ---: | ---: | --- |

## Composition

- Main article count: 5
- Briefing count: 3
- Structured camera article count: 3
- Legacy regex camera article count: 5
- Expanded-scope article count: 5
- direct_aosp_camera count: 3
- camera_driver_image_pipeline count: 0
- android count: 0
- android_multimedia_camera_output count: 1
- soc_platform_signal count: 0
- cpp_ai_tooling_fallback count: 1
- generic_tech_watchlist count: 0
- primary_camera_stack_count: 3
- supporting_main_article_count: 1
- forbidden_main_article_count: 0
- fallback_relevance_count: 1
- publishable_scope_count: 5
- composition_mode: FALLBACK_COMPOSITION
- Newsletter Policy gate: main articles: 1-5; review gate primary camera stack articles: disabled; Publish-ready gate primary camera stack articles: disabled; Publish-ready gate direct AOSP Camera or driver/image pipeline articles: disabled; Publish-ready gate supporting main articles max: 1; forbidden main buckets: generic_tech_watchlist; quality threshold: 60
- Relevance bucket counts: {"direct_aosp_camera":3,"camera_driver_image_pipeline":0,"android":0,"android_supporting":1,"cpp_ai_tooling_fallback":1,"generic_tech_watchlist":0}
- Topic tier distribution (relevance_bucket): {"direct_camera":3,"supporting":1,"fallback":1,"watchlist":0}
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
- hal_impact_axis_counts: {"framework_hal_contract":4,"stream_buffer_metadata":4,"camerax_app_compatibility":4,"cts_vts_its_cdd":1,"native_tooling_workflow":1,"performance_latency_frame_drop":1,"thermal_power_memory_pressure":1}
- actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}
- effective_actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | HAL Signal Capsule | hard_blocker_reason_codes |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | complete | none |
| 2 | 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | complete | none |
| 3 | 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | complete | none |
| 4 | Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | strong_signal | owner_metric_log | owner_metric_log | native_tooling_workflow, performance_latency_frame_drop, thermal_power_memory_pressure | complete | none |
| 5 | UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | strong_signal | measurable_test | measurable_test | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata | complete | none |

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
- Soft deduction count: 6

## Claim Binding

- Claim validation status: available
- Claim coverage: bound_claims=9; total_claims=9
- Derived evidence mapping count: 0
- Overclaim risk: low
- Uncovered fact count: 0

| Article | Claim | Type | Status | Impact | Risk | Reason codes | Evidence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | claim-camerax-dng-1: CameraX 1.8.0-alpha01 릴리스에서 동일한 ImageCapture 인스턴스에 바인딩된 상태로 연속 RAW 캡처를 수행할 때 후속 DNG 파일에 첫 번째 캡처의 ... | fact | bound | app_api_or_framework_adjacent | low | none | sx:dbee208b8c74c218:49a4a766b5cc:2468128821a0bec3 | https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01 |
| 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | claim-camera2pipe-physical-1: Gerrit 체인지 4520836을 통해 Camera2Pipe 요청 생성 시 API 28+ 환경에서 개별 물리 카메라 파라미터를 전달하도록 Api28Compat 연동 및 4계... | fact | bound | camera_framework_behavior | low | none | source-body:a74223cd3189ff8a2687, source-body:7444bb6b97aa88fce391 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836 |
| 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | claim-camera2pipe-physical-2: 물리 파라미터가 없는 요청은 단일 인자 경로를 유지하며, 리프로세싱 요청 및 API 28 미만에서는 물리 파라미터가 무시되고 경고 로그가 남습니다. | fact | bound | camera_framework_behavior | low | none | source-body:a74223cd3189ff8a2687 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836 |
| 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | claim-handler-executor-1: Gerrit 체인지 4407417을 통해 CameraPipe 셧다운 시점에 Handler.post()가 false를 반환할 때 RejectedExecutionException... | fact | bound | camera_framework_behavior | low | none | source-body:a6b1caeaf794405a0cb0 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417 |
| 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | claim-handler-executor-2: 단위 테스트 HandlerExecutorTest.kt에서 looper.quit() 이후 execute 호출 시 예외 없이 작업이 실행되지 않음(executed == false... | fact | bound | no_hal_runtime_impact | low | none | source-body:a6b1caeaf794405a0cb0 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417 |
| Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | claim-perfetto-v60-1: Perfetto v60.0에서 TraceBufferV2가 기본 버퍼로 설정되어 장시간 트레이스 시 유휴 데이터 소스 유실 및 링 버퍼 중복 이벤트를 방지하도록 재작성되었습니다. | fact | bound | native_tooling_workflow | low | none | source-body:b84c0421ba4ce2397563 | https://perfetto.dev/blog/perfetto-v60 |
| Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | claim-perfetto-v60-2: Perfetto 팀은 안드로이드 24시간 트레이스 측정에서 10 MiB 설정 버퍼가 약 2 MiB 수준의 메모리를 점유했다고 밝혔으며, TraceBufferV1은 27Q2에 ... | fact | bound | performance_latency_thermal | low | none | source-body:b84c0421ba4ce2397563 | https://perfetto.dev/blog/perfetto-v60 |
| UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | claim-video-dataspace-1: Gerrit 체인지 4517655를 통해 Motorola Edge 30 및 Xiaomi Redmi Note 8에서 OpenGL을 거치지 않는 UHD SDR 직결 녹화 시 인코... | fact | bound | app_api_or_framework_adjacent | low | none | source-body:7371dd040247b630f20a, source-body:5398d0a74df647bbc8ca | https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655 |
| UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | claim-video-dataspace-2: UHD 판정 조건은 너비 >= 3840, 높이 >= 3840, 또는 너비*높이 >= 3840*1634이며, 비-UHD 해상도나 HDR 녹화 및 GL 처리 경로에서는 동작을 변... | fact | bound | app_api_or_framework_adjacent | low | none | source-body:7371dd040247b630f20a, source-body:5398d0a74df647bbc8ca | https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655 |

### Uncovered Facts

- none

## Article Structure Contract

- Complete article sections: 5
- Incomplete article sections: 0

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | guardrail-only |
| 2 | 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | guardrail-only |
| 3 | 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | medium | guardrail-only |
| 4 | Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | pass | present+guarded | native_tooling_workflow, performance_latency_frame_drop, thermal_power_memory_pressure | low | guardrail-only |
| 5 | UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | pass | present+guarded | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata | medium | guardrail-only |

## Article Gate Results

| # | Result | Repair action | Headline | relevance_bucket | editorial_priority | primary_camera | driver | soc | publishable_scope | binding_status | binding_source | metadata_source | missing_score_fields | count_reason | exclusion_reason_if_not_counted | Hard fail reasons | Soft deductions |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS | preserve | 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | none |
| 2 | PASS | preserve | 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |
| 3 | PASS | preserve | 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | none | image-fallback: Article image uses a local fallback visual. |
| 4 | PASS | preserve | Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | cpp_ai_tooling_fallback | 2 | false | false | false | true | bound | shortlist_selected | merged | none | cpp_ai_tooling_fallback is an independent main article, not a camera or supporting topic. | none | none | none |
| 5 | PASS | preserve | UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | android | 3 | false | false | false | true | bound | shortlist_selected | merged | none | android counts toward supporting_main_article_count, not primary_camera_stack_count. | Supporting bucket is allowed by Newsletter Policy but is not a Primary Camera Stack topic. | none | image-fallback: Article image uses a local fallback visual. |

## Hard Fails

- none

## Soft Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: action_hint.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 1 pt [image-fallback] 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결: Article image uses a local fallback visual.
- 1 pt [image-fallback] 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어: Article image uses a local fallback visual.
- 1 pt [image-fallback] UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가: Article image uses a local fallback visual.

## Unpublishable Articles

- none

## Top Deduction Categories

- editorial-story (3)
- image-fallback (3)

## Candidate Exclusion Summary

- none

## Prose Style (reference only)

- 평균 문장 길이: 78.4자 (문장 71개)
- 인라인 코드를 포함한 평균 문장 길이: 78.4자
- 120자 초과 문장: 6개 (8.5%)
- 목적절로 시작한 lead: 0/5
- 번역투 후보: ~에 대해 0, ~를 통해 1, ~에 있어 0, ~되어진다 0, ~을 위해 1, 연결어미 뒤 쉼표 8
- 이 지표는 참고용이며 발행 판정과 점수에 영향을 주지 않습니다.

### 편집 단계별 문체 변화

같은 기사 번호는 이번 실행에서 주 출처가 같습니다. 출처가 없거나 중복된 기사와 빈 초안은 제외합니다.

| 시도 | 단계 | 기사 | 섹션 인덱스 | 도입부 문장 수 | 평균(자) | 인라인 코드 포함 평균(자) | 120자 초과 / 전체 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | draft | 1 | 0 | 2 | 74.6 | 74.6 | 1 / 12 |
| 1 | draft | 2 | 1 | 2 | 79.7 | 79.7 | 2 / 16 |
| 1 | draft | 3 | 2 | 2 | 72.8 | 72.8 | 2 / 18 |
| 1 | draft | 4 | 3 | 2 | 67 | 67 | 0 / 17 |
| 1 | draft | 5 | 4 | 2 | 93.8 | 93.8 | 3 / 16 |
| 1 | reader_review | 1 | 0 | 2 | 80 | 80 | 0 / 11 |
| 1 | reader_review | 2 | 1 | 2 | 79.7 | 79.7 | 2 / 16 |
| 1 | reader_review | 3 | 2 | 2 | 69.6 | 69.6 | 0 / 16 |
| 1 | reader_review | 4 | 3 | 2 | 75.2 | 75.2 | 2 / 15 |
| 1 | reader_review | 5 | 4 | 2 | 89.9 | 89.9 | 2 / 13 |
| 1 | editor | 1 | 0 | 2 | 80 | 80 | 0 / 11 |
| 1 | editor | 2 | 1 | 2 | 79.7 | 79.7 | 2 / 16 |
| 1 | editor | 3 | 2 | 2 | 69.6 | 69.6 | 0 / 16 |
| 1 | editor | 4 | 3 | 2 | 75.2 | 75.2 | 2 / 15 |
| 1 | editor | 5 | 4 | 2 | 89.9 | 89.9 | 2 / 13 |
| 1 | final | 1 | 0 | 2 | 80 | 80 | 0 / 11 |
| 1 | final | 2 | 1 | 2 | 79.7 | 79.7 | 2 / 16 |
| 1 | final | 3 | 2 | 2 | 69.6 | 69.6 | 0 / 16 |
| 1 | final | 4 | 3 | 2 | 75.2 | 75.2 | 2 / 15 |
| 1 | final | 5 | 4 | 2 | 89.9 | 89.9 | 2 / 13 |

## Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: action_hint.
- 1 pt [editorial-story] briefing 3: Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.
- 1 pt [image-fallback] 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결: Article image uses a local fallback visual.
- 1 pt [image-fallback] 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어: Article image uses a local fallback visual.
- 1 pt [image-fallback] UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가: Article image uses a local fallback visual.
