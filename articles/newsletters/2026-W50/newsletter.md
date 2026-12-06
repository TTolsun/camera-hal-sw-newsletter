# 2026 W49 (11.30 ~ 12.06)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

Android 17 QPR2에서 물리 카메라 설정과 프리뷰 표시 시각을 확인할 수 있게 됐다. CTS·VTS 17.2 R1 시험 전에는 CTS Verifier가 쓰는 Python 버전을 먼저 확인하자. 일부 Exynos 850 기기의 플래시 촬영 실패는 최종 요청의 노출 설정을, 삼성 기기의 10비트 HDR 녹화 실패는 프리뷰 화면비를 살펴본다. ImageReader에서 새 프레임이 끊길 때는 앱이 보유한 이미지 수도 단서가 된다.

- [Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법](#article-android-17-qpr2)

  물리 카메라 ID는 출력 설정을 알려 준다. 실제 촬영에 쓰인 센서나 프리뷰가 늦어진 원인은 별도 기록과 대조해야 한다. 이번 공개만으로 새 HAL 의무 사항이나 제품별 반영 여부를 확인할 수는 없다.

- [CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건](#article-cts-vts-17-2-r1)

  CTS Verifier 호스트에서 Python 3.12 이상을 사용하는지 확인한다. 새 태그만으로 Camera HAL이나 Camera ITS의 개별 합격 기준이 바뀌었다고 볼 수는 없다.

- [일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유](#article-exynos-850) · CameraX · AndroidX

  HAL에 도착한 최종 요청에 촬영 준비 전의 노출 설정이 남았는지 살핀다. AndroidX 소스에 반영된 수정으로, Exynos ISP나 벤더 HAL의 변경 여부와 라이브러리 배포·제품 적용 여부는 확인되지 않았다.

- [삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리](#article-10-hdr) · CameraX · AndroidX

  모델명보다 실제 스트림 조합이 중요하다. CameraX의 적용 범위가 넓어졌어도 모든 삼성 기기에서 실패가 재현됐다는 뜻은 아니다. 배포 버전과 제품 반영 여부는 아직 확인되지 않았다.

- [ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임](#article-imagereader-camerapipe) · CameraX · AndroidX

  프레임이 끊기면 HAL 출력과 함께 앱이 반환하지 않은 이미지 수도 확인한다. CameraPipe의 버퍼 관리 변경이며 라이브러리 배포와 제품별 적용 여부는 확인되지 않았다.




<a id="article-android-17-qpr2"></a>

## 2. Android 17 QPR2, 물리 카메라 설정과 프리뷰 표시 지연을 확인하는 법

_Camera2 · SurfaceView · SurfaceControl_

Android 17 QPR2에서는 앱이 출력별로 지정한 물리 카메라 ID를 읽고 프리뷰가 화면에 나타난 시각을 확인할 수 있다.

### Camera HAL/Driver 관점에서의 의미

물리 카메라 ID는 출력 설정을 알려 준다. 실제 촬영에 쓰인 센서나 프리뷰가 늦어진 원인은 별도 기록과 대조해야 한다. 이번 공개만으로 새 HAL 의무 사항이나 제품별 반영 여부를 확인할 수는 없다.


![](../../assets/images/fallback/android.svg)


Google이 12월 3일 Android 17 QPR2(SDK 37.2) 소스를 AOSP에 공개했다. Camera2의 OutputConfiguration에 추가된 getPhysicalCameraId()는 해당 출력에 지정한 물리 카메라 ID를 반환한다. 이 API가 처음 문서에 등장한 시점과 소스 공개 시점은 다르다. SDK 37.1과 37.2의 차이를 정리한 문서는 8월 28일에 작성됐다.

특정 물리 카메라를 지정하지 않고 논리 카메라에 렌즈 선택을 맡기면 조회값은 null이다. 이 값만으로 렌즈 선택이 실패했다고 판단할 수 없다. 같은 세션에 물리 카메라를 지정한 출력과 지정하지 않은 출력을 넣어 보자. 출력별 조회값과 HAL의 configureStreams()에 전달된 physicalCameraId를 비교하되, 미지정 상태는 계층별로 어떻게 표현되는지 따로 기록한다.

### 프리뷰가 끊길 때 HAL 전달과 화면 표시를 나눠 보는 법

QPR2의 SurfaceView와 SurfaceControl에 추가된 registerOnJankDataListener()는 목표 표시 시각이나 특정 VsyncId를 설정한 프레임의 표시 정보를 전달한다. 콜백이 없으면 먼저 이 조건을 확인한다. 목표 시각과 실제 시각 중 하나라도 PRESENTATION_TIME_UNSET이면 지연 계산에서 제외한다.

Perfetto에서 HAL이 버퍼를 넘긴 시점과 화면 표시 이벤트를 함께 기록한다. 두 시계의 기준과 카메라 프레임 번호에 대응하는 VsyncId를 확인한 뒤, 실제 표시 시각(presentTimeNanos)에서 목표 시각(desiredPresentTimeNanos)을 빼고 끊김 유형(jankType)을 함께 본다. HAL 전달 간격이 일정한데 표시만 늦으면 앱 렌더링과 SurfaceFlinger 구간을 더 살펴본다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Android 17 QPR2 공개 발표](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API 변경 목록](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [물리 카메라 ID 반환 조건](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)
- [SurfaceView API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)

---

<a id="article-cts-vts-17-2-r1"></a>

## 3. CTS·VTS 17.2 R1, 카메라 시험 전에 확인할 호스트 조건

_Android 호환성 · CTS / VTS_

QPR2 호환성 시험을 시작하기 전에 테스트 패키지 버전과 CTS Verifier가 실제로 쓰는 Python 경로를 고정하자.

### Camera HAL/Driver 관점에서의 의미

CTS Verifier 호스트에서 Python 3.12 이상을 사용하는지 확인한다. 새 태그만으로 Camera HAL이나 Camera ITS의 개별 합격 기준이 바뀌었다고 볼 수는 없다.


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

<a id="article-exynos-850"></a>

## 4. 일부 Exynos 850 기기에서 플래시 촬영이 멈춘 이유

_CameraX · AndroidX · Camera2 Pipe · ImageCapture_

삼성 Exynos 850을 쓰는 일부 기기에서 토치를 플래시처럼 켜고 사진을 찍으면 촬영이 실패하거나 시간이 초과됐다.

### Camera HAL/Driver 관점에서의 의미

HAL에 도착한 최종 요청에 촬영 준비 전의 노출 설정이 남았는지 살핀다. AndroidX 소스에 반영된 수정으로, Exynos ISP나 벤더 HAL의 변경 여부와 라이브러리 배포·제품 적용 여부는 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


12월 4일 AndroidX에 반영된 수정은 CameraX가 촬영 요청을 만드는 순서를 바꿨다. 기존에는 UseCaseCameraRequestControlImpl.issueSingleCaptureAsync()가 촬영 준비 전에 설정을 합쳤다. 요청에 CONTROL_AE_MODE가 이미 있으면 CameraPipe는 이후 갱신된 자동 노출(AE) 값을 건너뛰었다. Low Light Boost와 토치를 함께 쓸 때는 플래시 모드도 잘못 전달될 수 있었다.

수정 후에는 CapturePipelineImpl.submitRequestInternal()이 토치 켜기, 저조도 부스트 일시 중지, 화면 플래시 준비 등 해당 작업을 마친 다음 설정을 한 번 읽는다. 이렇게 해야 최종 사진 요청에 준비 단계의 변경이 반영된다.

### 촬영 요청 추적

같은 장면에서 Torch-as-Flash를 쓰고 Low Light Boost를 켰을 때와 껐을 때를 비교한다. 준비 요청부터 정지 사진 요청까지 프레임별 CONTROL_AE_MODE, FLASH_MODE, CONTROL_AE_PRECAPTURE_TRIGGER와 촬영 완료 시각을 기록한다. 화면 플래시는 지원 기기에서 별도로 시험한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CameraX 플래시 요청 수정](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)

---

<a id="article-10-hdr"></a>

## 5. 삼성 기기의 10비트 HDR 녹화, 프리뷰 화면비에 따라 달라지는 우회 처리

_CameraX · AndroidX · VideoCapture / Preview_

삼성 기기에서 10비트 HDR 녹화가 실패하면 녹화 해상도와 프리뷰 해상도의 비율을 함께 확인하자. 프리뷰를 연결하지 않아도 문제가 생길 수 있다.

### Camera HAL/Driver 관점에서의 의미

모델명보다 실제 스트림 조합이 중요하다. CameraX의 적용 범위가 넓어졌어도 모든 삼성 기기에서 실패가 재현됐다는 뜻은 아니다. 배포 버전과 제품 반영 여부는 아직 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


12월 2일 AndroidX에 병합된 변경은 영상 인코더로 HDR 영상을 보내면서 화면비가 다른 스트림에 반복 요청을 보낼 때 발생하는 실패를 다룬다. 예를 들어 16:9 녹화에 4:3 프리뷰를 조합한 경우다. VideoCapture만 연결해도 내부적으로 4:3 측광 스트림이 생길 수 있다.

기존 CameraX는 지정한 삼성 모델에서 HDR 녹화 때마다 별도의 Surface 처리 단계를 켰다. 이제 삼성 기기 전반에서 해상도를 결정한 뒤, 일반 세션의 10비트 HDR 녹화에 같은 화면비의 프리뷰가 하나도 없을 때만 이 처리를 강제한다. 고속 세션과 8비트 Dolby Vision은 제외된다. StreamSharing이 이미 SurfaceTexture로 출력을 받는 경로도 구분해야 한다.

### 같은 영상에 프리뷰만 바꿔 보기

같은 기기에서 16:9 녹화 조건을 고정하고 프리뷰를 16:9, 4:3, 미연결 순으로 바꾼다. 각 경우에 실제로 선택된 스트림 크기와 Surface 처리 강제 여부, 반복 요청 오류와 첫 녹화 프레임 도착 여부를 기록한다. 같은 화면비에서도 실패하면 이 우회 조건만으로 증상을 설명하기 어렵다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [삼성 HDR 반복 요청 우회 조건](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356)

---

<a id="article-imagereader-camerapipe"></a>

## 6. ImageReader가 가득 찼을 때 CameraPipe가 비울 수 있는 프레임

_CameraX · AndroidX · Camera2 Pipe · ImageReader / FrameBuffer_

각 버퍼에 여유가 있어도 앱과 여러 버퍼가 이미지를 나눠 쥐고 있으면 ImageReader의 한도에 도달해 새 프레임이 계속 버려질 수 있다.

### Camera HAL/Driver 관점에서의 의미

프레임이 끊기면 HAL 출력과 함께 앱이 반환하지 않은 이미지 수도 확인한다. CameraPipe의 버퍼 관리 변경이며 라이브러리 배포와 제품별 적용 여부는 확인되지 않았다.


![](../../assets/images/fallback/android.svg)


12월 3일(한국 시간) AndroidX에 병합된 변경은 반복 스트림에서 새 이미지가 들어올 때의 처리 순서를 바꿨다. 기존에는 명시적인 캡처 요청을 기준으로 버퍼를 정리했다. 반복 요청만 이어지는 동안에는 여러 곳에서 보유한 이미지 수가 합쳐져 maxImages에 도달해도 기존 프레임은 남고 새 이미지만 버려질 수 있었다.

이제 ImageReaderImageSource가 활성 상태이고 메모리 예산이 충분하면, 새 이미지가 한도를 넘길 때 onOverCapacity로 빈자리를 만들 수 있는지 확인한다. 해당 스트림에서 사용 가능한 상태(AVAILABLE)인 오래된 프레임부터 찾는다. 처리 중인 PENDING 프레임과 앱도 함께 보유한 이미지는 건너뛴다. 앱에 참조가 남아 있으면 버퍼 쪽 참조만 풀어도 자리가 나지 않기 때문이다.

### 누가 이미지를 보유하고 있는지 확인하기

반복 스트림에서 앱이 이미지를 바로 닫는 경우와 일부를 계속 보유하는 경우를 비교한다. 한도에 도달한 시점부터 앱의 이미지 반환 시각, 버퍼에서 빠진 프레임 번호, 다음 이미지의 도착 시각을 기록한다. 반환 가능한 프레임이 없거나 정리에 실패하면 새 이미지가 여전히 버려질 수 있다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CameraPipe의 프레임 반환 조건](https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959)


## 다음 관전 포인트

- P1 · 기존 패키지와 CTS·VTS 17.2 R1의 카메라 시험 목록과 판정 조건을 비교한다.
- P1 · 토치와 Low Light Boost를 함께 쓸 때 최종 촬영 요청의 AE·플래시 값을 대조한다.
- P1 · 삼성 기기에서 10비트 HDR 녹화 중 프리뷰 화면비와 연결 여부를 바꿔 반복 요청 오류를 비교한다.
- P1 · ImageReader가 가득 찼을 때 앱의 이미지 반환 기록과 다음 프레임 도착 시각을 대조한다.
- P2 · Perfetto에서 HAL 버퍼 전달 시각과 화면 표시 시각을 연결해 본다.

## 참고 / 더 읽을거리

- [Extensions 지원 여부를 조회한 뒤에도 프리뷰 설정이 유지되는가](<https://android.googlesource.com/superprojects/androidx/+/f7e0c5a3e0b78f9e6a9c3789b77fe716b25c9af4>) — AndroidX (2026-12-02) · CameraX의 모의 세션 구성에서 확장 설정과 물리 카메라 ID를 보존하고, 조회 중 활성 카메라에 설정을 다시 적용하던 동작을 제거했다. 프리뷰를 켠 채 isSessionConfigSupported()를 반복 호출해 전후 설정과 프레임 간격을 비교해 보자. 지원 응답만으로 실제 세션 생성 성공까지 보장되지는 않는다.
- [FrameGraphSession 종료와 3A 대기 해제 순서](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4473556>) — AndroidX (2026-12-03) · CameraPipe는 세션을 닫을 때 프레임 버퍼를 먼저 비운 뒤 3A를 초기화한다. 반복 요청이 없으면 자동 초점 트리거 제출을 건너뛴다. abort()는 반복 요청 상태를 지우고 대기 중인 3A 결과가 SUBMIT_CANCELLED로 끝나도록 한다. 중단 직후 세션을 닫고 다시 열 때 이전 요청의 대기가 남는지 확인해 보자.
- [CameraX에서 다이내믹 레인지별 지원 색 공간 조회](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456730>) — AndroidX (2026-12-02) · Camera2 구현의 getSupportedColorSpaces()는 기기의 색 공간 프로필과 CameraX 호환 조건을 함께 적용한다. API 34 미만이거나 프로필이 없을 때는 일치하는 범위에 SDR이 있으면 sRGB를, 없으면 빈 집합을 반환한다. PhysicalCameraInfoAdapter에서는 UnsupportedOperationException이 발생하므로 빈 결과와 예외를 구분해야 한다.

## 참고자료

- [Android 17 QPR2 공개 발표](https://developer.android.com/blog/posts/android-17-qpr-2-is-live-in-aosp)
- [Camera2 API 변경 목록](https://developer.android.com/sdk/api_diff/37.2/changes/android.hardware.camera2.params.OutputConfiguration)
- [물리 카메라 ID 반환 조건](https://developer.android.com/reference/android/hardware/camera2/params/OutputConfiguration)
- [SurfaceView API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceView)
- [SurfaceControl API 변경](https://developer.android.com/sdk/api_diff/37.2/changes/android.view.SurfaceControl)
- [CTS 17.2 R1 태그](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1)
- [VTS 17.2 R1 태그](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1)
- [CTS 및 CTS Verifier 다운로드](https://source.android.com/docs/compatibility/cts/downloads)
- [CTS Verifier 호스트 요건](https://source.android.com/docs/whatsnew/android-17-release)
- [CTS 카메라 모듈](https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-17.2_r1/tests/camera/Android.bp)
- [VTS 카메라 제공자 모듈](https://android.googlesource.com/platform/hardware/interfaces/+/refs/tags/android-vts-17.2_r1/camera/provider/aidl/vts/Android.bp)
- [CameraX 플래시 요청 수정](https://android.googlesource.com/superprojects/androidx/+/f7e7a7d06e36cdfb91cde8b54d66e9423884a456)
- [삼성 HDR 반복 요청 우회 조건](https://android-review.googlesource.com/c/platform/frameworks/support/+/4478356)
- [CameraPipe의 프레임 반환 조건](https://android-review.googlesource.com/c/platform/frameworks/support/+/4481959)
