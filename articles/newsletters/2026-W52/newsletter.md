# 2026 W51 (12.14 ~ 12.20)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

이번 호에서는 카메라 파이프라인과 프로파일러 동작을 다룬 소식을 모았습니다. CameraX 1.8.0-alpha01의 RAW 연사 DNG 메타데이터 고정 수정과 UHD SDR 직결 녹화 시 발생하는 색 왜곡 대응 쿼크 추가를 살펴봅니다. 아울러 Camera2Pipe의 물리 렌즈 파라미터 연결 구조와 CameraPipe.shutdown() 호출 중 발생하던 Preview 콜백 종료 문제 처리 내역을 정리했습니다. 마지막으로 TraceBufferV2를 기본 적용해 장시간 추적 중 데이터 누락과 중복을 줄인 Perfetto v60.0 변경 사항까지 함께 확인해 보시기 바랍니다.

- [연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유](#article-raw-dng) · CameraX · AndroidX

  RAW 연사 메타데이터 고정 시 HAL 출력 전에 상위 라이브러리의 DNG 패키징 결함부터 대조합니다.

- [멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결](#article-5d1uqs) · CameraX · AndroidX

  API 28 이상 멀티 카메라 환경에서 물리 파라미터 요청 시 디버그 로그에 해당 물리 카메라 식별자와 파라미터 맵이 기록되는지 대조합니다. 무시 경고가 발생하면 재처리 요청 여부를 먼저 점검해야 하며, 배포 라이브러리 반영 여부는 별도 확인이 필요합니다.

- [세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어](#article-preview) · CameraX · AndroidX

  API 31에서 33까지의 확장 세션 종료 시 예외 크래시 대신 지연 콜백 드롭 경고 로그가 남는지 대조합니다.

- [Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소](#article-perfetto-v60-tracebufferv2)

  파일 출력 중 유휴 소스 누락과 링 버퍼 순환 후 중복을 구별해 프로파일러 버퍼 문제를 분리합니다.

- [UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가](#article-uhd-sdr-bt-2020) · CameraX · AndroidX

  UHD 직결 녹화 색 왜곡 시 HAL 출력 버퍼의 데이터스페이스 명시 여부부터 대조합니다.




<a id="article-raw-dng"></a>

## 2. 연속 RAW 촬영에서 두 번째 DNG 메타데이터가 멈추던 이유

_CameraX · AndroidX · AndroidX CameraX 1.8.0-alpha01 릴리스 노트_

동일한 ImageCapture 인스턴스로 RAW 사진을 연달아 촬영하면 두 번째 이후 DNG 파일에도 첫 번째 촬영 시점의 타임스탬프와 노출 시간, ISO, 화이트 밸런스가 그대로 찍혀 나오는 현상이 있었습니다. 조도나 구도가 바뀌어도 연속 촬영 파일의 메타데이터가 첫 프레임 값으로 고정되던 결함이 CameraX 1.8.0-alpha01에서 해결되었습니다.

### Camera HAL/Driver 관점에서의 의미

RAW 연사 메타데이터 고정 시 HAL 출력 전에 상위 라이브러리의 DNG 패키징 결함부터 대조합니다.


![연속 RAW 캡처 시 첫 장의 메타데이터가 고정되던 DNG 결함 수정](https://developer.android.com/static/images/social/android-developers.png)

_이미지: [CameraX Release Notes](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)_


카메라 파이프라인에서 ImageCapture는 세션에 한 번 바인딩된 뒤 반복되는 사진 촬영 요청을 순차적으로 처리합니다. 이때 RAW 캡처 결과물을 DNG 파일로 저장하는 과정에서, 후속 파일 헤더에 각 프레임의 노출과 감도 정보를 새로 채우지 못하고 첫 장 정보를 그대로 복사하던 결함이 있었습니다. 이로 인해 두 번째 장부터는 센서가 측정한 실제 노출 시간이나 감도, 화이트 밸런스가 반영되지 못하고 첫 장의 정보가 그대로 기록되었습니다.

CameraX 1.8.0-alpha01 릴리스는 동일한 ImageCapture 인스턴스에 묶인 연속 RAW 촬영 경로를 수정했습니다. 이제 각 프레임의 결과 메타데이터가 후속 DNG 파일 헤더에 독립적으로 패키징됩니다. 이번 변경은 동일 인스턴스 기반의 연속 RAW 캡처에 국한된 라이브러리 차원의 수정이며, 안드로이드 OS 프레임워크나 카메라 HAL 인터페이스 변경은 포함하지 않습니다.

따라서 연사 테스트 중 DNG 파일의 EXIF 태그가 바뀌지 않는 현상을 만난다면, 하위 드라이버나 HAL 출력 결과를 의심하기 전에 앱에 링크된 CameraX 라이브러리 버전부터 대조해야 합니다. 앱 프로젝트가 1.8.0-alpha01 이상 버전을 참조하도록 갱신해야 해당 수정이 적용됩니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [CameraX 1.8.0-alpha01 Release Notes](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)

---

<a id="article-5d1uqs"></a>

## 3. 멀티 카메라 요청 빌더에 개별 물리 렌즈 파라미터 연결

_CameraX · AndroidX · AOSP Gerrit 체인지 4520836 (androidx-main)_

멀티 카메라 환경에서 개별 물리 렌즈마다 다른 설정을 적용하려 해도 요청 빌더에 전달되지 않던 제약이 개선되었습니다. API 28 이상에서 논리 카메라 설정을 먼저 반영한 뒤 개별 물리 센서 파라미터로 덮어쓰는 구조가 Camera2Pipe에 병합되었습니다.

### Camera HAL/Driver 관점에서의 의미

API 28 이상 멀티 카메라 환경에서 물리 파라미터 요청 시 디버그 로그에 해당 물리 카메라 식별자와 파라미터 맵이 기록되는지 대조합니다. 무시 경고가 발생하면 재처리 요청 여부를 먼저 점검해야 하며, 배포 라이브러리 반영 여부는 별도 확인이 필요합니다.


![](../../assets/images/fallback/android.svg)


물리 센서 키는 멀티 카메라를 구성하는 개별 물리 렌즈마다 서로 다른 노출이나 초점 같은 촬영 설정을 전달하기 위해 요청에 지정하는 전용 제어값입니다. 광각과 망원처럼 여러 렌즈가 하나의 논리 카메라 장치로 묶여 동작할 때, 전체 공통 설정과 별개로 특정 물리 렌즈에만 독립적인 설정을 적용해야 하는 상황에서 쓰입니다.

기존 Camera2Pipe 파이프라인에서는 이러한 개별 파라미터 연결 경로가 미흡했습니다. 이번 패치에서는 Api28Compat 래퍼를 도입해 CameraDevice.createCaptureRequest에 물리 카메라 ID 집합을 전달하고, CaptureRequest.Builder.setPhysicalCameraKey로 개별 물리 설정을 연결하도록 구현했습니다. 스트림 그래프에 물리 센서 출력이 구성된 경우 다중 인자 빌더를 생성해 논리 키를 먼저 채운 뒤 물리 센서 키로 덮어씁니다.

예외 분기도 명확히 정리했습니다. 재처리(reprocessing) 요청이거나 API 28 미만 환경인 경우에는 물리 CaptureRequest 키를 적용할 수 없으므로 경고 로그를 남기고 해당 키를 무시합니다. 물리 파라미터가 비어 있는 일반 요청은 기존 단일 인자 생성 경로를 그대로 유지해 불필요한 오버헤드를 막았습니다.

현재 이 변경은 안드로이드X 오픈소스 메인 브랜치에 소스 코드로 병합된 상태만 확인되며, 배포 라이브러리 버전이나 상용 기기 제품 빌드 반영 여부는 확인되지 않았습니다. 실무에서 개별 물리 렌즈 제어가 필요한 멀티 카메라 파이프라인을 점검한다면, API 28 이상 환경에서 물리 출력을 구성한 뒤 요청 빌더 디버그 로그에 대상 물리 카메라 식별자와 파라미터 맵이 출력되는지 확인하는 방법을 제안합니다. 만약 물리 파라미터를 지정했음에도 경고 로그와 함께 값이 무시되거나 단일 인자 경로로만 처리된다면 재처리 요청 여부나 플랫폼 버전을 먼저 점검해야 합니다. 이는 소스 코드를 바탕으로 제안하는 확인 절차이며 실제 상용 기기에서 수행된 시험 결과는 아닙니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [AOSP Gerrit Change 4520836](https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836)

---

<a id="article-preview"></a>

## 4. 세션 종료 중 늦게 도착한 Preview 콜백 크래시 방어

_CameraX · AndroidX · AOSP Gerrit 체인지 4407417 (androidx-main)_

API 31에서 33까지의 단말에서 CameraPipe.shutdown()을 호출해 확장 세션을 정리할 때 앱 프로세스가 갑자기 종료되는 문제가 발생했습니다. 파이프라인 스레드가 먼저 멈춘 뒤 프레임워크 내부 스레드에서 지연 전달된 PreviewRequestHandler 콜백이 처리되지 못한 탓입니다.

### Camera HAL/Driver 관점에서의 의미

API 31에서 33까지의 확장 세션 종료 시 예외 크래시 대신 지연 콜백 드롭 경고 로그가 남는지 대조합니다.


![](../../assets/images/fallback/android.svg)


비동기 작업을 안드로이드 핸들러 스레드로 전달해 실행해 주는 HandlerExecutor는 스레드가 이미 닫힌 상태에서 새 작업이 들어오면 작업을 큐에 넣지 못합니다. 이때 Handler.post()는 false를 반환합니다. 기존 구현은 이 반환값을 확인했을 때 RejectedExecutionException 예외를 던졌습니다. 하지만 프레임워크 호출 스레드가 이 예외를 따로 잡지 않아 프로세스 비정상 종료로 이어졌습니다.

원인은 특정 안드로이드 버전의 내부 스레드 생명주기 차이에 있었습니다. API 31에서 33까지의 환경에서 CameraExtensionSessionImpl은 자체 HandlerThread를 따로 운영합니다. 카메라와 확장 세션이 닫힌 뒤 CameraPipe의 관리 스레드가 먼저 정지되었는데, 프레임워크 스레드가 비동기로 처리 중이던 지연 Preview 콜백을 이미 정지된 실행기로 넘기면서 충돌이 일어났습니다.

이번 패치는 Handler.post()가 실패할 때 예외를 발생시키는 대신 경고 로그를 남기고 작업을 버리도록 변경했습니다. HandlerExecutorTest.kt 단위 테스트에서도 루퍼가 종료된 후 전달된 작업이 예외 없이 드롭됨을 검증했습니다.

다만 이 수정은 androidx-main 브랜치 병합만 확인되었으며, 배포 라이브러리 출시나 상용 기기 제품 빌드 포함 여부는 미확인 상태입니다.

동일 이슈를 추적할 때는 API 31에서 33까지의 환경에서 확장 세션을 닫는 테스트를 반복 수행하며 Logcat을 확인합니다. 수정이 반영되었다면 강제 종료 대신 핸들러 종료 및 작업 드롭을 알리는 Log.warn 경고 로그가 남습니다. 만약 경고 없이 프로세스가 즉시 종료된다면 프레임워크 콜백 스레드가 아닌 다른 디스패처 계층의 예외를 먼저 점검해야 합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [AOSP Gerrit Change 4407417](https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417)

---

<a id="article-perfetto-v60-tracebufferv2"></a>

## 5. Perfetto v60, TraceBufferV2 기본 전환으로 유실과 중복 해소

_Perfetto 공식 블로그 (v60.0 릴리스)_

장시간 시스템 추적 중 특정 데이터 소스의 기록이 끊기거나 순환 버퍼에서 이벤트가 겹쳐 보였다면 트레이스 버퍼 동작을 확인해야 합니다. Perfetto v60.0은 TraceBufferV2를 기본 버퍼로 전면 적용해 파일 출력 중 유휴 데이터 소스 누락과 링 버퍼 순환 후 중복 문제를 해결했습니다.

### Camera HAL/Driver 관점에서의 의미

파일 출력 중 유휴 소스 누락과 링 버퍼 순환 후 중복을 구별해 프로파일러 버퍼 문제를 분리합니다.


![Perfetto v60, 기본 버퍼를 TraceBufferV2로 전환해 장시간 추적 안정화](https://perfetto.dev/blog/media/perfetto-v60/cover.png)

_이미지: [Perfetto Blog](https://perfetto.dev/blog/perfetto-v60)_


트레이싱 서비스는 기록된 이벤트를 최종 파일로 쓰거나 분석 엔진으로 보내기 전까지 메모리 버퍼에 보관합니다. 기존 TraceBufferV1은 두 가지 독립된 조건에서 한계를 드러냈습니다. 파일로 직접 기록하는 장시간 트레이스 도중 한동안 유휴 상태였던 데이터 소스의 기록을 도중에 잃어버리는 현상과, 고정 크기 버퍼가 꽉 차서 맨 앞으로 돌아와 덮어쓰는 링 버퍼 순환 과정에서 동일 이벤트가 타임라인에 중복 노출되는 현상이 각각 발생했습니다.

TraceBufferV2는 이 두 결함을 분리해 수정했습니다. 파일 출력 트레이스에서 유휴 데이터 소스가 누락되는 문제를 막고, 링 버퍼 순환 구간의 중복 처리 로직을 재작성했습니다. 이와 함께 데이터 읽기가 끝날 때마다 사용하지 않는 메모리를 운영체제에 즉시 반환하도록 설계되었습니다. 공식 발표에 따르면 안드로이드 스마트폰 기준 24시간 트레이스 시험에서 10 MiB 버퍼 크기로 설정했을 때 실제 버퍼 점유 메모리는 약 2 MiB 수준으로 유지되었습니다. SDK의 미사용 스레드별 데이터 소스 상태 할당 메모리 역시 26 KB에서 288 B로 줄었습니다.

이번 최적화는 프로파일러 자체의 트레이스 버퍼 메모리에만 적용되며 Camera HAL API나 카메라 런타임 메모리 계약과는 직접 관련이 없습니다. 기존 수집 파이프라인에서 호환성 문제가 생길 경우 버퍼 설정에서 v1 타입을 지정해 임시로 되돌릴 수 있으며, v1 버퍼는 2027년 2분기에 완전히 제거될 예정입니다.

타임라인 이상을 진단할 때는 파일 출력 트레이스와 링 버퍼 트레이스 조건을 구별해 비교해야 합니다. 장시간 파일 저장 중 간헐적 스레드 데이터가 끊겼다면 파일 출력 누락에 해당하고, 링 버퍼 순환 후 타임스탬프가 겹쳤다면 버퍼 순환 중복에 해당하므로 기록 조건을 바꿔 가며 버퍼 버전을 대조해 원인을 가릴 수 있습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Perfetto v60 Release Blog](https://perfetto.dev/blog/perfetto-v60)

---

<a id="article-uhd-sdr-bt-2020"></a>

## 6. UHD SDR 직결 녹화 시 BT.2020 색공간 왜곡을 막는 쿼크 추가

_CameraX · AndroidX · AOSP Gerrit 체인지 4517655 (androidx-main)_

Motorola Edge 30이나 Redmi Note 8에서 OpenGL 처리 없이 카메라 버퍼를 비디오 인코더로 직결해 UHD SDR 영상을 녹화하면 화면이 붉게 왜곡되어 재생되는 문제가 발생했습니다. CameraX는 해당 기기와 UHD SDR 조건에서 인코더 데이터스페이스를 BT.709로 명시하도록 전용 쿼크를 병합했습니다.

### Camera HAL/Driver 관점에서의 의미

UHD 직결 녹화 색 왜곡 시 HAL 출력 버퍼의 데이터스페이스 명시 여부부터 대조합니다.


![](../../assets/images/fallback/android.svg)


카메라 서피스에서 비디오 인코더로 OpenGL 후처리 없이 프레임을 직접 넘길 때, 버퍼의 색역과 감마 특성을 규정하는 데이터스페이스가 비어 있으면 프레임워크는 UHD 해상도 입력 버퍼의 기본 색공간을 BT.2020으로 간주합니다. 이때 특정 단말의 Camera HAL이 출력 버퍼에 데이터스페이스를 명시하지 않고 넘기면, 8비트 SDR 영상에 광색역 태그가 붙어 재생 시 붉은 색상 왜곡이 생깁니다.

CameraX는 Gerrit 변경 4517655를 통해 CameraHalNotSetDataSpaceQuirk를 추가했습니다. 너비 3840 이상, 높이 3840 이상, 또는 면적이 3840 곱하기 1634 이상인 UHD 조건에서 OpenGL 처리가 없고 색공간이 미지정된 SDR 인코딩 경로에 한해 ENCODER_DATA_SPACE_BT709를 강제로 할당합니다. Motorola Edge 30과 Xiaomi Redmi Note 8이 적용 대상으로 등록되었으며, 1080p 이하 해상도, HDR 녹화, OpenGL 후처리 경로, 색공간 기지정 환경은 기존 동작을 유지합니다.

이번 조치는 HAL 드라이버 자체의 버퍼 큐잉 로직을 수정한 것이 아니라 프레임워크 상위에서 특정 기기 동작을 우회한 변경입니다. 또한 androidx-main 브랜치 병합만 확인되었으며 실제 라이브러리 출시 여부와 제품 빌드 포함 여부는 미확인 상태입니다.

실무에서는 OpenGL 처리를 끈 상태로 UHD SDR 직결 녹화를 수행한 뒤 추출된 파일의 MediaFormat COLOR_STANDARD 태그를 관찰할 수 있습니다. 태그가 BT.709로 기록되고 정상 색감으로 재생된다면 보정이 동작한 것입니다. 다만 단순 경고 부재나 BT.709 태그 확인만으로 하위 HAL 패치 적용 여부나 원인을 단정해서는 안 되며, 카메라 출력 버퍼 자체에 HAL이 데이터스페이스를 명시하고 있는지 단계별로 대조해야 합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [AOSP Gerrit Change 4517655](https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655)


## 참고자료

- [CameraX 1.8.0-alpha01 – DNG metadata from consecutive RAW captures](https://developer.android.com/jetpack/androidx/releases/camera#1.8.0-alpha01)
- [Add physical parameter support to Camera2 requests - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4520836)
- [CameraPipe shutdown crash on API 31–33: late PreviewRequestHandler callback reaches a stopped HandlerExecutor](https://android-review.googlesource.com/c/platform/frameworks/support/+/4407417)
- [Perfetto v60](https://perfetto.dev/blog/perfetto-v60)
- [Fix BT.2020 tag on UHD SDR direct-path video - platform/frameworks/support](https://android-review.googlesource.com/c/platform/frameworks/support/+/4517655)
