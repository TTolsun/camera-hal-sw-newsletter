# 2026 W47 (11.16 ~ 11.22)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This week's newsletter covers important framework-level updates, including the CameraX 1.7.0 release and changes to Camera2 Pipe 3A control. In particular, CameraX 1.7.0 stabilizes Camera2Interop V2 to support direct binding to physical cameras. Samsung SM-F971 ZSL disabling and OPPO Find N3 Flip physical camera exposure exclusion show HAL- and driver-level issues encountered on specific devices. In addition, we cover suspending the encoder input surface before video recording starts to prevent frame collisions.

- [CameraX 1.7.0 release: Camera2Interop V2 stabilized and direct physical camera binding supported](#article-camerax-1-7-0-release-camera2interop-v2-stabilized-and-direct-physical-camera-bi) · CameraX · AndroidX

  While not a direct HAL modification, the higher-level framework now begins attaching UseCase instances directly to physical streams under a logical camera. Vendor pipeline teams must verify in advance that physical camera OutputConfiguration setup and metadata return paths do not encounter missing entries.

- [Camera2 Pipe 3A control update: Unsupported modes return SUBMIT_FAILED immediately upon request](#article-camera2-pipe-3a-control-update-unsupported-modes-return-submit-failed-immediatel) · AndroidX

  Although this is not a contract change in the HAL or driver itself, the higher-level framework strictly validates requests against 3A capabilities declared in CameraMetadata. Declaring incorrect supported modes in CameraCharacteristics will cause 3A control to fail immediately in higher-level applications, making it essential to verify vendor tag and static metadata consistency.

- [CameraX disables ZSL on Samsung SM-F971 to prevent freezes during physical lens zoom switches](#article-camerax-disables-zsl-on-samsung-sm-f971-to-prevent-freezes-during-physical-lens-) · AndroidX

  This highlights a collision between reprocessing streams inside a vendor HAL and multi-camera SAT transition logic. HAL driver buffer management must be reviewed to ensure the vendor HAL does not drop frame result callbacks or stall during flushes when switching physical lenses in reprocessing sessions.

- [CameraX hides physical camera IDs on OPPO Find N3 Flip to resolve freezes with specific lens targets](#article-camerax-hides-physical-camera-ids-on-oppo-find-n3-flip-to-resolve-freezes-with-s) · AndroidX

  This case illustrates that vendor HAL streaming nodes and session flush logic can deadlock when configuring streams for specific physical sensors under a logical camera. Vendor HAL development teams must carefully inspect session teardown sequences and watchdog timeout triggers during physical stream branching.

- [Preventing frame collisions before video recording starts: Encoder input surface suspended](#article-preventing-frame-collisions-before-video-recording-starts-encoder-input-surface-) · AndroidX

  While not a Camera HAL interface change, this represents an important synchronization improvement in the downstream path where camera frame buffers pass through Surface into the video encoder. It clarifies how dropping frames prior to codec startup affects camera pipelines pushing frames into encoder surfaces.




<a id="article-camerax-1-7-0-release-camera2interop-v2-stabilized-and-direct-physical-camera-bi"></a>

## 2. CameraX 1.7.0 release: Camera2Interop V2 stabilized and direct physical camera binding supported

_CameraX · AndroidX · Android Developers Latest Updates_

CameraX 1.7.0 has been officially released, transitioning Camera2Interop V2 to a default stabilized state. Developers can now directly select and bind physical cameras through the higher-level application interface without an additional opt-in.

### Camera HAL/Driver perspective: what it means

While not a direct HAL modification, the higher-level framework now begins attaching UseCase instances directly to physical streams under a logical camera. Vendor pipeline teams must verify in advance that physical camera OutputConfiguration setup and metadata return paths do not encounter missing entries.


![CameraX 1.7.0 release: Camera2Interop V2 stabilization and direct physical camera binding support](https://developer.android.com/static/images/social/android-developers.png)

_Image: [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)_


Google distributed the CameraX 1.7.0 release on November 18, 2026, overhauling interoperability between the higher-level framework and the underlying Camera2. In this release, Camera2Interop V2, which was previously experimental, is stabilized and provided by default without requiring an opt-in.

The redesigned interface introduces ImageWrapper and ImagePlane with a non-nullable ByteBuffer. ImageProxy and ImageProxy.PlaneProxy implement this wrapper specification, and testing objects such as FakeImage and FakeCameraCharacteristics are also provided.

Major changes also apply to the multi-camera control path. Developers can obtain a CameraSelector dedicated to a physical camera by calling CameraInfo.getPhysicalCameraInfos and bind individual UseCase instances directly to specific physical sensors. When querying getCameraInfo using that selector, information for the actual physical camera is returned instead of the logical camera.

For 3A control, locking modes have been added to FocusMeteringAction. Developers can specify distinct behaviors: locking FLAG_AE and FLAG_AWB, or updating only the metering area via FLAG_AF while preserving continuous autofocus mode. In addition, NightModeIndicator for identifying low-light environments and conflict prevention logic between torch and low-light boost are officially included.

This change represents framework-layer behavior within the Jetpack CameraX library. The underlying Camera HAL3 interface specification itself remains unchanged, but interactions require close observation because physical stream branching and 3A metadata combinations requested by the application connect directly to the vendor HAL.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)

---

<a id="article-camera2-pipe-3a-control-update-unsupported-modes-return-submit-failed-immediatel"></a>

## 3. Camera2 Pipe 3A control update: Unsupported modes return SUBMIT_FAILED immediately upon request

_AndroidX · AndroidX Gerrit Camera_

When a camera app requests auto-exposure or focus modes unsupported by a device, the pipeline now fails immediately instead of lingering in internal queues. The AndroidX Camera2 Pipe library merged validation branching to intercept unnecessary requests before they reach the lower stack.

### Camera HAL/Driver perspective: what it means

Although this is not a contract change in the HAL or driver itself, the higher-level framework strictly validates requests against 3A capabilities declared in CameraMetadata. Declaring incorrect supported modes in CameraCharacteristics will cause 3A control to fail immediately in higher-level applications, making it essential to verify vendor tag and static metadata consistency.


![](../../../assets/images/fallback/newsletter-default.svg)


When a camera app requests 3A modes that vendor hardware does not support, latency or unpredictable behavior can occur inside the pipeline. A change merged into the AndroidX androidx-main branch on November 19, 2026 (Change 4439488) filters out these invalid requests at the entry point.

Before this fix, unsupported modes risked being passed down to repeating request queues or underlying frameworks. This patch adds an areModesSupported check at the start of the lock3A, submit3A, and update3A methods in Controller3A. If the requested AE, AF, AWB, Flash, or Control mode is not present in the supported list of CameraMetadata, the method immediately returns a SUBMIT_FAILED result.

The existing 3A state remains unchanged. In addition, the validation function writes a warning log for each unsupported item so that developers can check which mode deviated from device specifications during debugging.

### Field diagnostics and verification methods

If 3A locking or parameter updates fail on a specific device, developers should first check logcat warning messages by filtering for Log.TAG. If an Unsupported aeMode or Unsupported afMode log entry appears, the application sent a request outside the supported list in CameraCharacteristics.

This change is currently merged into the AndroidX source tree. Its deployment in official library release artifacts and inclusion in individual product device builds require separate confirmation across release processes.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Check if 3A modes are supported in Controller3A - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488)

---

<a id="article-camerax-disables-zsl-on-samsung-sm-f971-to-prevent-freezes-during-physical-lens-"></a>

## 4. CameraX disables ZSL on Samsung SM-F971 to prevent freezes during physical lens zoom switches

_AndroidX · AndroidX Gerrit Camera_

Zero Shutter Lag has been disabled on Samsung SM-F971 devices to prevent viewfinder freezes when switching camera zoom. This bypasses an issue where vendor pipeline callbacks stalled during reprocessing sessions.

### Camera HAL/Driver perspective: what it means

This highlights a collision between reprocessing streams inside a vendor HAL and multi-camera SAT transition logic. HAL driver buffer management must be reviewed to ensure the vendor HAL does not drop frame result callbacks or stall during flushes when switching physical lenses in reprocessing sessions.


![](../../../assets/images/fallback/newsletter-default.svg)


When capturing photos while switching between multiple physical lenses, mismatched reprocessing buffer management can cause the entire pipeline to stall. An AndroidX change merged on November 17, 2026 (Change 4441195) addresses a zoom switching stall observed on the Samsung SM-F971U1.

On this device, switching zoom ratios across physical lenses while configured with a PRIVATE reprocessing ZSL session caused the CamX SAT pipeline to stall. For example, switching from 0.6× wide to 2.0× telephoto resulted in TotalCaptureResult not being delivered for the new repeating request, causing asynchronous setZoomRatio operations to time out.

According to the original commit, standard non-ZSL sessions handled all zoom switches and captures without delay. Consequently, the development team added the SM-F971 model prefix to the target list of ZslDisablerQuirk. ImageCapture on this device now switches to the standard still capture path instead of ZSL.

### Field diagnostics and scope limitations

If a screen freeze and timeout occur during zoom adjustments on a specific device, engineers can inspect existing logs to confirm whether TotalCaptureResult was delivered and check the ZSL active state to identify the cause. If forcing standard capture mode eliminates the freeze, a collision in the ZSL reprocessing pipeline is likely. Applying the workaround can be verified by checking whether CameraInfo.isZslSupported returns false.

This patch is a source code modification merged into AndroidX Gerrit. Inclusion in official library releases and commercial firmware builds on actual devices must be verified separately.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Disable ZSL on Samsung SM-F971 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4441195)

---

<a id="article-camerax-hides-physical-camera-ids-on-oppo-find-n3-flip-to-resolve-freezes-with-s"></a>

## 5. CameraX hides physical camera IDs on OPPO Find N3 Flip to resolve freezes with specific lens targets

_AndroidX · AndroidX Gerrit Camera_

An issue where the camera service terminated abruptly when opening streams targeting specific physical cameras on the OPPO Find N3 Flip has been resolved. A patch was merged to exclude these physical lens IDs from the exposed list at the library level.

### Camera HAL/Driver perspective: what it means

This case illustrates that vendor HAL streaming nodes and session flush logic can deadlock when configuring streams for specific physical sensors under a logical camera. Vendor HAL development teams must carefully inspect session teardown sequences and watchdog timeout triggers during physical stream branching.


![](../../../assets/images/fallback/android.svg)


On multi-camera devices, vendor drivers can enter unexpected deadlocks when applications configure streams directly with specific auxiliary lenses. An AndroidX change merged on November 17, 2026 (Change 4440995) addresses stability on the OPPO Find N3 Flip.

On the OPPO PHT110 model using the MediaTek mt6985 platform, targeting physical camera ID 2 or 3 under logical rear camera ID 0 in OutputConfiguration caused issues. Freezes occurred during P2StreamingNode frame capture and BasicSession flush cleanup within the vendor HAL. This led to camerahalserver and cameraserver watchdog timeouts, culminating in fatal camera disconnections.

The development team added the PHT110 model and target exclusion IDs 2 and 3 to ExcludePhysicalCameraIdQuirk. After applying the patch, calling CameraInfo.getPhysicalCameraInfos completely hides these physical camera entries from the returned list.

### Field diagnostics and verification methods

If ERROR_CAMERA_DEVICE or CAMERA_DISCONNECTED occurs when opening physical camera streams on the device, engineers can verify the cause in logcat by correlating camerahalserver watchdog logs with BasicSession flush timeout records. Applying the workaround can be confirmed by verifying that physical IDs 2 and 3 are absent from the list returned by CameraInfo.getPhysicalCameraInfos.

This fix is a source code modification merged into AndroidX Gerrit. Deployment in official manufacturer system updates or application Jetpack release builds must be verified separately.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Exclude OPPO PHT110 physical camera IDs 2 and 3 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4440995)

---

<a id="article-preventing-frame-collisions-before-video-recording-starts-encoder-input-surface-"></a>

## 6. Preventing frame collisions before video recording starts: Encoder input surface suspended

_AndroidX · AndroidX Gerrit Camera_

Delivering camera buffers to the encoder before the recording button takes effect can cause errors at the start of video recording. The AndroidX Video library has changed its behavior to safely drop frames arriving before the encoder starts.

### Camera HAL/Driver perspective: what it means

While not a Camera HAL interface change, this represents an important synchronization improvement in the downstream path where camera frame buffers pass through Surface into the video encoder. It clarifies how dropping frames prior to codec startup affects camera pipelines pushing frames into encoder surfaces.


![](../../../assets/images/fallback/android.svg)


When camera preview and recording pipelines run simultaneously, mismatched timing between encoder startup and frame submission can cause problems during codec initialization. An AndroidX change merged on November 20, 2026 (Change 4400407) corrects this synchronization defect.

Previously, EncoderImpl configured MediaCodec in advance and stood by with a persistent input surface connected. However, the higher-level Recorder marked the video stream active before initializing audio devices and calling start. As a result, frames rendered by the camera accumulated in GraphicBufferSource while the codec remained in the configured state.

These frames were submitted immediately inside MediaCodec.start and processed before CCodecBufferChannel finished initializing its output buffer pool, creating an unstable state.

To resolve this on API 29 and above, the MediaFormat.KEY_CREATE_INPUT_SURFACE_SUSPENDED flag is set to 1. While the codec prepares, the persistent input surface automatically discards incoming camera frames. The suspended state is then cleared immediately after mMediaCodec.start completes, allowing normal encoding to begin.

### Field diagnostics and verification methods

If encoder errors or initial frame collisions are suspected immediately upon starting video recording, inspecting the presentationTimeUs of the first encoded output is an effective check. Engineers should observe whether frames with timestamps prior to recording start are discarded rather than entering the encoder, confirming that generation proceeds cleanly from a key frame produced after start.

This fix is a code change merged into AndroidX Gerrit. Related bug details mentioned in the commit were not directly accessible, and its inclusion in published libraries and commercial device builds requires separate verification.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Suspend video encoder input surface until start - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4400407)


## References

- [CameraX Release Notes - CameraX 1.7.0](https://developer.android.com/jetpack/androidx/releases/camera#1.7.0)
- [Check if 3A modes are supported in Controller3A - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4439488)
- [Disable ZSL on Samsung SM-F971 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4441195)
- [Exclude OPPO PHT110 physical camera IDs 2 and 3 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4440995)
- [Suspend video encoder input surface until start - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4400407)
