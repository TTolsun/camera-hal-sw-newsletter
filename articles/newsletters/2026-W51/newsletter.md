# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

이번 주에는 카메라를 다시 열 때 화면이 멈추는 Realme C53 사례와 삼성 기기에서 HDR 녹화 중 화면 분석을 켜면 요청이 실패하는 사례를 살펴봅니다. 두 변경 모두 CameraX가 문제를 일으키는 경로를 우회합니다. 울트라 HDR 촬영과 색공간 전달을 점검하는 방법도 정리했습니다. 삼성의 12월 보안 공지에서는 SCameraService와 이미지 디코더의 수정 내용을 살펴봅니다.

- [Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정](#article-realme-c53-abortcaptures) · CameraX · AndroidX

  Realme C53(RMX3762)에서 카메라 재오픈 시 데드락이 발생한다면 세션 종료 로그에서 onClosed 전달 여부와 abortCaptures 생략 쿼크 적용 상태를 먼저 점검하세요.

- [삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제](#article-10-hdr-imageanalysis) · CameraX · AndroidX

  삼성 단말에서 10비트 HDR 비디오와 4:3 ImageAnalysis를 동시 바인딩할 때 ChiX Invalid ROI 에러가 발생한다면 CameraX의 SurfaceTexture 강제 분기 진입 여부를 먼저 확인하세요.

- [울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화](#article-hdr-10-sdr) · CameraX · AndroidX

  울트라 HDR(JPEG_R)과 HLG10 스트림을 함께 구성할 때 표면별 dynamicRangeProfile이 규격에 맞게 STANDARD로 분리되는지 점검하세요.

- [CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가](#article-camerax) · CameraX · AndroidX

  Display P3나 BT2020 스트림을 다룰 때 StreamSpec에 색공간을 지정하고 표면 요청의 getColorSpace가 올바른 열거값을 반환하는지 로그로 대조하세요.

- [삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치](#article-12)

  삼성 기기용 카메라 프레임워크 및 코덱 라이브러리의 보안 패치 상태를 확인하고, 12월 보안 유지보수 릴리스 빌드 반영 여부를 점검하세요.




<a id="article-realme-c53-abortcaptures"></a>

## 2. Realme C53에서 세션을 정지할 때 abortCaptures 호출을 생략하도록 수정

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4504813)_

카메라 뷰파인더를 닫고 다시 열 때 화면이 멈췄다면 세션 정지 콜백이 지연되었을 수 있습니다. CameraX는 Realme C53에서 abortCaptures 호출을 생략하는 쿼크를 병합했습니다.

### Camera HAL/Driver 관점에서의 의미

Realme C53(RMX3762)에서 카메라 재오픈 시 데드락이 발생한다면 세션 종료 로그에서 onClosed 전달 여부와 abortCaptures 생략 쿼크 적용 상태를 먼저 점검하세요.


![](../../assets/images/fallback/android.svg)


Realme C53 기기에서 카메라 세션을 정지하고 새 세션을 시작할 때 화면이 멈추는 현상이 확인되었습니다. 대상은 모델명이 RMX3762이고 Unisoc T612 칩셋과 안드로이드 API 34를 탑재한 단말입니다.

세션을 닫는 과정에서 CameraX가 호출하는 abortCaptures는 벤더 HAL 계층의 flush 경로를 호출합니다. 원문 커밋 분석에 따르면 이 기기에서는 플러시된 프레임에 대해 CaptureFailure 콜백이 프레임워크로 올라오지 않았습니다. 프레임 번호 추적기가 콜백을 계속 기다리면서 CameraCaptureSession의 onClosed 호출이 차단되었고, 기존 세션이 Surface 점유를 풀지 않아 다음 뷰파인더 생성 시 데드락이 발생했습니다.

### 진행 중인 요청이 끝날 때까지 기다리는 이유

이번 변경은 DisableAbortCapturesOnStopQuirk 조건에 모델명 RMX3762 일치 여부를 추가했습니다. 이제 해당 기기에서는 세션을 정지할 때 강제 중단 신호를 보내지 않고 처리 중인 요청이 자연스럽게 끝날 때까지 기다립니다. 이를 통해 콜백 누락 없이 onClosed 콜백이 정상 전달되도록 유도합니다.

단위 테스트인 DisableAbortCapturesOnStopQuirkTest에 대소문자를 구분하지 않는 RMX3762 매핑이 추가되었으며, 실기기 환경에서 19건의 검증 항목이 통과된 기록이 커밋에 명시되었습니다.

현장 점검 시에는 RMX3762 기기에서 카메라 세션을 정지하고 새 뷰파인더를 여는 과정을 반복하며, FrameNumberTracker 정체 없이 CameraCaptureSession의 onClosed 콜백이 정상 전달되고 Surface 점유가 즉시 풀리는지 관찰할 수 있습니다. 만약 세션 종료 시점에 콜백이 지연되거나 화면이 멈춘다면 abortCaptures 생략 쿼크가 제대로 적용되었는지 먼저 확인해야 합니다.

CameraX가 RMX3762를 우회 대상에 추가한 변경입니다. 같은 칩셋을 쓰는 다른 모델에 이 조건이 자동으로 적용되지는 않습니다. 아울러 2026년 12월 11일 androidx-main 소스 병합 사실만 확인되었으며, 실제 배포 라이브러리 버전 출시나 상용 기기 제품 빌드 반영 여부는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Disable abortCaptures on stop for Realme C53 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813)

---

<a id="article-10-hdr-imageanalysis"></a>

## 3. 삼성 기기 10비트 HDR 비디오와 ImageAnalysis 종횡비 불일치 시 표면 처리 강제

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4493501)_

삼성 스마트폰에서 10비트 HDR 동영상을 녹화하면서 화면 분석을 켤 때 카메라가 종료되었다면 종횡비 충돌 때문일 수 있습니다. CameraX는 ImageAnalysis 결합 시에도 중간 버퍼 처리를 강제하도록 로직을 넓혔습니다.

### Camera HAL/Driver 관점에서의 의미

삼성 단말에서 10비트 HDR 비디오와 4:3 ImageAnalysis를 동시 바인딩할 때 ChiX Invalid ROI 에러가 발생한다면 CameraX의 SurfaceTexture 강제 분기 진입 여부를 먼저 확인하세요.


![](../../assets/images/fallback/android.svg)


삼성 기기에서 16:9 UHD 10비트 HDR VideoCapture와 16:9 Preview, 그리고 4:3 ImageAnalysis를 함께 바인딩할 때 카메라 HAL 요청 실패가 발생하던 현상이 조사되었습니다. 로그에는 ChiX Invalid ROI 관련 오류와 연속 복구 중단이 기록되었습니다.

프리뷰와 녹화 영상의 화면비가 같아도 분석 스트림의 화면비는 다를 수 있습니다. ImageAnalysis도 프레임을 계속 받기 때문에 반복 요청에 포함됩니다. 원문이 확인한 것은 이 조합에서의 HAL 요청 실패입니다. 로그만으로 드라이버 내부의 계산 과정을 특정할 수는 없습니다.

### SurfaceTexture 경유 경로로 충돌 방지

기존 워크어라운드는 Preview와 비디오 간의 비율 차이만 검사했습니다. 이번에 병합된 변경은 검사 대상을 ImageAnalysis까지 확대했습니다. 10비트 HDR 비디오가 바인딩된 상태에서 다른 종횡비의 ImageAnalysis가 발견되면 카메라 출력을 인코더 표면으로 바로 보내지 않고 SurfaceTexture를 거치도록 강제합니다.

다만 단발성 캡처인 ImageCapture는 반복 스트림이 아니므로 이 강제 전환 대상에 들어가지 않습니다. 또한 StreamSharing의 자식으로 비디오가 포함된 경우 이미 공유 SurfaceTexture를 사용하므로 추가 영향이 없습니다.

### 점검 조건과 반영 한계

16:9 프리뷰와 16:9 HLG10 녹화 설정을 고정하고 4:3 ImageAnalysis를 추가하기 전후를 비교합니다. 분석을 켤 때만 ChiX Invalid ROI 오류가 다시 나타난다면 실제로 선택된 분석 해상도와 화면비부터 확인하세요. 이어서 녹화 스트림이 이미 StreamSharing을 거치는지, 별도의 SurfaceTexture 경로를 선택하는지 구분합니다.

확인된 사실은 androidx-main 브랜치에 소스 코드가 병합되었다는 점입니다. 정식 배포 라이브러리 릴리스 버전과 상용 단말 제품 빌드 탑재 여부는 이번 원문에서 확인되지 않았으므로 프로젝트 도입 시 별도 확인이 필요합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)

---

<a id="article-hdr-10-sdr"></a>

## 4. 울트라 HDR 세션에서 비10비트 표면의 동적 범위를 SDR로 정규화

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4459368)_

HLG10 프리뷰와 울트라 HDR 촬영을 함께 묶을 때 세션 생성이 거부되었다면 표면별 동적 범위 설정을 확인해야 합니다. CameraX는 10비트 세션에 포함된 비10비트 표면의 동적 범위를 표준 SDR로 정규화하는 패치를 병합했습니다.

### Camera HAL/Driver 관점에서의 의미

울트라 HDR(JPEG_R)과 HLG10 스트림을 함께 구성할 때 표면별 dynamicRangeProfile이 규격에 맞게 STANDARD로 분리되는지 점검하세요.


![](../../assets/images/fallback/android.svg)


안드로이드 CTS와 VINTF 규격에 따르면 10비트 동적 범위 프로파일은 PRIVATE 및 YCBCR_P010 표면에만 허용됩니다. 하드웨어 네이티브 JPEG_R이나 에뮬레이트 센서는 BLOB 또는 비10비트 형식에 대해 STANDARD 이외의 프로파일을 거부하도록 정의되어 있습니다.

기존 CameraX 파이프라인에서는 HLG10 프리뷰와 울트라 HDR ImageCapture를 결합할 때 세션의 HLG_10_BIT 설정이 JPEG_R 표면에 그대로 전파되었습니다. 이로 인해 기능 조합 검사나 갤럭시 S26 기기의 비디오 안정화 검사에서 유효하지 않은 구성으로 오탐되어 세션 생성이 거부되는 문제가 있었습니다.

### 출력 형식별 프로파일을 한 곳에서 결정

새로 도입된 DynamicRanges.resolveSurfaceDynamicRange 유틸리티는 포맷에 따라 표면 동적 범위를 명확히 분리합니다. PRIVATE, UNKNOWN, 그리고 안드로이드 12 이상에서의 YCBCR_P010 표면만 원래 동적 범위를 유지합니다. 반면 JPEG, JPEG_R, RAW_SENSOR, YUV_420_888 표면은 세션 설정과 무관하게 항상 SDR인 STANDARD 프로파일로 정규화됩니다.

CameraGraphConfigProvider의 기본 경로와 FeatureCombinationQuery, Hlg10UhdVideoStabilizationValidator가 같은 함수를 사용합니다. Camera2Interop으로 dynamicRangeProfile을 직접 지정한 경우에는 그 설정을 유지합니다.

### 세션 지원 여부 진단과 적용 한계

HLG10 프리뷰와 울트라 HDR ImageCapture를 함께 구성한 뒤 CameraInfo.isSessionConfigSupported의 반환값과 실제 바인딩 결과를 대조하세요. JPEG_R 출력에 STANDARD가 적용되지 않았다면 먼저 Camera2Interop에서 직접 지정한 값이 있는지 확인합니다. STANDARD가 맞는데도 구성을 거부하면 기기의 스트림 조합 제약을 따로 살펴봅니다. 지원 조회만으로 촬영 성공을 판단할 수는 없습니다.

이번 패치는 2026년 12월 11일 AndroidX main 브랜치에 병합(Change 4459368)되었습니다. 다만 정식 배포 라이브러리 버전 포함 여부와 각 제조사 단말 제품 빌드 탑재 여부는 원문에서 확인되지 않았으므로 상용 빌드 적용 시에는 별도 확인이 필요합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Normalize non-10-bit surface dynamic range - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)

---

<a id="article-camerax"></a>

## 5. CameraX 세션과 표면 요청에 색공간 메타데이터 전파 경로 추가

_CameraX · AndroidX · AndroidX Gerrit Camera (Change 4456732)_

광색역이나 HDR 화면을 처리할 때 표면 설정 단계에서 색공간이 빠지면 렌더링 색상이 왜곡될 수 있습니다. CameraX는 표면 요청 객체와 유스케이스 세션 구성에 색공간 메타데이터를 넘겨주는 내부 경로를 병합했습니다.

### Camera HAL/Driver 관점에서의 의미

Display P3나 BT2020 스트림을 다룰 때 StreamSpec에 색공간을 지정하고 표면 요청의 getColorSpace가 올바른 열거값을 반환하는지 로그로 대조하세요.


![](../../assets/images/fallback/android.svg)


Display P3 광색역이나 BT2020 HDR 화면을 다루는 카메라 앱은 뷰파인더 렌더러와 비디오 인코더에 정확한 색공간 정보를 넘겨야 합니다. 기존 CameraX 파이프라인에서는 하위 스트림 사양에 색공간이 지정되어 있어도 이를 표면 요청 단계나 상위 세션 설정으로 온전히 넘겨받지 못했습니다.

이번 변경은 SurfaceRequest 객체에 색공간 필드와 getColorSpace 메서드를 새로 추가했습니다. 이 값은 카메라 파이프라인의 에지 스트림 규격인 StreamSpec에서 읽어오며, 지정되지 않은 기본 생성자 호출 시에는 UNSPECIFIED를 반환합니다. 해당 메서드는 현재 라이브러리 그룹 내부 전용으로 제한되어 있어 일반 앱 코드가 직접 호출할 수는 없습니다.

### 렌더러와 비디오 인코더를 위한 메타데이터 파이프라인

Preview와 StreamSharing, VideoCapture의 세션 구성에도 StreamSpec의 색공간을 전달합니다. 변경 범위는 렌더링에 필요한 메타데이터의 전달 경로까지입니다.

SurfaceRequestColorSpaceTest와 VideoCaptureTest에서 확인하는 항목은 색공간 값의 전달입니다. 셰이더가 의도한 색을 출력하는지는 별도로 점검해야 합니다.

현장 점검 시에는 StreamSpec 빌더에 Display P3 또는 BT2020 HLG 색공간을 지정한 뒤 바인딩된 SurfaceRequest의 getColorSpace 반환값을 확인하면 됩니다. 기대한 색공간 대신 UNSPECIFIED가 반환된다면 SurfaceEdge 생성 단계에서 스트림 규격이 누락되었거나 기본 생성자 경로로 폴백되었는지 확인해야 합니다.

이 변경은 12월 13일 15시 57분 UTC에 androidx-main에 병합됐습니다. 한국 시각으로는 12월 14일 00시 57분입니다. 배포 라이브러리와 제품 빌드에 포함됐는지는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732)

---

<a id="article-12"></a>

## 6. 삼성 12월 보안 공지, 카메라 서비스 및 이미지 코덱 메모리 취약점 패치

_Samsung Mobile Security Updates (SMR-DEC-2026)_

카메라 시스템 서비스나 코덱 라이브러리에서 잘못된 입력을 처리하면 메모리가 손상될 수 있습니다. 삼성전자는 12월 보안 업데이트를 통해 SCameraService와 이미지 디코더 취약점을 수정했습니다.

### Camera HAL/Driver 관점에서의 의미

삼성 기기용 카메라 프레임워크 및 코덱 라이브러리의 보안 패치 상태를 확인하고, 12월 보안 유지보수 릴리스 빌드 반영 여부를 점검하세요.


![](../../assets/images/fallback/android.svg)


삼성전자가 12월 8일 공개한 SMR Dec-2026 Release 1에서 카메라 서비스와 이미지 처리 구성요소에 관련된 수정 6건을 확인했습니다. 담당 제품의 Android 버전에 따라 점검 범위가 달라집니다.

### 카메라 서비스별로 다른 영향 범위

CameraXService의 배열 인덱스 검증 문제(CVE-2026-21202)는 Android 14–16이 대상입니다. 이 서비스는 삼성의 시스템 구성요소로, AndroidX CameraX 라이브러리와 구분해야 합니다.

SCameraService의 버퍼 처리 문제(CVE-2026-21198)는 Android 14–17에 해당합니다. 따라서 Android 17 제품도 이 서비스의 수정 여부를 확인해야 합니다.

### 이미지 처리 경로에서 확인할 항목

Android 14–17에서는 libimagecodec.quram.so의 두 건(CVE-2026-21190, CVE-2026-21184), HEIF 디코더 어댑터 libsheifdecadapter.so의 입력값 검증(CVE-2026-21186), FilterProvider의 배열 인덱스 검증(CVE-2026-21189)도 수정 대상입니다.

이 공지는 삼성의 수정 내역을 설명합니다. 개별 모델의 업데이트 배포 여부는 제품별 빌드 기록과 대조하세요. 이번 공지만으로 Camera HAL 인터페이스 변경이나 특정 칩셋의 결함을 추론할 수 없습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)


## 이번 주 기기 우회

CameraX가 쿼크(Quirk) 코드로 특정 기기의 카메라 동작을 우회한 이번 주 변경입니다.

| 기기 | 우회 클래스 | 변경 | 제출일 |
| --- | --- | --- | --- |
| RMX3762 | DisableAbortCapturesOnStopQuirk | [Disable abortCaptures on stop for Realme C53](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813>) | 2026-12-11 |

최근 4주(11.16~12.13) 동안 코드가 기기를 직접 지목한 우회 변경은 10건입니다. 두 번 이상 나온 우회 클래스는 ZslDisablerQuirk(3건), DisableAbortCapturesOnStopQuirk(2건)입니다.

기기 이름은 쿼크 코드에 직접 적힌 값만 실었고, 그 기기가 실제로 영향받는지는 판정하지 않았습니다. 이름이 Quirk로 끝나지 않는 파일이나 quirk 디렉터리 밖에서 한 우회는 이 표에 들어가지 않습니다.

## 참고 / 더 읽을거리

- [Apply session ColorSpace to CameraGraph - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456731>) — AndroidX Gerrit Camera (2026-12-13) · AOSP Camera 프레임워크 관련 참고
- [Sanitize unsupported 3A modes per-field in Controller3A - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4501941>) — AndroidX Gerrit Camera (2026-12-11) · AOSP Camera 프레임워크 관련 참고
- [Add FrameGraph.Session.reset3AOnClose property - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4491880>) — AndroidX Gerrit Camera (2026-12-09) · AOSP Camera 프레임워크 관련 참고
- [Start building audio experiences for intelligent eyewear today](<https://developer.android.com/blog/posts/start-building-audio-experiences-for-intelligent-eyewear-today>) — Android Developers Blog (2026-12-10) · C++ / AI 네이티브 툴링 참고

## 참고자료

- [Disable abortCaptures on stop for Realme C53 - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4504813)
- [Samsung Mobile Security Updates - SMR-DEC-2026 - SCameraService, CameraXService, libimagecodec.quram.so, libsheifdecadapter.so, FilterProvider](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)
- [Include ImageAnalysis in HDR video aspect ratio workaround - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)
- [Normalize non-10-bit surface dynamic range - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732)
