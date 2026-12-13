# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This week, we cover a case on Realme C53 where the screen froze when reopening the camera, and an issue on Samsung devices where requests failed if image analysis was enabled during HDR recording. Both changes bypass problematic paths in CameraX. We also outline how to verify Ultra HDR capture and color space propagation. Samsung's December security bulletin details fixes across SCameraService and image decoders.

- [Realme C53 skips abortCaptures on session stop to prevent deadlocks](#article-realme-c53-skips-abortcaptures-on-session-stop-to-prevent-deadlocks) · CameraX · AndroidX

  If a deadlock occurs when reopening the camera on Realme C53 (RMX3762), check the session teardown logs for onClosed delivery and verify whether the quirk skipping abortCaptures is applied.

- [Samsung devices force surface handling when 10-bit HDR video and ImageAnalysis aspect ratios mismatch](#article-samsung-devices-force-surface-handling-when-10-bit-hdr-video-and-imageanalysis-a) · CameraX · AndroidX

  If a ChiX Invalid ROI error occurs when binding 10-bit HDR video and 4:3 ImageAnalysis concurrently on a Samsung device, check first whether CameraX enters the forced SurfaceTexture branch.

- [Non-10-bit surface dynamic range normalized to SDR in Ultra HDR sessions](#article-non-10-bit-surface-dynamic-range-normalized-to-sdr-in-ultra-hdr-sessions) · CameraX · AndroidX

  When combining Ultra HDR (JPEG_R) and HLG10 streams, verify that each surface's dynamicRangeProfile separates properly to STANDARD per specifications.

- [CameraX adds color space propagation path across session and surface requests](#article-camerax-adds-color-space-propagation-path-across-session-and-surface-requests) · CameraX · AndroidX

  When working with Display P3 or BT2020 streams, configure the color space in StreamSpec and inspect logs to confirm that getColorSpace on the surface request returns the expected enum value.

- [Samsung December security bulletin patches camera service and image codec memory flaws](#article-samsung-december-security-bulletin-patches-camera-service-and-image-codec-memory)

  Check the patch status of camera frameworks and codec libraries on Samsung devices, and verify whether builds include the December Security Maintenance Release.




<a id="article-realme-c53-skips-abortcaptures-on-session-stop-to-prevent-deadlocks"></a>

## 2. Realme C53 skips abortCaptures on session stop to prevent deadlocks

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4504813)_

If the screen freezes when closing and reopening a camera viewfinder, session stop callbacks might be delayed. CameraX merged a quirk to skip calling abortCaptures on Realme C53.

### Camera HAL/Driver perspective: what it means

If a deadlock occurs when reopening the camera on Realme C53 (RMX3762), check the session teardown logs for onClosed delivery and verify whether the quirk skipping abortCaptures is applied.


![](../../../assets/images/fallback/android.svg)


A freeze was confirmed on Realme C53 devices when stopping an active camera session and opening a new one. The affected device model is RMX3762, running Android API 34 on a Unisoc T612 chipset.

While closing a session, CameraX calls abortCaptures, which invokes the flush path in the vendor HAL layer. According to the original commit analysis, CaptureFailure callbacks for flushed frames never reached the framework on this device. Because the frame number tracker kept waiting indefinitely for these callbacks, the onClosed invocation for CameraCaptureSession remained blocked. The existing session never released its Surface hold, resulting in a deadlock when creating the next viewfinder.

### Why the patch waits for in-flight requests to complete

This change adds the RMX3762 model string to the DisableAbortCapturesOnStopQuirk matching condition. On this device, CameraX now avoids sending a forced abort signal on session stop and instead waits for in-flight requests to complete normally. This allows the onClosed callback to be delivered without missing frame callbacks.

A case-insensitive RMX3762 mapping was added to the DisableAbortCapturesOnStopQuirkTest unit test, and the commit logs 19 passing verification items on physical hardware.

During testing on an RMX3762 device, verify repeated cycles of stopping a camera session and opening a new viewfinder. Check whether the CameraCaptureSession onClosed callback arrives normally and releases the Surface hold without FrameNumberTracker stalls. If callbacks stall or the screen freezes at session teardown, first check whether the quirk skipping abortCaptures is active.

This change adds RMX3762 to the bypass list in CameraX. It does not automatically apply to other models using the same chipset. In addition, only the source merge into androidx-main on December 11, 2026, is confirmed. Inclusion in a published library release or commercial device product build remains unconfirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Disable abortCaptures on stop for Realme C53 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813)

---

<a id="article-samsung-devices-force-surface-handling-when-10-bit-hdr-video-and-imageanalysis-a"></a>

## 3. Samsung devices force surface handling when 10-bit HDR video and ImageAnalysis aspect ratios mismatch

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4493501)_

If the camera shuts down when turning on screen analysis while recording 10-bit HDR video on a Samsung smartphone, it may be due to an aspect ratio conflict. CameraX has expanded its logic to force intermediate buffer handling even when ImageAnalysis is combined.

### Camera HAL/Driver perspective: what it means

If a ChiX Invalid ROI error occurs when binding 10-bit HDR video and 4:3 ImageAnalysis concurrently on a Samsung device, check first whether CameraX enters the forced SurfaceTexture branch.


![](../../../assets/images/fallback/android.svg)


On Samsung devices, an issue was investigated where camera HAL request failures occurred when binding a 16:9 UHD 10-bit HDR VideoCapture, a 16:9 Preview, and a 4:3 ImageAnalysis together. Errors related to ChiX Invalid ROI and consecutive recovery aborts were recorded in the logs.

Even when the aspect ratios of the preview and the recording video match, the analysis stream aspect ratio can differ. Because ImageAnalysis also continuously receives frames, it is included in repeating requests. What the source confirmed is HAL request failures in this combination. The logs alone cannot identify internal driver computation processes.

### Preventing conflicts via a SurfaceTexture intermediate path

The previous workaround only inspected the ratio difference between Preview and video. The change merged this time expands inspection targets to include ImageAnalysis. When a 10-bit HDR video is bound and an ImageAnalysis with a differing aspect ratio is found, camera output is routed through a SurfaceTexture rather than being sent directly to the encoder surface.

However, ImageCapture, as a one-shot capture, is not a repeating stream and is therefore not subject to this forced routing. Furthermore, when video is included as a child of StreamSharing, it already uses a shared SurfaceTexture, so there is no additional impact.

### Verification conditions and integration scope

Fix the 16:9 preview and 16:9 HLG10 recording configuration, and compare behavior before and after adding a 4:3 ImageAnalysis. If the ChiX Invalid ROI error reappears only when analysis is turned on, first verify the actual chosen analysis resolution and aspect ratio. Next, distinguish whether the recording stream already goes through StreamSharing or selects an independent SurfaceTexture path.

The confirmed fact is that the source code was merged into the androidx-main branch. The official published library release version and inclusion in commercial device product builds were not confirmed in this source, so separate verification is needed when adopting it in your project.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)

---

<a id="article-non-10-bit-surface-dynamic-range-normalized-to-sdr-in-ultra-hdr-sessions"></a>

## 4. Non-10-bit surface dynamic range normalized to SDR in Ultra HDR sessions

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4459368)_

If session creation fails when binding an HLG10 preview with Ultra HDR capture, check the dynamic range configuration across individual surfaces. CameraX merged a patch that normalizes non-10-bit surfaces in 10-bit sessions to standard SDR.

### Camera HAL/Driver perspective: what it means

When combining Ultra HDR (JPEG_R) and HLG10 streams, verify that each surface's dynamicRangeProfile separates properly to STANDARD per specifications.


![](../../../assets/images/fallback/android.svg)


According to Android CTS and VINTF specifications, 10-bit dynamic range profiles are permitted only on PRIVATE and YCBCR_P010 surfaces. Hardware native JPEG_R and emulated sensors are defined to reject any profile other than STANDARD for BLOB or non-10-bit formats.

In the previous CameraX pipeline, combining an HLG10 preview with an Ultra HDR ImageCapture propagated the session's HLG_10_BIT setting directly to the JPEG_R surface. This caused feature combination queries and video stabilization checks on Galaxy S26 devices to flag the configuration as invalid, rejecting session creation.

### Centralizing surface profile resolution by format

The newly introduced DynamicRanges.resolveSurfaceDynamicRange utility separates surface dynamic ranges based on format. Only PRIVATE, UNKNOWN, and (on Android 12 and above) YCBCR_P010 surfaces retain their original dynamic range. In contrast, JPEG, JPEG_R, RAW_SENSOR, and YUV_420_888 surfaces are always normalized to the SDR STANDARD profile, regardless of session settings.

The default path in CameraGraphConfigProvider, FeatureCombinationQuery, and Hlg10UhdVideoStabilizationValidator all use this same function. If dynamicRangeProfile is set directly via Camera2Interop, that explicit setting is preserved.

### Session validation and rollout limits

Configure an HLG10 preview alongside an Ultra HDR ImageCapture, then compare the return value of CameraInfo.isSessionConfigSupported with actual binding results. If STANDARD is not applied to the JPEG_R output, check whether an explicit value was passed via Camera2Interop. If STANDARD is confirmed but configuration is still rejected, inspect device-specific stream combination limits separately. Checking support alone cannot confirm capture success.

This patch was merged into the AndroidX main branch on December 11, 2026 (Change 4459368). However, inclusion in a formal library release or device product builds is unconfirmed in the source text and must be verified independently for commercial builds.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Normalize non-10-bit surface dynamic range - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)

---

<a id="article-camerax-adds-color-space-propagation-path-across-session-and-surface-requests"></a>

## 5. CameraX adds color space propagation path across session and surface requests

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4456732)_

Missing color space metadata during surface configuration can cause rendering color shifts when handling wide gamuts or HDR screens. CameraX merged an internal path to propagate color space metadata across surface requests and use case sessions.

### Camera HAL/Driver perspective: what it means

When working with Display P3 or BT2020 streams, configure the color space in StreamSpec and inspect logs to confirm that getColorSpace on the surface request returns the expected enum value.


![](../../../assets/images/fallback/android.svg)


Camera applications handling Display P3 wide color gamuts or BT2020 HDR must pass accurate color space information to viewfinder renderers and video encoders. Previously, even if downstream stream specifications contained a color space, the CameraX pipeline could not fully pass it to surface requests or session configurations.

This change adds a color space field and a getColorSpace method to the SurfaceRequest object. This value is read from StreamSpec, the edge stream specification in the camera pipeline, and returns UNSPECIFIED when called on instances from default constructors. This method is restricted to library-internal usage and cannot be called directly by standard application code.

### Metadata pipeline for renderers and video encoders

Session configurations for Preview, StreamSharing, and VideoCapture now receive the color space from StreamSpec. The scope of this change is limited to the metadata delivery path required for rendering.

SurfaceRequestColorSpaceTest and VideoCaptureTest verify the propagation of this color space value. Whether shaders output the intended colors must be verified separately.

To inspect in the field, assign Display P3 or BT2020 HLG color space in the StreamSpec builder and check the return value of getColorSpace on the bound SurfaceRequest. If UNSPECIFIED returns instead of the expected color space, check whether stream specifications were omitted during SurfaceEdge creation or fell back to the default constructor path.

This change merged into androidx-main on December 13 at 15:57 UTC (00:57 on December 14, KST). Inclusion in a release library or product build remains unconfirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732)

---

<a id="article-samsung-december-security-bulletin-patches-camera-service-and-image-codec-memory"></a>

## 6. Samsung December security bulletin patches camera service and image codec memory flaws

_Samsung Mobile Security Updates (SMR-DEC-2026)_

Processing malformed inputs inside camera system services or codec libraries can lead to memory corruption. Samsung Electronics patched vulnerabilities across SCameraService and image decoders in its December security update.

### Camera HAL/Driver perspective: what it means

Check the patch status of camera frameworks and codec libraries on Samsung devices, and verify whether builds include the December Security Maintenance Release.


![](../../../assets/images/fallback/android.svg)


In SMR Dec-2026 Release 1 published on December 8, Samsung Electronics detailed six fixes involving camera services and image processing components. The scope of affected components depends on your target product's Android version.

### Differing impact across camera services

An array index validation flaw in CameraXService (CVE-2026-21202) affects Android 14–16. This service is a proprietary Samsung system component and should not be confused with the AndroidX CameraX library.

A buffer handling flaw in SCameraService (CVE-2026-21198) affects Android 14–17. As a result, Android 17 devices must also be checked for this service fix.

### Items to check in image processing paths

On Android 14–17, two vulnerabilities in libimagecodec.quram.so (CVE-2026-21190, CVE-2026-21184), input validation in the HEIF decoder adapter libsheifdecadapter.so (CVE-2026-21186), and array index validation in FilterProvider (CVE-2026-21189) are also addressed.

This bulletin details Samsung's applied fixes. Compare specific model build records to verify update delivery. This bulletin alone does not provide evidence of Camera HAL interface changes or specific chipset defects.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)


## Device workarounds this week

Changes this week in which CameraX worked around a specific device's camera behavior with quirk code.

| Device | Quirk class | Change | Submitted |
| --- | --- | --- | --- |
| RMX3762 | DisableAbortCapturesOnStopQuirk | [Disable abortCaptures on stop for Realme C53](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813>) | 2026-12-11 |

Workaround changes that named a device in code over the last 4 weeks (11.16–12.13): 10. Quirk classes seen more than once: ZslDisablerQuirk (3), DisableAbortCapturesOnStopQuirk (2).

Device names are only the values written in the quirk code; whether each device is actually affected was not judged. Workarounds in files whose names do not end in Quirk, or outside the quirk directories, are not included.

## Further reading

- [Apply session ColorSpace to CameraGraph - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456731>) — AndroidX Gerrit Camera (2026-12-13) · Reference for AOSP Camera framework
- [Sanitize unsupported 3A modes per-field in Controller3A - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4501941>) — AndroidX Gerrit Camera (2026-12-11) · Reference for AOSP Camera framework
- [Add FrameGraph.Session.reset3AOnClose property - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4491880>) — AndroidX Gerrit Camera (2026-12-09) · Reference for AOSP Camera framework
- [Start building audio experiences for intelligent eyewear today](<https://developer.android.com/blog/posts/start-building-audio-experiences-for-intelligent-eyewear-today>) — Android Developers Blog (2026-12-10) · Reference for C++ / AI native tooling

## References

- [Disable abortCaptures on stop for Realme C53 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813)
- [Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)
- [Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)
- [Normalize non-10-bit surface dynamic range - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732)
