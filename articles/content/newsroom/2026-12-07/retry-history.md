# 뉴스레터 재시도 기록 - 2026-12-07

| 시도 | 모델 | 점수 | 상태 | Rendered | Locked | Demoted | Reserve used | 중복 거절 | Source gap | Must-fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | reporter=gemini-3.8-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 70/60 | NEEDS_FIX | 3 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | reporter=gemini-3.8-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 70/60 | NEEDS_FIX | 3 | 0 | 0 | 0 | 0 | 0 | 0 |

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

## 시도 1

- 선택 기사: 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리를 전면 확대; CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선; 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선
- Lock된 기사: 없음
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리를 전면 확대
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리를 전면 확대
- Final slot distribution: {"android_camera_platform_api":0,"camerax_aosp_camera_compatibility":1,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":0,"cpp_toolchain_fallback":0,"other":2}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.; 1pt editorial-story (briefing 3): Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.; 8pt linked-evidence-overclaim (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리를 전면 확대): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리를 전면 확대): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선): Article image uses a local fallback visual.

## 시도 2

- 선택 기사: 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대; CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선; 사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선
- Lock된 기사: 없음
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): 삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대
- Final slot distribution: {"android_camera_platform_api":0,"camerax_aosp_camera_compatibility":0,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":3,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened, reader_perspective.; 1pt editorial-story (briefing 3): Briefing bullet misses story structure elements: what_happened, reader_perspective, action_hint.; 8pt linked-evidence-overclaim (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (삼성 기기 10비트 HDR 비디오 녹화 시 SurfaceTexture 우회 처리 전면 확대): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (CameraPipe ImageReader 버퍼 가득 찰 때 오래된 프레임 먼저 비우도록 개선): Article image uses a local fallback visual.; 8pt linked-evidence-overclaim (사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선): Article describes unresolved linked evidence as confirmed detail.; 1pt image-fallback (사진 촬영 직전 바뀐 3A 설정을 정지 캡처 요청에 즉각 반영하도록 개선): Article image uses a local fallback visual.
