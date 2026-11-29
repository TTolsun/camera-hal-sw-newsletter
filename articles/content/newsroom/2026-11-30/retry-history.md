# 뉴스레터 재시도 기록 - 2026-11-30

| 시도 | 모델 | 점수 | 상태 | Rendered | Locked | Demoted | Reserve used | 중복 거절 | Source gap | Must-fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | reporter=gemini-2.5-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 69/60 | NEEDS_FIX | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | reporter=gemini-2.5-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 53/60 | NEEDS_FIX | 5 | 0 | 0 | 0 | 0 | 0 | 0 |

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

## 시도 1

- 선택 기사: CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가; Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용; Redmi Note 12, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장; API 29 이상 비-LEGACY 기기 대상 미검증 비디오 해상도 필터링 로직 추가; Android 9 DND 활성화 시 CameraX 초기화 충돌 및 스레드 누수 수정
- Lock된 기사: 없음
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가
- Final slot distribution: {"android_camera_platform_api":3,"camerax_aosp_camera_compatibility":1,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":0,"cpp_toolchain_fallback":0,"other":1}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: what_happened, action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: action_hint.; 8pt linked-evidence-overclaim (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가): Article image uses a local fallback visual.; 1pt image-fallback (Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용): Article image uses a local fallback visual.; 1pt image-fallback (Redmi Note 12, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (API 29 이상 비-LEGACY 기기 대상 미검증 비디오 해상도 필터링 로직 추가): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (API 29 이상 비-LEGACY 기기 대상 미검증 비디오 해상도 필터링 로직 추가): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (Android 9 DND 활성화 시 CameraX 초기화 충돌 및 스레드 누수 수정): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (Android 9 DND 활성화 시 CameraX 초기화 충돌 및 스레드 누수 수정): Article image uses a local fallback visual.

## 시도 2

- 선택 기사: CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가; Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용; Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장; CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링; Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정
- Lock된 기사: 없음
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가
- Final slot distribution: {"android_camera_platform_api":1,"camerax_aosp_camera_compatibility":4,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":0,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: what_happened, action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened, action_hint.; 8pt linked-evidence-overclaim (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (CameraPipe, HAL 파이프라인 깊이 메모리 예약 선택적 제외 옵션 추가): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (Xiaomi 14T Pro, 미리보기 Surface 재사용 시 HAL 요청 오류 방지 쿼크 적용): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (Redmi Note 12 tapas, ZSL 세션에서 ImageAnalysis 색상 왜곡 방지 쿼크 확장): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (CameraX, 비-LEGACY 기기에서 지원되지 않는 비디오 프로필 해상도 필터링): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (Android 9 방해 금지 모드 시 CameraX 초기화 충돌 및 스레드 누수 수정): Article image uses a local fallback visual.
