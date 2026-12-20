# 2026 W47 (11.16 ~ 11.22)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This week's newsletter covers key upper-framework updates, including the CameraX 1.7.0 release and Camera2 Pipe 3A control changes. In particular, CameraX 1.7.0 stabilizes Camera2Interop V2 to support direct physical camera binding. Workarounds such as disabling ZSL on Samsung SM-F971 and excluding physical cameras on OPPO Find N3 Flip highlight HAL and driver-level issues occurring on specific devices. Additionally, we cover changes that suspend the encoder input surface before video recording starts to prevent frame collisions.

- [CameraX 1.7.0 release stabilizes Camera2Interop V2 and enables direct physical camera binding](#article-camerax-1-7-0-release-stabilizes-camera2interop-v2-and-enables-direct-physical-c) · CameraX · AndroidX

  While this is not a direct HAL change, the upper framework now binds UseCase instances directly to physical streams under a logical camera. Teams should proactively verify that vendor pipelines properly configure per-physical-camera OutputConfiguration and return metadata without omissions.

- [Camera2 Pipe 3A control updates immediately return SUBMIT_FAILED for unsupported modes](#article-camera2-pipe-3a-control-updates-immediately-return-submit-failed-for-unsupported) · AndroidX

  While this does not change the HAL or driver contract directly, the upper framework now strictly compares requests against 3A capabilities declared in CameraMetadata. Declaring supported modes incorrectly in CameraCharacteristics will cause 3A control to fail immediately in upper apps, making vendor tag and static metadata consistency critical to verify.

- [CameraX disables ZSL on Samsung SM-F971 to prevent freezes during physical lens zoom transitions](#article-camerax-disables-zsl-on-samsung-sm-f971-to-prevent-freezes-during-physical-lens-) · AndroidX

  This highlights a conflict between vendor HAL reprocessing streams and multi-camera SAT transition logic. Teams should inspect HAL driver buffer management to ensure the vendor HAL does not drop frame result callbacks or hang during flushes when switching physical lenses in reprocessing sessions.

- [CameraX hides physical camera IDs on OPPO Find N3 Flip to resolve freezes with specific lenses](#article-camerax-hides-physical-camera-ids-on-oppo-find-n3-flip-to-resolve-freezes-with-s) · AndroidX

  This demonstrates that vendor HAL streaming nodes and session flush logic can deadlock when configuring streams for specific physical sensors under a logical camera. Vendor HAL development teams must carefully review session teardown sequences and watchdog timeout points during physical stream branching.

- [Encoder input surface suspension prevents frame collisions before video recording starts](#article-encoder-input-surface-suspension-prevents-frame-collisions-before-video-recordin) · AndroidX

  While this is not an interface change to Camera HAL itself, it is an important synchronization improvement in the downstream path where camera frame buffers pass through Surface to the video encoder. It clarifies how dropping frames prior to codec startup affects pipelines pushing frames to encoder surfaces.




<a id="article-camerax-1-7-0-release-stabilizes-camera2interop-v2-and-enables-direct-physical-c"></a>

## 2. CameraX 1.7.0 release stabilizes Camera2Interop V2 and enables direct physical camera binding

_CameraX · AndroidX · Android Developers Latest Updates_

CameraX 1.7.0 has been officially released, making Camera2Interop V2 stable by default. Developers can now directly select and bind physical cameras from the upper-level app interface without additional opt-in steps.

### Camera HAL/Driver perspective: what it means

While this is not a direct HAL change, the upper framework now binds UseCase instances directly to physical streams under a logical camera. Teams should proactively verify that vendor pipelines properly configure per-physical-camera OutputConfiguration and return metadata without omissions.


![CameraX 1.7.0 release: Camera2Interop V2 stabilization and physical camera binding support](https://developer.android.com/static/images/social/android-developers.png)

_Image: [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)_


Google released CameraX 1.7.0 on November 18, 2026, overhauling interoperability between the upper framework and lower-level Camera2. In this version, Camera2Interop V2, which was previously experimental, is now stabilized and provided by default without requiring an explicit opt-in.

The redesigned interface introduces ImageWrapper and ImagePlane with a non-nullable ByteBuffer. ImageProxy and ImageProxy.PlaneProxy implement these wrapper specifications, and testing utilities such as FakeImage and FakeCameraCharacteristics are also provided.

Major changes have also been applied to multi-camera control paths. Developers can call CameraInfo.getPhysicalCameraInfos to obtain a CameraSelector dedicated to a physical camera and bind individual UseCase instances directly to specific physical sensors. Querying getCameraInfo with that selector returns the actual physical camera information rather than the logical camera.

For 3A control, lock modes have been added to FocusMeteringAction. Developers can specify whether to lock FLAG_AE and FLAG_AWB or use FLAG_AF to update metering areas while maintaining continuous auto-focus. NightModeIndicator for identifying low-light environments and collision avoidance logic between torch and low-light boost are also officially included.

This change operates at the framework layer within the Jetpack CameraX library. While the underlying Camera HAL3 interface specification itself has not changed, interactions must be monitored carefully because physical stream splits and 3A metadata combinations requested by apps map directly to vendor HAL behavior.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)

---

<a id="article-camera2-pipe-3a-control-updates-immediately-return-submit-failed-for-unsupported"></a>

## 3. Camera2 Pipe 3A control updates immediately return SUBMIT_FAILED for unsupported modes

_AndroidX · AndroidX Gerrit Camera_

When a camera app requests auto exposure or focus modes not supported by the device, the call now fails immediately rather than lingering in internal queues. The AndroidX Camera2 Pipe library has merged a validation branch to block unnecessary requests before they reach lower layers.

### Camera HAL/Driver perspective: what it means

While this does not change the HAL or driver contract directly, the upper framework now strictly compares requests against 3A capabilities declared in CameraMetadata. Declaring supported modes incorrectly in CameraCharacteristics will cause 3A control to fail immediately in upper apps, making vendor tag and static metadata consistency critical to verify.


![](../../../assets/images/fallback/newsletter-default.svg)


When a camera app requests 3A modes not supported by vendor hardware, pipeline latency or unpredictable behavior can occur. Merged into the AndroidX androidx-main branch on November 19, 2026, Change 4439488 filters out these invalid requests at the entry point.

Previously, unsupported modes could still be forwarded to repeating request queues or lower framework layers. This patch adds an areModesSupported check at the start of the lock3A, submit3A, and update3A methods in Controller3A. If the requested AE, AF, AWB, Flash, or Control mode is not present in the supported lists from CameraMetadata, the call immediately returns a SUBMIT_FAILED result.

The existing 3A state remains unchanged. Additionally, the check logs a warning for each unsupported item so developers can immediately identify which mode conflicted with device specifications during debugging.

### Field diagnosis and verification methods

If 3A locking or parameter updates fail on a specific device, developers can check warning messages in logcat filtered by Log.TAG. An Unsupported aeMode or Unsupported afMode log indicates that the app sent a request outside the capabilities listed in CameraCharacteristics.

This change is currently merged into the AndroidX source tree. Its deployment in official library release artifacts or individual commercial device builds requires separate verification through subsequent release cycles.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Check if 3A modes are supported in Controller3A - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488)

---

<a id="article-camerax-disables-zsl-on-samsung-sm-f971-to-prevent-freezes-during-physical-lens-"></a>

## 4. CameraX disables ZSL on Samsung SM-F971 to prevent freezes during physical lens zoom transitions

_AndroidX · AndroidX Gerrit Camera_

Zero Shutter Lag has been disabled on Samsung SM-F971 devices to prevent camera screen freezes when switching zoom levels. This works around an issue where vendor pipeline callbacks dropped during reprocessing sessions.

### Camera HAL/Driver perspective: what it means

This highlights a conflict between vendor HAL reprocessing streams and multi-camera SAT transition logic. Teams should inspect HAL driver buffer management to ensure the vendor HAL does not drop frame result callbacks or hang during flushes when switching physical lenses in reprocessing sessions.


![](../../../assets/images/fallback/newsletter-default.svg)


When capturing photos while switching between multiple physical lenses, mismatched reprocessing buffer management can stall the entire pipeline. Merged on November 17, 2026, an AndroidX change (Change 4441195) addresses a zoom transition freeze discovered on the Samsung SM-F971U1.

On this device, switching zoom ratios across physical lenses inside a session configured for PRIVATE reprocessing ZSL caused the CamX SAT pipeline to hang. For instance, when transitioning from the 0.6× ultra-wide to the 2.0× telephoto lens, the system failed to deliver TotalCaptureResult for the new repeating request, causing the asynchronous setZoomRatio task to time out.

According to the commit message, standard non-ZSL sessions handled all zoom transitions and captures normally without delays. Consequently, the development team added the SM-F971 model prefix to the target list of ZslDisablerQuirk. ImageCapture on this device now switches to standard still capture instead of ZSL.

### Field diagnosis and deployment scope

If the screen freezes and times out during zoom adjustments on a specific device, developers can check existing logs for TotalCaptureResult deliveries and ZSL activation status to isolate the cause. If forcing standard capture mode eliminates the freeze, a collision in the ZSL reprocessing pipeline is likely responsible. You can confirm whether the workaround is active by querying CameraInfo.isZslSupported to see if it returns false.

This patch is a source code modification merged into AndroidX Gerrit. Inclusion in official library releases and commercial device firmware builds must be verified separately.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Disable ZSL on Samsung SM-F971 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4441195)

---

<a id="article-camerax-hides-physical-camera-ids-on-oppo-find-n3-flip-to-resolve-freezes-with-s"></a>

## 5. CameraX hides physical camera IDs on OPPO Find N3 Flip to resolve freezes with specific lenses

_AndroidX · AndroidX Gerrit Camera_

A crash where the camera service terminated when opening streams targeting specific physical cameras on the OPPO Find N3 Flip has been resolved. A patch was merged to exclude those physical camera IDs from the library's exposure list.

### Camera HAL/Driver perspective: what it means

This demonstrates that vendor HAL streaming nodes and session flush logic can deadlock when configuring streams for specific physical sensors under a logical camera. Vendor HAL development teams must carefully review session teardown sequences and watchdog timeout points during physical stream branching.


![](../../../assets/images/fallback/android.svg)


On multi-camera devices, configuring a direct stream to a specific secondary lens can cause vendor drivers to enter unexpected deadlocks. Merged on November 17, 2026, AndroidX Change 4440995 introduces measures to ensure stability on the OPPO Find N3 Flip.

On the OPPO PHT110 model using the MediaTek mt6985 platform, issues occurred when physical camera ID 2 or 3 under rear logical camera ID 0 was targeted in OutputConfiguration. Hangs occurred during vendor HAL P2StreamingNode frame capture and BasicSession flush cleanup. This triggered camerahalserver and cameraserver watchdogs, leading to fatal crashes and disconnected camera connections.

Developers added PHT110 along with excluded physical IDs 2 and 3 to ExcludePhysicalCameraIdQuirk. After applying the patch, calling CameraInfo.getPhysicalCameraInfos completely hides those physical cameras from the returned list.

### Field diagnosis and verification methods

If opening a physical camera stream on a device produces ERROR_CAMERA_DEVICE or CAMERA_DISCONNECTED, developers can compare camerahalserver watchdog logs with BasicSession flush timeout records in logcat to identify the cause. Correct application of the workaround can be confirmed by verifying that physical IDs 2 and 3 are absent from the CameraInfo.getPhysicalCameraInfos return list.

This fix is currently merged source code in AndroidX Gerrit. Deployment in official system updates from the device manufacturer or app Jetpack library release builds must be verified separately.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Exclude OPPO PHT110 physical camera IDs 2 and 3 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4440995)

---

<a id="article-encoder-input-surface-suspension-prevents-frame-collisions-before-video-recordin"></a>

## 6. Encoder input surface suspension prevents frame collisions before video recording starts

_AndroidX · AndroidX Gerrit Camera_

Passing camera buffers to an encoder before recording begins can cause errors at video start. The AndroidX Video library has changed its behavior to safely discard incoming frames until the encoder starts.

### Camera HAL/Driver perspective: what it means

While this is not an interface change to Camera HAL itself, it is an important synchronization improvement in the downstream path where camera frame buffers pass through Surface to the video encoder. It clarifies how dropping frames prior to codec startup affects pipelines pushing frames to encoder surfaces.


![](../../../assets/images/fallback/android.svg)


When camera preview and recording pipelines run simultaneously, timing mismatches between encoder startup and frame transmission can cause issues during codec initialization. Merged on November 20, 2026, AndroidX Change 4400407 corrects this synchronization defect.

Previously, EncoderImpl pre-configured MediaCodec and waited with a persistent input surface attached. However, the upper-level Recorder marked the video stream active before initializing the audio device and calling start. As a result, camera frames rendered while the codec was still in the configured state accumulated in GraphicBufferSource.

These frames were immediately submitted inside MediaCodec.start and processed before CCodecBufferChannel completed output buffer pool initialization, leading to unstable states.

To resolve this on API 29 and higher, the MediaFormat.KEY_CREATE_INPUT_SURFACE_SUSPENDED flag is set to 1. While the codec prepares, the persistent input surface automatically discards incoming camera frames. Immediately after mMediaCodec.start completes, the suspended state is cleared to begin normal encoding.

### Field diagnosis and verification methods

If encoder errors or first-frame collisions are suspected right after entering video recording, checking the presentationTimeUs of the first encoded output is an effective diagnostic method. Developers can observe whether frames with timestamps prior to the start time are dropped rather than fed into the encoder, ensuring keyframes generate properly from the recording start point.

This fix represents code merged into AndroidX Gerrit. The related bug details cited in the commit were not directly accessible, and deployment in released libraries or final commercial device builds requires separate verification.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Suspend video encoder input surface until start - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4400407)


## References

- [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)
- [Check if 3A modes are supported in Controller3A - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488)
- [Disable ZSL on Samsung SM-F971 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4441195)
- [Exclude OPPO PHT110 physical camera IDs 2 and 3 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4440995)
- [Suspend video encoder input surface until start - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4400407)
