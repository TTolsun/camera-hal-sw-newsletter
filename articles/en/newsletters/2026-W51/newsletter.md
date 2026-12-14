# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

This issue examines why session support queries disagreed during concurrent HLG10 Preview and Ultra HDR setups, alongside an HDR recording issue where encoder handling distorted file metadata. We look at an on-device technique that checks six criteria in real time for auto-capture, as well as an interactive offline museum audio tour controlled via smart glass touch gestures. We also investigate how internal WebView graphics rendering stalled the UI thread for 850 ms, and share a practical tip for resuming interrupted workflows directly from a failed step.

- [Why HDR recording color ranges varied across encoders](#article-why-hdr-recording-color-ranges-varied-across-encoders) · CameraX · AndroidX

  Even when camera buffers are limited range, encoder implementations may either honor the buffer data or prioritize internal encoder settings, leading to corrupted color metadata in output files.

- [Passing six capture conditions on device in a single pass](#article-passing-six-capture-conditions-on-device-in-a-single-pass)

  Because the SDK automatically scales down the short edge of live camera frames to at most 768 px, designers of model-based auto-capture flows must account for the difference between the native camera resolution and the downscaled input size.

- [How repeated WebView graphics stalled the UI thread for 850 ms](#article-how-repeated-webview-graphics-stalled-the-ui-thread-for-850-ms)

  If the main UI thread freezes during inter-process communication calls, engineers can inspect whether background graphics workloads in components like WebView are consuming system resources.

- [Starting offline museum audio tours with a smart glass tap](#article-starting-offline-museum-audio-tours-with-a-smart-glass-tap)

  Because smart glass camera feeds are passed to the smartphone for processing, developers must first ensure the host device can handle vision pipelines and language model inference entirely on device.

- [Why concurrent HLG10 Preview and Ultra HDR capture configurations were rejected](#article-why-concurrent-hlg10-preview-and-ultra-hdr-capture-configurations-were-rejected) · CameraX · AndroidX

  In environments that strictly validate BLOB or non-10-bit formats like HAL-native JPEG_R and EmulatedSensor, developers should confirm individual Surfaces receive SDR profiles and verify that pre-configuration support queries match actual session binding behavior when combining HLG10 Preview with Ultra HDR.

- [Resuming interrupted workflows without restarting from the beginning](#article-resuming-interrupted-workflows-without-restarting-from-the-beginning)

  Unlike starting a new run, resuming requires verifying that agents that already completed their tasks are properly excluded from the re-execution queue.




<a id="article-why-hdr-recording-color-ranges-varied-across-encoders"></a>

## 2. Why HDR recording color ranges varied across encoders

_CameraX · AndroidX · AndroidX Gerrit_

When recording video without OpenGL, devices such as the Galaxy S24 mistakenly tagged limited-range camera buffers as full range based on encoder settings. This color range tagging mismatch distorted HDR video metadata by misrepresenting the actual brightness steps of the recorded pixels.

### Camera HAL/Driver perspective: what it means

Even when camera buffers are limited range, encoder implementations may either honor the buffer data or prioritize internal encoder settings, leading to corrupted color metadata in output files.


![](../../../assets/images/fallback/newsletter-default.svg)


### Mismatch between camera buffers and encoder settings

When recording HDR video using HLG or PQ, color ranges were tagged inconsistently depending on the recording pipeline. The existing encoder configuration was set to full range to reflect the BT2020_HLG and BT2020_PQ specifications in DataSpace. However, across all tested devices, camera buffers themselves were delivered in limited range.

The problem surfaced on regular pipelines that bypass OpenGL. While most encoders follow the range of the incoming camera buffer, encoders on some devices, including the Galaxy S24, prioritized the encoder configuration values over the buffer attributes. A color range tag is metadata instructing the display on how to render pixel values. When this tag diverged from the actual pixel range, limited-range data was incorrectly tagged as full range. Conversely, on pipelines routing through OpenGL, EGL color space attributes set on the encoder input Surface forced the output to full range.

### Unifying encoder range and cleaning Surface attributes

To resolve this discrepancy, both HLG and PQ encoder configurations were standardized to limited range. In addition, EGL color space attributes previously applied to the encoder input Surface were removed. Adopting the approach used by GlUtil in androidx.media3, the encoder configuration now fully governs the color range.

This change applies across OpenGL processing in CameraX, including StreamSharing and concurrent camera setups. Surfaces displaying video on screen retain their existing HLG attributes, while API 33 and higher were updated to use PQ attributes alongside them for HDR10 and HDR10+.

When using identical input buffers, developers can compare encoder settings and metadata tags in resulting files depending on whether OpenGL is active. Because metadata tags and actual input pixel ranges are distinct properties, evaluating both values separately provides clear diagnostic insight. Note that this fix is confirmed merged into the androidx-main branch; whether it has been released in an official library or shipped in production builds remains unconfirmed by this source.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Use limited range for HDR video recording](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493961)

---

<a id="article-passing-six-capture-conditions-on-device-in-a-single-pass"></a>

## 3. Passing six capture conditions on device in a single pass

_Android Developers Blog_

In the Single-pass checklist with Auto-capture demo, pointing the camera evaluates six portrait criteria and automatically takes a picture the moment all are satisfied. Without waiting for large language models to generate full sentences, supported Gemini Nano 4 devices complete the decision in hundreds of milliseconds.

### Camera HAL/Driver perspective: what it means

Because the SDK automatically scales down the short edge of live camera frames to at most 768 px, designers of model-based auto-capture flows must account for the difference between the native camera resolution and the downscaled input size.


![](../../../assets/images/fallback/newsletter-default.svg)


### Multi-rule verification in a single pass

Capturing images for strict formats like passport photos, employee badges, or receipts previously required training custom classification models or uploading images to external servers for validation. The newly introduced ML Kit Decisions API (Alpha) uses Gemini Nano 4 to evaluate text and image inputs in a single pass without extra decoding.

The Photo Check demo included in the Google AI Edge Gallery Decision Lab applies this pipeline to live camera frames. It simultaneously evaluates six criteria on a live frame: head position, eyes open, facing forward, no glasses, face unobstructed, and appropriate distance. Once all criteria are met, it triggers auto-capture on device, keeping personal photos local and protected.

### Calibrated probabilities and execution constraints

The API provides three basic decision types: Yes/No, Pick one, and Rate it. Each result returns calibrated probabilities between 0.0 and 1.0 along with a decisiveness score. Developers can tune confidence thresholds to balance precision and recall.

The initial alpha release functions only while the host app is in the foreground, processing text and image inputs on devices supporting Gemini Nano 4. The SDK automatically downscales camera frames so the short edge does not exceed 768 px. For unsupported hardware or complex document parsing, apps must fall back to legacy rule engines or cloud APIs.

When implementing real-time camera verification, developers can inspect the BooleanResult and ScoreResult probability values and response latency returned by the SDK upon frame delivery to verify whether trigger conditions are met.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Fast, trusted calibrated on-device decisions with the new ML Kit Decisions API](https://developer.android.com/blog/posts/fast-calibrated-on-device-decisions-ml-kit-decisions-api)
- [ML Kit · GenAI Decisions API](https://developers.google.com/ml-kit/genai/decision/android)

---

<a id="article-how-repeated-webview-graphics-stalled-the-ui-thread-for-850-ms"></a>

## 4. How repeated WebView graphics stalled the UI thread for 850 ms

_Android Developers Blog_

Tracking an issue where the UI thread froze for about 850 ms during user interactions revealed that a 4.5MB looping GIF inside a webview was completely consuming CPU rendering resources. Indian logistics platform Porter, where drivers on long shifts accumulated memory leaks, uncovered this bottleneck through production profiling.

### Camera HAL/Driver perspective: what it means

If the main UI thread freezes during inter-process communication calls, engineers can inspect whether background graphics workloads in components like WebView are consuming system resources.


![](../../../assets/images/fallback/newsletter-default.svg)


### Webview rendering hijacked the UI thread

In environments where many delivery drivers keep an app running for extended periods, subtle memory leaks and garbage collection overhead accumulate easily, leading to ANRs and out-of-memory (OOM) crashes. Pinpointing the root cause was difficult with standard logs and dashboards, but analyzing heap dumps and system traces collected from real devices using ProfilingManager, supported on Android 15 and higher, revealed the concrete issue.

Batch analysis of system traces collected across large numbers of devices showed that during a high-traffic promotional screen flow, the median percentage of slow frames reached approximately 80%. An investigation of intervals where Choreographer#doFrame calls handling screen frame updates stalled on the UI thread for around 850 ms showed that the main UI thread was blocked, waiting on synchronous communication results sent to the webview service process. At the same time, the underlying webview GPU thread also sat idle. Tracing the root cause revealed a 4.5MB looping GIF image inside the webview that completely depleted CPU rendering resources on low-end devices.

### Background infinite loop and graphic optimization

Separately, analyzing heap dumps capturing live runtime memory states exposed another defect that was draining Java heap memory. An external SDK worker that failed during startup initialization entered an infinite loop, continuously re-registering with a zero-second delay under WorkManager REPLACE policy. In some collected heap dumps, internal objects created by just two workers exceeded 625,000, consuming approximately 65% of the total Java heap.

The engineering team replaced the heavy looping GIF with optimized web graphics and corrected the SDK worker initialization verification logic to explicitly cancel failed tasks. After applying these measures alongside several other optimizations, Porter reduced 99th percentile (P99) memory usage by 35.5%. User-perceived ANR rates dropped by 56.0%, and weekly fatal OOM crash frequency decreased by 71.5%.

Developers can use a profiler to separately verify whether the main thread is blocked waiting for inter-process synchronous responses in system traces, and whether repeatedly registered work objects flood heap dumps.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [How Porter cut user-perceived ANRs by 56% and memory use by 35% with ProfilingManager](https://developer.android.com/blog/posts/porter-cut-anrs-memory-use-profiling-manager)
- [Android Developers · ProfilingManager](https://developer.android.com/topic/performance/tracing/profiling-manager/overview)

---

<a id="article-starting-offline-museum-audio-tours-with-a-smart-glass-tap"></a>

## 5. Starting offline museum audio tours with a smart glass tap

_Android Developers Blog_

Looking at an exhibited artwork, a visitor can tap the smart glass touchpad to identify the piece and swipe to ask questions. The newly released Android XR audio tour sample forwards the glass camera feed to a paired smartphone for on-device AI processing, providing spoken commentary without requiring an active internet connection.

### Camera HAL/Driver perspective: what it means

Because smart glass camera feeds are passed to the smartphone for processing, developers must first ensure the host device can handle vision pipelines and language model inference entirely on device.


![](../../../assets/images/fallback/newsletter-default.svg)


### Dividing roles between glasses and phone

In Android XR environments, smart glasses serve as personal input and output accessories close to the user. The Jetpack Projected library keeps primary application logic on the host smartphone while routing visuals and audio to the connected glasses and forwarding touchpad input back to the phone.

Cameras mounted on the glasses stream live video to the smartphone runtime environment through CameraX. The smartphone app receives and processes this video within a projection context that binds glass display surfaces and input events together. Runtime permission requests are also managed cooperatively across both devices through this library.

### Completing vision and generative AI on device

After completing initial asset downloads, this sample runs entirely on device without external network connections. In camera frames forwarded to the smartphone, ML Kit Barcode Scanning reads QR codes, or ML Kit Object Detection crops artworks before MediaPipe Image Embedder matches them against an exhibition catalog.

When a visitor swipes the glass touchpad and speaks a question, ML Kit GenAI Speech Recognition transcribes the voice. The Gemini Nano-powered ML Kit GenAI Prompt API then drafts an answer, which local text-to-speech delivers through the glass speakers.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Start building audio experiences for intelligent eyewear today](https://developer.android.com/blog/posts/start-building-audio-experiences-for-intelligent-eyewear-today)
- [Android XR samples · XR Museum Audio Tour](https://github.com/android/xr-samples/tree/main/augmented-experiences/xr-museum-audio-tour)

---

<a id="article-why-concurrent-hlg10-preview-and-ultra-hdr-capture-configurations-were-rejected"></a>

## 6. Why concurrent HLG10 Preview and Ultra HDR capture configurations were rejected

_CameraX · AndroidX · AndroidX Gerrit_

When configuring an HLG10 Preview alongside Ultra HDR ImageCapture, pre-checks via CameraInfo.isSessionConfigSupported incorrectly reported the setup as unsupported. However, directly binding the camera session often succeeded, creating a discrepancy between pre-flight queries and real execution.

### Camera HAL/Driver perspective: what it means

In environments that strictly validate BLOB or non-10-bit formats like HAL-native JPEG_R and EmulatedSensor, developers should confirm individual Surfaces receive SDR profiles and verify that pre-configuration support queries match actual session binding behavior when combining HLG10 Preview with Ultra HDR.


![](../../../assets/images/fallback/newsletter-default.svg)


### Session configuration propagation causes validation failure

Android CTS specifications and VINTF contracts require that 10-bit dynamic range profiles only be assigned to PRIVATE or P010 Surfaces. In environments with HAL-native JPEG_R support or EmulatedSensor, supplying a profile other than standard SDR to non-10-bit outputs, including BLOB formats, causes the HAL to reject the session configuration.

Ultra HDR images embed gainmap information into the output to deliver high contrast on compatible screens, but the JPEG_R buffer format itself is treated as a non-10-bit Surface. Prior CameraX validation logic copied the session HLG10 configuration directly onto the JPEG_R Surface. Consequently, flows checking maximum-size JPEG_R Surfaces, such as video stabilization checks on the Galaxy S26, mistakenly rejected valid session configurations.

### Normalizing dynamic range by Surface format

The patch introduces a resolveSurfaceDynamicRange function that checks the Surface format and falls back non-10-bit formats to standard SDR. Only PRIVATE, P010 on API 31 and above, or unspecified Surfaces retain the requested 10-bit profile.

In contrast, explicit non-10-bit formats such as JPEG, JPEG_R, RAW_SENSOR, and YUV_420_888 are normalized to standard SDR. Profiles manually configured by developers via Camera2Interop are preserved as exceptions. Under identical conditions, developers can compare the return value of support queries with actual binding outcomes for HLG10 Preview and Ultra HDR ImageCapture combinations. This change is confirmed merged into the androidx-main branch; whether it has been published in an official release or deployed in production builds cannot be confirmed from this source.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [Android Developers · Ultra HDR Image Format](https://developer.android.com/media/platform/hdr-image-format)

---

<a id="article-resuming-interrupted-workflows-without-restarting-from-the-beginning"></a>

## 7. Resuming interrupted workflows without restarting from the beginning

_Claude Code Changelog_

Imagine an AI agent team where one agent finishes code exploration and execution halts during subsequent testing. Users can now press the p key in the /workflows screen to resume execution from the interrupted test step without starting the entire workflow over.

### Camera HAL/Driver perspective: what it means

Unlike starting a new run, resuming requires verifying that agents that already completed their tasks are properly excluded from the re-execution queue.


![](../../../assets/images/fallback/newsletter-default.svg)


### Resuming directly from the failed workflow view

Claude Code v2.1.345 introduces a control to resume workflows that failed or were stopped mid-execution by the user.

Pressing the p key on the keyboard in the /workflows list view continues execution from the point of interruption without re-running agents that have already finished.

### Difference between completed steps and intermediate state

Following the earlier example, an agent that completed code exploration is skipped, and execution resumes from the test agent that encountered an error.

However, the release notes do not specify whether fine-grained intermediate state within an interrupted agent is fully preserved.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [v2.1.345 · Claude Code](https://github.com/anthropics/claude-code/releases/tag/v2.1.345)


## References

- [Use limited range for HDR video recording](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493961)
- [Fast, trusted calibrated on-device decisions with the new ML Kit Decisions API](https://developer.android.com/blog/posts/fast-calibrated-on-device-decisions-ml-kit-decisions-api)
- [ML Kit · GenAI Decisions API](https://developers.google.com/ml-kit/genai/decision/android)
- [How Porter cut user-perceived ANRs by 56% and memory use by 35% with ProfilingManager](https://developer.android.com/blog/posts/porter-cut-anrs-memory-use-profiling-manager)
- [Android Developers · ProfilingManager](https://developer.android.com/topic/performance/tracing/profiling-manager/overview)
- [Start building audio experiences for intelligent eyewear today](https://developer.android.com/blog/posts/start-building-audio-experiences-for-intelligent-eyewear-today)
- [Android XR samples · XR Museum Audio Tour](https://github.com/android/xr-samples/tree/main/augmented-experiences/xr-museum-audio-tour)
- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [Android Developers · Ultra HDR Image Format](https://developer.android.com/media/platform/hdr-image-format)
- [v2.1.345 · Claude Code](https://github.com/anthropics/claude-code/releases/tag/v2.1.345)
