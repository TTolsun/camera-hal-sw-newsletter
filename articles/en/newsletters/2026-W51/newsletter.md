# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

We mapped six camera and image processing fixes in Samsung’s December bulletin to the affected Android versions. We also show how to check whether Claude Code flags failed Gradle tests. For CameraX, we cover aspect ratios when recording HDR video with image analysis, per-output settings for Ultra HDR capture, and dependencies on SessionProcessor in extensions.

- [Which Android versions are affected by Samsung’s six December camera fixes?](#article-which-android-versions-are-affected-by-samsung-s-six-december-camera-fixes)

  Match each product’s Android version to the components it ships. Samsung’s bulletin alone cannot confirm whether a device has received a patch.

- [Claude Code v2.1.341 detects failed Gradle tests even when output is piped](#article-claude-code-v2-1-341-detects-failed-gradle-tests-even-when-output-is-piped)

  Compare the test report with the verdicts in Claude Code and CI. Even when the tool detects a failure, CI may pass if the shell reports success.

- [CameraX removes SessionProcessor from its extensions code](#article-camerax-removes-sessionprocessor-from-its-extensions-code) · CameraX · AndroidX

  An app using extensions and a custom CameraX build may be affected differently. Start by looking for references to the removed settings.

- [Why adding 4:3 image analysis can interrupt HDR recording](#article-why-adding-4-3-image-analysis-can-interrupt-hdr-recording) · CameraX · AndroidX

  Video and preview can match while the analysis output differs. Change only the analysis ratio on the same device and compare request failures and recording continuity.

- [Ultra HDR capture uses separate profiles for HLG10 preview and JPEG_R output](#article-ultra-hdr-capture-uses-separate-profiles-for-hlg10-preview-and-jpeg-r-output) · CameraX · AndroidX

  Check that the preview retains HLG10 and the JPEG_R output uses STANDARD. The JPEG_R session setting alone does not establish what HDR information the final photo contains.




<a id="article-which-android-versions-are-affected-by-samsung-s-six-december-camera-fixes"></a>

## 2. Which Android versions are affected by Samsung’s six December camera fixes?

_Samsung Mobile Security Updates_

Samsung lists Android 14–16 for CameraXService in its December bulletin. The other camera service and image processing components covered here also include Android 17.

### Camera HAL/Driver perspective: what it means

Match each product’s Android version to the components it ships. Samsung’s bulletin alone cannot confirm whether a device has received a patch.


![](../../../assets/images/fallback/android.svg)


On December 8, Samsung published SMR Dec-2026 Release 1 with fixes for memory errors in camera services and image processing components. CameraXService is a service on Samsung devices. Updating an app’s Jetpack CameraX dependency is a separate task.

### Version comparison

| Component | Affected versions | Identifier |
| --- | --- | --- |
| CameraXService | Android 14–16 | CVE-2026-21202 |
| SCameraService | Android 14–17 | CVE-2026-21198 |
| libimagecodec.quram.so | Android 14–17 | CVE-2026-21190 |
| libimagecodec.quram.so | Android 14–17 | CVE-2026-21184 |
| libsheifdecadapter.so | Android 14–17 | CVE-2026-21186 |
| FilterProvider | Android 14–17 | CVE-2026-21189 |

### Different checks for the same Android version

CameraXService and FilterProvider had inadequate array index checks. Insufficient input validation in libsheifdecadapter.so could allow an out-of-bounds write. The overflow in SCameraService involved a stack buffer, while both issues in libimagecodec.quram.so involved heap buffers. Of the two codec entries, CVE-2026-21184 specifies that user interaction is required.

The checks below are suggestions for product teams. The bulletin does not establish a defect in a particular Camera HAL implementation or confirm rollout to individual models.

### Practical checklist

- Use product build records to confirm which components ship and which fixes they include. Leave unverified entries open and check with the firmware team.
- In a unit test for HAL metadata handling, supply an entry count inconsistent with the buffer length. Check that the code returns an error before reading the array.
- Test boundary values in buffer size calculations. If a multiplication would overflow, check that processing stops before allocation or copying.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Samsung Mobile Security Updates - SMR-DEC-2026](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)

---

<a id="article-claude-code-v2-1-341-detects-failed-gradle-tests-even-when-output-is-piped"></a>

## 3. Claude Code v2.1.341 detects failed Gradle tests even when output is piped

_Claude Code Changelog / GitHub Releases_

Claude Code could miss a failed Android Gradle test when its output went through a command such as tee. Version v2.1.341 fixes that behavior.

### Camera HAL/Driver perspective: what it means

Compare the test report with the verdicts in Claude Code and CI. Even when the tool detects a failure, CI may pass if the shell reports success.


![Claude Code v2.1.341 detects failed Gradle tests even when output is piped](https://opengraph.githubassets.com/8f6717cbf4b22026866eaf8137e78499536915000cd2fee73acb7136dce87b4c/anthropics/claude-code/releases/tag/v2.1.341)

_Image: [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)_


Teams often pipe test output to tee to save a log. A test can fail while the shell returns a successful status for the pipeline as a whole. A complete log file alone tells you little about whether the tests passed.

Claude Code v2.1.341 fixes how it flags failed Android Gradle, Xcode and Swift test runs when their output is piped to another command. The release notes give no guarantees about how a team’s shell options or CI scripts propagate failures.

### Practical checklist

- In an isolated environment, choose a Gradle test that fails by design. Run it directly and then pipe its output to tee. Confirm that both reports show the same failed test.
- Record the shell exit status immediately after each run, along with the Claude Code verdict and the CI job result. If only the tool misses the failure, check its installed version.
- If the test fails but the shell reports success, check how the shell determines the pipeline status. If the shell reports failure but CI passes, check whether the wrapper script forwards that status.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)

---

<a id="article-camerax-removes-sessionprocessor-from-its-extensions-code"></a>

## 4. CameraX removes SessionProcessor from its extensions code

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera_

CameraX removed SessionProcessor and related settings from its internal handling of vendor extension sessions. Projects that call these internal classes directly should review their dependencies before updating.

### Camera HAL/Driver perspective: what it means

An app using extensions and a custom CameraX build may be affected differently. Start by looking for references to the removed settings.


![](../../../assets/images/fallback/android.svg)


To decide whether to avoid SurfaceView in an extension session, CameraX needs to know whether extensions are enabled. It used to check the implementation type of the session processor. Change 4492059 reads cameraConfig.isExtensionEnabled directly.

The change removes getSessionProcessor and related settings from CameraConfig. This internal CameraX cleanup gives vendors no reason on its own to change their HAL session interfaces. The code has merged. Check the release notes separately to see which version includes it.

### Practical checklist

- If you build CameraX from source, search for SessionProcessor and getSessionProcessor references. If any remain, check for compilation errors when building with the updated source.
- Start the preview on the same screen with extensions on and off. If it goes blank only in extension mode, record both the selected output path and whether extensions are enabled.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [[Cleanup] Remove SessionProcessor & config store](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492059)

---

<a id="article-why-adding-4-3-image-analysis-can-interrupt-hdr-recording"></a>

## 5. Why adding 4:3 image analysis can interrupt HDR recording

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera.core_

On some Samsung devices, adding 4:3 ImageAnalysis could stop a camera session even when 16:9 HDR video and preview worked together. CameraX now checks the analysis aspect ratio as well.

### Camera HAL/Driver perspective: what it means

Video and preview can match while the analysis output differs. Change only the analysis ratio on the same device and compare request failures and recording continuity.


![](../../../assets/images/fallback/android.svg)


The reported setup combined 16:9 UHD 10-bit HDR recording, a 16:9 preview and 4:3 image analysis. The analysis stream also participates in repeating requests. With this combination, the camera reported ChiX Invalid ROI, indicating an invalid region of interest, and the session stopped.

### Why checking the preview alone falls short

The previous workaround compared the video and preview aspect ratios. If both were 16:9, it missed the mismatch on the analysis output. CameraX change 4493501 adds ImageAnalysis to the comparison. When the workaround applies, CameraX routes the output through a SurfaceTexture instead of sending it directly to the encoder.

The change has merged into CameraX. Check separately whether the device HAL has changed and whether the library bundled with the app uses this path.

### Practical checklist

- On a supported device, keep recording and preview at 16:9 with HLG10 video. Switch only the analysis output between 16:9 and 4:3. First confirm that the selected resolutions match the requested sizes.
- Compare intermediate processing, repeating request errors and recording continuity in both configurations. If recording stops, the absence of an error message alone does not count as a pass.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Include ImageAnalysis in HDR video aspect ratio workaround](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)

---

<a id="article-ultra-hdr-capture-uses-separate-profiles-for-hlg10-preview-and-jpeg-r-output"></a>

## 6. Ultra HDR capture uses separate profiles for HLG10 preview and JPEG_R output

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera.core_

CameraX could reject a supported combination of HLG10 preview and Ultra HDR capture because it applied a 10-bit setting across the session.

### Camera HAL/Driver perspective: what it means

Check that the preview retains HLG10 and the JPEG_R output uses STANDARD. The JPEG_R session setting alone does not establish what HDR information the final photo contains.


![](../../../assets/images/fallback/newsletter-default.svg)


Preview and still capture can share a camera session while using different output formats. On some devices with HLG10 constraints, the preview’s 10-bit setting also reached the JPEG_R output. The support query could then reject the combination.

### Choosing the profile per output

In CameraX change 4459368, resolveSurfaceDynamicRange checks the format of each output. PRIVATE and YCBCR_P010 can retain a 10-bit profile. JPEG_R, JPEG, RAW_SENSOR and YUV_420_888 use STANDARD. If the format is still unspecified, the existing setting is retained.

The support query and the actual output configuration use the same rule. Explicit Camera2Interop overrides remain in effect. The code has merged, so check whether your library includes the change before interpreting the results.

### Practical checklist

- Request HLG10 preview and JPEG_R capture together without an explicit override. Record whether the isSessionConfigSupported response agrees with the actual session binding result.
- Inspect the OutputConfiguration for each output. Look for HLG10 on the preview and STANDARD on JPEG_R. Record runs with explicit overrides separately.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)


## Further reading

### GKI release builds

| Date | Release tag | Kernel |
| --- | --- | --- |
| 2026-12-11 | android17-6.18-2026-12_r1 | 6.18.39 |
| 2026-12-10 | android16-6.12-2026-12_r1 | 6.12.97 |

Teams switching to these branches should first check vendor module compatibility with the target kernel tag. A build announcement alone does not establish a camera driver change.

As a regression check, repeat the same capture before and after integration. Compare V4L2 errors, the file descriptor count after DMA-BUF release, and fence wait times.

- [Claude Code v2.1.345](<https://github.com/anthropics/claude-code/releases/tag/v2.1.345>) — Claude Code Changelog (2026-12-10) · In v2.1.345, resuming a stopped workflow skips agents that have finished. Compare the run history before and after resuming to check for duplicate work.
- [android17-6.18-2026-12_r1](<https://source.android.com/docs/core/architecture/kernel/gki-android17-6_18-release-builds#december-2026-releases>) — Android GKI android17-6.18 (2026-12-11) · Official builds
- [android16-6.12-2026-12_r1](<https://source.android.com/docs/core/architecture/kernel/gki-android16-6_12-release-builds#december-2026-releases>) — Android GKI android16-6.12 (2026-12-10) · Official builds
- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732>) — AndroidX Gerrit Camera (2026-12-13) · For apps using a wide color gamut, check whether the output path receives the color space set in the preview request.

## References

- [Include ImageAnalysis in HDR video aspect ratio workaround](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)
- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [[Cleanup] Remove SessionProcessor & config store](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492059)
- [Samsung Mobile Security Updates - SMR-DEC-2026](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)
- [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)
