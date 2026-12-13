# HAL Signal Quality Report - 2026-12-14

## Gate Boundary

- status: WARN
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
- hal_impact_axis_counts: {"framework_hal_contract":4,"stream_buffer_metadata":4,"cts_vts_its_cdd":2,"camerax_app_compatibility":4,"security_vendor_component":1}
- actionability_level_counts: {"measurable_test":5}
- effective_actionability_level_counts: {"measurable_test":5}
- signal_quality_status_counts: {"strong_signal":5}

## Count Semantics

- android_multimedia_camera_output_count: supporting camera output / multimedia lane; not a direct HAL bucket and not a fallback topic count.
- fallback_main_article_count: fallback/watchlist-oriented signal count for SoC, C++ tooling, and generic watchlist buckets.

## Main Article Signal Checks

| # | Article | signal_quality_status | actionability_level | effective_actionability_level | hal_impact_axes | capsule | hard_blocker_reason_codes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | yes | none |
| 2 | 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치 | strong_signal | measurable_test | measurable_test | security_vendor_component, camerax_app_compatibility | yes | none |
| 3 | 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata | yes | none |
| 4 | 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | yes | none |
| 5 | CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가 | strong_signal | measurable_test | measurable_test | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | yes | none |
