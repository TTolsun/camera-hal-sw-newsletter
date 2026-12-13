# Linked Evidence Diagnostics - 2026-12-14

- schema_version: 1
- linked_evidence_mode: extract_only
- enable_network: false
- candidate_count: 50
- total_linked_evidence: 18
- source_aware_linked_evidence: 17
- warning_count: 47

## Fetch Status Counts

- skipped: 1
- unsupported: 17

## Impact Type Counts

- build_dependency_fix: 5
- camera_api_change: 6
- device_quirk_fix: 3
- documentation_only: 2
- generic_tooling_change: 1
- image_capture_fix: 1
- runtime_behavior_change: 2
- security_component_camera_related: 11
- test_only_change: 2
- unknown: 5
- video_capture_fix: 12

## Candidates

- AOSP android-17.0.0_r2 source release — camera path changes in platform/frameworks/av: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-17.0.0_r2 source release — camera path changes in platform/hardware/google/camera: 0 evidence, impact=security_component_camera_related, recommendation=main
- Normalize non-10-bit surface dynamic range - platform/frameworks/support: 1 evidence, impact=image_capture_fix, recommendation=main
- Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Disable abortCaptures on stop for Realme C53 - platform/frameworks/support: 1 evidence, impact=device_quirk_fix, recommendation=main
- Apply session ColorSpace to CameraGraph - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Use limited range for HDR video recording - platform/frameworks/support: 1 evidence, impact=video_capture_fix, recommendation=main
- Sanitize unsupported 3A modes per-field in Controller3A - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Add FrameGraph.Session.reset3AOnClose property - platform/frameworks/support: 1 evidence, impact=camera_api_change, recommendation=main
- Android 17 QPR2 is live in AOSP: 0 evidence, impact=security_component_camera_related, recommendation=main
- [PATCH] media: ipu-bridge: Add upside-down sensor DMI quirk for Samsung 940XFG: 0 evidence, impact=device_quirk_fix, recommendation=main
- [PATCH v2 0/3] Add Vision Components MIPI Camera Module support: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH 1/2] media: ipu6: Apply IPU4P front-camera CSI-2 timing on Surface Book 3: 0 evidence, impact=video_capture_fix, recommendation=main
- [1/2] ipa: libipa: camera_sensor_helper: add ov32d40: 0 evidence, impact=video_capture_fix, recommendation=main
- Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider: 2 evidence, impact=security_component_camera_related, recommendation=main
- camera: hal: ip: Wait for IpPeripheralService on D-Bus - chromiumos/platform2: 1 evidence, impact=test_only_change, recommendation=watch
- camera: hal: ip: Use async D-Bus bootstrap and tear down before exit - chromiumos/platform2: 1 evidence, impact=video_capture_fix, recommendation=main
- December 2026 MediaTek Security Bulletin: CVE-2026-68627 — imgsys: 1 evidence, impact=security_component_camera_related, recommendation=main
- December 2026 MediaTek Security Bulletin: CVE-2026-68634 — imgsys: 1 evidence, impact=security_component_camera_related, recommendation=main
- December 2026 MediaTek Security Bulletin: CVE-2026-68637 — imgsys: 1 evidence, impact=security_component_camera_related, recommendation=main
- camera: Migrate SharedMemoryMapping::memory() to data() - chromiumos/platform2: 1 evidence, impact=test_only_change, recommendation=watch
- camera: tools: mctk: include for errno/ENOSPC - chromiumos/platform2: 1 evidence, impact=generic_tooling_change, recommendation=watch
- Start building audio experiences for intelligent eyewear today: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Fast, trusted calibrated on-device decisions with the new ML Kit Decisions API: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Migrate your Views UI to Jetpack Compose with Android Studio: 0 evidence, impact=unknown, recommendation=unknown
- Features and APIs | Android Developers: 0 evidence, impact=unknown, recommendation=unknown
- Opinionated Build Guidance for Large Projects: 0 evidence, impact=documentation_only, recommendation=watch
- How Porter cut user-perceived ANRs by 56% and memory use by 35% with ProfilingManager: 0 evidence, impact=unknown, recommendation=unknown
- AOSP android-vts-17.2_r1 camera compatibility tests in VtsAidlHalCameraProvider_TargetTest: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-cts-17.2_r1 camera compatibility tests in CtsCameraTestCases: 0 evidence, impact=security_component_camera_related, recommendation=main
- AOSP android-17.0.0_r2 source release — camera path changes in platform/hardware/interfaces: 1 evidence, impact=security_component_camera_related, recommendation=main
- 1.7.0: 0 evidence, impact=camera_api_change, recommendation=main
- 1.3.0-beta02: 0 evidence, impact=camera_api_change, recommendation=main
- 1.4.0-alpha07: 0 evidence, impact=camera_api_change, recommendation=main
- The first beta of Android 18: 0 evidence, impact=build_dependency_fix, recommendation=watch
- Vulkan: The Essential Standard for High-Performance Android Gaming: 0 evidence, impact=build_dependency_fix, recommendation=watch
- [PATCH 0/6] Add raw camera capture for the MediaTek MT6983: 0 evidence, impact=security_component_camera_related, recommendation=main
- [PATCH v14 16/67] media: Documentation: Document raw mbus codes and CFA for cameras: 0 evidence, impact=documentation_only, recommendation=watch
- [BUG] intel_skl_int3472 / ov8856: Rear camera probe fails with -5 (-EIO) on Dell Latitude 7350 Detachable: 0 evidence, impact=device_quirk_fix, recommendation=main
- [PATCH v7 2/3] dt-bindings: phy: qcom,x1e80100-csi2-phy: Add Hawi and Maili compatibles: 0 evidence, impact=unknown, recommendation=unknown
- [v4,01/17] libcamera: software_isp: Let a single point decide about computing stats: 0 evidence, impact=video_capture_fix, recommendation=main
- [PATCH] media: exynos4-is: Get camera clocks before populating child devices: 0 evidence, impact=unknown, recommendation=unknown
- [RFC,v2,01/24] libcamera: sysfs: Add a devicePath() helper: 0 evidence, impact=video_capture_fix, recommendation=main
- [v3,1/7] libcamera: egl: Inline trivial goto fails: 0 evidence, impact=video_capture_fix, recommendation=main
- [RFC,1/2] libcamera: software_isp: Denoising while debayering: 0 evidence, impact=video_capture_fix, recommendation=main
- [v5,1/4] utils: tuning: Add softisp script: 0 evidence, impact=runtime_behavior_change, recommendation=main
- [v1,1/4] ipa: rpi: Avoid IPA prepare/process methods on corrupt startup frames: 0 evidence, impact=runtime_behavior_change, recommendation=main
- [v2,1/9] v4l2: v4l2_camera: Avoid a level of indirection: 0 evidence, impact=video_capture_fix, recommendation=main
- C++26 Ranges: Parallel Algorithms and Safer Filters -- Sandor Dargo: 0 evidence, impact=build_dependency_fix, recommendation=watch
