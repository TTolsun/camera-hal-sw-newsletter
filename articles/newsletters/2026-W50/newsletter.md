# 2026 W49 (11.30 ~ 12.06)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

Android 17 QPR2가 공개됐다. CTS·VTS 17.2 R1로 호환성을 시험할 때는 패키지 버전과 CTS Verifier가 쓰는 Python 경로를 먼저 확인하자. CameraX에서는 일부 Exynos 850 기기의 플래시 촬영 실패와 세션 조회가 활성 설정을 바꾸던 문제를 다룬다. 프리뷰가 끊길 때는 HAL이 프레임을 넘긴 시각과 화면에 표시된 시각을 나눠 살펴본다.

- [Android 17 QPR2 공개, 출력별 물리 카메라 ID를 읽는 법](#article-android-17-qpr2-id)

  앱에서 읽는 값은 출력 설정이다. 이 API 추가만으로 HAL 인터페이스 변경이나 개별 제품의 탑재 여부까지 확인할 수는 없다.

- [CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건](#article-cts-vts-17-2-r1)

  새 태그만으로 Camera HAL이나 Camera ITS의 개별 합격 기준이 바뀌었다고 볼 수 없다. 실패한 테스트의 판정 코드와 적용 조건을 별도로 확인한다.

- [Exynos 850에서 플래시 촬영이 멈춘 이유, 촬영 직전의 AE 설정](#article-exynos-850-ae) · AndroidX

  먼저 최종 요청에 준비 전 값이 남았는지 살핀다. 이번 수정은 CameraX에 병합됐으며 Exynos ISP·벤더 HAL 변경이나 배포 라이브러리와 제품 반영 여부는 확인되지 않았다.

- [CameraX, 세션 지원 여부를 조회할 때 활성 카메라 설정 보존](#article-camerax) · AndroidX

  지원 여부를 조회해도 실제 세션 생성 성공이 보장되지는 않는다. AndroidX 병합은 확인했지만 배포 버전과 제품 반영 여부, HAL 계약 변경은 확인되지 않았다.

- [프리뷰 끊김, HAL 전달 시각과 화면 표시 시각을 나눠 본다](#article-hal)

  표시 지연만으로 병목 위치를 단정할 수 없다. 이 API는 측정 수단이며 제품별 지원 여부와 HAL 성능 개선 효과는 확인되지 않았다.




<a id="article-android-17-qpr2-id"></a>

## 2. Android 17 QPR2 공개, 출력별 물리 카메라 ID를 읽는 법

_Camera2 · SDK 37.2_

멀티 카메라에서 특정 렌즈로 보낼 출력을 지정했다면 이제 앱에서 그 설정을 다시 읽을 수 있다.

### Camera HAL/Driver 관점에서의 의미

앱에서 읽는 값은 출력 설정이다. 이 API 추가만으로 HAL 인터페이스 변경이나 개별 제품의 탑재 여부까지 확인할 수는 없다.


![](../../assets/images/fallback/android.svg)


Google이 12월 3일 Android 17 QPR2(SDK 37.2) 소스를 AOSP에 공개했다. 8월 28일에 작성된 SDK 37.1과 37.2의 API 비교 문서를 보면 OutputConfiguration에 getPhysicalCameraId()가 추가됐다. 이번 주에 공개된 것은 플랫폼 소스다.

이 메서드는 출력에 지정한 물리 카메라 ID를 반환한다. 논리 카메라에 맡겨 특정 물리 카메라를 지정하지 않은 출력에서는 null을 반환한다. 따라서 null만으로 렌즈 선택 실패를 판단할 수 없다. 촬영 순간 실제로 어느 센서가 쓰였는지도 이 값만으로는 알 수 없다.

### 출력별 ID 대조

같은 세션에 물리 카메라를 지정한 출력과 지정하지 않은 출력을 넣는다. 출력별 조회값과 HAL configureStreams()에 전달된 스트림의 physicalCameraId를 대조한다. 미지정 상태는 계층별 표현이 다를 수 있으므로 따로 기록한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Android 17 QPR2 공개 발표](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API 변경 목록](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [물리 카메라 ID 반환 조건](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)

---

<a id="article-cts-vts-17-2-r1"></a>

## 3. CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건

_Android 호환성 · CTS / VTS_

QPR2 호환성 시험을 시작하기 전에 테스트 패키지 버전과 CTS Verifier가 실제로 쓰는 Python 경로를 고정하자.

### Camera HAL/Driver 관점에서의 의미

새 태그만으로 Camera HAL이나 Camera ITS의 개별 합격 기준이 바뀌었다고 볼 수 없다. 실패한 테스트의 판정 코드와 적용 조건을 별도로 확인한다.


![](../../assets/images/fallback/android.svg)


12월 3일 오전 7시 43분과 44분(한국 시간)에 AOSP에 각각 android-cts-17.2_r1과 android-vts-17.2_r1 태그가 붙었다. Google은 CTS와 CTS Verifier 17.2 R1을 ARM과 x86용으로 제공한다. VTS는 소스 태그를 확인했다.

Android 17 QPR2 기기를 대상으로 CTS Verifier 호스트 측 테스트를 실행하려면 PC에 Python 3.12 이상이 필요하다. 개발자 터미널과 CI 작업이 서로 다른 가상 환경을 쓰면 같은 PC에서도 버전이 달라질 수 있다. 두 태그의 빌드 파일에서 비교할 모듈로 CTS의 CtsCameraTestCases와 VTS의 VtsAidlHalCameraProvider_TargetTest를 찾을 수 있다.

### 호환성 시험 전 점검

CI 작업 안에서 Python 실행 파일 경로와 버전을 남긴다. 같은 기기와 빌드에서 기존 패키지와 17.2 R1의 카메라 모듈 목록, 실행 조건, 건너뛴 사유를 비교한다. 새 실패가 나오면 호스트에서 실행이 막혔는지 기기에서 판정에 실패했는지 먼저 구분한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CTS 17.2 R1 태그](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1)
- [VTS 17.2 R1 태그](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1)
- [CTS 및 CTS Verifier 다운로드](https://source.android.com/docs/compatibility/cts/downloads)
- [CTS Verifier 호스트 요건](https://source.android.com/docs/whatsnew/android-17-release)
- [CTS 카메라 모듈](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp)
- [VTS 카메라 제공자 모듈](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp)

---

<a id="article-exynos-850-ae"></a>

## 4. Exynos 850에서 플래시 촬영이 멈춘 이유, 촬영 직전의 AE 설정

_AndroidX · AndroidX · CameraX / Camera2 Pipe_

삼성 Exynos 850을 쓰는 일부 기기에서 토치를 플래시처럼 켜고 사진을 찍으면 촬영이 실패하거나 시간이 초과됐다.

### Camera HAL/Driver 관점에서의 의미

먼저 최종 요청에 준비 전 값이 남았는지 살핀다. 이번 수정은 CameraX에 병합됐으며 Exynos ISP·벤더 HAL 변경이나 배포 라이브러리와 제품 반영 여부는 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


12월 4일 AndroidX에 반영된 수정은 CameraX가 촬영 요청을 만드는 순서를 바꿨다. 기존에는 UseCaseCameraRequestControlImpl.issueSingleCaptureAsync()가 촬영 준비 전에 설정을 합쳤다. 요청에 CONTROL_AE_MODE가 이미 있으면 CameraPipe는 이후 갱신된 자동 노출(AE) 값을 건너뛰었다. Low Light Boost와 토치를 함께 쓸 때는 플래시 모드도 잘못 전달될 수 있었다.

수정 후에는 CapturePipelineImpl.submitRequestInternal()이 토치 켜기, 저조도 부스트 일시 중지, 화면 플래시 준비 등 해당 작업을 마친 다음 설정을 한 번 읽는다. 이렇게 해야 최종 사진 요청에 준비 단계의 변경이 반영된다.

### 촬영 요청 추적

같은 장면에서 Torch-as-Flash를 쓰고 Low Light Boost를 켰을 때와 껐을 때를 비교한다. 준비 요청부터 정지 사진 요청까지 프레임별 CONTROL_AE_MODE, FLASH_MODE, CONTROL_AE_PRECAPTURE_TRIGGER와 촬영 완료 시각을 기록한다. 화면 플래시는 지원 기기에서 별도로 시험한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CameraX 플래시 요청 수정](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)

---

<a id="article-camerax"></a>

## 5. CameraX, 세션 지원 여부를 조회할 때 활성 카메라 설정 보존

_AndroidX · AndroidX · Extensions / SessionConfig_

확장 기능을 켠 채로 촬영 구성을 조회하면 실제와 다른 조건으로 지원 여부를 계산하고 사용 중인 카메라 설정까지 바꿀 수 있었다.

### Camera HAL/Driver 관점에서의 의미

지원 여부를 조회해도 실제 세션 생성 성공이 보장되지는 않는다. AndroidX 병합은 확인했지만 배포 버전과 제품 반영 여부, HAL 계약 변경은 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


12월 2일 AndroidX에 반영된 변경은 CameraInfo.isSessionConfigSupported(), getSupportedFrameRateRanges(), 내부의 isResolvedFeatureGroupSupported()가 쓰는 모의 구성 경로를 고쳤다. 기존 UseCaseAdditionSimulator는 카메라 ID만으로 어댑터를 선택해 확장 설정과 카메라 필터가 지정한 조건을 놓쳤다. simulateAddUseCases()가 실제 카메라에 설정을 적용하는 문제도 있었다.

수정 후에는 모의 구성에 CameraInfoInternal과 SessionConfig.cameraFilter를 전달해 Extensions 설정과 물리 카메라 ID를 보존한다. 조회 중에는 applyCameraConfig()를 호출하지 않는다. 프리뷰가 꼭 필요한 확장 모드에서는 임시 프리뷰에 Surface를 연결하는 시점도 실제 적용 단계로 미뤘다.

### 조회 전후의 프리뷰 비교

프리뷰를 켜고 같은 물리 카메라와 확장 모드에서 지원 여부를 반복 조회한다. 조회 전후의 설정과 프레임 간격을 기록한 뒤 HDR, RAW, 색 공간을 하나씩 바꿔 조회 결과와 실제 세션 생성 결과를 비교한다. 실패하면 configureStreams()까지 요청이 도달했는지도 살핀다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CameraX 확장 설정 보존](https://android.googlesource.com/superprojects/androidx/+/f7e0c5a3e0b78f9e6a9c3789b77fe716b25c9af4)

---

<a id="article-hal"></a>

## 6. 프리뷰 끊김, HAL 전달 시각과 화면 표시 시각을 나눠 본다

_Android 17 QPR2 · SurfaceView / SurfaceControl_

카메라가 프레임을 제때 넘겨도 화면에는 늦게 나타날 수 있다. QPR2에서는 화면에 표시하려던 시각과 실제로 표시한 시각을 비교할 수 있다.

### Camera HAL/Driver 관점에서의 의미

표시 지연만으로 병목 위치를 단정할 수 없다. 이 API는 측정 수단이며 제품별 지원 여부와 HAL 성능 개선 효과는 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


Google은 12월 3일 QPR2 공개 발표에서 SurfaceView와 SurfaceControl의 registerOnJankDataListener()를 소개했다. SDK 37.2에서 추가된 이 메서드로 프레임의 목표 표시 시각, 실제 표시 시각과 끊김 유형을 받을 수 있다.

목표 표시 시각이나 특정 VsyncId를 설정해야 지연 데이터가 나온다. 콜백이 없다고 프레임이 제때 표시됐다고 판단할 수는 없다. 두 시각 중 하나라도 PRESENTATION_TIME_UNSET이면 차이를 계산할 수 없다.

### Perfetto와 표시 시각 대조

같은 프리뷰 동작을 반복하며 Perfetto에 HAL 버퍼 전달 시점과 표시 이벤트를 함께 기록한다. 두 시계의 기준과 프레임 번호·VsyncId의 대응을 확인한 뒤 유효한 프레임에서 presentTimeNanos와 desiredPresentTimeNanos의 차이를 구한다. HAL 전달 간격이 일정한데 표시만 늦으면 앱 렌더링과 SurfaceFlinger 구간을 더 살펴본다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [SurfaceView API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)


## 다음 관전 포인트

- P1 · 기존 패키지와 CTS·VTS 17.2 R1의 카메라 시험 목록과 판정 조건을 비교한다.
- P1 · 토치와 Low Light Boost를 함께 쓸 때 최종 촬영 요청의 AE·플래시 값을 대조한다.
- P1 · 세션 지원 여부를 조회한 뒤 실제 구성 결과와 프리뷰 연속성을 확인한다.
- P2 · Perfetto에서 HAL 버퍼 전달 시각과 화면 표시 시각을 연결해 본다.

## 참고자료

- [Android 17 QPR2 공개 발표](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API 변경 목록](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [물리 카메라 ID 반환 조건](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)
- [CTS 17.2 R1 태그](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1)
- [VTS 17.2 R1 태그](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1)
- [CTS 및 CTS Verifier 다운로드](https://source.android.com/docs/compatibility/cts/downloads)
- [CTS Verifier 호스트 요건](https://source.android.com/docs/whatsnew/android-17-release)
- [CTS 카메라 모듈](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp)
- [VTS 카메라 제공자 모듈](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp)
- [CameraX 플래시 요청 수정](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)
- [CameraX 확장 설정 보존](https://android.googlesource.com/superprojects/androidx/+/f7e0c5a3e0b78f9e6a9c3789b77fe716b25c9af4)
- [SurfaceView API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)
