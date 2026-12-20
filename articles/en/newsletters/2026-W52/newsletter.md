# 2026 W51 (12.14 ~ 12.20)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This week, we look at how CameraX 1.8.0-alpha01 fixes stale DNG metadata in consecutive RAW captures and how CameraX handles color distortion in direct UHD SDR recordings. We also follow per-camera settings through Camera2Pipe and examine why a late Preview callback could crash an app during CameraPipe.shutdown(). Finally, Perfetto v60.0 makes TraceBufferV2 the default to prevent missing and duplicate events in long traces.

- [Why consecutive RAW captures reused the first shot’s DNG metadata](#article-why-consecutive-raw-captures-reused-the-first-shot-s-dng-metadata) · CameraX · AndroidX

  If DNG files keep the first shot’s metadata during a RAW burst, check how CameraX packages the files before investigating HAL output.

- [How Camera2Pipe applies per-camera settings in a multi-camera request](#article-how-camera2pipe-applies-per-camera-settings-in-a-multi-camera-request) · CameraX · AndroidX

  On API 28 or higher, check the debug logs for the target physical camera IDs and parameter maps. If a warning says the settings were ignored, check for a reprocessing request first. Verify separately whether the library release includes the change.

- [Preventing crashes from late Preview callbacks during session shutdown](#article-preventing-crashes-from-late-preview-callbacks-during-session-shutdown) · CameraX · AndroidX

  On API 31 through 33, check Logcat when closing extension sessions. A late callback should trigger a warning about a dropped task instead of crashing the app.

- [How Perfetto v60 fixes missing and duplicate events with TraceBufferV2](#article-how-perfetto-v60-fixes-missing-and-duplicate-events-with-tracebufferv2)

  Check when the anomaly appears. A source can go missing during file writes, while an event can appear twice after the ring buffer wraps.

- [Why direct UHD SDR recordings could carry the wrong BT.2020 tag](#article-why-direct-uhd-sdr-recordings-could-carry-the-wrong-bt-2020-tag) · CameraX · AndroidX

  If colors look wrong in a direct UHD SDR recording, first check whether the camera HAL sets the data space on output buffers.




<a id="article-why-consecutive-raw-captures-reused-the-first-shot-s-dng-metadata"></a>

## 2. Why consecutive RAW captures reused the first shot’s DNG metadata

_CameraX · AndroidX · AndroidX CameraX 1.8.0-alpha01 Release Notes_

When taking consecutive RAW photos with the same ImageCapture instance, the second and subsequent DNG files retained the timestamp, exposure time, ISO, and white balance from the first capture. CameraX 1.8.0-alpha01 fixes this defect, where consecutive capture metadata remained frozen at initial values even after lighting or framing changed.

### Camera HAL/Driver perspective: what it means

If DNG files keep the first shot’s metadata during a RAW burst, check how CameraX packages the files before investigating HAL output.


![Fix for DNG defect where metadata froze to the first frame during consecutive RAW captures](https://developer.android.com/static/images/social/android-developers.png)

_Image: [CameraX Release Notes](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)_


In the camera pipeline, ImageCapture binds to a session once and processes sequential capture requests. A defect in the pipeline copied the first frame's exposure and sensitivity values into subsequent DNG file headers instead of repopulating them for each capture. Starting from the second frame, the saved files retained the first image's values rather than reflecting the sensor's measured exposure time, sensitivity, or white balance.

The CameraX 1.8.0-alpha01 release updates the consecutive RAW capture path for a single ImageCapture instance. Each frame's result metadata is now packaged independently into its corresponding DNG file header. This change is a library-level fix confined to consecutive RAW captures on the same instance, and it does not alter the Android OS framework or the camera HAL interface.

When encountering unchanged EXIF tags in DNG files during burst capture tests, verify the CameraX library version linked to the app before diagnosing lower-level drivers or HAL outputs. Projects must update their dependencies to version 1.8.0-alpha01 or later to apply the fix.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraX 1.8.0-alpha01 – DNG metadata from consecutive RAW captures](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)

---

<a id="article-how-camera2pipe-applies-per-camera-settings-in-a-multi-camera-request"></a>

## 3. How Camera2Pipe applies per-camera settings in a multi-camera request

_CameraX · AndroidX · AOSP Gerrit Change 4520836 (androidx-main)_

In a multi-camera setup, settings for individual physical cameras could fail to reach the request builder. Camera2Pipe has merged a change for API 28 and higher that applies logical camera settings first, followed by overrides for each physical camera.

### Camera HAL/Driver perspective: what it means

On API 28 or higher, check the debug logs for the target physical camera IDs and parameter maps. If a warning says the settings were ignored, check for a reprocessing request first. Verify separately whether the library release includes the change.


![](../../../assets/images/fallback/android.svg)


Physical sensor keys are dedicated control values set in a capture request to deliver distinct shooting settings, such as exposure or focus, to individual physical lenses in a multi-camera setup. When multiple lenses such as wide and telephoto are grouped into a single logical camera device, these keys apply independent configurations to specific physical lenses alongside shared camera settings.

The existing Camera2Pipe pipeline lacked an adequate path for routing these individual parameters. This patch introduces an Api28Compat wrapper that passes a set of physical camera IDs to CameraDevice.createCaptureRequest and applies individual physical configurations via CaptureRequest.Builder.setPhysicalCameraKey. When physical sensor outputs are configured in the stream graph, the pipeline creates a multi-argument builder that populates logical keys first and then overwrites them with physical sensor keys.

The patch also establishes clear handling for exceptions. For reprocessing requests or environments below API 28, the pipeline cannot apply physical CaptureRequest keys. It logs a warning and ignores them. Standard requests without physical parameters retain the existing single-argument creation path to avoid unnecessary overhead.

This change is currently verified only as merged source code in the AndroidX open-source main branch. Its inclusion in a published library version or commercial device production build is not confirmed. When verifying a multi-camera pipeline that requires individual physical lens controls, a suggested check is to configure physical outputs on API 28 or higher and confirm whether the target physical camera identifiers and parameter maps appear in the request builder debug logs. If physical parameters are specified but ignored with a warning log, or if the request falls back to the single-argument path, verify whether the request is a reprocessing request or check the platform version first. This suggested verification procedure is based on the source code and does not represent test results on commercial devices.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Add physical parameter support to Camera2 requests - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836)

---

<a id="article-preventing-crashes-from-late-preview-callbacks-during-session-shutdown"></a>

## 4. Preventing crashes from late Preview callbacks during session shutdown

_CameraX · AndroidX · AOSP Gerrit Change 4407417 (androidx-main)_

Apps crashed unexpectedly on devices running API 31 through 33 when cleaning up extension sessions during CameraPipe.shutdown() calls. The crash occurred because delayed PreviewRequestHandler callbacks from internal framework threads were delivered to an already stopped pipeline executor.

### Camera HAL/Driver perspective: what it means

On API 31 through 33, check Logcat when closing extension sessions. A late callback should trigger a warning about a dropped task instead of crashing the app.


![](../../../assets/images/fallback/android.svg)


HandlerExecutor delivers asynchronous tasks to an Android handler thread for execution. If a new task arrives after the thread has already stopped, the executor cannot enqueue it, and Handler.post() returns false. The previous implementation threw a RejectedExecutionException when encountering this false return value. Because the calling framework thread did not catch this exception, it led to an abnormal process termination.

The root cause stemmed from differences in internal thread lifecycles across specific Android versions. On API 31 through 33, CameraExtensionSessionImpl runs its own HandlerThread. After the camera and extension sessions closed, CameraPipe's management thread stopped first. A crash occurred when the framework thread passed a delayed Preview callback that was still being processed asynchronously to the already stopped executor.

This patch changes the behavior so that when Handler.post() fails, HandlerExecutor logs a warning and discards the task instead of throwing an exception. The HandlerExecutorTest.kt unit test verifies that tasks submitted after the looper quits are dropped without throwing an exception.

This fix is verified only as merged into the androidx-main branch. Its release in a published library or inclusion in commercial device builds remains unconfirmed.

To diagnose this issue, run repeated extension session closing tests on API 31 through 33 while checking Logcat. If the fix is present, Logcat will record a Log.warn warning indicating that the handler has stopped and the task was dropped, instead of forcing a process crash. If the process terminates immediately without a warning, check for exceptions in other dispatcher layers outside the framework callback thread.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [CameraPipe shutdown crash on API 31–33: late PreviewRequestHandler callback reaches a stopped HandlerExecutor](https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417)

---

<a id="article-how-perfetto-v60-fixes-missing-and-duplicate-events-with-tracebufferv2"></a>

## 5. How Perfetto v60 fixes missing and duplicate events with TraceBufferV2

_Perfetto Official Blog (v60.0 Release)_

If data source events drop during long system traces or duplicate across ring-buffer wrap-arounds, check the trace buffer behavior. Perfetto v60.0 adopts TraceBufferV2 as its default buffer, resolving dropped idle data sources in file-output traces and duplicate events during ring-buffer wrap-arounds.

### Camera HAL/Driver perspective: what it means

Check when the anomaly appears. A source can go missing during file writes, while an event can appear twice after the ring buffer wraps.


![Perfetto v60 stabilizes long traces by switching the default buffer to TraceBufferV2](https://perfetto.dev/blog/media/perfetto-v60/cover.png)

_Image: [Perfetto Blog](https://perfetto.dev/blog/perfetto-v60)_


A tracing service holds recorded events in an in-memory buffer before writing them to a final file or passing them to an analysis engine. The previous TraceBufferV1 exhibited limitations under two independent conditions: it dropped events from data sources that had remained idle during long-running file-based traces, and it duplicated timeline events when wrapping around a full fixed-size ring buffer.

TraceBufferV2 resolves these two defects separately. It prevents idle data source omissions in file-output traces and redesigns duplicate handling during ring-buffer wrap-arounds. TraceBufferV2 is also designed to return unused memory to the operating system immediately once data reads complete. According to official release data from a 24-hour trace test on an Android smartphone with a 10 MiB buffer configuration, actual buffer memory occupancy remained at approximately 2 MiB. In the SDK, memory allocated for inactive per-thread data source state was reduced from 26 KB to 288 B.

This optimization applies only to the profiler's own trace buffer memory and does not directly alter the Camera HAL API or camera runtime memory contracts. If compatibility issues arise in existing collection pipelines, users can temporarily revert by specifying the v1 buffer type in trace configurations. Support for v1 buffers is scheduled for full removal in Q2 2027.

When diagnosing timeline anomalies, distinguish between file-output traces and ring-buffer traces. Missing events from intermittent threads during long file recordings indicate file-output loss, whereas overlapping timestamps after a ring-buffer wrap indicate buffer duplication. Switching between recording modes and comparing buffer versions helps isolate the cause.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Perfetto v60](https://perfetto.dev/blog/perfetto-v60)

---

<a id="article-why-direct-uhd-sdr-recordings-could-carry-the-wrong-bt-2020-tag"></a>

## 6. Why direct UHD SDR recordings could carry the wrong BT.2020 tag

_CameraX · AndroidX · AOSP Gerrit Change 4517655 (androidx-main)_

Recording UHD SDR video directly from camera buffers to a video encoder without OpenGL processing on a Motorola Edge 30 or Redmi Note 8 caused reddish color distortion during playback. CameraX has merged a dedicated quirk that explicitly sets the encoder data space to BT.709 under UHD SDR conditions on affected devices.

### Camera HAL/Driver perspective: what it means

If colors look wrong in a direct UHD SDR recording, first check whether the camera HAL sets the data space on output buffers.


![](../../../assets/images/fallback/android.svg)


When frames pass directly from a camera surface to a video encoder without OpenGL post-processing, an unset data space—which defines the buffer's color gamut and transfer characteristics—leads the framework to default the UHD resolution input buffer to BT.2020. If a device's Camera HAL passes output buffers without specifying a data space, the 8-bit SDR video receives a wide-gamut tag, resulting in reddish color distortion during playback.

CameraX introduces CameraHalNotSetDataSpaceQuirk via Gerrit change 4517655. For UHD conditions where width is 3840 or greater, height is 3840 or greater, or total area is 3840 multiplied by 1634 or greater, the quirk forcibly assigns ENCODER_DATA_SPACE_BT709 exclusively on SDR encoding paths that lack OpenGL processing and have an unspecified data space. The Motorola Edge 30 and Xiaomi Redmi Note 8 are registered as targets for this quirk. Resolutions of 1080p and lower, HDR recordings, OpenGL post-processing paths, and environments with explicitly configured data spaces retain their existing behavior.

This measure does not modify the HAL driver's internal buffer queuing logic. It applies a workaround in the upper framework layer for specific devices. Furthermore, the change is verified only as merged in the androidx-main branch, with library release status and product build inclusion currently unconfirmed.

In field investigations, inspect the MediaFormat COLOR_STANDARD tag on files recorded via direct UHD SDR without OpenGL processing. If the tag records as BT.709 and video plays back with normal colors, the workaround is active. However, the absence of warnings or the presence of a BT.709 tag alone does not confirm whether an underlying HAL patch is present or establish the root cause. Verify step by step whether the HAL explicitly specifies a data space on the camera output buffers.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Fix BT.2020 tag on UHD SDR direct-path video - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655)


## References

- [CameraX 1.8.0-alpha01 – DNG metadata from consecutive RAW captures](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)
- [Add physical parameter support to Camera2 requests - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836)
- [CameraPipe shutdown crash on API 31–33: late PreviewRequestHandler callback reaches a stopped HandlerExecutor](https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417)
- [Perfetto v60](https://perfetto.dev/blog/perfetto-v60)
- [Fix BT.2020 tag on UHD SDR direct-path video - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655)
