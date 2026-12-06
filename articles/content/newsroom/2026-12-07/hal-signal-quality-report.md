# HAL Signal Quality Report - 2026-12-07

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

- main_article_count: 3
- strong_signal_count: 3
- usable_signal_count: 0
- weak_signal_count: 0
- watchlist_only_count: 0
- blocked_source_gap_count: 0
- article_count_with_hal_signal_capsule: 3
- article_count_without_hal_signal_capsule: 0
- android_multimedia_camera_output_count: 0
- soc_platform_signal_count: 0
- generic_signal_hard_blocker_count: 0
- hal_signal_hard_blocker_count: 0
- hard_blocker_reason_code_counts: {}
- hal_impact_axis_counts: {"framework_hal_contract":3,"stream_buffer_metadata":3,"camerax_app_compatibility":3,"thermal_power_memory_pressure":1,"cts_vts_its_cdd":1}
- actionability_level_counts: {"owner_metric_log":2,"measurable_test":1}
- effective_actionability_level_counts: {"owner_metric_log":2,"measurable_test":1}
- signal_quality_status_counts: {"strong_signal":3}

## Count Semantics

- android_multimedia_camera_output_count: supporting camera output / multimedia lane; not a direct HAL bucket and not a fallback topic count.
- fallback_main_article_count: fallback/watchlist-oriented signal count for SoC, C++ tooling, and generic watchlist buckets.

## Main Article Signal Checks

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | capsule | hard_blocker_reason_codes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 2 | CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, thermal_power_memory_pressure, camerax_app_compatibility | yes | none |
| 3 | 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | yes | none |
