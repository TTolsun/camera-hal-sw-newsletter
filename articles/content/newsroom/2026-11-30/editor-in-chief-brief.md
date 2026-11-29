# 편집장 브리핑 - 2026-11-30

## 이번 주 핵심 메시지

이번 주 AOSP Gerrit에서는 CameraPipe 프레임워크의 대형 반복 스트림 메모리 마진 계산 방식을 개선하는 변경이 병합되었습니다. 이와 함께 특정 기기에서 안정화 프리뷰 Surface 재사용 시 발생하는 HAL 오류 우회책과 비-LEGACY 기기의 CTS 미검증 동영상 프로필 필터링 패치, 그리고 구형 안드로이드 초기화 크래시 완화 작업이 포함되었습니다.

## 메인으로 봐야 할 기사

CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가

## Camera HAL 업무 연결 포인트
- CameraPipe를 사용하는 프로젝트에서 메모리 압박 시 프레임 유지력을 평가하고 필요한 경우 enablePipelineMemoryReservation 플래그를 검토하세요.
- Xiaomi 14T Pro 단말에서 손떨림 방지 미리보기 재사용 시 ERROR_CAMERA_REQUEST 발생 여부를 점검하세요.
- API 29 이상 단말의 media_profiles.xml에 CTS 미검증 품질(QHD 등)이 지정된 경우 StreamConfigurationMap의 PRIVATE 크기와 일치하는지 대조하세요.

## 검증 결과 요약

- 상태: PASS
- must_fix 개수: 0
- source gap 개수: 0
- 의견: 모든 기사가 AOSP Gerrit 공식 원문 메타데이터 및 diff 내용을 충실히 반영하고 있으며, 과장이나 허위 사실 없이 변경 전후 동작, 적용 범위, 관찰 지점 및 한계를 정확히 보존하고 있습니다. 본문의 Markdown 문법 또한 평문 문단과 허용된 소제목 규격을 준수하여 발행 기준을 완벽히 만족합니다.

## 품질 게이트
- 품질 점수: 53/100
- 품질 기준: 60
- 품질 상태: NEEDS_FIX
- 주요 감점: 1pt editorial-story (briefing 1); 1pt editorial-story (briefing 2); 8pt linked-evidence-overclaim (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가); 1pt image-fallback (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가); 8pt linked-evidence-overclaim (Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용)

## Article Structure Contract

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가 | pass | present | framework_hal_contract, thermal_power_memory_pressure, camerax_app_compatibility | conceptual_watch | none |
| 2 | Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용 | pass | present | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | device_test_recommended | none |
| 3 | Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장 | pass | present | framework_hal_contract, driver_image_pipeline, stream_buffer_metadata, camerax_app_compatibility | device_test_recommended | none |
| 4 | CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링 | pass | present | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | device_test_recommended | none |
| 5 | Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정 | pass | present | framework_hal_contract, camerax_app_compatibility, thermal_power_memory_pressure | conceptual_watch | none |

## Stale Claim Gate

- Stale claim status: PASS
- Removed global stale items: 0
- Removed unsupported release claims: 0
- Unused references removed: 0
- Hard failures: 0

## 후보 선택 진단

- Reporter candidates: 12
- Reporter-selected candidates: 12
- Final input candidates: 54
- Final eligible candidates: 12
- Final selected articles: 5
- Deterministic primary articles: 5
- Selected representative groups: 5
- Rendered groups: unknown
- Explicitly demoted groups (editor): 0
- Reconciliation-demoted groups: 0
- Reserve candidates: 7
- Demoted candidates: unknown
- Composition mode: NORMAL
- Editor review required: false
- Reporter-selected but final-excluded: 7
- direct_aosp_camera: 5
- android: 0
- camera_driver_image_pipeline: 0
- android_multimedia_camera_output: 0
- soc_platform_signal: 0
- cpp_ai_tooling_fallback: 0
- Primary Camera Stack: 5
- Supporting main articles: 0
- Forbidden main articles: 0
- Non-fallback reviewable: 5
- release_class_pool_size: 1
- release_class_admitted: 0
- release_class_blocked_reason: lineup_at_max
- release_class_evidence_unchecked_skips: 0
- release_class_after_reconciliation_pool_size: 1
- release_class_after_reconciliation_admitted: 0
- release_class_after_reconciliation_blocked_reason: shortlist_cap_no_capsule
- republication_history_loaded: true
- republication_history_main_articles: 73
- republication_cooldown_blocked: 0
- evidence_unchecked_main_blocked: 1

Source/parser recovery hint:
- No eligible Android candidate is available in this pool. Check collection results and selection exclusions; an empty bucket alone does not establish a parser defect.
- Add public SoC ISP/GPU/NPU/power/thermal/performance sources only when article-level camera or image pipeline impact is present.

주요 final exclusion reason:
- final_selection_blocked=true (23)
- main_eligible=false (23)
- source_gap_risk=true (23)
- briefing_only=true (16)
- finalSelectionEligibility=watchlist (16)

Homepage Headline:
- decision: latest_camera_hal_article
- current_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488
- replacement_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4469443
- public_render_reconciled: false
- public_rendered_headline_key: unknown
- public_render_reconciliation_reason: unknown
- runtime_decayed_score: unknown
- previous_stored_current_score: unknown
- last_scored_at: unknown
- scored_at: 2026-11-30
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

REQUEST_CHANGES
