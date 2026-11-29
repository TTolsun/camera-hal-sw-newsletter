# 2026 W48 (11.23 ~ 11.29)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

토치·3A 요청이 끝나지 않는 기기와 손떨림 보정 프리뷰를 재개하면 화면이 멈추는 Xiaomi 기기부터 점검한다. 먼저 시험 앱이 쓰는 CameraX 버전과 두 수정이 그 버전에 들어갔는지 기록한다. 이번 호에서 확인한 플랫폼 Camera2·CameraService·HAL 직접 변경은 0건이다. 공개 Gerrit 병합 기록에서 frameworks/base(Camera2 API·프레임워크), frameworks/av(CameraService), hardware/interfaces와 hardware/libhardware(HAL 인터페이스), system/media(메타데이터), cts(호환성 시험)의 제목과 변경 경로를 KST 집계 기간에 맞춰 확인했다. 일부 Gitiles 경로별 로그는 접근이 제한됐고, 제조사·SoC의 비공개 HAL 구현과 출하 이미지 반영 여부는 조사 범위 밖이다.

- [토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다](#article-ql15k0)

  결과가 계속 오면 토치는 요청·결과의 FLASH_MODE를, 3A는 해당 AE·AF·AWB 모드를 대조한다. 콜백이 끊겼다면 마지막 프레임이 온 뒤 요청이 끝날 때까지 시간을 잰다.

- [Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰](#article-xiaomi-14t-pro)

  같은 Surface로 재개할 때만 멈추는지 본다. 세션 ID와 프레임 번호를 함께 기록해 이전 세션의 잔여 프레임을 구분한다.

- [CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건](#article-camerapipe-hal)

  고해상도 반복 스트림에서 보관한 프레임을 일찍 버린다면, 바로 그때 실제 버퍼 할당량과 CameraPipe의 추정량을 비교한다.




<a id="article-ql15k0"></a>

## 2. 토치 요청이 끝나지 않을 때, 결과 프레임부터 확인한다

_AndroidX · CameraX / Camera2 Pipe_

토치나 3A 요청이 끝나지 않으면 결과 콜백이 계속 오는지부터 본다.

### Camera HAL/Driver 관점에서의 의미

결과가 계속 오면 토치는 요청·결과의 FLASH_MODE를, 3A는 해당 AE·AF·AWB 모드를 대조한다. 콜백이 끊겼다면 마지막 프레임이 온 뒤 요청이 끝날 때까지 시간을 잰다.


![](../../assets/images/fallback/android.svg)


11월 25일 AndroidX에 들어간 수정으로 Camera2 Pipe의 update3A()가 기다릴 프레임 수와 시간에 상한이 생겼다. 결과 프레임은 계속 들어오지만 요청한 모드를 확인하지 못하면 FRAME_LIMIT_REACHED 또는 TIME_LIMIT_REACHED 상태로 대기를 끝낼 수 있다. 같은 경로를 쓰는 토치 켜기와 끄기에도 기본 제한이 적용된다. 11월 24일에는 CameraX에 별도 수정이 들어갔다. 토치를 켜거나 끌 때, 또는 3A 측광 영역을 갱신할 때 실제 경과 시간으로 대기를 제한한다. 카메라 그래프가 열린 채 프레임 전달이 멈춰도 이 제한이 작동한다.

### 현장 진단과 확인 방법

요청한 모드 없이 결과만 계속 보내는 경우와 결과 콜백을 멈추는 경우를 나눠 시험한다. 두 경우 모두 호출이 언제 끝나는지 기록하고, 프레임을 복구한 뒤 다음 토치 요청까지 완료되는지 확인한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Camera2 Pipe 변경](https://android.googlesource.com/superprojects/androidx/+/2dfb96e1686336fac7ef50dcd177869a4d8b0908)
- [CameraX 토치·3A 변경](https://github.com/androidx/androidx/commit/75d4f1d3b49c5690d78b9cb202026420128fe98e)

---

<a id="article-xiaomi-14t-pro"></a>

## 3. Xiaomi 14T Pro, 세션을 다시 열 때 멈추는 프리뷰

_AndroidX · CameraX / Camera2 Pipe_

Xiaomi 14T Pro·Redmi K70 Ultra에서는 손떨림 보정 프리뷰를 중지했다가 재개할 때 다음 세션의 프레임 전달이 멈출 수 있다.

### Camera HAL/Driver 관점에서의 의미

같은 Surface로 재개할 때만 멈추는지 본다. 세션 ID와 프레임 번호를 함께 기록해 이전 세션의 잔여 프레임을 구분한다.


![](../../assets/images/fallback/android.svg)


Xiaomi 14T Pro와 Redmi K70 Ultra에서는 손떨림 보정 프리뷰의 같은 Surface를 중지 후 재사용할 때 ERROR_CAMERA_REQUEST가 연달아 발생하고 다음 세션이 프레임을 보내지 못하는 사례가 있었다. AndroidX는 해당 기기에서 세션을 멈출 때 stopRepeating()과 abortCaptures()를 건너뛰도록 했다. 세션 종료 순서를 조정하는 후속 작업은 별도로 남아 있다.

같은 주에 바뀐 별도의 UseCaseCombinationTest는 종료 중 잔여 프레임을 최대 5초 기다린 뒤 2초간 프레임이 없는지 확인한다. 세션을 중지했다가 다시 여는 시험에서는 프레임 10개가 들어올 때까지 최대 15초 기다린다. 세 값은 이 AndroidX 테스트의 합격 조건이다.

### 현장 진단과 확인 방법

같은 Surface로 재개할 때만 실패하는지 확인한다. 기존 세션의 잔여 프레임을 새 세션이 살아났다는 신호로 잘못 읽지 않도록 세션과 프레임 번호를 함께 기록한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [AndroidX 기기별 변경](https://github.com/androidx/androidx/commit/99d24a0ce3ef87d71a96338559b9c190f3d4285d)
- [세션 종료·재오픈 테스트 변경](https://android.googlesource.com/platform/frameworks/support/+/9f78b3400f8fd9e89e92061ca06c588ba5e6c89e)

---

<a id="article-camerapipe-hal"></a>

## 4. CameraPipe가 HAL 파이프라인 깊이를 메모리 예산에 반영하는 조건

_AndroidX · CameraX / Camera2 Pipe_

카메라 파이프라인 깊이에 맞춰 잡은 메모리 여유분이 실제 예약량보다 크면 CameraPipe가 보관 프레임을 너무 일찍 버릴 수 있다.

### Camera HAL/Driver 관점에서의 의미

고해상도 반복 스트림에서 보관한 프레임을 일찍 버린다면, 바로 그때 실제 버퍼 할당량과 CameraPipe의 추정량을 비교한다.


![](../../assets/images/fallback/android.svg)


CameraPipe는 큰 반복 스트림의 메모리 예산을 계산할 때 HAL 파이프라인 깊이만큼 여유분을 잡는다. 그 깊이만큼 HAL 버퍼를 실제로 예약하지 않는 스트림에서는 예산이 부풀고, 메모리가 부족할 때 보관 중인 프레임을 일찍 버릴 수 있다. AndroidX가 추가한 ImageSourceConfig.enablePipelineMemoryReservation의 기본값은 true다. 그런 스트림에서는 이 옵션을 끄면 파이프라인 깊이만큼 잡아 둔 여유분을 계산에서 뺄 수 있다. CameraPipe가 관리하는 ImageSource가 없는 외부 Surface 스트림도 이 계산에서 제외된다.

### 현장 진단과 확인 방법

고해상도 반복 스트림에서 실제 버퍼 할당량, CameraPipe가 추산한 요구량, 보관 프레임을 버리는 시점을 함께 기록한다. 프레임을 버린 시점에 추정량이 실제 할당량보다 큰지 보고 옵션을 끌지 정한다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [AndroidX 메모리 계산 변경](https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096)


## 참고 / 더 읽을거리

- [Qualcomm CAMSS, 캡처 버퍼에 프레임 시작 시각을 기록하는 패치](<https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/>) — linux-media (2026-11-28) · 11월 28일(KST) 제출된 v3 패치는 CSID가 프레임 시작 때 읽은 카운터를 V4L2 버퍼 시각으로 쓰자고 제안한다. 프레임 동기 이벤트의 시각은 이번 패치 범위 밖이다. 제안자가 QCM2290·IMX219에서 측정한 값은 이 조합에 한정된다. 이미지와 IMU를 동기화하는 제품은 HAL이 이 버퍼 시각을 쓰는지 확인하고 병합 여부를 추적한다.
- [CameraGraphSimulator가 요청 템플릿의 기본 메타데이터를 재현한다](<https://android.googlesource.com/superprojects/androidx/+/8f38acc6dda2ea0297daa6e6978b8bb1275cb186>) — AndroidX (2026-11-25) · 실제 기기에서는 앱이 직접 지정하지 않은 키도 Camera2 요청 템플릿에서 기본값을 얻는다. 기존 시뮬레이터는 그 값을 빠뜨려 테스트의 가상 결과가 기기 결과와 달라질 수 있었다. AndroidX는 Pixel 10 Pro의 전·후면 카메라에서 조회한 기본값을 테스트 템플릿에 넣었다. 이제 같은 프레임의 부분 결과로 받은 값도 최종 결과에 남긴다. 제품 테스트에서는 대상 기기의 기본 요청을 읽어 가상 요청과 대조한다. 테스트가 직접 설정하지 않은 키 하나와 부분 결과로만 전달한 키 하나를 골라, 각 값이 최종 결과까지 남는지 보면 두 경로를 독립적으로 검증할 수 있다.
- [HDR 지원 범위는 어느 구성요소가 보고하는가](<https://android.googlesource.com/platform/frameworks/support/+/95f787a45497b9a54579fbd1a20c6709b4e07ffc>) — AndroidX (2026-11-27) · 삼성 SM-F766U에서는 CameraX의 VideoCapture가 HDR_UNSPECIFIED_10_BIT 요청에서 HDR10+를 선택했지만, 테스트용 출력이 참조한 Recorder의 지원 목록에는 HDR10+가 없어 시험이 실패했다. 수정된 가상 출력은 카메라가 지원하는 다이내믹 레인지와 해상도를 기준으로 구성한다. 카메라 출력만 시험할 때는 카메라의 지원 목록을, 실제 녹화를 시험할 때는 카메라와 인코더가 모두 지원하는 조합을 사용한다.

## 참고자료

- [Camera2 Pipe 변경](https://android.googlesource.com/superprojects/androidx/+/2dfb96e1686336fac7ef50dcd177869a4d8b0908)
- [CameraX 토치·3A 변경](https://github.com/androidx/androidx/commit/75d4f1d3b49c5690d78b9cb202026420128fe98e)
- [AndroidX 기기별 변경](https://github.com/androidx/androidx/commit/99d24a0ce3ef87d71a96338559b9c190f3d4285d)
- [세션 종료·재오픈 테스트 변경](https://android.googlesource.com/platform/frameworks/support/+/9f78b3400f8fd9e89e92061ca06c588ba5e6c89e)
- [AndroidX 메모리 계산 변경](https://github.com/androidx/androidx/commit/5688b18563dd36a1b211d4a2cae8138109f36096)
- [linux-media v3 원문](https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/) — [전체 패치 시리즈](https://lore.kernel.org/linux-media/20261127-camss-hw-ts-v3-0-e4b6ad98ce9c@oss.qualcomm.com/T/#t)
- [CameraGraphSimulator가 요청 템플릿의 기본 메타데이터를 재현한다](https://android.googlesource.com/superprojects/androidx/+/8f38acc6dda2ea0297daa6e6978b8bb1275cb186)
- [HDR 지원 범위는 어느 구성요소가 보고하는가](https://android.googlesource.com/platform/frameworks/support/+/95f787a45497b9a54579fbd1a20c6709b4e07ffc)
- [AOSP 공개 Gerrit](https://android-review.googlesource.com/)
