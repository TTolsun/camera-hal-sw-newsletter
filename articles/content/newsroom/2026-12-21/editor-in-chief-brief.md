# 편집장 브리핑 - 2026-12-21

## 이번 주 핵심 메시지

이번 주간호에서는 연속 RAW 캡처 시 DNG 메타데이터가 첫 번째 프레임 값으로 고정되던 CameraX 1.8.0-alpha01 수정 사항과 Camera2Pipe의 API 28+ 물리 카메라 파라미터 연동을 분석합니다. 아울러 CameraPipe 종료 시점의 지연 콜백 크래시 방어 패치와 UHD SDR 직결 녹화 시 BT.2020 색상 왜곡을 방지하는 Quirk 도입, 장시간 프로파일링 시 메모리 점유를 줄이는 Perfetto v60의 TraceBufferV2 전환 소식을 함께 전달합니다.

## 메인으로 봐야 할 기사

연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유

## Camera HAL 업무 연결 포인트
- 연속 RAW 촬영 테스트 시 생성된 DNG 파일들의 EXIF 태그가 매 샷마다 갱신되는지 확인합니다.
- API 28+ 멀티 카메라 환경에서 물리 카메라 파라미터가 설정된 요청이 인입될 때 HAL 디버그 로그에서 각 물리 센서 설정값이 정상 분기되는지 점검합니다.
- 확장 세션을 사용하는 카메라 앱의 teardown 테스트에서 비정상 종료 로그가 사라졌는지 확인합니다.
- 장시간 카메라 스트리밍 프로파일링 스크립트에 Perfetto v60 바이너리를 적용해 데이터 유실 여부를 검증합니다.
- 자체 SoC 플랫폼의 Camera HAL이 UHD SDR 직결 녹화 버퍼에 HAL_DATASPACE_BT709를 명시적으로 세팅하고 있는지 버퍼 큐잉 로그를 점검합니다.

## 검증 결과 요약

- 상태: PASS
- must_fix 개수: 0
- source gap 개수: 0
- 의견: 모든 기사가 원문의 변경 사실, 버전, 조건, 예외 분기 및 HAL/프레임워크 경계를 엄격히 준수하여 작성되었습니다. 과장된 성능 주장이나 diff 생략 범위를 넘는 테스트 단정이 없으며, 검증 절차 역시 소스 코드에 기반한 제안으로 명확히 한정되어 발행 기준(PASS)을 충족합니다.

## 품질 게이트
- 품질 점수: 94/100
- 품질 기준: 60
- 품질 상태: PASS
- 주요 감점: 1pt editorial-story (briefing 1); 1pt editorial-story (briefing 2); 1pt editorial-story (briefing 3); 1pt image-fallback (멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결); 1pt image-fallback (세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어)

## Article Structure Contract

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | guardrail-only |
| 2 | 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | guardrail-only |
| 3 | 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | medium | guardrail-only |
| 4 | Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소 | pass | present+guarded | native_tooling_workflow, performance_latency_frame_drop, thermal_power_memory_pressure | low | guardrail-only |
| 5 | UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가 | pass | present+guarded | camerax_app_compatibility, framework_hal_contract, stream_buffer_metadata | medium | guardrail-only |

## Stale Claim Gate

- Stale claim status: PASS
- Removed global stale items: 0
- Removed unsupported release claims: 0
- Unused references removed: 0
- Hard failures: 0

## 후보 선택 진단

- Reporter candidates: 5
- Reporter-selected candidates: 5
- Final input candidates: 5
- Final eligible candidates: 5
- Final selected articles: 5
- Deterministic primary articles: 5
- Selected representative groups: 5
- Rendered groups: unknown
- Explicitly demoted groups (editor): 0
- Reconciliation-demoted groups: 0
- Reserve candidates: 0
- Demoted candidates: unknown
- Composition mode: FALLBACK_COMPOSITION
- Editor review required: false
- Reporter-selected but final-excluded: 0
- direct_aosp_camera: 3
- android: 0
- camera_driver_image_pipeline: 0
- android_multimedia_camera_output: 1
- soc_platform_signal: 0
- cpp_ai_tooling_fallback: 1
- Primary Camera Stack: 3
- Supporting main articles: 1
- Forbidden main articles: 0
- Non-fallback reviewable: 5
- release_class_pool_size: 0
- release_class_admitted: 0
- release_class_blocked_reason: no_eligible_candidate
- release_class_evidence_unchecked_skips: 0
- release_class_after_reconciliation_pool_size: 0
- release_class_after_reconciliation_admitted: 0
- release_class_after_reconciliation_blocked_reason: no_eligible_candidate
- republication_history_loaded: true
- republication_history_main_articles: 87
- republication_cooldown_blocked: 0
- evidence_unchecked_main_blocked: 0

Source/parser recovery hint:
- No eligible Android candidate is available in this pool. Check collection results and selection exclusions; an empty bucket alone does not establish a parser defect.
- Add public SoC ISP/GPU/NPU/power/thermal/performance sources only when article-level camera or image pipeline impact is present.

주요 final exclusion reason:
- none

Homepage Headline:
- decision: latest_camera_hal_article
- current_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368
- replacement_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417
- public_render_reconciled: false
- public_rendered_headline_key: unknown
- public_render_reconciliation_reason: unknown
- runtime_decayed_score: unknown
- previous_stored_current_score: unknown
- last_scored_at: unknown
- scored_at: 2026-12-21
- included_as_latest: false
- latest_inclusion_mode: none
- injected_from_snapshot: false
- removed_due_to_headline_inclusion_count: 0

Reporter-selected candidates are not necessarily publishable. Publication readiness is determined by deterministic final selection and quality validation.


## 편집장 확인 checklist

- [ ] 이번 주 핵심 메시지가 Camera HAL 업무와 직접 연결되는가?
- [ ] 주요 항목의 출처가 충분하고 과장 표현이 없는가?
- [ ] 검증 결과의 must_fix가 모두 해소되었는가?
- [ ] 팀 공유용으로도 충분한 action item이 정리되었는가?

## 권장 판단

APPROVE
