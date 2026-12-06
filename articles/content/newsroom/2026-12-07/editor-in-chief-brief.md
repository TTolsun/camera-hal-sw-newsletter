# 편집장 브리핑 - 2026-12-07

## 이번 주 핵심 메시지

이번 주 AndroidX Camera 및 Camera2Pipe 프레임워크에서는 HDR 비디오 스트림 결합 버그 완화, ImageReader 슬롯 포화 시 버퍼 축출 최적화, 정지 캡처 시 최신 3A 플래시 메타데이터 반영 등 주요 런타임 안정성 수정이 병합되었습니다. Camera HAL 및 프레임워크 개발자는 변경 계층과 파이프라인 수명주기 영향을 검토해야 합니다.

## 메인으로 봐야 할 기사

삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대

## Camera HAL 업무 연결 포인트
- 삼성 단말에서 10비트 HDR 비디오 녹화 시 미리보기 종횡비 조합에 따른 SurfaceTexture 생성 및 렌더링 성능을 확인합니다.
- Camera2Pipe 스트림 파이프라인에서 maxImages 도달 시 프레임 축출 동작 및 드롭 발생 빈도를 모니터링합니다.
- 토치-as-flash 및 Low Light Boost 환경에서 TakePicture 호출 시 still CaptureRequest의 CONTROL_AE_MODE 및 FLASH_MODE 로그를 확인합니다.

## 검증 결과 요약

- 상태: PASS
- must_fix 개수: 0
- source gap 개수: 0
- 의견: 모든 주요 기사가 공식 원문 diff 및 단위 테스트 사실에 정확히 부합하며, HAL 경계와 프레임워크 우회 범위를 명확히 분리하여 서술했습니다. 금지된 마크다운 특수문자가 배제되었고 실무 엔지니어 관점의 검증 포인트가 구체적으로 제시되어 발행 기준을 만족합니다.

## 품질 게이트
- 품질 점수: 70/100
- 품질 기준: 60
- 품질 상태: NEEDS_FIX
- 주요 감점: 1pt editorial-story (briefing 1); 1pt editorial-story (briefing 2); 1pt editorial-story (briefing 3); 8pt linked-evidence-overclaim (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대); 1pt image-fallback (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대)

## Article Structure Contract

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | public-limitation |
| 2 | CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, thermal_power_memory_pressure, camerax_app_compatibility | medium | public-limitation |
| 3 | 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선 | pass | present+guarded | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | medium | public-limitation |

## Stale Claim Gate

- Stale claim status: PASS
- Removed global stale items: 0
- Removed unsupported release claims: 0
- Unused references removed: 0
- Hard failures: 0

## 후보 선택 진단

- Reporter candidates: 12
- Reporter-selected candidates: 12
- Final input candidates: 75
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
- Reporter-selected but final-excluded: 9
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
- release_class_pool_size: 0
- release_class_admitted: 0
- release_class_blocked_reason: no_eligible_candidate
- release_class_evidence_unchecked_skips: 0
- release_class_after_reconciliation_pool_size: 0
- release_class_after_reconciliation_admitted: 0
- release_class_after_reconciliation_blocked_reason: no_eligible_candidate
- republication_history_loaded: true
- republication_history_main_articles: 76
- republication_cooldown_blocked: 1
- evidence_unchecked_main_blocked: 1

Source/parser recovery hint:
- No eligible Android candidate is available in this pool. Check collection results and selection exclusions; an empty bucket alone does not establish a parser defect.
- Add public SoC ISP/GPU/NPU/power/thermal/performance sources only when article-level camera or image pipeline impact is present.

주요 final exclusion reason:
- missing dated evidence (27)
- finalSelectionEligibility=unknown (25)
- selection_window=unknown_not_main (25)
- final_selection_blocked=true (23)
- main_eligible=false (23)

Homepage Headline:
- decision: latest_camera_hal_article
- current_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488
- replacement_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4456609
- public_render_reconciled: false
- public_rendered_headline_key: unknown
- public_render_reconciliation_reason: unknown
- runtime_decayed_score: unknown
- previous_stored_current_score: unknown
- last_scored_at: unknown
- scored_at: 2026-12-07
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
