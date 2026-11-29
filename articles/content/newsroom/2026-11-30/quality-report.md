# 뉴스레터 품질 리포트 - 2026-11-30

## Gate Result

- Quality score: 53
- Quality threshold: 60
- Max score: 100
- Result: NEEDS_FIX
- Summary: Resolve source gaps, fact-check must-fix items, composition blockers, and any article the fact-checker marked not useful to a Camera HAL SW engineer before publishing.

## Publication Mode

- publication_mode: n/a
- homepage_visibility: n/a
- content_quality_score: 53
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
- hal_impact_axis_counts: {"framework_hal_contract":5,"thermal_power_memory_pressure":2,"camerax_app_compatibility":5,"stream_buffer_metadata":3,"driver_image_pipeline":1,"cts_vts_its_cdd":1}
- actionability_level_counts: {"measurable_test":4,"owner_metric_log":1}
- effective_actionability_level_counts: {"measurable_test":4,"owner_metric_log":1}

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | HAL Signal Capsule | hard_blocker_reason_codes |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | strong_signal | measurable_test | measurable_test | framework_hal_contract, thermal_power_memory_pressure, camerax_app_compatibility | complete | none |
| 2 | Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | complete | none |
| 3 | Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | strong_signal | measurable_test | measurable_test | framework_hal_contract, driver_image_pipeline, stream_buffer_metadata, camerax_app_compatibility | complete | none |
| 4 | CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | complete | none |
| 5 | Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | strong_signal | measurable_test | measurable_test | framework_hal_contract, camerax_app_compatibility, thermal_power_memory_pressure | complete | none |

## Fact Check And Source Integrity

- Fact-check status: PASS
- Must-fix count: 0
- Source-gap count: 0
- Stale claim status: PASS
- Stale claim removals: 0
- Stale claim hard failures: 0
- Source integrity violation count: 0
- Blocking deduction count: 5
- Blocking deduction categories: linked-evidence-overclaim
- Hard fail count: 5
- Soft deduction count: 7

## Claim Binding

- Claim validation status: available
- Claim coverage: bound_claims=20; total_claims=20
- Derived evidence mapping count: 0
- Overclaim risk: low
- Uncovered fact count: 0

| Article | Claim | Type | Status | Impact | Risk | Reason codes | Evidence | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | claim-4464068-1: AOSP Gerrit 변경 4464068이 2026-11-24에 androidx-main 브랜치에 병합되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:d93827b5888cdeff2c45 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464068 |
| CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | claim-4464068-2: ImageSourceConfig.enablePipelineMemoryReservation 필드가 기본값 true로 추가되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:d93827b5888cdeff2c45 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464068 |
| CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | claim-4464068-3: FrameGraphResourceTrimmerImpl은 enablePipelineMemoryReservation이 켜진 스트림에 대해서만 파이프라인 마진을 계산합니다. | fact | bound | camera_framework_behavior | low | none | source-body:d93827b5888cdeff2c45 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464068 |
| CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | claim-4464068-4: 관리되는 ImageSource가 없는 스트림은 calculateStreamByteSize에서 0L을 반환하도록 수정되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:d93827b5888cdeff2c45 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464068 |
| Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | claim-4469443-1: AOSP Gerrit 변경 4469443이 2026-11-26에 병합되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:cc0273f5fb8de83b8c4b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443 |
| Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | claim-4469443-2: Build.DEVICE rothko 기기가 DisableAbortCapturesOnStopQuirk에 등록되었습니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:cc0273f5fb8de83b8c4b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443 |
| Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | claim-4469443-3: 손떨림 방지 미리보기 Surface를 ON_STOP에서 ON_RESUME으로 재사용할 때 stopRepeating/abortCaptures 호출을 생략합니다. | fact | bound | camera_framework_behavior | low | none | source-body:cc0273f5fb8de83b8c4b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443 |
| Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | claim-4469443-4: 근본적인 UseCaseCamera 및 CameraGraph 정리 직렬화 과제(b/590283340)는 미해결 상태로 남아 있습니다. | fact | bound | camera_framework_behavior | low | none | source-body:cc0273f5fb8de83b8c4b | https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443 |
| Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | claim-4464428-1: AOSP Gerrit 변경 4464428이 2026-11-25에 병합되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:9ff976d6663e73ab5e91 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464428 |
| Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | claim-4464428-2: ZslDisablerQuirk의 매칭 조건에 Build.DEVICE tapas 판별이 추가되었습니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:9ff976d6663e73ab5e91 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464428 |
| Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | claim-4464428-3: 해당 기기에서 ZSL을 비활성화하여 CameraInfo.isZslSupported가 false를 반환합니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:9ff976d6663e73ab5e91 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464428 |
| Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | claim-4464428-4: topaz 등 non-tapas 변종 모델은 영향을 받지 않고 기존 동작을 유지합니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:9ff976d6663e73ab5e91 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4464428 |
| CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | claim-4425761-1: AOSP Gerrit 변경 4425761이 2026-11-23에 병합되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:62b989ee2c02026726f8 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4425761 |
| CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | claim-4425761-2: CamcorderProfileResolutionQuirk가 API 29 이상 비-LEGACY 기기로 확대 적용되었습니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:62b989ee2c02026726f8, source-body:f21b442a9e263488410e | https://android-review.googlesource.com/c/platform/frameworks/support/+/4425761 |
| CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | claim-4425761-3: CTS 미검증 5개 품질(VGA, 4KDCI, QHD, 2K, 8KUHD)만 PRIVATE 출력 크기와 대조합니다. | fact | bound | camera_framework_behavior | low | none | source-body:f21b442a9e263488410e, source-body:f8c539c81fcb09fe9b75 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4425761 |
| CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | claim-4425761-4: 비-LEGACY 카메라에서 PRIVATE 크기 목록이 비어 있으면 유효성 검사를 건너뜁니다. | fact | bound | camera_framework_behavior | low | none | source-body:6100ff25384b35298f44, source-body:f8c539c81fcb09fe9b75 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4425761 |
| Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | claim-4461109-1: AOSP Gerrit 변경 4461109가 2026-11-24에 병합되었습니다. | fact | bound | camera_framework_behavior | low | none | source-body:4b1e9756eb4588bccc29 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4461109 |
| Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | claim-4461109-2: Android 9 DND 활성화 시 발생하는 예외를 CAMERA_UNAVAILABLE_DO_NOT_DISTURB로 변환합니다. | fact | bound | app_api_or_framework_adjacent | low | none | source-body:4b1e9756eb4588bccc29, source-body:d355c0dc3eca2822535a | https://android-review.googlesource.com/c/platform/frameworks/support/+/4461109 |
| Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | claim-4461109-3: CameraFactoryProvider 실패 시 비공유 CameraPipe 인스턴스를 shutdown()합니다. | fact | bound | camera_framework_behavior | low | none | source-body:4b1e9756eb4588bccc29 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4461109 |
| Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | claim-4461109-4: 공유 CameraPipe 인스턴스는 실패 시에도 종료되지 않고 유지됩니다. | fact | bound | camera_framework_behavior | low | none | source-body:c5bc21002d1c6dc21f68 | https://android-review.googlesource.com/c/platform/frameworks/support/+/4461109 |

### Uncovered Facts

- none

## Article Structure Contract

- Complete article sections: 5
- Incomplete article sections: 0

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | pass | present | framework_hal_contract, thermal_power_memory_pressure, camerax_app_compatibility | conceptual_watch | none |
| 2 | Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | pass | present | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | device_test_recommended | none |
| 3 | Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | pass | present | framework_hal_contract, driver_image_pipeline, stream_buffer_metadata, camerax_app_compatibility | device_test_recommended | none |
| 4 | CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | pass | present | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | device_test_recommended | none |
| 5 | Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | pass | present | framework_hal_contract, camerax_app_compatibility, thermal_power_memory_pressure | conceptual_watch | none |

## Article Gate Results

| # | Result | Repair action | Headline | relevance_bucket | editorial_priority | primary_camera | driver | soc | publishable_scope | binding_status | binding_source | metadata_source | missing_score_fields | count_reason | exclusion_reason_if_not_counted | Hard fail reasons | Soft deductions |
| ---: | --- | --- | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FAIL | repair-section | CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 2 | FAIL | repair-section | Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 3 | FAIL | repair-section | Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 4 | FAIL | repair-section | CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |
| 5 | FAIL | repair-section | Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | direct_aosp_camera | 1 | true | false | false | true | bound | shortlist_selected | merged | none | direct_aosp_camera counts toward primary_camera_stack_count. | none | Article describes unresolved linked evidence as confirmed detail. | image-fallback: Article image uses a local fallback visual. |

## Hard Fails

- 8 pt [linked-evidence-overclaim] CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링: Article describes unresolved linked evidence as confirmed detail.
- 8 pt [linked-evidence-overclaim] Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정: Article describes unresolved linked evidence as confirmed detail.

## Soft Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened, action_hint.
- 1 pt [image-fallback] CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가: Article image uses a local fallback visual.
- 1 pt [image-fallback] Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용: Article image uses a local fallback visual.
- 1 pt [image-fallback] Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장: Article image uses a local fallback visual.
- 1 pt [image-fallback] CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링: Article image uses a local fallback visual.
- 1 pt [image-fallback] Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정: Article image uses a local fallback visual.

## Unpublishable Articles

- none

## Top Deduction Categories

- image-fallback (5)
- linked-evidence-overclaim (5)
- editorial-story (2)

## Candidate Exclusion Summary

- none

## Prose Style (reference only)

- 평균 문장 길이: 80.1자 (문장 79개)
- 120자 초과 문장: 8개 (10.1%)
- 목적절로 시작한 lead: 0/5
- 번역투 후보: ~에 대해 2, ~를 통해 3, ~에 있어 0, ~되어진다 0, ~을 위해 2, 연결어미 뒤 쉼표 12
- 이 지표는 참고용이며 발행 판정과 점수에 영향을 주지 않습니다.

## Deductions

- 1 pt [editorial-story] briefing 1: Briefing bullet misses story structure elements: what_happened, action_hint.
- 1 pt [editorial-story] briefing 2: Briefing bullet misses story structure elements: what_happened, action_hint.
- 8 pt [linked-evidence-overclaim] CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링: Article image uses a local fallback visual.
- 8 pt [linked-evidence-overclaim] Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정: Article describes unresolved linked evidence as confirmed detail.
- 1 pt [image-fallback] Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정: Article image uses a local fallback visual.
