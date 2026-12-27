# 뉴스레터 재시도 기록 - 2026-12-28

| 시도 | 모델 | 점수 | 상태 | Rendered | Locked | Demoted | Reserve used | 중복 거절 | Source gap | Must-fix |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | reporter=gemini-3.8-flash, editor=gemini-3.8-flash, public-article-judge=gemini-2.5-flash-lite, fact-checker=gemini-3.8-flash | 88/60 | NEEDS_FIX | 5 | 4 | 0 | 0 | 0 | 0 | 0 |
| 2 | repair-fallback | 88/60 | FAILED_REPAIR_REVIEWABLE | 5 | 0 | 0 | 0 | 0 | 0 | 0 |

## 후보 선택 진단

- Reporter candidates: 12
- Reporter-selected candidates: 12
- Final input candidates: 50
- Final eligible candidates: 12
- Final selected articles: 5
- Deterministic primary articles: 5
- Selected representative groups: 5
- Rendered groups: 5
- Explicitly demoted groups (editor): 0
- Reconciliation-demoted groups: 0
- Reserve candidates: 7
- Demoted candidates: unknown
- Composition mode: NEEDS_FIX
- Editor review required: true
- Reporter-selected but final-excluded: 7
- direct_aosp_camera: 4
- android: 0
- camera_driver_image_pipeline: 0
- android_multimedia_camera_output: 0
- soc_platform_signal: 0
- cpp_ai_tooling_fallback: 1
- Primary Camera Stack: 4
- Supporting main articles: 0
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
- republication_history_main_articles: 92
- republication_cooldown_blocked: 2
- evidence_unchecked_main_blocked: 0

Source/parser recovery hint:
- No eligible Android candidate is available in this pool. Check collection results and selection exclusions; an empty bucket alone does not establish a parser defect.
- Add public SoC ISP/GPU/NPU/power/thermal/performance sources only when article-level camera or image pipeline impact is present.

주요 final exclusion reason:
- main_eligible=false (11)
- source_gap_risk=true (11)
- driver_topic_excluded (9)
- briefing_only=true (7)
- finalSelectionEligibility=watchlist (7)

Homepage Headline:
- decision: latest_camera_hal_article
- current_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417
- replacement_headline_key: url:https://android-review.googlesource.com/c/platform/frameworks/support/+/4456738
- public_render_reconciled: false
- public_rendered_headline_key: unknown
- public_render_reconciliation_reason: unknown
- runtime_decayed_score: unknown
- previous_stored_current_score: unknown
- last_scored_at: unknown
- scored_at: 2026-12-28
- included_as_latest: false
- latest_inclusion_mode: none
- injected_from_snapshot: false
- removed_due_to_headline_inclusion_count: 0

Reporter-selected candidates are not necessarily publishable. Publication readiness is determined by deterministic final selection and quality validation.

## 시도 1

- 선택 기사: 5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식; 물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조; Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식; MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유; Claude Code v2.1.354 배포와 워크트리 정리 버그 수정
- Lock된 기사: 5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식; 물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조; Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식; MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: Claude Code v2.1.354 배포와 워크트리 정리 버그 수정
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: repair-section(patch): Claude Code v2.1.354 배포와 워크트리 정리 버그 수정
- Final slot distribution: {"android_camera_platform_api":4,"camerax_aosp_camera_compatibility":0,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":1,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 6pt editorial-story (briefing 3): Briefing bullet includes a raw source title phrase.; 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened.; 1pt image-fallback (5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식): Article image uses a local fallback visual.; 1pt image-fallback (물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조): Article image uses a local fallback visual.; 1pt image-fallback (Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식): Article image uses a local fallback visual.; 1pt image-fallback (MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유): Article image uses a local fallback visual.

## 시도 2

- 선택 기사: 5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식; 물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조; Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식; MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유; Claude Code v2.1.354 배포와 워크트리 정리 버그 수정
- Lock된 기사: 없음
- Source gap section: 없음
- Demoted section: 없음
- Replaced section: 없음
- Reserve candidate used: 없음
- Candidate rejection: 없음
- Underfilled reason: 없음
- 실패 section: 없음
- 재생성 section: 없음
- 거절된 retry output: 없음
- Repair action: generation: fallback-to-last-known-valid-editor
- Final slot distribution: {"android_camera_platform_api":4,"camerax_aosp_camera_compatibility":0,"linux_camera_libcamera_v4l2":0,"ai_camera_path_hal_workflow":1,"cpp_toolchain_fallback":0,"other":0}
- Reporter eligibility blocked section: 없음
- Rejected main-ineligible candidate: 없음
- Lock blocker: 없음
- 거절된 중복 기사: 없음
- 감점: 6pt editorial-story (briefing 3): Briefing bullet includes a raw source title phrase.; 1pt editorial-story (briefing 1): Briefing bullet misses story structure elements: action_hint.; 1pt editorial-story (briefing 2): Briefing bullet misses story structure elements: what_happened.; 1pt image-fallback (5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식): Article image uses a local fallback visual.; 1pt image-fallback (물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조): Article image uses a local fallback visual.; 1pt image-fallback (Display P3 세션에서 VideoCapture 공존을 제한하고 ICC 규격을 검증하는 방식): Article image uses a local fallback visual.; 1pt image-fallback (MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유): Article image uses a local fallback visual.
