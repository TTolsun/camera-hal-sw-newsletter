# HAL Signal Quality Report - 2026-12-21

## Gate Boundary

- status: WARN
- input_completeness: partial
- HAL signal checks are observability only; quality status does not gate on them: true
- hal_signal_capsule enforced by the editor output contract (validateHalSignalCapsules): true
- review artifacts preserved: true

## Inputs

- missing required: none
- optional input_unavailable: source_effectiveness_report, source_quality_report, evidence_pack_summary, merged_candidate_manifest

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
- hal_impact_axis_counts: {"framework_hal_contract":4,"stream_buffer_metadata":4,"camerax_app_compatibility":4,"cts_vts_its_cdd":1,"native_tooling_workflow":1,"performance_latency_frame_drop":1,"thermal_power_memory_pressure":1}
- actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}
- effective_actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}
- signal_quality_status_counts: {"strong_signal":5}

## Count Semantics

- android_multimedia_camera_output_count: supporting camera output / multimedia lane; not a direct HAL bucket and not a fallback topic count.
- fallback_main_article_count: fallback/watchlist-oriented signal count for SoC, C++ tooling, and generic watchlist buckets.

## Main Article Signal Checks

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | capsule | hard_blocker_reason_codes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 2 | 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 3 | 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | yes | none |
| 4 | Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | strong_signal | owner_metric_log | owner_metric_log | native_tooling_workflow, performance_latency_frame_drop, thermal_power_memory_pressure | yes | none |
| 5 | UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | strong_signal | measurable_test | measurable_test | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata | yes | none |
