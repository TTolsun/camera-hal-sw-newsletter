# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

이번 호에서는 HLG10 Preview와 Ultra HDR 조합에서 세션 지원 여부가 어긋났던 배경과, 인코더 처리에 따라 파일 메타데이터가 뒤틀렸던 HDR 녹화 문제를 함께 짚어봅니다. 기기 안에서 6개 조건을 빠르게 판정해 사진을 남기는 자동 촬영 기법과, 스마트 안경 터치로 오프라인 미술관 해설을 이어가는 현장 적용 사례도 살펴봅니다. 아울러 웹뷰 내부 그래픽 렌더링 탓에 UI 스레드가 850ms 멈췄던 병목 원인을 들여다보고, 작업이 중단된 워크플로를 특정 단계부터 곧바로 이어가는 실무 팁까지 정리했습니다.

- [인코더에 따라 HDR 녹화 색상 범위가 엇갈렸던 이유](#article-hdr) · CameraX · AndroidX

  카메라 버퍼가 리미티드 레인지여도 인코더 구현에 따라 버퍼 정보를 따르는지 인코더 자체 설정을 우선하는지가 달라져 파일 색상 메타데이터가 뒤틀릴 수 있습니다.

- [6개 촬영 조건을 온디바이스에서 단번에 통과시키는 법](#article-6)

  SDK가 실시간 프레임의 짧은 변을 최대 768px로 자동 축소하므로 모델 기반 자동 촬영을 설계할 때는 원본 카메라 해상도와 축소된 입력 크기 차이를 미리 감안해야 합니다.

- [UI 스레드를 850ms 멈추게 한 웹뷰 반복 그래픽의 정체](#article-ui-850ms)

  메인 UI 스레드가 프로세스 간 통신 호출로 멈춘다면 웹뷰 같은 컴포넌트의 백그라운드 그래픽 연산이 시스템 자원을 점유하고 있는지 확인해 볼 수 있습니다.

- [스마트 안경을 두드려 시작하는 오프라인 미술관 해설](#article-dhrnzx)

  스마트 안경 카메라 스트림은 스마트폰으로 넘겨 처리하므로, 비전 분석과 언어 모델 추론을 호스트 기기 내부에서 온디바이스로 감당할 수 있는지 먼저 확인해야 합니다.

- [HLG10 Preview와 Ultra HDR 캡처 동시 구성이 거부되었던 이유](#article-hlg10-preview-ultra-hdr) · CameraX · AndroidX

  HAL-native JPEG_R과 EmulatedSensor처럼 BLOB이나 비-10비트 포맷을 엄격히 검사하는 환경에서는 개별 Surface에 SDR 프로필이 정확히 지정되는지 살피고, HLG10 Preview와 Ultra HDR 조합에서 사전 지원 질의값과 실제 바인딩 결과가 일치하는지 비교해야 합니다.

- [중단된 워크플로를 처음부터 다시 돌리지 않는 방법](#article-1id39bw)

  새로 실행할 때와 달리 재개할 때는 이미 조사를 끝낸 에이전트가 실행 목록에서 확실히 제외되었는지 대조해야 합니다.




<a id="article-hdr"></a>

## 2. 인코더에 따라 HDR 녹화 색상 범위가 엇갈렸던 이유

_CameraX · AndroidX · AndroidX Gerrit_

OpenGL 없이 비디오를 녹화할 때 갤럭시 S24 같은 기기는 리미티드 레인지인 카메라 버퍼를 인코더 설정대로 풀 레인지로 잘못 기록하는 문제가 있었습니다. 화면의 밝기 단계를 해석하는 색 범위 태그가 실제 픽셀 값과 다르게 붙으면서 HDR 영상 메타데이터가 왜곡되던 현상입니다.

### Camera HAL/Driver 관점에서의 의미

카메라 버퍼가 리미티드 레인지여도 인코더 구현에 따라 버퍼 정보를 따르는지 인코더 자체 설정을 우선하는지가 달라져 파일 색상 메타데이터가 뒤틀릴 수 있습니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 카메라 버퍼와 인코더 설정의 충돌

HLG나 PQ 방식의 HDR 비디오를 녹화할 때 색상 범위가 녹화 경로마다 다르게 기록되는 현상이 있었습니다. 기존 인코더 설정은 DataSpace의 BT2020_HLG 및 BT2020_PQ 명세를 반영해 풀 레인지로 맞춰져 있었습니다. 하지만 테스트된 모든 기기에서 카메라 버퍼 자체는 리미티드 레인지로 전달되었습니다.

문제는 OpenGL을 거치지 않는 일반 경로에서 나타났습니다. 대다수 인코더는 전달받은 카메라 버퍼의 범위를 따르지만 갤럭시 S24 등 일부 기기의 인코더는 버퍼 대신 인코더 설정값을 우선했습니다. 색 범위 태그는 픽셀 값을 화면에 어떻게 표시해야 할지 알려 주는 메타데이터인데, 이 태그가 실제 픽셀 범위와 어긋나면서 리미티드 레인지 데이터가 풀 레인지로 왜곡 태깅되었습니다. 반대로 OpenGL을 거치는 경로에서는 인코더 입력 Surface에 지정된 EGL 색공간 속성 탓에 결과물이 강제로 풀 레인지로 출력되었습니다.

### 인코더 범위 통일과 Surface 속성 정리

이 차이를 해결하기 위해 HLG와 PQ 인코더 설정을 모두 리미티드 레인지로 맞췄습니다. 아울러 인코더 입력 Surface에 들어가던 EGL 색공간 속성을 제거했습니다. androidx.media3의 GlUtil 방식처럼 인코더 자체 설정이 색상 범위를 온전히 결정하도록 바꾼 것입니다.

이 변경은 StreamSharing이나 동시 카메라(concurrent camera)처럼 CameraX 내부의 OpenGL 처리 전반에 적용됩니다. 화면에 영상을 표시하는 Surface는 기존 HLG 속성을 유지하며 API 33 이상에서는 HDR10과 HDR10+를 위한 PQ 속성을 함께 사용하도록 정리되었습니다.

동일한 입력 버퍼를 사용할 때 OpenGL 적용 여부에 따라 인코더 설정값과 최종 생성된 파일의 메타데이터 태그를 각각 비교해 볼 수 있습니다. 메타데이터 태그와 실제 입력 픽셀 값 범위는 별개의 항목이므로 두 값을 따로 떼어 확인하는 접근이 유용합니다. 한편 이 수정 사항은 CameraX의 androidx-main 브랜치 병합까지만 확인되었으며, 실제 라이브러리 공식 배포나 상용 제품 반영 여부는 이 자료로 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Use limited range for HDR video recording](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493961)

---

<a id="article-6"></a>

## 3. 6개 촬영 조건을 온디바이스에서 단번에 통과시키는 법

_Android Developers Blog_

Single-pass checklist with Auto-capture 데모에서는 사용자가 카메라를 비추면 6개 인물 사진 조건을 평가해 모두 만족하는 순간 자동으로 촬영합니다. 긴 문장을 생성하는 거대 모델을 기다리지 않고도 Gemini Nano 4가 탑재된 대부분의 기기에서 필요한 판정을 수백 밀리초 안에 끝냅니다.

### Camera HAL/Driver 관점에서의 의미

SDK가 실시간 프레임의 짧은 변을 최대 768px로 자동 축소하므로 모델 기반 자동 촬영을 설계할 때는 원본 카메라 해상도와 축소된 입력 크기 차이를 미리 감안해야 합니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 한 번의 패스로 끝내는 다중 규칙 검사

여권 사진이나 사원증, 영수증처럼 엄격한 규격을 맞춰야 하는 사진 촬영에서는 전용 분류 모델을 따로 학습하거나 이미지를 외부 서버로 업로드해 검증해야 했습니다. 새로 공개된 ML Kit Decisions API(Alpha)는 Gemini Nano 4 기반으로 텍스트와 이미지를 별도의 디코딩 과정 없이 단일 패스로 처리합니다.

Google AI Edge Gallery의 Decision Lab에 포함된 Photo Check 데모는 이 방식을 실시간 카메라 프레임에 적용합니다. 머리 위치, 눈 뜸 여부, 정면 응시, 안경 미착용, 얼굴 가림 없음, 적정 거리라는 여섯 가지 조건을 라이브 프레임에서 동시에 평가합니다. 모든 기준을 통과하면 기기 내부에서 곧바로 자동 촬영을 트리거하여 개인 이미지를 기기 외부로 내보내지 않고 보호합니다.

### 보정된 확률과 앱 실행 제약

이 API는 참·거짓(Yes/No), 단일 선택(Pick one), 점수 매기기(Rate it)의 세 가지 기본형을 제공합니다. 각 결과는 0.0에서 1.0 사이의 보정된 확률(calibrated probabilities)과 결정의 확신도(decisiveness)를 함께 돌려줍니다. 개발자는 신뢰도 임계값을 조정해 정밀도와 재현율을 제어할 수 있습니다.

현재 첫 알파 버전은 포그라운드 상태에서만 동작하며 Gemini Nano 4를 지원하는 기기의 텍스트와 이미지 입력을 다룹니다. SDK는 카메라 프레임의 짧은 변이 최대 768px을 넘지 않도록 자동으로 축소 처리합니다. 지원되지 않는 기기나 복잡한 문서 분석이 필요한 상황이라면 기존 규칙 엔진이나 클라우드 API로 대체해야 합니다.

실시간 카메라 검증을 도입할 때는 SDK가 프레임을 전달받았을 때 반환하는 BooleanResult 및 ScoreResult의 확률값과 응답 지연 시간을 확인하여 트리거 조건에 부합하는지 점검할 수 있습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Fast, trusted calibrated on-device decisions with the new ML Kit Decisions API](https://developer.android.com/blog/posts/fast-calibrated-on-device-decisions-ml-kit-decisions-api)
- [ML Kit · GenAI Decisions API](https://developers.google.com/ml-kit/genai/decision/android)

---

<a id="article-ui-850ms"></a>

## 4. UI 스레드를 850ms 멈추게 한 웹뷰 반복 그래픽의 정체

_Android Developers Blog_

사용자가 앱을 조작하는 동안 UI 스레드가 약 850ms 멈추는 현상을 추적했더니 웹뷰 내부의 4.5MB 무한 반복 GIF가 CPU 렌더링을 완전히 잠식하고 있었습니다. 장시간 교대 근무로 메모리 누수가 누적되던 인도 물류 플랫폼 Porter는 프로덕션 프로파일링으로 이 병목을 찾아냈습니다.

### Camera HAL/Driver 관점에서의 의미

메인 UI 스레드가 프로세스 간 통신 호출로 멈춘다면 웹뷰 같은 컴포넌트의 백그라운드 그래픽 연산이 시스템 자원을 점유하고 있는지 확인해 볼 수 있습니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 웹뷰 렌더링이 가로챈 UI 스레드

수많은 운송 기사가 장시간 앱을 켜두는 환경에서는 미세한 메모리 누수와 가비지 컬렉션 부하가 누적되어 ANR과 메모리 부족(OOM) 강제 종료로 이어지기 쉽습니다. 일반적인 로그나 대시보드로는 원인을 짚기 어려웠지만, 안드로이드 15 이상에서 지원하는 ProfilingManager를 통해 실제 기기에서 수집한 힙 덤프와 시스템 트레이스를 분석하자 구체적인 원인이 드러났습니다.

대규모 기기에서 수집한 시스템 트레이스를 일괄 분석한 결과, 트래픽이 몰리는 한 프로모션 화면 흐름에서 제때 표시되지 못한 프레임 비율의 중앙값이 약 80%에 달하는 현상이 확인되었습니다. 화면 프레임 갱신을 처리하는 Choreographer#doFrame 호출이 UI 스레드에서 약 850ms 동안 지연된 구간을 살펴보니, 메인 UI 스레드가 웹뷰 서비스 프로세스로 보낸 요청의 결과를 기다리는 동기식 통신에 묶여 멈춰 있었습니다. 이때 하위의 웹뷰 GPU 스레드 역시 대기 상태에 빠져 있었습니다. 근본 원인을 추적하자 웹뷰 안에서 끊임없이 반복 재생되던 4.5MB 크기의 GIF 이미지가 저사양 기기의 CPU 렌더링 자원을 완전히 고갈시키고 있었습니다.

### 백그라운드 무한 루프와 그래픽 최적화

이와 별개로 실행 중인 메모리 상태를 그대로 기록한 힙 덤프를 분석하자, 자바 힙 메모리를 고갈시키던 또 다른 결함이 확인되었습니다. 시작 단계에서 초기화에 실패한 외부 SDK 작업자가 WorkManager의 REPLACE 정책에 따라 0초 지연으로 끊임없이 다시 등록되는 무한 루프에 빠져 있었습니다. 수집된 일부 힙 덤프에서는 단 두 개의 작업자가 생성한 내부 객체만 62만 5천 개를 넘기며 전체 자바 힙의 약 65%를 차지하고 있었습니다.

개발팀은 무거운 반복 GIF를 최적화된 웹 그래픽으로 교체하고, SDK 작업자의 초기화 확인 로직을 바로잡아 실패한 작업을 명시적으로 취소하도록 변경했습니다. 이 조치들을 포함한 여러 최적화를 함께 적용한 뒤 Porter는 99번째 백분위(P99) 메모리 사용량을 35.5% 줄였습니다. 사용자가 체감하는 ANR 발생률은 56.0% 감소했고, 주간 치명적 OOM 충돌 빈도 역시 71.5% 줄어들었습니다.

시스템 트레이스에서 메인 스레드가 프로세스 간 동기식 응답을 기다리느라 멈춰 있는지, 힙 덤프에 반복 등록된 작업 객체가 쏟아져 나오지 않는지 프로파일러로 분리해 검증할 수 있습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [How Porter cut user-perceived ANRs by 56% and memory use by 35% with ProfilingManager](https://developer.android.com/blog/posts/porter-cut-anrs-memory-use-profiling-manager)
- [Android Developers · ProfilingManager](https://developer.android.com/topic/performance/tracing/profiling-manager/overview)

---

<a id="article-dhrnzx"></a>

## 5. 스마트 안경을 두드려 시작하는 오프라인 미술관 해설

_Android Developers Blog_

전시된 미술 작품을 바라보며 스마트 안경의 터치패드를 두드리면 작품을 식별하고, 손가락을 밀어 넘기며 질문을 건넬 수 있습니다. 새로 공개된 안드로이드 XR 오디오 투어 샘플은 안경 카메라 영상을 스마트폰으로 전달받아 온디바이스 AI로 처리해 인터넷 연결 없이도 음성 해설을 들려줍니다.

### Camera HAL/Driver 관점에서의 의미

스마트 안경 카메라 스트림은 스마트폰으로 넘겨 처리하므로, 비전 분석과 언어 모델 추론을 호스트 기기 내부에서 온디바이스로 감당할 수 있는지 먼저 확인해야 합니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 안경과 스마트폰의 역할 분담

안드로이드 XR 환경에서 스마트 안경은 사용자와 가까운 입출력 장치 역할을 맡습니다. Jetpack Projected 라이브러리는 스마트폰의 핵심 앱 로직을 유지하면서 연결된 안경에 필요한 화면과 소리를 내보내고 터치패드 입력을 스마트폰으로 넘깁니다.

안경에 달린 카메라는 CameraX를 통해 스마트폰의 연결 환경으로 실시간 영상을 보냅니다. 스마트폰의 앱은 연결된 안경 화면과 입력을 한데 묶는 투영 컨텍스트 안에서 이 영상 스트림을 받아 처리합니다. 런타임 권한 요청 역시 이 라이브러리를 거쳐 스마트폰과 안경 사이에서 함께 다룹니다.

### 기기 내부에서 완결되는 비전과 생성형 AI

이 샘플은 초기 다운로드를 마치면 외부 네트워크 없이 온디바이스로 모든 기능을 처리합니다. 스마트폰으로 전달된 카메라 프레임에서 ML Kit Barcode Scanning으로 QR 코드를 읽거나, ML Kit Object Detection으로 그림을 잘라낸 뒤 MediaPipe Image Embedder로 소장품 목록과 대조해 작품을 찾아냅니다.

관람객이 안경 터치패드를 밀고 질문을 말하면 ML Kit GenAI Speech Recognition이 이를 글자로 바꿉니다. 이어 Gemini Nano 기반 ML Kit GenAI Prompt API가 답변을 작성하고 로컬 텍스트 음성 변환을 거쳐 안경 스피커로 안내 음성을 전달합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Start building audio experiences for intelligent eyewear today](https://developer.android.com/blog/posts/start-building-audio-experiences-for-intelligent-eyewear-today)
- [Android XR samples · XR Museum Audio Tour](https://github.com/android/xr-samples/tree/main/augmented-experiences/xr-museum-audio-tour)

---

<a id="article-hlg10-preview-ultra-hdr"></a>

## 6. HLG10 Preview와 Ultra HDR 캡처 동시 구성이 거부되었던 이유

_CameraX · AndroidX · AndroidX Gerrit_

HLG10 Preview와 Ultra HDR ImageCapture를 함께 구성할 때 사전 지원 여부를 묻는 CameraInfo.isSessionConfigSupported가 지원하지 않는다고 잘못 안내하는 현상이 있었습니다. 정작 카메라 세션에 직접 바인딩하면 문제없이 열리기도 해 사전 질의 결과와 실제 동작 사이에 불일치가 생겼습니다.

### Camera HAL/Driver 관점에서의 의미

HAL-native JPEG_R과 EmulatedSensor처럼 BLOB이나 비-10비트 포맷을 엄격히 검사하는 환경에서는 개별 Surface에 SDR 프로필이 정확히 지정되는지 살피고, HLG10 Preview와 Ultra HDR 조합에서 사전 지원 질의값과 실제 바인딩 결과가 일치하는지 비교해야 합니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 세션 설정 전파가 부른 검증 불일치

안드로이드 CTS 명세와 VINTF 규약은 10비트 다이내믹 레인지 프로필을 PRIVATE나 P010 Surface에만 지정하도록 규정합니다. HAL-native JPEG_R 환경이나 EmulatedSensor에서도 BLOB 포맷을 비롯한 비-10비트 출력에 표준 SDR 이외의 프로필이 전달되면 구성을 거부합니다.

Ultra HDR 사진은 결과물에 밝기 정보를 담아 호환 화면에서 넓은 명암비를 보여주지만, 버퍼인 JPEG_R 포맷 자체는 10비트 데이터가 아닌 비-10비트 Surface로 다룹니다. 기존 CameraX 검증 로직은 세션의 HLG10 설정을 JPEG_R Surface에 그대로 복사했습니다. 이 때문에 갤럭시 S26 관련 동영상 안정화 검사처럼 최대 크기 JPEG_R Surface를 확인하는 경로에서 정상 세션 구성이 잘못 거부되었습니다.

### Surface 포맷별 다이내믹 레인지 정규화

패치는 Surface 포맷을 확인해 비-10비트 포맷은 표준 SDR로 돌려놓는 resolveSurfaceDynamicRange 함수를 추가했습니다. PRIVATE, API 31 이상의 P010, 미지정 Surface일 때만 요청받은 10비트 프로필을 유지합니다.

반면 JPEG, JPEG_R, RAW_SENSOR, YUV_420_888 같은 명시적인 비-10비트 포맷은 모두 표준 SDR로 정규화합니다. 단 개발자가 Camera2Interop을 통해 수동으로 지정한 프로필 값은 예외로 유지합니다. 동일한 조건에서 HLG10 Preview와 Ultra HDR ImageCapture 조합의 지원 질의 반환값과 실제 바인딩 결과를 대조해 볼 수 있습니다. 이 변경은 androidx-main 브랜치에 병합된 점이 확인되었으며, 공식 릴리스나 제품 빌드 탑재 여부는 이 자료로 확인할 수 없습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [Android Developers · Ultra HDR Image Format](https://developer.android.com/media/platform/hdr-image-format)

---

<a id="article-1id39bw"></a>

## 7. 중단된 워크플로를 처음부터 다시 돌리지 않는 방법

_Claude Code Changelog_

각자 일의 일부를 나누어 맡는 AI 에이전트 중 코드 조사를 맡은 에이전트만 끝내고 테스트 도중 멈췄다고 가정해 봅니다. 이제 /workflows 화면에서 알파벳 p 키를 누르면 전체 흐름을 처음부터 다시 시작하지 않고 멈춘 테스트 단계부터 작업을 이어갈 수 있습니다.

### Camera HAL/Driver 관점에서의 의미

새로 실행할 때와 달리 재개할 때는 이미 조사를 끝낸 에이전트가 실행 목록에서 확실히 제외되었는지 대조해야 합니다.


![](../../assets/images/fallback/newsletter-default.svg)


### 멈춘 작업 화면에서 바로 재개하기

Claude Code v2.1.345 판에서는 실행이 실패했거나 사용자가 도중에 멈춘 워크플로를 다시 시작하는 조작이 들어갔습니다.

/workflows 목록 화면에서 키보드의 p 키를 누르면 이미 끝난 에이전트는 다시 실행하지 않고 멈췄던 지점부터 작업을 이어갑니다.

### 완료된 단계와 중간 상태의 차이

앞선 가정처럼 코드 조사를 마친 에이전트는 건너뛰고 오류가 났던 테스트 에이전트부터 다시 동작합니다.

다만 중단된 에이전트 내부에서 중간까지 진행했던 세부 상태까지 온전히 보존되는지는 릴리스 노트에서 확인되지 않았습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [v2.1.345 · Claude Code](https://github.com/anthropics/claude-code/releases/tag/v2.1.345)


## 참고자료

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
