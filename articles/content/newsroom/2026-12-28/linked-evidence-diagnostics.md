# Linked Evidence Diagnostics - 2026-12-28

- schema_version: 1
- linked_evidence_mode: extract_only
- enable_network: false
- candidate_count: 50
- total_linked_evidence: 21
- source_aware_linked_evidence: 112
- warning_count: 53

## Fetch Status Counts

- skipped: 1
- unsupported: 20

## Impact Type Counts

- build_dependency_fix: 6
- camera_api_change: 17
- device_quirk_fix: 4
- documentation_only: 1
- image_capture_fix: 2
- security_component_camera_related: 6
- test_only_change: 2
- unknown: 1
- video_capture_fix: 11

## Candidates

- Recover from late Surfaces after setup timeout - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Force OpenGL for VideoCapture with ImageAnalysis - platform/frameworks/support: 1 evidence, impact=device_quirk_fix, recommendation=main
- Do not treat MEDIA_CODEC and MEDIA_RECORDER as lazily configurable - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Check physical metadata for stream use case - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Reset OutputDistributor state on capture session start - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Disable abortCaptures on stop for Moto E13 - platform/frameworks/support: 1 evidence, impact=device_quirk_fix, recommendation=main
- Add LEGACY fallback sizes in ResolutionsMerger - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Disable abortCaptures on stop for Galaxy A53 5G - platform/frameworks/support: 1 evidence, impact=device_quirk_fix, recommendation=main
- Treat ERROR_CAMERA_OPEN_TIMEOUT as recoverable - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Use targeted onOutputFailure in FrameDistributor.onFailed - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Increase VerifyResultListener default timeout to 10s - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Fix Extension takePicture hang on retry timestamp - platform/frameworks/support: 1 evidence, impact=image_capture_fix, recommendation=main
- Add CameraX component initializer hook - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Use ERROR_CAMERA_SERVICE in critical error test - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Fix RAW_DEPTH10 bpp and multi-resolution trimmer sizing - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Add RAW14 support to camera-common ImageFormats and StreamFormat - platform/frameworks/support: 1 evidence, impact=image_capture_fix, recommendation=main
- Preload the encoder list after CameraX init - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Add scope, loopback, and sign-off gates to skills - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Add framework skepticism and probes to skills - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Claude Opus 5.6 and Claude Sonnet 5.6: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Claude Code v2.1.354: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Add Display P3 integration and device test suite - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Android 17 Camera Image Test Suite release notes | Android Open Source Project: 0 evidence, impact=test_only_change, recommendation=watch
- CameraX | Jetpack | Android Developers: 0 evidence, impact=camera_api_change, recommendation=watch
- AOSP android-17.0.0_r2 source release — camera path changes in platform/frameworks/av: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-17.0.0_r2 source release — camera path changes in platform/hardware/google/camera: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-vts-17.2_r1 camera compatibility tests in VtsAidlHalCameraProvider_TargetTest: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-cts-17.2_r1 camera compatibility tests in CtsCameraTestCases: 0 evidence, impact=security_component_camera_related, recommendation=main
- Compose Previews, Crashlytics signals, profiling, and 40+ skills — what's new in Android CLI and skills: 0 evidence, impact=build_dependency_fix, recommendation=watch
- CameraX Release Notes - CameraX 1.8.0-alpha01: 0 evidence, impact=camera_api_change, recommendation=main
- AOSP android-17.0.0_r2 source release — camera path changes in platform/hardware/interfaces: 1 evidence, impact=security_component_camera_related, recommendation=main
- Start building audio experiences for intelligent eyewear today: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Catching Jetpack Compose performance gotchas with your AI coding agent: 0 evidence, impact=security_component_camera_related, recommendation=main
- 1.7.0: 0 evidence, impact=camera_api_change, recommendation=main
- 1.3.0-beta02: 0 evidence, impact=camera_api_change, recommendation=main
- 1.4.0-alpha07: 0 evidence, impact=camera_api_change, recommendation=main
- Meet the developers shaping the next wave of Android XR apps: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Introducing the Refreshed AndroidX Biometric Libraries: Built for Jetpack Compose and Modern Android: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Notes from Google Play 2026: Broader reach, smarter tools, lasting growth: 0 evidence, impact=test_only_change, recommendation=watch
- Opinionated Build Guidance for Large Projects: 0 evidence, impact=documentation_only, recommendation=watch
- How it works: time-based garbage collection triggering: 0 evidence, impact=unknown, recommendation=unknown
- [PATCH 0/2] media: i2c: Add SK Hynix Hi-1337 image sensor driver: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH v15 0/8] media: qcom: camss: CAMSS Offline Processing Engine support: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH] media: i2c: Add OmniVision OV08A10 camera sensor driver: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH 0/2] media: i2c: Add OmniVision OV12A10 sensor driver: 0 evidence, impact=video_capture_fix, recommendation=main
- [v4,01/13] ipa: libipa: agc: Add getFrameLength() helper: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH 0/5] v4l2: Add v4l2 mode-list sensor helper/framework: 0 evidence, impact=device_quirk_fix, recommendation=main
- [PATCH v2 0/3] media: qcom: camss: Interconnect votes for SDM845: 0 evidence, impact=video_capture_fix, recommendation=main
- libcamera: rkisp1: Restrict formats to match dewarper dw100: 0 evidence, impact=video_capture_fix, recommendation=main
- [v2,01/41] libcamera: Move DeviceMatch::match() to MediaDevice: 0 evidence, impact=video_capture_fix, recommendation=main
