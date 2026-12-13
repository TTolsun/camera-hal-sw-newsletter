# 편집장 브리핑 - 2026-12-14

## 이번 주 핵심 메시지

이번 주에는 CameraX에서 Realme C53의 세션 종료 시 abortCaptures 호출로 인한 데드락을 우회하는 변경과, 삼성 기기에서 10비트 HDR 비디오와 서로 다른 종횡비의 ImageAnalysis 바인딩 시 발생하는 HAL 크래시 방지 워크어라운드가 병합되었습니다. 아울러 10비트 세션 내 비10비트 포맷 표면 동적 범위를 SDR로 정규화하는 단일 진실 공급원 도입, SurfaceRequest 색공간 메타데이터 전파 지원 및 삼성 12월 보안 공지(SMR-DEC-2026)의 카메라 파이프라인 취약점 수정 내역을 정리했습니다.

## 메인으로 봐야 할 기사

Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정

## Camera HAL 업무 연결 포인트
- Realme C53(RMX3762) 단말에서 CameraXViewfinder 재오픈 및 Surface 재사용 시 세션 onClosed 지연이나 데드락이 해소되었는지 검증하세요.
- 삼성 단말에서 16:9 10비트 HDR 비디오와 4:3 ImageAnalysis 복합 스트림 바인딩 시 ChiX Invalid ROI 오류 없이 동작하는지 확인하세요.
- 울트라 HDR 및 HLG10 프리뷰를 함께 바인딩할 때 JPEG_R 표면에 전달되는 프로파일이 STANDARD로 올바르게 정규화되는지 대조하세요.
- 광색역 프리뷰 구현 시 SurfaceRequest.getColorSpace()를 통한 Display P3 색공간 메타데이터 수신 파이프라인을 검토하세요.
- 삼성 단말 플랫폼 빌드에 SMR-DEC-2026 보안 업데이트가 적용되었는지 확인하고 코덱 라이브러리 회귀 테스트를 수행하세요.

## 검증 결과 요약

- 상태: PASS
- must_fix 개수: 0
- source gap 개수: 0
- 의견: 모든 기사가 원문 패치와 커밋 메시지, 공식 보안 공지의 사실에 정확히 결속되어 있으며 허위 주장이나 과장 없이 기술적 한계와 미확인 상태를 균형 있게 기술했습니다. Story v2 Markdown 포맷 규격(금지 특수문자 부재, 평문 문단 및 h3 소제목)도 준수되었습니다. 섹션 2, 3, 4 본문 말미의 중복된 테스트 점검 문단만 다듬으면 발행에 완벽한 품질입니다.

## 품질 게이트
- 품질 점수: 90/100
- 품질 기준: 60
- 품질 상태: PASS
- 주요 감점: 1pt editorial-story (briefing 1); 1pt editorial-story (briefing 2); 1pt editorial-story (briefing 3); 1pt image-fallback (Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정); 2pt linked-evidence-limitation (삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치)

## Article Structure Contract

| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정 | pass | present | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | present | none |
| 2 | 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치 | pass | present | security_vendor_component, camerax_app_compatibility | present | none |
| 3 | 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제 | pass | present | framework_hal_contract, stream_buffer_metadata | high | none |
| 4 | 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화 | pass | present | framework_hal_contract, stream_buffer_metadata, cts_vts_its_cdd, camerax_app_compatibility | actionable | none |
| 5 | CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가 | pass | present | framework_hal_contract, stream_buffer_metadata, camerax_app_compatibility | medium | none |

## Stale Claim Gate

- Stale claim status: PASS
- Removed global stale items: 0
- Removed unsupported release claims: 0
- Unused references removed: 0
- Hard failures: 0

## 후보 선택 진단

- Reporter candidates: 12
- Reporter-selected candidates: 12
- Final input candidates: 51
- Final eligible candidates: 12
- Final selected articles: 5
- Deterministic primary articles: 5
- Selected representative groups: 5
- Rendered groups: unknown
- Explicitly demoted groups (editor): 0
- Reconciliation-demoted groups: 0
- Reserve candidates: 7
- Demoted candidates: unknown
- Composition mode: FALLBACK_COMPOSITION
- Editor review required: false
- Reporter-selected but final-excluded: 7
- direct_aosp_camera: 4
- android: 0
- camera_driver_image_pipeline: 0
- android_multimedia_camera_output: 1
- soc_platform_signal: 0
- cpp_ai_tooling_fallback: 0
- Primary Camera Stack: 4
- Supporting main articles: 1
- Forbidden main articles: 0
- Non-fallback reviewable: 5
- release_class_pool_size: 2
- release_class_admitted: 0
- release_class_blocked_reason: lineup_at_max
- release_class_evidence_unchecked_skips: 0
- release_class_after_reconciliation_pool_size: 2
- release_class_after_reconciliation_admitted: 0
- release_class_after_reconciliation_blocked_reason: shortlist_cap_no_capsule
- republication_history_loaded: true
- republication_history_main_articles: 81
- republication_cooldown_blocked: 2
- evidence_unchecked_main_blocked: 3

Source/parser recovery hint:
- Add public SoC ISP/GPU/NPU/power/thermal/performance sources only when article-level camera or image pipeline impact is present.

주요 final exclusion reason:
- final_selection_blocked=true (23)
- main_eligible=false (23)
- source_gap_risk=true (23)
- briefing_only=true (13)
- finalSelectionEligibility=watchlist (13)

Homepage Headline:
- decision: latest_camera_hal_article
- current_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488
- replacement_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732
- public_render_reconciled: false
- public_rendered_headline_key: unknown
- public_render_reconciliation_reason: unknown
- runtime_decayed_score: unknown
- previous_stored_current_score: unknown
- last_scored_at: unknown
- scored_at: 2026-12-14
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
