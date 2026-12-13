# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This week, we look at two CameraX workarounds. One addresses a freeze when reopening the camera on the Realme C53. The other handles failed requests when recording HDR video with image analysis enabled on Samsung devices. We also cover how to check Ultra HDR capture and trace color space metadata. Samsung’s December security bulletin details fixes for SCameraService and image decoders.

- [CameraX skips abortCaptures on the Realme C53 to prevent a deadlock](#article-camerax-skips-abortcaptures-on-the-realme-c53-to-prevent-a-deadlock) · CameraX · AndroidX

  On the Realme C53 (RMX3762), check the session logs for onClosed. If the camera hangs when you reopen it, verify that CameraX skipped abortCaptures.

- [CameraX checks ImageAnalysis aspect ratios for 10-bit HDR on Samsung devices](#article-camerax-checks-imageanalysis-aspect-ratios-for-10-bit-hdr-on-samsung-devices) · CameraX · AndroidX

  If you see ChiX Invalid ROI with 10-bit HDR video and 4:3 ImageAnalysis on a Samsung device, check whether CameraX routes the video through a SurfaceTexture.

- [CameraX uses SDR for non-10-bit outputs in Ultra HDR sessions](#article-camerax-uses-sdr-for-non-10-bit-outputs-in-ultra-hdr-sessions) · CameraX · AndroidX

  When combining Ultra HDR (JPEG_R) with an HLG10 stream, check the dynamicRangeProfile of each surface. The JPEG_R output should use STANDARD even when the preview uses HLG10.

- [CameraX passes color space metadata to sessions and surface requests](#article-camerax-passes-color-space-metadata-to-sessions-and-surface-requests) · CameraX · AndroidX

  When testing Display P3 or BT2020 inside CameraX, set the color space in StreamSpec and check the logs to see whether getColorSpace returns the expected value on the surface request.

- [Samsung’s December security update fixes six camera and imaging flaws](#article-samsung-s-december-security-update-fixes-six-camera-and-imaging-flaws)

  Check the camera framework and codec libraries on each Samsung device build against the December Security Maintenance Release. The affected Android versions vary by component.




<a id="article-camerax-skips-abortcaptures-on-the-realme-c53-to-prevent-a-deadlock"></a>

## 2. CameraX skips abortCaptures on the Realme C53 to prevent a deadlock

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4504813)_

When the viewfinder freezes as you close and reopen the camera, the previous session may still be waiting for callbacks. CameraX now skips abortCaptures when stopping a session on the Realme C53.

### Camera HAL/Driver perspective: what it means

On the Realme C53 (RMX3762), check the session logs for onClosed. If the camera hangs when you reopen it, verify that CameraX skipped abortCaptures.


![](../../../assets/images/fallback/android.svg)


The freeze occurred when one camera session stopped and another started on a Realme C53 (RMX3762) running Android API level 34 on a Unisoc T612 chipset.

During shutdown, CameraX calls abortCaptures, which triggers a flush in the vendor HAL. According to the commit, the framework never received CaptureFailure callbacks for the flushed frames. FrameNumberTracker kept waiting, so CameraCaptureSession never delivered onClosed. The old session held on to its Surface, blocking the next viewfinder.

### Why CameraX waits for pending requests

The patch adds RMX3762 to DisableAbortCapturesOnStopQuirk. CameraX lets pending requests finish on this model so the framework can account for each frame and deliver onClosed.

DisableAbortCapturesOnStopQuirkTest now checks that the model name matches regardless of case. The commit reports that all 19 checks passed on a physical device.

On an RMX3762, repeatedly stop the session and open a new viewfinder. Check that FrameNumberTracker continues to advance, that onClosed arrives, and that the session releases its Surface. If the callback stalls or the screen freezes, first verify that the workaround is active.

The new rule matches RMX3762. Other models with the same chipset do not automatically qualify. The patch merged into androidx-main on December 11, 2026. The commit does not establish which library releases or device builds include it.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Disable abortCaptures on stop for Realme C53 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813)

---

<a id="article-camerax-checks-imageanalysis-aspect-ratios-for-10-bit-hdr-on-samsung-devices"></a>

## 3. CameraX checks ImageAnalysis aspect ratios for 10-bit HDR on Samsung devices

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4493501)_

On some Samsung devices, enabling image analysis during 10-bit HDR recording could cause the camera to stop. CameraX now routes video through an intermediate buffer when ImageAnalysis and the video stream have different aspect ratios.

### Camera HAL/Driver perspective: what it means

If you see ChiX Invalid ROI with 10-bit HDR video and 4:3 ImageAnalysis on a Samsung device, check whether CameraX routes the video through a SurfaceTexture.


![](../../../assets/images/fallback/android.svg)


Camera HAL requests failed on Samsung devices when an app bound a 16:9 UHD 10-bit HDR VideoCapture, a 16:9 Preview and a 4:3 ImageAnalysis together. The logs showed ChiX Invalid ROI errors and repeated recovery attempts that ended in an abort.

Preview and video can match even when the analysis stream has a different aspect ratio. ImageAnalysis receives frames continuously, so it participates in repeating requests. The logs confirm that requests failed with this combination. They do not reveal how the driver calculated the region of interest.

### When CameraX routes video through a SurfaceTexture

The original workaround compared Preview with the video stream. CameraX now checks ImageAnalysis as well. If its aspect ratio differs from that of the 10-bit HDR video, CameraX routes camera output through a SurfaceTexture before it reaches the encoder surface.

ImageCapture takes individual shots and does not participate in these repeating requests. It does not trigger this workaround. Video running as a child of StreamSharing already uses a shared SurfaceTexture, so it needs no extra processing step.

### How to isolate the failing combination

Keep the 16:9 preview and 16:9 HLG10 recording settings fixed. Compare recording with and without 4:3 ImageAnalysis. If ChiX Invalid ROI returns only with analysis enabled, check the resolution and aspect ratio that CameraX actually selected. Then check whether video already uses StreamSharing or goes through a separate SurfaceTexture.

The change merged into androidx-main. The source does not confirm which library releases or device builds include it.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)

---

<a id="article-camerax-uses-sdr-for-non-10-bit-outputs-in-ultra-hdr-sessions"></a>

## 4. CameraX uses SDR for non-10-bit outputs in Ultra HDR sessions

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4459368)_

If an HLG10 preview and Ultra HDR capture fail to bind together, check the dynamic range assigned to each output. CameraX now maps non-10-bit surfaces in a 10-bit session to SDR.

### Camera HAL/Driver perspective: what it means

When combining Ultra HDR (JPEG_R) with an HLG10 stream, check the dynamicRangeProfile of each surface. The JPEG_R output should use STANDARD even when the preview uses HLG10.


![](../../../assets/images/fallback/android.svg)


Android CTS and VINTF allow 10-bit dynamic range profiles only on PRIVATE and YCBCR_P010 surfaces. HAL implementations with native JPEG_R support and the emulated sensor reject profiles other than STANDARD for BLOB or other non-10-bit formats.

Previously, when an app combined an HLG10 preview with Ultra HDR ImageCapture, CameraX passed the session’s HLG_10_BIT setting to the JPEG_R surface. This could cause a feature combination query or the Galaxy S26 video stabilization check to reject a valid configuration.

### How CameraX chooses a profile for each format

DynamicRanges.resolveSurfaceDynamicRange keeps the original dynamic range for PRIVATE and UNKNOWN surfaces and, on Android 12 or later, YCBCR_P010. It maps JPEG, JPEG_R, RAW_SENSOR and YUV_420_888 outputs to SDR using the STANDARD profile.

CameraGraphConfigProvider uses this function in its default path. FeatureCombinationQuery and Hlg10UhdVideoStabilizationValidator use it too. An explicit dynamicRangeProfile set through Camera2Interop still takes precedence.

### Compare the support query with actual binding

Configure an HLG10 preview with Ultra HDR ImageCapture. Compare the result of CameraInfo.isSessionConfigSupported with what happens when you bind the use cases. If JPEG_R does not use STANDARD, check for an explicit Camera2Interop override. If it does and binding still fails, check which stream combinations the device supports. A positive query result alone does not guarantee a successful capture.

Change 4459368 merged into the AndroidX main branch on December 11, 2026. The source does not confirm which library releases or device builds include it.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Normalize non-10-bit surface dynamic range - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)

---

<a id="article-camerax-passes-color-space-metadata-to-sessions-and-surface-requests"></a>

## 5. CameraX passes color space metadata to sessions and surface requests

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4456732)_

Missing color space metadata can shift colors on wide-gamut or HDR displays. CameraX now passes that metadata to surface requests and use case sessions through an internal API.

### Camera HAL/Driver perspective: what it means

When testing Display P3 or BT2020 inside CameraX, set the color space in StreamSpec and check the logs to see whether getColorSpace returns the expected value on the surface request.


![](../../../assets/images/fallback/android.svg)


For Display P3 or BT2020 HDR streams, camera apps need to pass the correct color space to the viewfinder renderer and video encoder. Previously, that information could be lost between the stream specification and the surface request or session configuration.

SurfaceRequest now has a color space field and a getColorSpace method. The value comes from StreamSpec at the corresponding edge of the camera pipeline. With the default constructor, the method returns UNSPECIFIED. Only code within the library group can call this method directly.

### What the tests cover

Session configurations for Preview, StreamSharing and VideoCapture now receive the color space from StreamSpec. This change covers the metadata path used for rendering.

SurfaceRequestColorSpaceTest and VideoCaptureTest check whether the value reaches its destination. You still need to verify the colors the shader produces.

In a library test, set Display P3 or BT2020 HLG in the StreamSpec builder and call getColorSpace on the bound SurfaceRequest. If it returns UNSPECIFIED, check whether the code that created SurfaceEdge omitted the stream specification or used the default constructor.

The change merged into androidx-main at 15:57 UTC on December 13 (00:57 KST on December 14). The source does not confirm which library releases or device builds include it.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732)

---

<a id="article-samsung-s-december-security-update-fixes-six-camera-and-imaging-flaws"></a>

## 6. Samsung’s December security update fixes six camera and imaging flaws

_Samsung Mobile Security Updates (SMR-DEC-2026)_

Malformed input can corrupt memory in camera services and codec libraries. Samsung’s December update addresses vulnerabilities in SCameraService and image decoders.

### Camera HAL/Driver perspective: what it means

Check the camera framework and codec libraries on each Samsung device build against the December Security Maintenance Release. The affected Android versions vary by component.


![](../../../assets/images/fallback/android.svg)


Samsung published SMR Dec-2026 Release 1 on December 8. Six fixes in the bulletin concern camera services and image processing. The Android version on your target device determines which fixes to check.

### Which camera services are affected?

The array index validation flaw in CameraXService (CVE-2026-21202) affects Android 14–16. CameraXService is a Samsung system component, separate from the AndroidX CameraX library.

The buffer handling flaw in SCameraService (CVE-2026-21198) affects Android 14–17. Teams working on Android 17 devices should check for this fix too.

### Four image processing fixes for Android 14–17

Samsung also addressed two flaws in libimagecodec.quram.so (CVE-2026-21190 and CVE-2026-21184), an input validation issue in the HEIF decoder adapter libsheifdecadapter.so (CVE-2026-21186) and an array index validation issue in FilterProvider (CVE-2026-21189).

Check the build records for each model to confirm whether it received the update. The bulletin provides no evidence of a Camera HAL interface change or a chipset defect.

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
