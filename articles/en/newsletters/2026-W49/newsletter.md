# 2026 W48 (11.23 ~ 11.29)





<a id="issue-briefing"></a>

## 1. What the HAL team should check first this week

Start with devices where torch or 3A requests hang and Xiaomi devices where stabilized preview stalls after a restart. Record the CameraX version used by the test app and check which fixes it contains. We found no direct changes to platform Camera2, CameraService or the HAL in the records reviewed. For November 23–29 (KST), we checked public Gerrit merge titles and changed paths in frameworks/base (Camera2 API and framework), frameworks/av (CameraService), hardware/interfaces and hardware/libhardware (HAL interfaces), system/media (metadata) and cts (compatibility tests). Access to some per-path Gitiles logs was limited. The review did not cover private vendor or SoC HAL implementations or establish which changes shipped in device images.

- [When a torch request hangs, check whether capture results are still arriving](#article-when-a-torch-request-hangs-check-whether-capture-results-are-still-arriving) · AndroidX

  If results keep arriving, compare the requested FLASH_MODE with the value in each result. For a 3A request, compare the relevant AE, AF or AWB mode. If callbacks stop, measure the time from the last result to request completion.

- [Xiaomi 14T Pro preview can stall after a session reopens](#article-xiaomi-14t-pro-preview-can-stall-after-a-session-reopens) · AndroidX

  Check whether the stall requires reusing the same Surface. Log the session ID alongside each frame number so you can tell late frames from the old session apart from frames delivered by the new one.

- [When CameraPipe includes HAL pipeline depth in its memory budget](#article-when-camerapipe-includes-hal-pipeline-depth-in-its-memory-budget) · AndroidX

  If a high-resolution repeating stream drops buffered frames early, compare the actual buffer allocation with CameraPipe’s estimate at the moment of eviction.




<a id="article-when-a-torch-request-hangs-check-whether-capture-results-are-still-arriving"></a>

## 2. When a torch request hangs, check whether capture results are still arriving

_AndroidX · CameraX / Camera2 Pipe_

If a torch or 3A request never completes, first check whether the app is still receiving capture result callbacks.

### Camera HAL/Driver perspective: what it means

If results keep arriving, compare the requested FLASH_MODE with the value in each result. For a 3A request, compare the relevant AE, AF or AWB mode. If callbacks stop, measure the time from the last result to request completion.


![](../../../assets/images/fallback/android.svg)


On November 25, AndroidX added frame-count and time limits to Camera2 Pipe’s update3A(). If frames keep arriving but the results never report the requested mode, the wait can end with FRAME_LIMIT_REACHED or TIME_LIMIT_REACHED. Torch on and off requests use the same path and inherit its default limits. A separate CameraX change merged on November 24 limits how long torch on, torch off and 3A metering-region updates can wait in elapsed time. That limit still applies if the camera graph stays open but stops delivering frames.

### What to check on the device

Run two cases. In the first, keep returning results without the requested mode. In the second, stop the result callbacks. Record when the call completes in each case. After restoring frame delivery, verify that the next torch request also completes.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [Camera2 Pipe update3A change](https://android.googlesource.com/superprojects/androidx/+/2dfb96e1686336fac7ef50dcd177869a4d8b0908)
- [CameraX torch and 3A timeout change](https://github.com/androidx/androidx/commit/75d4f1d3b49c5690d78b9cb202026420128fe98e)

---

<a id="article-xiaomi-14t-pro-preview-can-stall-after-a-session-reopens"></a>

## 3. Xiaomi 14T Pro preview can stall after a session reopens

_AndroidX · CameraX / Camera2 Pipe_

On the Xiaomi 14T Pro and Redmi K70 Ultra, stopping and restarting a stabilized preview can leave the next session without frames.

### Camera HAL/Driver perspective: what it means

Check whether the stall requires reusing the same Surface. Log the session ID alongside each frame number so you can tell late frames from the old session apart from frames delivered by the new one.


![](../../../assets/images/fallback/android.svg)


On the Xiaomi 14T Pro and Redmi K70 Ultra, reusing the same stabilized preview Surface after stopping a session could trigger a burst of ERROR_CAMERA_REQUEST errors. The next session could then stop delivering frames. AndroidX now skips stopRepeating() and abortCaptures() when stopping a session on these devices. Work on the session shutdown sequence is still open.

A separate change that week updated UseCaseCombinationTest. During teardown, it waits up to 5 seconds for outstanding frames to drain, then checks for 2 consecutive seconds with no frames. In the stop-and-reopen test, it allows up to 15 seconds for 10 frames to arrive. These limits are pass criteria for this AndroidX test.

### What to check on the device

Compare reopening with the same Surface against reopening with a new one. Attribute each frame to its session before counting it as evidence that preview has resumed.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX workaround for Xiaomi devices](https://github.com/androidx/androidx/commit/99d24a0ce3ef87d71a96338559b9c190f3d4285d)
- [Session teardown and reopen test change](https://android.googlesource.com/platform/frameworks/support/+/9f78b3400f8fd9e89e92061ca06c588ba5e6c89e)

---

<a id="article-when-camerapipe-includes-hal-pipeline-depth-in-its-memory-budget"></a>

## 4. When CameraPipe includes HAL pipeline depth in its memory budget

_AndroidX · CameraX / Camera2 Pipe_

CameraPipe can evict buffered frames too early if the headroom it budgets for pipeline depth exceeds what the HAL actually reserves.

### Camera HAL/Driver perspective: what it means

If a high-resolution repeating stream drops buffered frames early, compare the actual buffer allocation with CameraPipe’s estimate at the moment of eviction.


![](../../../assets/images/fallback/android.svg)


When CameraPipe estimates memory use for a large repeating stream, it sets aside headroom based on HAL pipeline depth. If the HAL does not reserve that many buffers for the stream, CameraPipe can overestimate memory use and evict buffered frames too soon under memory pressure. AndroidX added ImageSourceConfig.enablePipelineMemoryReservation, which defaults to true. Turning it off for such a stream removes the pipeline-depth margin from the estimate. The calculation also skips external Surface streams without a CameraPipe-managed ImageSource.

### What to check on the device

For a high-resolution repeating stream, log the actual buffer allocation, CameraPipe’s estimated requirement and the time of each eviction. Check whether the estimate exceeded the allocation at that point before deciding whether to disable the option.

[Back to this week’s HAL checks](#issue-briefing)

**Sources**

- [AndroidX memory budget change](https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096)


## Further reading

- [Qualcomm CAMSS patch proposes start-of-frame timestamps for capture buffers](<https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/>) — linux-media (2026-11-28) · The v3 patch submitted on November 28 (KST) proposes using the counter value that the CSID latches at the start of a frame as the V4L2 buffer timestamp. The frame-sync event timestamp is outside its scope. The author’s measurements cover only the QCM2290 and IMX219 combination. For products that synchronize images with IMU samples, check whether the HAL uses this buffer timestamp and track the patch’s merge status.
- [CameraGraphSimulator now models request template metadata](<https://android.googlesource.com/superprojects/androidx/+/8f38acc6dda2ea0297daa6e6978b8bb1275cb186>) — AndroidX (2026-11-25) · On a device, a Camera2 request template can supply default values for keys the app does not set. The simulator omitted those defaults, so simulated results could differ from device results. AndroidX populated its test templates with defaults read from the front and rear cameras of a Pixel 10 Pro. It also retains values from partial results in the final result for the same frame. Compare the target device’s default request with the simulated request. To exercise the two paths independently, check one key the test never sets and another supplied only in a partial result.
- [Which component reports HDR support?](<https://android.googlesource.com/platform/frameworks/support/+/95f787a45497b9a54579fbd1a20c6709b4e07ffc>) — AndroidX (2026-11-27) · On the Samsung SM-F766U, CameraX VideoCapture selected HDR10+ for an HDR_UNSPECIFIED_10_BIT request. The test failed because its output used the Recorder’s list of supported profiles, which did not include HDR10+. The revised test output uses the camera’s supported dynamic ranges and resolutions. For a camera-output test, use the camera’s capabilities. For a recording test, use combinations supported by both the camera and encoder.

## References

- [Camera2 Pipe update3A change](https://android.googlesource.com/superprojects/androidx/+/2dfb96e1686336fac7ef50dcd177869a4d8b0908)
- [CameraX torch and 3A timeout change](https://github.com/androidx/androidx/commit/75d4f1d3b49c5690d78b9cb202026420128fe98e)
- [AndroidX workaround for Xiaomi devices](https://github.com/androidx/androidx/commit/99d24a0ce3ef87d71a96338559b9c190f3d4285d)
- [Session teardown and reopen test change](https://android.googlesource.com/platform/frameworks/support/+/9f78b3400f8fd9e89e92061ca06c588ba5e6c89e)
- [AndroidX memory budget change](https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096)
- [linux-media v3 patch submission](https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/) — [Full patch series](https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/T/#t)
- [CameraGraphSimulator now models request template metadata](https://android.googlesource.com/superprojects/androidx/+/8f38acc6dda2ea0297daa6e6978b8bb1275cb186)
- [Which component reports HDR support?](https://android.googlesource.com/platform/frameworks/support/+/95f787a45497b9a54579fbd1a20c6709b4e07ffc)
- [AOSP public Gerrit](https://android-review.googlesource.com/)
