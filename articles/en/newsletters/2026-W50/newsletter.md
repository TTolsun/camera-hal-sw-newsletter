# 2026 W49 (11.30 ~ 12.06)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

Android 17 QPR2 makes it possible to check physical camera configurations and preview presentation timestamps. Before running CTS and VTS 17.2 R1 tests, check the Python version used by CTS Verifier first. For flash capture failures on certain Exynos 850 devices, examine the exposure settings in the final request; for 10-bit HDR recording failures on Samsung devices, examine the preview aspect ratio. When new frames stop arriving in ImageReader, the number of images held by the app also serves as a clue.

- [Android 17 QPR2: How to Check Physical Camera Settings and Preview Presentation Delays](#article-android-17-qpr2-how-to-check-physical-camera-settings-and-preview-presentation-d)

  The physical camera ID reveals output configuration. The sensor actually used for capture and the cause of preview delays must be cross-checked against separate logs. This release alone does not establish new HAL requirements or confirm product-level adoption.

- [CTS and VTS 17.2 R1: Host Requirements to Verify Before Camera Testing](#article-cts-and-vts-17-2-r1-host-requirements-to-verify-before-camera-testing)

  Verify that the CTS Verifier host uses Python 3.12 or higher. The appearance of new tags does not by itself imply changes to individual passing criteria for Camera HAL or Camera ITS.

- [Why Flash Captures Froze on Certain Exynos 850 Devices](#article-why-flash-captures-froze-on-certain-exynos-850-devices) · CameraX · AndroidX

  Check whether exposure settings configured before capture preparation remain stuck in the final request reaching the HAL. This fix was merged into AndroidX source; changes to Exynos ISP firmware, vendor HALs, library distribution, and device updates remain unconfirmed.

- [10-Bit HDR Recording on Samsung Devices: Workaround Behavior Varies by Preview Aspect Ratio](#article-10-bit-hdr-recording-on-samsung-devices-workaround-behavior-varies-by-preview-as) · CameraX · AndroidX

  The actual stream combination matters more than the model name. While CameraX expanded device coverage, this does not mean failures reproduce on every Samsung model. Release versions and product integration remain unconfirmed.

- [Frames Eligible for Eviction by CameraPipe When ImageReader Reaches Capacity](#article-frames-eligible-for-eviction-by-camerapipe-when-imagereader-reaches-capacity) · CameraX · AndroidX

  When frames are dropped, inspect both HAL output and the count of images retained by the app. This is a buffer management change in CameraPipe; library distribution and device adoption remain unconfirmed.




<a id="article-android-17-qpr2-how-to-check-physical-camera-settings-and-preview-presentation-d"></a>

## 2. Android 17 QPR2: How to Check Physical Camera Settings and Preview Presentation Delays

_Camera2 · SurfaceView · SurfaceControl_

Android 17 QPR2 allows apps to read the physical camera ID assigned to each output and check the exact timestamp when a preview frame appeared on screen.

### Camera HAL/Driver perspective: what it means

The physical camera ID reveals output configuration. The sensor actually used for capture and the cause of preview delays must be cross-checked against separate logs. This release alone does not establish new HAL requirements or confirm product-level adoption.


![](../../../assets/images/fallback/android.svg)


Google released the Android 17 QPR2 (SDK 37.2) source to AOSP on December 3. The newly added getPhysicalCameraId() method in Camera2 OutputConfiguration returns the physical camera ID specified for that output. The time this API first appeared in documentation differs from when the source code was released. The document detailing the differences between SDK 37.1 and SDK 37.2 was drafted on August 28.

When an application does not specify a physical camera and leaves lens selection to the logical camera, the queried value is null. A null value alone does not indicate that lens selection failed. Test by placing an output with an assigned physical camera and an unassigned output in the same session. Compare the queried value for each output with the physicalCameraId passed to configureStreams() in the HAL, recording separately how each layer represents the unassigned state.

### How to Separate HAL Delivery from Display Presentation During Preview Stutters

The registerOnJankDataListener() method added to SurfaceView and SurfaceControl in QPR2 delivers presentation information for frames configured with a target presentation timestamp or a specific VsyncId. If no callback occurs, check this condition first. If either the target time or actual time is PRESENTATION_TIME_UNSET, exclude it from latency calculations.

Record both the HAL buffer handover timestamp and display presentation events in Perfetto. Verify the reference timebase for both clocks and find the VsyncId matching the camera frame number. Then subtract the target timestamp (desiredPresentTimeNanos) from the actual presentation timestamp (presentTimeNanos) and evaluate the jank type (jankType). If the HAL handover interval is consistent but display presentation is delayed, inspect the application rendering and SurfaceFlinger stages.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Android 17 QPR2 Public Release Announcement](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [Physical Camera ID Return Conditions](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)
- [SurfaceView API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)

---

<a id="article-cts-and-vts-17-2-r1-host-requirements-to-verify-before-camera-testing"></a>

## 3. CTS and VTS 17.2 R1: Host Requirements to Verify Before Camera Testing

_Android Compatibility · CTS / VTS_

Before starting QPR2 compatibility testing, pin the test package version and the Python binary path used by CTS Verifier.

### Camera HAL/Driver perspective: what it means

Verify that the CTS Verifier host uses Python 3.12 or higher. The appearance of new tags does not by itself imply changes to individual passing criteria for Camera HAL or Camera ITS.


![](../../../assets/images/fallback/android.svg)


On December 3 at 07:43 and 07:44 KST, the android-cts-17.2_r1 and android-vts-17.2_r1 tags were added to AOSP. Google provides CTS and CTS Verifier 17.2 R1 for ARM and x86 architectures. The VTS release was confirmed via source tags.

Running CTS Verifier host-side tests against Android 17 QPR2 devices requires Python 3.12 or higher on the host PC. When developer terminals and CI jobs use different virtual environments, Python versions can diverge on the same machine. In the build files of both tags, CtsCameraTestCases in CTS and VtsAidlHalCameraProvider_TargetTest in VTS serve as the primary modules to compare.

### Pre-Test Checklist for Compatibility

Log the Python executable path and version inside the CI job. Using the same device and build, compare the camera module lists, execution conditions, and skipped test reasons between the prior package and 17.2 R1. If new failures occur, distinguish first whether host-side execution was blocked or on-device evaluation failed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CTS 17.2 R1 Tag](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1)
- [VTS 17.2 R1 Tag](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1)
- [CTS and CTS Verifier Downloads](https://source.android.com/docs/compatibility/cts/downloads)
- [CTS Verifier Host Requirements](https://source.android.com/docs/whatsnew/android-17-release)
- [CTS Camera Module](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp)
- [VTS Camera Provider Module](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp)

---

<a id="article-why-flash-captures-froze-on-certain-exynos-850-devices"></a>

## 4. Why Flash Captures Froze on Certain Exynos 850 Devices

_CameraX · AndroidX · Camera2 Pipe · ImageCapture_

On certain devices using the Samsung Exynos 850, taking a photo with the torch acting as a flash caused captures to fail or time out.

### Camera HAL/Driver perspective: what it means

Check whether exposure settings configured before capture preparation remain stuck in the final request reaching the HAL. This fix was merged into AndroidX source; changes to Exynos ISP firmware, vendor HALs, library distribution, and device updates remain unconfirmed.


![](../../../assets/images/fallback/android.svg)


A patch merged into AndroidX on December 4 altered the order in which CameraX builds capture requests. Previously, UseCaseCameraRequestControlImpl.issueSingleCaptureAsync() merged configurations before capture preparation began. If CONTROL_AE_MODE was already present in the request, CameraPipe skipped subsequent auto-exposure (AE) updates. When Low Light Boost and torch were used together, flash mode could also be passed incorrectly.

Following the fix, CapturePipelineImpl.submitRequestInternal() completes prerequisite tasks—such as turning on the torch, pausing Low Light Boost, and preparing screen flash—before reading the configuration once. This ensures that changes made during the preparation phase are applied to the final still-capture request.

### Tracing Capture Requests

Compare behavior in the same scene when using Torch-as-Flash with Low Light Boost enabled versus disabled. Record CONTROL_AE_MODE, FLASH_MODE, CONTROL_AE_PRECAPTURE_TRIGGER, and capture completion timestamps for each frame from the preparation request to the still-photo request. Test screen flash separately on supported devices.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraX Flash Request Fix](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)

---

<a id="article-10-bit-hdr-recording-on-samsung-devices-workaround-behavior-varies-by-preview-as"></a>

## 5. 10-Bit HDR Recording on Samsung Devices: Workaround Behavior Varies by Preview Aspect Ratio

_CameraX · AndroidX · VideoCapture / Preview_

If 10-bit HDR recording fails on Samsung devices, check the aspect ratio relationship between recording and preview resolutions. Problems can occur even when no preview is bound.

### Camera HAL/Driver perspective: what it means

The actual stream combination matters more than the model name. While CameraX expanded device coverage, this does not mean failures reproduce on every Samsung model. Release versions and product integration remain unconfirmed.


![](../../../assets/images/fallback/android.svg)


A change merged into AndroidX on December 2 addresses failures that occur when sending HDR video frames to a video encoder while repeating requests run on streams with different aspect ratios. An example is pairing 16:9 recording with a 4:3 preview. Even when binding only VideoCapture, an internal 4:3 metering stream may still be generated.

Previously, CameraX enabled an extra Surface processing stage for HDR recording across specified Samsung models. CameraX now determines resolution across Samsung devices generally and forces this processing only when a regular session 10-bit HDR recording lacks any preview sharing the same aspect ratio. High-speed sessions and 8-bit Dolby Vision are excluded. Paths where StreamSharing already routes output through SurfaceTexture must also be distinguished.

### Testing the Same Video Configuration with Different Preview Streams

Hold the 16:9 recording settings constant on the same device and change the preview stream in sequence: 16:9, 4:3, and unbound. For each case, record the selected stream dimensions, whether extra Surface processing was forced, repeating request errors, and the arrival of the first recorded frame. If failures persist across identical aspect ratios, this workaround condition alone does not account for the symptom.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Samsung HDR Repeating Request Workaround Conditions](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356)

---

<a id="article-frames-eligible-for-eviction-by-camerapipe-when-imagereader-reaches-capacity"></a>

## 6. Frames Eligible for Eviction by CameraPipe When ImageReader Reaches Capacity

_CameraX · AndroidX · Camera2 Pipe · ImageReader / FrameBuffer_

Even with capacity in individual buffers, if the app and multiple buffers share open references, ImageReader can hit its limit and continuously drop new incoming frames.

### Camera HAL/Driver perspective: what it means

When frames are dropped, inspect both HAL output and the count of images retained by the app. This is a buffer management change in CameraPipe; library distribution and device adoption remain unconfirmed.


![](../../../assets/images/fallback/android.svg)


A change merged into AndroidX on December 3 KST modified how incoming frames are handled on repeating streams. Previously, buffer cleanups were triggered around explicit capture requests. While only repeating requests were actively running, the aggregate number of images held across multiple consumers could reach maxImages, leaving existing frames cached and causing new images to be discarded.

Now, if ImageReaderImageSource is active and memory quota permits, the pipeline invokes onOverCapacity to check whether capacity can be freed when a new image exceeds limits. It searches for older frames in the AVAILABLE state on that stream. Frames in the PENDING state and images still referenced by the app are skipped. If an app reference remains, releasing the buffer reference alone does not free up a slot.

### Checking Image Retention

Compare repeating stream behavior when an app closes images immediately versus retaining a subset. Record the time the app closes images once capacity is reached, the frame numbers removed from the buffer, and the arrival timestamp of the next image. If no eligible frames can be returned or cleanup fails, newly arriving images will still be dropped.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraPipe Frame Return Conditions](https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959)


## What to watch next

- P1 · Compare camera test lists and passing criteria between existing test packages and CTS/VTS 17.2 R1.
- P1 · Cross-check final capture request AE and flash values when using torch alongside Low Light Boost.
- P1 · On Samsung devices during 10-bit HDR recording, test varying preview aspect ratios and unbinding preview to compare repeating request errors.
- P1 · When ImageReader capacity is reached, compare app image release timestamps against next frame arrival timestamps.
- P2 · Correlate HAL buffer handover timestamps with display presentation timestamps in Perfetto.

## Further reading

- [Do Preview Settings Persist After Querying Extensions Support?](<https://android.googlesource.com/superprojects/androidx/+/f7e0c5a3e0b78f9e6a9c3789b77fe716b25c9af4>) — AndroidX (2026-12-02) · CameraX's mock session configuration now preserves extension settings and physical camera IDs, removing the behavior that reapplied configurations to the active camera during queries. Call isSessionConfigSupported() repeatedly with preview running to compare settings and frame intervals before and after. A supported response alone does not guarantee successful session creation.
- [Sequence of FrameGraphSession Teardown and 3A Wait Release](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4473556>) — AndroidX (2026-12-03) · CameraPipe clears frame buffers before resetting 3A state when closing a session. If no repeating request is active, it skips submitting an autofocus trigger. Calling abort() clears repeating request state and marks pending 3A results as SUBMIT_CANCELLED. Check whether pending waits from previous requests linger when aborting and immediately reopening a session.
- [Querying Supported Color Spaces by Dynamic Range in CameraX](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456730>) — AndroidX (2026-12-02) · Camera2 implementation of getSupportedColorSpaces() applies both device color space profiles and CameraX compatibility conditions. Below API 34 or when profiles are absent, it returns sRGB if SDR is in the matching range, and an empty set otherwise. PhysicalCameraInfoAdapter throws UnsupportedOperationException, requiring distinguishing empty results from exceptions.

## References

- [Android 17 QPR2 Public Release Announcement](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [Physical Camera ID Return Conditions](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)
- [SurfaceView API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API Differences](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)
- [CTS 17.2 R1 Tag](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1)
- [VTS 17.2 R1 Tag](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1)
- [CTS and CTS Verifier Downloads](https://source.android.com/docs/compatibility/cts/downloads)
- [CTS Verifier Host Requirements](https://source.android.com/docs/whatsnew/android-17-release)
- [CTS Camera Module](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp)
- [VTS Camera Provider Module](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp)
- [CameraX Flash Request Fix](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)
- [Samsung HDR Repeating Request Workaround Conditions](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356)
- [CameraPipe Frame Return Conditions](https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959)
