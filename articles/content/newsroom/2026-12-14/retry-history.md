# 뉴스레터 재시도 기록 - 2026-12-14

| 시도 | 모델 | 점수 | 상태 | Rendered | Locked | Demoted | Reserve used | 중복 거절 | Source gap | Must-fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | reporter=gemini-3.8-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 90/60 | NEEDS_FIX | 5 | 2 | 0 | 0 | 0 | 0 | 0 |
| 2 | reporter=gemini-3.8-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 90/60 | PASS | 5 | 5 | 0 | 0 | 3 | 0 | 0 |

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

## 시도 1

- 선택 기사: Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정; 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제; 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화; Preview와 SurfaceRequest에 색공간 메타데이터 전파 지원 추가; 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치
- Lock된 기사: Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정; 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정
- Final slot distribution: {"android_camera_platform_api":0,"camerax_aosp_camera_compatibility":1,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":4,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened, action_hint.; 1pt editorial-story (briefing 3): Briefing bullet misses story structure elements: what_happened.; 1pt image-fallback (Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정): Article image uses a local fallback visual.; 1pt image-fallback (삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제): Article image uses a local fallback visual.; 1pt image-fallback (울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화): Article image uses a local fallback visual.; 1pt image-fallback (Preview와 SurfaceRequest에 색공간 메타데이터 전파 지원 추가): Article image uses a local fallback visual.; 2pt linked-evidence-limitation (삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치): Article source_verification_notes do not explain unresolved or limited linked evidence diagnostics.; 1pt image-fallback (삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치): Article image uses a local fallback visual.

## 시도 2

- 선택 기사: Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정; 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치; 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제; 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화; CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가
- Lock된 기사: Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정; 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치; 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제; 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화; CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: Disable abortCaptures on stop for Realme C53 - platform/frameworks/support (duplicate_locked_url); Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider (duplicate_locked_url); Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정 (duplicate_locked_url)
- Underfilled reason: 없음
- 실패 section: 없음
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: 없음
- Final slot distribution: {"android_camera_platform_api":0,"camerax_aosp_camera_compatibility":1,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":4,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: Disable abortCaptures on stop for Realme C53 - platform/frameworks/support (duplicate_locked_url); Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider (duplicate_locked_url); Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정 (duplicate_locked_url)
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened, action_hint.; 1pt editorial-story (briefing 3): Briefing bullet misses story structure elements: what_happened.; 1pt image-fallback (Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정): Article image uses a local fallback visual.; 2pt linked-evidence-limitation (삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치): Article source_verification_notes do not explain unresolved or limited linked evidence diagnostics.; 1pt image-fallback (삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치): Article image uses a local fallback visual.; 1pt image-fallback (삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제): Article image uses a local fallback visual.; 1pt image-fallback (울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화): Article image uses a local fallback visual.; 1pt image-fallback (CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가): Article image uses a local fallback visual.
