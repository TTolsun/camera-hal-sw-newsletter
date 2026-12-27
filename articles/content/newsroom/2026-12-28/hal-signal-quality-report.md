# HAL Signal Quality Report - 2026-12-28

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
- hal_impact_axis_counts: {"framework_hal_contract":4,"stream_buffer_metadata":4,"camerax_app_compatibility":4,"native_tooling_workflow":1}
- actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}
- effective_actionability_level_counts: {"measurable_test":3,"owner_metric_log":2}
- signal_quality_status_counts: {"strong_signal":5}

## Count Semantics

- android_multimedia_camera_output_count: supporting camera output / multimedia lane; not a direct HAL bucket and not a fallback topic count.
- fallback_main_article_count: fallback/watchlist-oriented signal count for SoC, C++ tooling, and generic watchlist buckets.

## Main Article Signal Checks

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | capsule | hard_blocker_reason_codes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 2 | 물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 3 | Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식 | strong_signal | owner_metric_log | owner_metric_log | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 4 | MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
| 5 | Claude Code v2.1.354 배포와 워크트리 정리 버그 수정 | strong_signal | owner_metric_log | owner_metric_log | native_tooling_workflow | yes | none |
