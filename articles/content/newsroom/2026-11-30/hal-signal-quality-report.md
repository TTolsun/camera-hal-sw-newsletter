# HAL Signal Quality Report - 2026-11-30

## Gate Boundary

- status: NEEDS_FIX
- input_completeness: partial
- HAL signal checks are observability only; quality status does not gate on them: true
- hal_signal_capsule enforced by the editor output contract (validateHalSignalCapsules): true
- review artifacts preserved: true

## Inputs

- missing required: none
- optional input_unavailable: source_effectiveness_report, evidence_pack_summary

## Summary

- main_article_count: 5
- strong_signal_count: 5
- usable_signal_count: 0
- weak_signal_count: 0
- watchlist_only_count: 0
- blocked_source_gap_count: 0
- article_count_with_hal_signal_capsule: 5
- article_count_without_hal_signal_capsule: 0
- android_multimedia_camera_output_count: 0
- soc_platform_signal_count: 0
- generic_signal_hard_blocker_count: 0
- hal_signal_hard_blocker_count: 0
- hard_blocker_reason_code_counts: {}
- hal_impact_axis_counts: {"framework_hal_contract":5,"thermal_power_memory_pressure":2,"camerax_app_compatibility":5,"stream_buffer_metadata":3,"driver_image_pipeline":1,"cts_vts_its_cdd":1}
- actionability_level_counts: {"measurable_test":4,"owner_metric_log":1}
- effective_actionability_level_counts: {"measurable_test":4,"owner_metric_log":1}
- signal_quality_status_counts: {"strong_signal":5}

## Count Semantics

- android_multimedia_camera_output_count: supporting camera output / multimedia lane; not a direct HAL bucket and not a fallback topic count.
- fallback_main_article_count: fallback/watchlist-oriented signal count for SoC, C++ tooling, and generic watchlist buckets.

## Main Article Signal Checks

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | capsule | hard_blocker_reason_codes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | strong_signal | measurable_test | measurable_test | framework_hal_contract, thermal_power_memory_pressure, camerax_app_compatibility | yes | none |
| 2 | Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 3 | Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | strong_signal | measurable_test | measurable_test | framework_hal_contract, driver_image_pipeline, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 4 | CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | yes | none |
| 5 | Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | strong_signal | measurable_test | measurable_test | framework_hal_contract, camerax_app_compatibility, thermal_power_memory_pressure | yes | none |
