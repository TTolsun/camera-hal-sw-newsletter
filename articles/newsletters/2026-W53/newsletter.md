# 2026 W52 (12.21 ~ 12.27)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

이번 호에서는 카메라 세션 구성 시 서피스 전달 시점에 따라 발생하는 예외와 검증 방식을 먼저 짚어봅니다. 5초 타임아웃 이후 늦게 도착한 Surface로 카메라 세션을 복구하는 처리와 함께, API 35 환경에서 MediaCodec 및 MediaRecorder 스트림의 지연 구성을 차단해 세션 생성 오류를 막는 변경을 살펴봅니다. 아울러 물리 카메라의 정적 메타데이터를 직접 대조해 stream use case를 검증하는 방식과 Display P3 세션에서 VideoCapture 및 JPEG 색 정보를 확인하는 테스트를 정리했습니다. 마지막으로 Claude Code의 Opus 5.6과 Sonnet 5.6을 비교합니다. 과거 장애를 다시 분석한 고객사 사례를 바탕으로 카메라 로그에서 잘못된 가설을 가려내는 방법을 제안합니다.

- [5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식](#article-5-surface) · CameraX · AndroidX

  Preview가 뜨지 않으면 앱이 Surface를 제공한 시각과 세션 구성이 재개된 시각을 대조합니다. 첫 프레임이 늦게 전달된 경우와 구분할 수 있습니다.

- [물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조](#article-use-case) · CameraX · AndroidX

  세션 생성 중 stream use case 1 not supported가 기록되면 해당 출력의 physicalCameraId와 그 카메라의 SCALER_AVAILABLE_STREAM_USE_CASES를 대조합니다.

- [Display P3 테스트가 녹화와 JPEG에서 확인하는 두 가지 조건](#article-display-p3-jpeg) · CameraX · AndroidX

  P3 세션에서 VideoCapture 예외 발생 여부와 JPEG APP2의 CICP/D50 메타데이터 일치 여부를 대조합니다.

- [MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유](#article-mediacodec-mediarecorder) · CameraX · AndroidX

  API 35 이상에서 녹화 세션 생성이 실패하면 MediaCodec 또는 MediaRecorder의 Surface를 addSurface()로 연결한 시각과 createCaptureSession() 호출 시각을 비교합니다.

- [Claude Code는 카메라가 멈춘 이유를 로그에서 찾아낼까](#article-claude-code)

  해결한 장애의 결론을 가리고 두 모델에 같은 로그를 주세요. 각 가설을 뒷받침하는 기록과 아직 확인할 수 없는 부분을 구분하는지 비교합니다.




<a id="article-5-surface"></a>

## 2. 5초 타임아웃 이후 도착한 Surface로 카메라 세션을 되살리는 방식

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

카메라를 여는 과정에서 서피스 준비가 지정된 시간을 넘기자 오류 상태로 멈추는 현상이 나타납니다. 기존에는 5초 안에 Surface가 도착하지 않으면 스트림 오류를 남긴 채 세션 구성을 완전히 중단했습니다.

### Camera HAL/Driver 관점에서의 의미

Preview가 뜨지 않으면 앱이 Surface를 제공한 시각과 세션 구성이 재개된 시각을 대조합니다. 첫 프레임이 늦게 전달된 경우와 구분할 수 있습니다.


![](../../assets/images/fallback/newsletter-default.svg)


카메라 세션 초기화 과정에서 화면 출력을 담당하는 Surface가 제때 준비되지 않으면 상위 프레임워크는 타임아웃 오류를 발생시킵니다. 기존 CameraX의 UseCaseSurfaceManager는 감시 제한 시간인 5,000ms가 지나면 false를 반환하고 대기를 중단했습니다. 이 때문에 앱이 뒤늦게 Preview나 캡처용 Surface를 건네도 캡처 세션을 열지 못하고 카메라는 OPENING이나 PENDING_OPEN 상태에 멈춰 섰습니다.

이번 패치는 setupAsync가 5초 시점에 onTimeout 콜백을 호출한 뒤에도 백그라운드에서 startLateSurfaceSetup 코루틴을 실행하도록 바꿨습니다. 뒤늦게 유효한 Surface가 도달하면 CameraGraph 구성을 마저 진행하고 onTimeoutRecovered 콜백을 부릅니다.

### 스트림 오류 해제와 복구 예외

지연된 Surface가 정상 연결되면 CameraStateAdapter에 기록되었던 ERROR_STREAM_CONFIG 에러가 지워집니다. 카메라 상태는 다시 OPENING을 거쳐 정상 OPEN으로 전이됩니다.

다만 모든 상태에서 복구를 진행하지는 않습니다. 이미 닫혔거나 교체된 stale 그래프에 대해서는 복구 호출을 무시합니다. 카메라 장치 자체의 치명적 결함인 ERROR_CAMERA_FATAL_ERROR가 기록된 경우에도 타임아웃 해제 로직이 기존 오류를 덮어쓰지 않습니다.

### 실무 점검 포인트

Preview의 SurfaceProvider가 5.5초 뒤에 응답하도록 해 봅니다. 5초에 ERROR_STREAM_CONFIG가 기록된 뒤 같은 그래프에서 세션 설정이 재개되는지 확인합니다. OPENING에 머문다면 응답 전에 stopAsync()가 호출됐는지, 대기 중인 Surface가 닫혔는지부터 살펴봅니다. 시간 초과 이전의 오류가 다시 표시된다면 해당 오류의 원인도 별도로 조사합니다.

이 변경은 androidx-main에 병합됐습니다. 정식 라이브러리 배포와 제품 빌드 반영 여부는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Recover from late Surfaces after setup timeout - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4529611)

---

<a id="article-use-case"></a>

## 3. 물리 센서 메타데이터를 직접 대조해 스트림 use case를 검증하는 구조

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

물리 카메라를 직접 지정해 멀티카메라 스트림을 구성할 때 지원 목록 불일치로 세션이 깨지던 상황이 바뀝니다. 논리 카메라 메타데이터만 참조하던 기존 구조를 고쳐 대상 물리 카메라의 정적 메타데이터를 직접 조회하도록 변경했습니다.

### Camera HAL/Driver 관점에서의 의미

세션 생성 중 stream use case 1 not supported가 기록되면 해당 출력의 physicalCameraId와 그 카메라의 SCALER_AVAILABLE_STREAM_USE_CASES를 대조합니다.


![](../../assets/images/fallback/newsletter-default.svg)


멀티 카메라 환경에서는 광각, 초광각, 망원 등 개별 물리 센서의 하드웨어 특성이 서로 다릅니다. 이 때문에 특정 스트림 use case(SCALER_AVAILABLE_STREAM_USE_CASES)를 논리 카메라는 지원하더라도 특정 물리 센서는 지원하지 못할 수 있습니다. 기존 CameraGraphConfigProvider는 setPhysicalCameraId로 물리 스트림을 구성할 때도 논리 카메라의 메타데이터만 대조했습니다. 그 결과 물리 카메라가 지원하지 않는 PREVIEW(1) 같은 값을 그대로 설정해, HAL 레벨에서 세션 생성이 실패하곤 했습니다.

이번 패치는 세션 구성 단계에서 resolveSessionStreamUseCases 함수가 대상 물리 카메라의 메타데이터를 직접 조회하도록 변경했습니다. 중복 조회를 방지하기 위해 쿼리 결과를 캐싱하며, 메타데이터 조회가 불가능하거나 예외가 발생하면 해당 센서의 use case를 미지원 상태로 취급합니다.

### 불일치 및 혼용 감지 시 DEFAULT 폴백

검증 과정에서 세션에 포함된 스트림 중 단 하나라도 대상 물리 카메라가 지원하지 않는 스트림 use case를 요구하면 전체 설정을 null로 되돌려 하드웨어 기본값(DEFAULT)으로 동작하도록 만듭니다.

한 세션 안에서 DEFAULT나 미지정 상태의 스트림과 특정 use case가 지정된 스트림이 섞이는 경우에도 전체를 기본값으로 통일합니다. 아울러 StreamUseCaseUtil에서는 모든 UseCase에 명시적으로 DEFAULT(0)가 설정된 경우 이를 미설정과 구분하여 유효한 Interop 오버라이드로 수용하도록 다듬었습니다.

### 실무 점검 포인트

PREVIEW(1)가 지원 목록에 없는 물리 카메라를 지정하고 해당 용도를 요청해 봅니다. CameraX 내부에서 모든 출력의 용도 지정이 해제되는지 확인합니다. PREVIEW(1)가 남아 있다면 physicalCameraId가 누락돼 논리 카메라의 목록을 조회했는지 추적합니다. 모든 출력에 DEFAULT(0)를 명시한 경우에는 그 설정을 그대로 유지해야 합니다.

이 변경은 androidx-main에 병합됐습니다. 정식 라이브러리 배포와 제품 빌드 반영 여부는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Check physical metadata for stream use case - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4530151)

---

<a id="article-display-p3-jpeg"></a>

## 4. Display P3 테스트가 녹화와 JPEG에서 확인하는 두 가지 조건

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

CameraX에 Display P3를 명시한 세션에서 VideoCapture 바인딩이 거부되는지, 촬영한 JPEG에 어떤 색 정보가 남는지 확인하는 테스트가 추가됐습니다.

### Camera HAL/Driver 관점에서의 의미

P3 세션에서 VideoCapture 예외 발생 여부와 JPEG APP2의 CICP/D50 메타데이터 일치 여부를 대조합니다.


![](../../assets/images/fallback/newsletter-default.svg)


광색역(Wide Color Gamut)을 지원하는 Display P3 색공간을 카메라 파이프라인에 적용할 때 세션에 결합되는 각 UseCase 간 호환 규칙이 명확해야 합니다. CameraX의 SessionConfig에 명시적으로 Display P3 색공간을 지정할 경우, 정지 영상과 Preview는 P3 색공간을 유지하며 JPEG APP2 헤더까지 정상 전달되지만 동영상 녹화 스트림은 이를 허용하지 않습니다.

이번에 androidx-main에 병합된 패치는 coretestapp 모듈에 DisplayP3DeviceTest와 DisplayP3IntegrationRobolectricTest를 새로 추가했습니다. 테스트 코드는 VideoCapture가 포함된 세션에 Display P3를 명시적으로 바인딩할 때 CameraException이 발생하며 세션 구성을 즉시 차단하는 동작을 검증합니다.

### JPEG ICC 프로파일 및 이미지 분석 검증

기기 테스트 스위트에서는 Android U(API 34) 이상을 대상으로 SDR 동적 범위에서 Display P3 지원 여부를 확인합니다. 단말이 이를 지원할 경우 실제 촬영된 JPEG 파일의 APP2 세그먼트(0xFFE2)를 직접 파싱하여 ISO 15076-1 색도계 규격(CICP ColourPrimaries 12) 및 D50 기반 rXYZ, gXYZ, bXYZ 원색 좌표가 일치하는지 정밀 대조합니다.

또한 ImageAnalysis의 YUV_420_888 및 RGBA_8888 프레임과 변환된 비트맵이 DISPLAY_P3 메타데이터를 유지하는지, 그리고 PreviewView의 PERFORMANCE 모드 스크린샷 렌더링이 올바르게 수행되는지 단언문으로 확인합니다.

### 실무 점검 포인트

이번 변경은 coretestapp의 테스트 추가입니다. 기기에서 실행한 결과까지 확인된 것은 아닙니다. 명시적으로 Display P3를 설정한 세션에 VideoCapture를 묶고 바인딩 단계에서 예외가 발생하는지 확인합니다. 예외가 없다면 실제 SessionConfig에 색공간이 명시됐는지 먼저 살핍니다. 사진의 색이 달라 보인다면 JPEG의 ICC 프로파일과 디코딩한 비트맵의 색공간을 따로 대조해 어느 단계에서 정보가 달라지는지 좁힐 수 있습니다.

이 변경은 androidx-main에 병합됐습니다. 정식 라이브러리 배포와 제품 빌드 반영 여부는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Add Display P3 integration and device test suite - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456738)

---

<a id="article-mediacodec-mediarecorder"></a>

## 5. MediaCodec과 MediaRecorder 스트림의 지연 구성을 차단하는 이유

_CameraX · AndroidX · AndroidX Gerrit Camera (androidx-main)_

최신 API 환경에서 미디어 코덱 서피스를 지연 생성 방식으로 등록하자 세션 생성 시점에 바로 예외가 발생합니다. Camera2-pipe는 미디어 레코더와 코덱 스트림을 지연 세션 구성 대상에서 제외해 서피스가 완전히 도착한 뒤 세션을 열도록 수정했습니다.

### Camera HAL/Driver 관점에서의 의미

API 35 이상에서 녹화 세션 생성이 실패하면 MediaCodec 또는 MediaRecorder의 Surface를 addSurface()로 연결한 시각과 createCaptureSession() 호출 시각을 비교합니다.


![](../../assets/images/fallback/newsletter-default.svg)


Camera2는 화면 렌더링 준비가 늦어지는 UI 요소를 위해 Surface 없이 먼저 스트림만 등록하는 지연 구성(Deferred Surface Configuration)을 지원합니다. Android API 35부터 OutputConfiguration 생성자에 MediaCodec이나 MediaRecorder 클래스를 전달할 수 있게 되면서, 프레임워크 내부에서도 이들을 지연 구성 가능한 대상으로 열어 두는 코드가 포함되었습니다. 하지만 실제 Camera2 프레임워크는 미디어 코덱과 레코더에 대한 deferred 생성을 지원하지 않으며, createCaptureSession 호출 전에 addSurface로 실제 Surface를 붙이지 않으면 IllegalArgumentException을 발생시킵니다.

기존 Camera2-pipe 구현에서는 OutputType.isLazilyConfigurable()이 API 35 이상일 때 MEDIA_CODEC과 MEDIA_RECORDER에 대해 true를 반환했습니다. 그 결과 Preview 등 다른 스트림의 Surface만 준비되면 미디어 인코더 Surface가 아직 도착하지 않았는데도 캡처 세션 생성을 시도하다 크래시로 이어졌습니다.

### 지연 구성 대상을 화면 뷰 계열로 한정

이번 패치는 OutputType.isLazilyConfigurable()에서 API 35 분기를 삭제하고, 지연 구성을 허용하는 타입을 SURFACE_TEXTURE와 SURFACE_VIEW 두 가지로만 다시 제한했습니다. 이에 따라 미디어 코덱과 레코더 스트림은 SimpleOutputConfig로 생성되며, 실제 인코더 Surface가 완전히 준비될 때까지 세션 생성을 안전하게 대기합니다.

동시에 Streams.kt의 SimpleOutputConfig에 internal val outputType: OutputType 필드를 유지하여 비지연 호출자나 세션 설정 쿼리 로직이 구성된 출력 타입을 정상적으로 확인할 수 있도록 했습니다.

### 실무 점검 포인트

API 35 환경에서 Preview용 Surface를 먼저 제공하고 MediaCodec의 Surface 연결을 늦춰 봅니다. 녹화용 Surface가 연결되기 전에는 createCaptureSession() 호출이 보류돼야 합니다. 그 전에 IllegalArgumentException이 발생하면 SurfaceGraph가 MEDIA_CODEC 출력을 지연 구성이 가능한 유형으로 처리했는지 확인합니다.

이 변경은 androidx-main에 병합됐습니다. 정식 라이브러리 배포와 제품 빌드 반영 여부는 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Do not treat MEDIA_CODEC and MEDIA_RECORDER as lazily configurable - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4528274)

---

<a id="article-claude-code"></a>

## 6. Claude Code는 카메라가 멈춘 이유를 로그에서 찾아낼까

_Claude Code v2.1.354 · Anthropic_

프리뷰가 멈춘 뒤 남은 로그에서 “버퍼가 늦었다”는 단서를 찾았습니다. 어디서부터 늦었을까요? Claude Opus 5.6과 Sonnet 5.6을 검토하는 카메라 팀이라면 모델이 내놓은 답에서 어떤 가설을 실제 기록으로 반박할 수 있는지부터 살펴볼 만합니다.

### Camera HAL/Driver 관점에서의 의미

해결한 장애의 결론을 가리고 두 모델에 같은 로그를 주세요. 각 가설을 뒷받침하는 기록과 아직 확인할 수 없는 부분을 구분하는지 비교합니다.


![Claude Code v2.1.354 배포와 워크트리 정리 버그 수정](https://opengraph.githubassets.com/3e912f568b265017679c533690e75d662f7cf6592be057e764b48e194780ea7c/anthropics/claude-code/releases/tag/v2.1.354)

_이미지: [Claude Code Changelog - v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)_


### 장애 분석에서 틀린 가설을 얼마나 줄였나

Anthropic이 소개한 Klarna의 실험은 개발자가 잘못된 단서를 따라가는 데 드는 시간을 짐작하게 합니다. 결제 과정에서 발생한 장애 조사 9건을 골라 결론을 가리고 다시 분석했습니다. 추론 강도(effort)를 Medium으로 맞추자 Opus 5.6은 9건 모두에서 5.5보다 좋은 평가를 받았습니다. 틀렸거나 근거가 부족한 주장은 전작의 약 3분의 1로 줄었습니다. 9건의 원인을 모두 맞혔다는 뜻은 아닙니다.

카메라 팀도 이미 해결한 프리뷰 멈춤 한 건으로 비슷한 실험을 해볼 수 있습니다. 수정 직전의 코드와 같은 구간의 프레임워크·HAL·커널 로그를 주고, 패치와 장애 보고서의 결론은 가립니다. 먼저 각 로그의 시간 기준을 맞추고 같은 캡처 요청과 출력 버퍼를 추적할 수 있는 식별자를 찾게 합니다.

예컨대 HAL이 결과를 돌려준 시각과 소비자가 버퍼를 읽을 수 있게 된 시각 사이에 지연이 생겼다고 가정해 봅시다. 모델이 HAL의 결과 반환이 늦었다고 답하면 해당 프레임의 반환 기록을 근거로 요구합니다. 반환이 제때 이뤄졌다면 release fence가 언제 신호를 보냈는지 살펴봅니다. 신호 시각을 알 수 없다면 무엇을 추가로 기록해야 두 가설을 가를 수 있는지 묻습니다.

### 큰 저장소에서 빼야 할 파일을 찾는 능력

Claude Code가 지원하는 Opus 5.6과 Sonnet 5.6의 입력 문맥은 모두 100만 토큰입니다. JetBrains가 IntelliJ IDEA 저장소에서 확인한 차이는 파일을 고르는 기준에 있었습니다. Opus 5.5는 Bazel의 제외 목록을 따르다가 첫 회귀 테스트에 실패했습니다. Opus 5.6은 IDE의 파일 인덱스를 참조해 제외 디렉터리에서 삭제된 파일의 변경까지 올바르게 무시했습니다.

JetBrains의 내부 질의응답 평가에서도 Opus 5.5는 220문제 중 192개, 5.6은 217개를 맞혔습니다. Sonnet의 성적이나 HAL 패치 성공률은 이 사례에서 알 수 없습니다. 제품별로 이름이 같은 구현이 여럿인 저장소라면 모델이 지목한 함수가 실제 빌드에 포함됐는지, 그 근거로 어떤 빌드 규칙과 호출 경로를 제시했는지 대조해 볼 만합니다.

### 기본 설정과 최고 점수를 따로 읽는 이유

Claude Code v2.1.354에서 두 모델은 Medium으로 시작합니다. 5.5에서 저장한 추론 강도는 이어지지 않습니다. 계정에서 선택한 모델은 5.6으로 바뀔 수 있지만 설정 파일에 명시한 모델 ID는 유지되므로, 비교 전에 모델 ID와 /effort 설정을 기록해 둡니다.

Anthropic의 FrontierCode 2.0 그래프에서 Medium으로 평가한 Opus는 5.5의 31%에서 5.6의 56%로, Sonnet은 15%에서 47%로 올랐습니다. 별도 비교표의 FrontierCode 2.0 Main에서 두 5.6 모델을 Xhigh로 실행한 점수는 각각 57.6%와 52.1%였습니다.

다른 시험에서는 순위보다 변화 방향이 눈에 띕니다. Terminal-Bench 4.1에서 Opus는 69.2%에서 73.0%로 올랐고 Sonnet은 68.8%에서 67.9%로 내려갔습니다. Anthropic은 앞서 Terminal-Bench 2.0에서 실행 환경의 자원 배분에 따라 점수가 달라질 수 있음을 보였습니다. 이 연구로 4.1에서 나타난 0.9%p 하락의 원인까지 알 수는 없습니다.

### 반복 작업과 원인 조사에 쓸 모델을 고른다면

100만 토큰당 입력·출력 단가는 Opus 5.6이 각각 4달러와 20달러, Sonnet 5.6이 2달러와 10달러입니다. FrontierCode 2.0에서 Sonnet 5.6의 실행당 비용은 Medium에서 0.59달러, Low에서 0.48달러였습니다. 점수는 47%에서 42%로 낮아졌습니다. 같은 시험에서 Sonnet 5.5의 Medium 비용은 0.37달러였습니다.

Factory는 버그 수정과 회귀 테스트에서 Sonnet 5.6의 Medium이 High와 비슷한 양의 작업을 더 빨리 끝내면서 실행당 출력 토큰을 약 45% 적게 썼다고 보고했습니다. 총비용이 45% 줄었다는 의미는 아닙니다. 앞의 두 사례와 마찬가지로 Anthropic이 소개한 고객사의 경험입니다.

반복적인 회귀 테스트 작성은 Sonnet Medium부터, 여러 계층의 로그를 대조하는 장애 조사는 Opus Medium부터 시험해 볼 수 있습니다. 같은 결함을 두 모델에 교차로 맡겨 수정 전에는 실패하고 수정 후에는 통과하는 테스트를 만들었는지 확인해 보세요. 근거 없는 가설의 수와 이를 반박하는 데 든 시간까지 기록하면 팀에 맞는 선택 기준이 생깁니다.

v2.1.354는 백그라운드 세션을 삭제할 때 그 작업 트리에서 시작한 다른 중단 세션의 미커밋 변경까지 사라지던 문제도 고쳤습니다. 두 모델의 결과를 나란히 검토하려면 세션을 정리하기 전에 각 작업 트리의 git diff를 보관해 두세요.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Claude Code v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)
- [Claude Opus 5.6 and Claude Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [Anthropic Engineering — Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)


## 참고 / 더 읽을거리

- [Preview 없이 VideoCapture와 ImageAnalysis를 함께 쓸 때 녹화가 멈추는 문제](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4535519>) — AndroidX Gerrit Camera (2026-12-24) · Galaxy J7 Neo에서는 HAL이 인코더 버퍼를 등록하지 못했고, Redmi Note 12 4G와 Galaxy A05s에서는 스트림 구성 중 카메라 제공자가 종료됐습니다. AndroidX에 병합된 변경은 해당 조합에서 OpenGL을 거쳐 녹화하도록 합니다.
- [Reset OutputDistributor state on capture session start - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4523044>) — AndroidX Gerrit Camera (2026-12-23) · AOSP Camera 프레임워크 관련 참고
- [ResolutionsMerger에 LEGACY용 대체 해상도 추가 - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4509703>) — AndroidX Gerrit Camera (2026-12-23) · AOSP Camera 프레임워크 관련 참고
- [Use targeted onOutputFailure in FrameDistributor.onFailed - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4524844>) — AndroidX Gerrit Camera (2026-12-22) · AOSP Camera 프레임워크 관련 참고

## 참고자료

- [AndroidX Gerrit Camera - Change 4529611](https://android-review.googlesource.com/c/platform/frameworks/support/+/4529611)
- [AndroidX Gerrit Camera - Change 4530151](https://android-review.googlesource.com/c/platform/frameworks/support/+/4530151)
- [AndroidX Gerrit Camera - Change 4456738](https://android-review.googlesource.com/c/platform/frameworks/support/+/4456738)
- [AndroidX Gerrit Camera - Change 4528274](https://android-review.googlesource.com/c/platform/frameworks/support/+/4528274)
- [Claude Code Changelog - v2.1.354](https://github.com/anthropics/claude-code/releases/tag/v2.1.354)
- [Claude Opus 5.6 and Claude Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [Anthropic Engineering — Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)
