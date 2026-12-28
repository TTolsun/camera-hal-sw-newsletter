# 2026 W52 (12.21 ~ 12.27)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This issue first examines exceptions and verification methods that depend on when surfaces arrive during camera session configuration. We cover handling that recovers camera sessions using surfaces arriving after a 5-second timeout, along with changes blocking deferred configuration for MediaCodec and MediaRecorder streams on API 35 to prevent session creation errors. In addition, we review verifying stream use cases directly against physical camera static metadata and tests checking VideoCapture and JPEG color information in Display P3 sessions. Finally, we compare Claude Opus 5.6 and Sonnet 5.6 in Claude Code, suggesting how to filter out invalid hypotheses from camera logs based on customer case studies re-analyzing past incidents.

- [Recovering camera sessions with surfaces arriving after a 5-second timeout](#article-recovering-camera-sessions-with-surfaces-arriving-after-a-5-second-timeout) · CameraX · AndroidX

  If Preview does not appear, compare the timestamp when the app provided the Surface against the timestamp when session configuration resumed. This distinguishes late surface delivery from a delayed first frame on the output surface.

- [Verifying stream use cases by directly checking physical sensor metadata](#article-verifying-stream-use-cases-by-directly-checking-physical-sensor-metadata) · CameraX · AndroidX

  If stream use case 1 not supported is logged during session creation, compare the physicalCameraId of that output against SCALER_AVAILABLE_STREAM_USE_CASES for that camera.

- [Two conditions verified by Display P3 tests in recording and JPEG](#article-two-conditions-verified-by-display-p3-tests-in-recording-and-jpeg) · CameraX · AndroidX

  Check whether VideoCapture throws an exception in P3 sessions and verify whether CICP/D50 metadata in JPEG APP2 matches.

- [Why deferred configuration is blocked for MediaCodec and MediaRecorder streams](#article-why-deferred-configuration-is-blocked-for-mediacodec-and-mediarecorder-streams) · CameraX · AndroidX

  If recording session creation fails on API 35 or above, compare the time the MediaCodec or MediaRecorder Surface was attached via addSurface() against the time createCaptureSession() was called.

- [Can Claude Code trace a camera freeze through the logs?](#article-can-claude-code-trace-a-camera-freeze-through-the-logs)

  Give both models the same logs from a resolved incident and withhold the conclusion. Compare how well each model separates the evidence for each hypothesis from what remains unknown.




<a id="article-recovering-camera-sessions-with-surfaces-arriving-after-a-5-second-timeout"></a>

## 2. Recovering camera sessions with surfaces arriving after a 5-second timeout

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

When surface preparation exceeds the designated time while opening the camera, the process stalls in an error state. Previously, if a Surface did not arrive within 5 seconds, session configuration stopped entirely while leaving a stream error.

### Camera HAL/Driver perspective: what it means

If Preview does not appear, compare the timestamp when the app provided the Surface against the timestamp when session configuration resumed. This distinguishes late surface delivery from a delayed first frame on the output surface.


![](../../../assets/images/fallback/newsletter-default.svg)


If a Surface responsible for screen output is not ready in time during camera session initialization, the upper framework raises a timeout error. Previously, UseCaseSurfaceManager in CameraX returned false and stopped waiting once the 5,000 ms monitoring timeout elapsed. Because of this, even if the app provided a Preview or capture Surface late, it could not open a capture session, leaving the camera stalled in an OPENING or PENDING_OPEN state.

This patch changes setupAsync to run the startLateSurfaceSetup coroutine in the background even after invoking the onTimeout callback at the 5-second mark. If a valid Surface arrives late, it completes the CameraGraph configuration and invokes the onTimeoutRecovered callback.

### Clearing stream errors and recovery exceptions

When the delayed Surface connects successfully, the ERROR_STREAM_CONFIG error recorded in CameraStateAdapter is cleared. The camera state then transitions back through OPENING to a normal OPEN state.

However, it does not proceed with recovery in all states. It ignores recovery calls for stale graphs that are already closed or replaced. Even when ERROR_CAMERA_FATAL_ERROR, a critical fault of the camera device itself, is recorded, the timeout recovery logic does not overwrite the existing error.

### What to check in practice

Have Preview SurfaceProvider respond after 5.5 seconds. Check whether session setup resumes on the same graph after ERROR_STREAM_CONFIG is recorded at 5 seconds. If it stays in OPENING, check first whether stopAsync() was called before the response or whether the waiting Surface was closed. If an error that occurred prior to the timeout is displayed again, investigate the cause of that error separately.

This change has been merged into androidx-main. Official library releases and inclusion in product builds have not been confirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX Gerrit Camera - Change 4529611](https://android-review.googlesource.com/c/platform/frameworks/support/+/4529611)

---

<a id="article-verifying-stream-use-cases-by-directly-checking-physical-sensor-metadata"></a>

## 3. Verifying stream use cases by directly checking physical sensor metadata

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

Session failures caused by support list mismatches when configuring multi-camera streams with explicit physical cameras are changing. By updating the previous structure that referenced only logical camera metadata, CameraX now queries the target physical camera static metadata directly.

### Camera HAL/Driver perspective: what it means

If stream use case 1 not supported is logged during session creation, compare the physicalCameraId of that output against SCALER_AVAILABLE_STREAM_USE_CASES for that camera.


![](../../../assets/images/fallback/newsletter-default.svg)


In a multicamera environment, individual physical sensors like wide, ultra-wide, and telephoto have differing hardware capabilities. Consequently, a logical camera might support a specific stream use case (SCALER_AVAILABLE_STREAM_USE_CASES) while a particular physical sensor does not. Previously, CameraGraphConfigProvider checked only the metadata of the logical camera, even when configuring physical streams via setPhysicalCameraId. As a result, it could configure values such as PREVIEW (1) that the physical camera did not support, causing session creation to fail at the HAL level.

This patch updates the session configuration stage so that resolveSessionStreamUseCases queries the metadata of the target physical camera directly. CameraX caches query results to prevent redundant lookups. If a metadata lookup is unavailable or raises an exception, CameraX treats that sensor's use case as unsupported.

### Fallback to DEFAULT on mismatch or mixed use

During validation, if even a single stream included in the session requires a stream use case that the target physical camera does not support, CameraX resets the entire configuration to null so that it operates with the hardware default (DEFAULT).

CameraX also unifies the entire session to the default if streams set to DEFAULT or left unspecified are mixed with streams configured with a specific use case. Furthermore, StreamUseCaseUtil has been refined so that when every UseCase explicitly specifies DEFAULT (0), CameraX distinguishes this from an unconfigured state and accepts it as a valid Interop override.

### What to check in practice

Target a physical camera whose support list omits PREVIEW (1) and request that use case. Check whether CameraX clears the use case specification for all outputs internally. If PREVIEW (1) remains, check whether physicalCameraId was omitted and led CameraX to query the logical camera list instead. When every output explicitly specifies DEFAULT (0), CameraX must retain that configuration.

This change is merged in androidx-main. Official library release and product build deployment remain unconfirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX Gerrit Camera - Change 4530151](https://android-review.googlesource.com/c/platform/frameworks/support/+/4530151)

---

<a id="article-two-conditions-verified-by-display-p3-tests-in-recording-and-jpeg"></a>

## 4. Two conditions verified by Display P3 tests in recording and JPEG

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

Tests have been added to verify whether VideoCapture binding is rejected in sessions where CameraX explicitly specifies Display P3, and what color information remains in captured JPEGs.

### Camera HAL/Driver perspective: what it means

Check whether VideoCapture throws an exception in P3 sessions and verify whether CICP/D50 metadata in JPEG APP2 matches.


![](../../../assets/images/fallback/newsletter-default.svg)


When applying the Wide Color Gamut Display P3 color space to the camera pipeline, compatibility rules among each UseCase bound to a session must be explicit. When Display P3 color space is explicitly specified in CameraX SessionConfig, still images and Preview retain the P3 color space and pass down through the JPEG APP2 header normally, but video recording streams do not allow this.

This patch merged into androidx-main adds DisplayP3DeviceTest and DisplayP3IntegrationRobolectricTest to the coretestapp module. The test code verifies that explicitly binding Display P3 to a session containing VideoCapture throws a CameraException and blocks session configuration immediately.

### Verifying JPEG ICC profiles and image analysis

The on-device test suite checks for Display P3 support in SDR dynamic range targeting Android U (API 34) and above. When a device supports it, the test parses the APP2 segment (0xFFE2) of captured JPEG files directly to rigorously verify whether ISO 15076-1 colorimetry standards (CICP ColourPrimaries 12) and D50-based rXYZ, gXYZ, and bXYZ primary coordinates match.

In addition, assertions verify whether ImageAnalysis YUV_420_888 and RGBA_8888 frames alongside converted bitmaps retain DISPLAY_P3 metadata, and whether PreviewView PERFORMANCE mode screenshot rendering is executed correctly.

### What to check in practice

This change is a test addition in coretestapp. Execution results on actual devices have not been confirmed. Bind VideoCapture to a session explicitly configured with Display P3 and verify whether an exception occurs during the binding phase. If no exception occurs, check first whether the color space was explicitly defined in SessionConfig. If photo colors appear different, compare the JPEG ICC profile against the decoded bitmap color space separately to narrow down where the information diverges.

This change has been merged into androidx-main. Official library releases and inclusion in product builds have not been confirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX Gerrit Camera - Change 4456738](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456738)

---

<a id="article-why-deferred-configuration-is-blocked-for-mediacodec-and-mediarecorder-streams"></a>

## 5. Why deferred configuration is blocked for MediaCodec and MediaRecorder streams

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

Registering media codec surfaces via deferred creation on modern APIs immediately raises an exception at session creation time. Camera2-pipe now excludes media recorder and codec streams from deferred session configuration, waiting to open sessions until surfaces fully arrive.

### Camera HAL/Driver perspective: what it means

If recording session creation fails on API 35 or above, compare the time the MediaCodec or MediaRecorder Surface was attached via addSurface() against the time createCaptureSession() was called.


![](../../../assets/images/fallback/newsletter-default.svg)


Camera2 supports deferred surface configuration, which registers streams without surfaces first, for UI elements whose screen rendering preparation is delayed. Starting in Android API 35, passing MediaCodec or MediaRecorder classes to OutputConfiguration constructors became possible, leading internal framework code to leave them open as lazily configurable targets. However, the actual Camera2 framework does not support deferred creation for media codecs and recorders, throwing an IllegalArgumentException if an actual Surface is not attached via addSurface before calling createCaptureSession.

In the previous Camera2-pipe implementation, OutputType.isLazilyConfigurable() returned true for MEDIA_CODEC and MEDIA_RECORDER on API 35 and higher. Consequently, once surfaces for other streams like Preview were ready, it attempted capture session creation even though media encoder surfaces had not arrived yet, leading to crashes.

### Restricting deferred configuration targets to screen views

This patch removes the API 35 branch from OutputType.isLazilyConfigurable() and restricts types that permit deferred configuration back to only SURFACE_TEXTURE and SURFACE_VIEW. As a result, media codec and recorder streams are created with SimpleOutputConfig, safely waiting to create sessions until actual encoder surfaces are fully ready.

At the same time, maintaining the internal val outputType: OutputType field in SimpleOutputConfig within Streams.kt ensures non-deferred callers or session configuration query logic can verify configured output types normally.

### What to check in practice

On API 35, provide the Preview Surface first and delay connecting the MediaCodec Surface. Session creation via createCaptureSession() should be held off until the recording Surface connects. If an IllegalArgumentException occurs beforehand, check whether SurfaceGraph treated the MEDIA_CODEC output as a lazily configurable type.

This change has been merged into androidx-main. Official library releases and inclusion in product builds have not been confirmed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX Gerrit Camera - Change 4528274](https://android-review.googlesource.com/c/platform/frameworks/support/+/4528274)

---

<a id="article-can-claude-code-trace-a-camera-freeze-through-the-logs"></a>

## 6. Can Claude Code trace a camera freeze through the logs?

_Claude Code v2.1.354 · Anthropic_

The preview froze. The logs point to a late buffer. Where did the delay start? For a camera team evaluating Claude Opus 5.6 and Sonnet 5.6, a useful first question is which of the models’ hypotheses the logs can rule out.

### Camera HAL/Driver perspective: what it means

Give both models the same logs from a resolved incident and withhold the conclusion. Compare how well each model separates the evidence for each hypothesis from what remains unknown.


![Claude Code v2.1.354 release and worktree cleanup bug fix](https://opengraph.githubassets.com/3e912f568b265017679c533690e75d662f7cf6592be057e764b48e194780ea7c/anthropics/claude-code/releases/tag/v2.1.354)

_Image: [Claude Code Changelog - v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)_


### Did the model send engineers down fewer dead ends?

A Klarna experiment that Anthropic describes illustrates the risk of wasting time on false leads. Engineers revisited 9 incidents in the payment flow without giving the models the conclusions of the original investigations. At Medium effort, Opus 5.6 outperformed 5.5 on all 9 cases. It made about a third as many incorrect or unsupported claims as its predecessor. That doesn’t mean it found the root cause in all 9 cases.

Camera teams can run a similar experiment with a resolved preview freeze. Provide the code just before the fix alongside framework, HAL, and kernel logs from that interval, while masking conclusions from the patch and post-mortem. First, have the model align time bases across logs and find identifiers tracking identical capture requests and output buffers.

For example, assume a delay occurs between when the HAL returns results and when consumers can read the buffer. If the model claims the HAL was late returning results, ask for the log entry recording the return for that frame as evidence. If it was returned on time, check when the release fence signaled. If the signal time is unknown, ask what additional logging is needed to distinguish between the two hypotheses.

### Finding files to exclude in large repositories

Opus 5.6 and Sonnet 5.6 both have a 1 million token context window in Claude Code. In the IntelliJ IDEA repository, JetBrains found that what mattered was how the model decided which files to ignore. Opus 5.5 relied on Bazel’s exclusion list and failed the first regression test. Opus 5.6 used the IDE’s file index and correctly ignored changes in excluded directories, including file deletions.

On JetBrains’ internal question-answering benchmark, Opus 5.5 answered 192 of 220 questions correctly. Opus 5.6 answered 217. This tells us little about Sonnet or the chances of a successful HAL patch. If several products have implementations with the same name, check whether the function the model picked is in the actual build. Ask it to identify the build rules and call paths that support its answer.

### What the default settings tell us

In Claude Code v2.1.354, both models start at Medium effort. Stored reasoning effort from 5.5 does not carry over. While account-selected models may update to 5.6, model IDs explicitly specified in configuration files persist, so record model IDs and /effort settings before comparing.

At Medium effort, Anthropic’s FrontierCode 2.0 chart shows Opus improving from 31% for 5.5 to 56% for 5.6. Sonnet rose from 15% to 47%. A separate FrontierCode 2.0 Main table reports scores at Xhigh effort of 57.6% for Opus 5.6 and 52.1% for Sonnet 5.6.

In other evaluations, the direction of change stands out more than rankings. On Terminal-Bench 4.1, Opus rose from 69.2% to 73.0%, while Sonnet dropped from 68.8% to 67.9%. Anthropic previously demonstrated in Terminal-Bench 2.0 that scores can vary depending on resource allocation in execution environments. This study does not explain the cause of the 0.9 percentage point drop in 4.1.

### Choosing a model for repetitive tasks versus root-cause investigations

Pricing per 1 million input and output tokens is $4 and $20 for Opus 5.6, and $2 and $10 for Sonnet 5.6. On FrontierCode 2.0, cost per run for Sonnet 5.6 was $0.59 at Medium and $0.48 at Low. The score dropped from 47% to 42%. In the same evaluation, the Medium cost for Sonnet 5.5 was $0.37.

Factory reported that Sonnet 5.6 at Medium completed about as much work as it did at High on bug fixes and regression tests. It finished faster and used roughly 45% fewer output tokens per run. That figure does not imply a 45% reduction in total cost. Like the two examples above, this is a customer account published by Anthropic.

Try Sonnet Medium first for routine regression tests and Opus Medium for incidents that require tracing events across multiple layers of logs. Give both models the same bug and check whether their tests fail before the fix and pass afterward. Track how many unsupported hypotheses each model produces and how long it takes to rule them out. Those costs can help your team choose a model.

v2.1.354 also fixed an issue where deleting a background session wiped uncommitted changes from other interrupted sessions started in that worktree. To review outputs from both models side by side, keep a git diff of each worktree before cleaning up sessions.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Claude Code Changelog - v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)
- [Claude Opus 5.6 and Claude Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [Anthropic Engineering — Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)


## Further reading

- [Recording failures when VideoCapture and ImageAnalysis run without Preview](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4535519>) — AndroidX Gerrit Camera (2026-12-24) · The HAL failed to register encoder buffers on the Galaxy J7 Neo. On the Redmi Note 12 4G and Galaxy A05s, the camera provider crashed during stream configuration. The change merged into AndroidX routes video through OpenGL for this combination on affected devices.
- [Reset OutputDistributor state on capture session start - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4523044>) — AndroidX Gerrit Camera (2026-12-23) · Reference related to AOSP Camera framework
- [Add fallback resolutions for LEGACY to ResolutionsMerger - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4509703>) — AndroidX Gerrit Camera (2026-12-23) · Reference related to AOSP Camera framework
- [Use targeted onOutputFailure in FrameDistributor.onFailed - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4524844>) — AndroidX Gerrit Camera (2026-12-22) · Reference related to AOSP Camera framework

## References

- [AndroidX Gerrit Camera - Change 4529611](https://android-review.googlesource.com/c/platform/frameworks/support/+/4529611)
- [AndroidX Gerrit Camera - Change 4530151](https://android-review.googlesource.com/c/platform/frameworks/support/+/4530151)
- [AndroidX Gerrit Camera - Change 4456738](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456738)
- [AndroidX Gerrit Camera - Change 4528274](https://android-review.googlesource.com/c/platform/frameworks/support/+/4528274)
- [Claude Code Changelog - v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)
- [Claude Opus 5.6 and Claude Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [Anthropic Engineering — Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)
