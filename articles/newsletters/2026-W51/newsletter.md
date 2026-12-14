# 2026 W50 (12.07 ~ 12.13)





<a id="issue-briefing"></a>

## 1. HAL 팀이 이번 주 먼저 점검할 일

삼성의 12월 보안 공지에서 카메라와 이미지 처리 관련 수정 여섯 건을 골라 Android 버전별로 정리했습니다. Claude Code에서 Gradle 테스트 실패가 제대로 표시되는지 확인하는 방법도 소개합니다. CameraX를 쓰는 팀은 HDR 녹화와 화면 분석을 함께 켤 때의 화면비, Ultra HDR 촬영 시 출력별 설정, 확장 기능의 SessionProcessor 의존성을 살펴보세요.

- [삼성 12월 보안 공지에서 카메라 관련 수정 6건의 영향 버전 확인하기](#article-12-6)

  담당 제품의 Android 버전과 탑재 모듈부터 대조하세요. 삼성의 수정 공지만으로 개별 기기에 패치가 배포됐는지는 알 수 없습니다.

- [Claude Code v2.1.341에서 Gradle 테스트 출력을 파이프로 넘겨도 실패 감지](#article-claude-code-v2-1-341-gradle)

  같은 실패가 테스트 보고서와 Claude Code, CI에 어떻게 나타나는지 비교하세요. 도구가 실패를 감지해도 셸이 성공을 반환하면 CI가 통과할 수 있습니다.

- [CameraX에서 SessionProcessor 삭제, 확장 기능의 내부 의존성 점검](#article-camerax-sessionprocessor) · CameraX · AndroidX

  확장 기능을 쓰는 앱과 CameraX 내부를 직접 수정한 빌드는 영향 범위가 다릅니다. 우선 소스에서 삭제된 설정을 참조하는지 확인하세요.

- [HDR 녹화 중 4:3 화면 분석을 켜면 카메라가 멈추는 이유](#article-hdr-4-3) · CameraX · AndroidX

  녹화와 미리보기의 비율이 같아도 분석 출력은 다를 수 있습니다. 같은 기기에서 분석 비율만 바꿔 요청 실패와 녹화 지속 여부를 비교하세요.

- [Ultra HDR 촬영 시 HLG10 미리보기와 JPEG_R 출력에 서로 다른 프로파일 적용](#article-ultra-hdr-hlg10-jpeg-r) · CameraX · AndroidX

  미리보기는 HLG10을 유지하고 JPEG_R 출력에는 STANDARD가 지정되는지 확인하세요. JPEG_R의 세션 설정만으로 최종 사진의 HDR 정보까지 판단할 수는 없습니다.




<a id="article-12-6"></a>

## 2. 삼성 12월 보안 공지에서 카메라 관련 수정 6건의 영향 버전 확인하기

_Samsung Mobile Security Updates_

삼성의 12월 보안 공지에서 CameraXService의 영향 범위는 Android 14–16입니다. 같은 공지의 다른 카메라 서비스와 이미지 처리 모듈에는 Android 17도 포함됩니다.

### Camera HAL/Driver 관점에서의 의미

담당 제품의 Android 버전과 탑재 모듈부터 대조하세요. 삼성의 수정 공지만으로 개별 기기에 패치가 배포됐는지는 알 수 없습니다.


![](../../assets/images/fallback/android.svg)


삼성은 12월 8일 공개한 SMR Dec-2026 Release 1에서 카메라 서비스와 이미지 처리 모듈의 메모리 오류를 수정했습니다. 여기서 CameraXService는 삼성 기기에 들어가는 서비스입니다. 앱이 사용하는 Jetpack CameraX의 의존성 버전을 올리는 작업과는 별개입니다.

### 버전 비교

| 구성요소 | 영향 버전 | 식별자 |
| --- | --- | --- |
| CameraXService | Android 14–16 | CVE-2026-21202 |
| SCameraService | Android 14–17 | CVE-2026-21198 |
| libimagecodec.quram.so | Android 14–17 | CVE-2026-21190 |
| libimagecodec.quram.so | Android 14–17 | CVE-2026-21184 |
| libsheifdecadapter.so | Android 14–17 | CVE-2026-21186 |
| FilterProvider | Android 14–17 | CVE-2026-21189 |

### 같은 버전에서도 점검할 코드가 다릅니다

CameraXService와 FilterProvider는 배열 인덱스 검사에 문제가 있었습니다. libsheifdecadapter.so는 입력값을 충분히 검사하지 않아 쓰기 범위를 벗어날 수 있었습니다. SCameraService에서는 스택 버퍼가, libimagecodec.quram.so에서는 힙 버퍼가 넘칠 수 있었습니다. 코덱의 두 항목 중 CVE-2026-21184에는 사용자 상호작용이 필요하다는 조건이 붙습니다.

아래 점검은 각 팀의 검토에 활용할 제안입니다. 공지에서 특정 Camera HAL 구현의 결함이나 개별 모델의 배포 상태까지 확인되지는 않습니다.

### 실무 체크리스트

- 제품별 빌드 기록에서 위 모듈의 탑재 여부와 수정 이력을 대조합니다. 패치 포함 여부를 확인할 수 없는 항목은 보류하고 펌웨어 담당자에게 확인합니다.
- HAL의 메타데이터 처리 코드에서는 항목 수와 실제 버퍼 길이가 맞지 않는 입력을 단위 테스트에 넣어 봅니다. 배열을 읽기 전에 오류를 반환하는지 확인합니다.
- 버퍼 크기를 계산하는 경로에서는 경계값에 대해 곱셈 결과가 표현 범위를 넘을 때 할당이나 복사 전에 처리를 중단하는지 확인합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Samsung Mobile Security Updates - SMR-DEC-2026](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)

---

<a id="article-claude-code-v2-1-341-gradle"></a>

## 3. Claude Code v2.1.341에서 Gradle 테스트 출력을 파이프로 넘겨도 실패 감지

_Claude Code Changelog / GitHub Releases_

Android Gradle 테스트가 실패했는데 출력을 tee 같은 명령으로 넘기면 Claude Code가 실패로 표시하지 않는 경우가 있었습니다. v2.1.341에서 이 문제를 수정했습니다.

### Camera HAL/Driver 관점에서의 의미

같은 실패가 테스트 보고서와 Claude Code, CI에 어떻게 나타나는지 비교하세요. 도구가 실패를 감지해도 셸이 성공을 반환하면 CI가 통과할 수 있습니다.


![Claude Code v2.1.341에서 Gradle 테스트 출력을 파이프로 넘겨도 실패 감지](https://opengraph.githubassets.com/8f6717cbf4b22026866eaf8137e78499536915000cd2fee73acb7136dce87b4c/anthropics/claude-code/releases/tag/v2.1.341)

_이미지: [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)_


테스트 로그를 파일로 남기려는 팀은 테스트 명령 뒤에 파이프를 붙여 출력을 tee로 넘기곤 합니다. 이때 테스트 실행 결과와 셸이 파이프 전체에 대해 반환하는 종료 상태는 다를 수 있습니다. 로그 파일이 제대로 저장됐다는 사실만으로 테스트 성공 여부를 판단할 수 없는 이유입니다.

Claude Code v2.1.341은 출력을 다른 명령에 넘겼을 때 실패한 Android Gradle, Xcode, Swift 테스트를 실패로 표시하지 않던 동작을 고쳤습니다. 릴리스 설명은 각 팀의 셸 옵션이나 CI 스크립트가 실패를 전파하는 방식까지 보장하지 않습니다.

### 실무 체크리스트

- 격리된 테스트 환경에서 의도적으로 실패하는 Gradle 테스트 하나를 고릅니다. 직접 실행한 경우와 출력을 tee에 넘긴 경우의 테스트 보고서에서 같은 항목이 실패했는지 확인합니다.
- 두 실행 직후의 셸 종료 상태와 Claude Code의 판정, CI 작업 결과를 각각 기록합니다. 도구만 실패를 놓치면 사용 중인 버전을 확인합니다.
- 테스트는 실패했는데 셸이 성공을 반환하면 파이프의 종료 상태를 결정하는 설정을 확인합니다. 셸은 실패를 반환했는데 CI가 통과하면 실행 스크립트가 그 상태를 전달하는지 살펴봅니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)

---

<a id="article-camerax-sessionprocessor"></a>

## 4. CameraX에서 SessionProcessor 삭제, 확장 기능의 내부 의존성 점검

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera_

CameraX가 제조사 확장 세션을 처리하던 내부 코드에서 SessionProcessor와 관련 설정을 제거했습니다. 내부 클래스를 직접 참조하는 프로젝트라면 업데이트 전에 의존성을 확인할 필요가 있습니다.

### Camera HAL/Driver 관점에서의 의미

확장 기능을 쓰는 앱과 CameraX 내부를 직접 수정한 빌드는 영향 범위가 다릅니다. 우선 소스에서 삭제된 설정을 참조하는지 확인하세요.


![](../../assets/images/fallback/android.svg)


확장 세션에서 SurfaceView를 피해야 하는지 판단하려면 먼저 확장 기능이 켜져 있는지 알아야 합니다. 기존 CameraX는 이 판단에 세션 처리 객체의 구현 타입을 사용했습니다. 변경 4492059에서는 cameraConfig.isExtensionEnabled 값을 직접 읽습니다.

이 과정에서 CameraConfig의 getSessionProcessor와 관련 설정이 사라졌습니다. CameraX 내부 의존성을 정리한 변경이므로 이 소식만으로 제조사 HAL의 세션 인터페이스를 바꿀 근거는 없습니다. 소스 병합은 확인됐지만 어떤 배포 버전에 포함될지는 별도로 확인해야 합니다.

### 실무 체크리스트

- CameraX를 직접 빌드한다면 SessionProcessor와 getSessionProcessor 참조를 찾습니다. 해당 코드가 남아 있으면 새 소스를 적용한 빌드에서 컴파일 오류가 발생하는지 확인합니다.
- 확장 모드를 켰을 때와 껐을 때 같은 화면에서 미리보기를 시작합니다. 확장 모드에서만 화면이 나오지 않으면 선택된 출력 경로와 확장 기능의 활성 상태를 함께 기록합니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [[Cleanup] Remove SessionProcessor & config store](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492059)

---

<a id="article-hdr-4-3"></a>

## 5. HDR 녹화 중 4:3 화면 분석을 켜면 카메라가 멈추는 이유

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera.core_

일부 삼성 기기에서 16:9 HDR 녹화와 미리보기가 정상이어도 4:3 ImageAnalysis를 추가하면 카메라 세션이 중단됐습니다. CameraX가 분석 화면의 비율까지 확인하도록 바뀌었습니다.

### Camera HAL/Driver 관점에서의 의미

녹화와 미리보기의 비율이 같아도 분석 출력은 다를 수 있습니다. 같은 기기에서 분석 비율만 바꿔 요청 실패와 녹화 지속 여부를 비교하세요.


![](../../assets/images/fallback/android.svg)


보고된 조합은 16:9 UHD 10비트 HDR 녹화와 16:9 미리보기, 4:3 화면 분석입니다. 분석 스트림도 반복 요청에 참여합니다. 이 조합에서 카메라가 잘못된 관심 영역을 가리키는 ChiX Invalid ROI 오류를 내고 세션이 중단됐습니다.

### 미리보기만 비교하면 놓치는 조건

기존 우회 로직은 녹화와 미리보기의 화면비를 비교했습니다. 둘 다 16:9라면 분석 출력의 차이를 감지할 수 없었습니다. CameraX 변경 4493501은 ImageAnalysis도 비교 대상에 넣었습니다. 해당 우회 조건에 걸리면 카메라 출력을 인코더로 바로 보내는 대신 SurfaceTexture를 거쳐 처리합니다.

이 변경은 CameraX 소스에 병합됐습니다. 기기의 HAL 자체가 수정됐는지, 앱에 포함된 라이브러리가 이 경로를 사용하는지는 별도로 확인해야 합니다.

### 실무 체크리스트

- 지원 기기에서 16:9 HLG10 녹화와 미리보기를 고정하고 분석 출력만 16:9와 4:3으로 바꿉니다. 요청한 크기와 실제 선택된 해상도가 같은지 먼저 확인합니다.
- 두 조합에서 중간 처리 경로의 활성 여부와 반복 요청 오류, 녹화 지속 여부를 함께 비교합니다. 오류 로그가 사라져도 녹화가 중단됐다면 정상으로 판정하지 않습니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Include ImageAnalysis in HDR video aspect ratio workaround](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)

---

<a id="article-ultra-hdr-hlg10-jpeg-r"></a>

## 6. Ultra HDR 촬영 시 HLG10 미리보기와 JPEG_R 출력에 서로 다른 프로파일 적용

_CameraX · AndroidX · AndroidX Gerrit / androidx.camera.core_

HLG10 미리보기와 Ultra HDR 사진 촬영을 함께 요청하면 지원 가능한 조합인데도 CameraX가 거부하는 경우가 있었습니다. 같은 세션에 속한 출력에 일괄적으로 10비트 설정을 적용했기 때문입니다.

### Camera HAL/Driver 관점에서의 의미

미리보기는 HLG10을 유지하고 JPEG_R 출력에는 STANDARD가 지정되는지 확인하세요. JPEG_R의 세션 설정만으로 최종 사진의 HDR 정보까지 판단할 수는 없습니다.


![](../../assets/images/fallback/newsletter-default.svg)


미리보기와 사진 촬영은 하나의 카메라 세션을 공유해도 서로 다른 출력 형식을 사용합니다. HLG10 제약이 있는 일부 기기에서는 미리보기의 10비트 설정이 JPEG_R 사진 출력까지 전달되면서 지원 여부를 조회할 때 조합이 거부됐습니다.

### 세션 전체 설정에서 출력별 판단으로

CameraX 변경 4459368은 resolveSurfaceDynamicRange에서 각 출력의 형식을 확인합니다. PRIVATE와 YCBCR_P010은 10비트 프로파일을 유지할 수 있습니다. JPEG_R과 JPEG, RAW_SENSOR, YUV_420_888에는 STANDARD를 적용합니다. 형식이 아직 정해지지 않은 경우에는 기존 설정을 유지합니다.

세션 지원 여부를 조회할 때와 실제 출력을 구성할 때 같은 규칙을 사용합니다. Camera2Interop으로 직접 지정한 설정은 유지됩니다. 소스 병합이 확인된 단계이므로 사용하는 라이브러리에 변경이 포함됐는지 확인한 뒤 결과를 해석해야 합니다.

### 실무 체크리스트

- 직접 지정한 설정 없이 HLG10 미리보기와 JPEG_R 촬영을 함께 요청합니다. isSessionConfigSupported의 응답과 실제 세션 연결 결과가 일치하는지 기록합니다.
- 출력별 OutputConfiguration을 확인합니다. 미리보기의 HLG10과 JPEG_R의 STANDARD가 구분되는지 살펴보고, 직접 지정한 설정을 쓰는 경우에는 별도 결과로 남깁니다.

[HAL 팀이 이번 주 먼저 점검할 일로 돌아가기](#issue-briefing)

**출처**

- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)


## 참고 / 더 읽을거리

### GKI 정식 빌드 비교

| 공개일 | 공식 태그 | 커널 |
| --- | --- | --- |
| 2026-12-11 | android17-6.18-2026-12_r1 | 6.18.39 |
| 2026-12-10 | android16-6.12-2026-12_r1 | 6.12.97 |

이 브랜치로 전환하는 팀은 제품의 커널 태그와 공급업체 모듈의 호환성을 먼저 대조하세요. 빌드 공개만으로 카메라 드라이버가 변경됐는지는 알 수 없습니다.

통합 전후에 같은 촬영을 반복해 V4L2 오류와 DMA-BUF 해제 후 남는 파일 디스크립터 수, 펜스 대기 시간을 비교하세요. 이는 회귀를 확인하기 위한 제안입니다.

- [Claude Code v2.1.345](<https://github.com/anthropics/claude-code/releases/tag/v2.1.345>) — Claude Code Changelog (2026-12-10) · v2.1.345에서는 중단된 작업을 재개할 때 완료된 에이전트를 다시 실행하지 않습니다. 재개 전후의 실행 기록에서 완료된 작업이 중복되지 않았는지 확인하세요.
- [android17-6.18-2026-12_r1](<https://source.android.com/docs/core/architecture/kernel/gki-android17-6_18-release-builds#december-2026-releases>) — Android GKI android17-6.18 (2026-12-11) · 공식 빌드 목록
- [android16-6.12-2026-12_r1](<https://source.android.com/docs/core/architecture/kernel/gki-android16-6_12-release-builds#december-2026-releases>) — Android GKI android16-6.12 (2026-12-10) · 공식 빌드 목록
- [Support ColorSpace in Preview and SurfaceRequest - platform/frameworks/support](<https://android-review.googlesource.com/c/platform/frameworks/support/+/4456732>) — AndroidX Gerrit Camera (2026-12-13) · 넓은 색역을 사용하는 앱은 미리보기 요청에 지정한 색공간이 출력 경로에 전달되는지 확인하세요.

## 참고자료

- [Include ImageAnalysis in HDR video aspect ratio workaround](https://android-review.googlesource.com/c/platform/frameworks/support/+/4493501)
- [Normalize non-10-bit surface dynamic range](https://android-review.googlesource.com/c/platform/frameworks/support/+/4459368)
- [[Cleanup] Remove SessionProcessor & config store](https://android-review.googlesource.com/c/platform/frameworks/support/+/4492059)
- [Samsung Mobile Security Updates - SMR-DEC-2026](https://security.samsungmobile.com/securityUpdate.smsb?month=12&year=2026)
- [Claude Code v2.1.341](https://github.com/anthropics/claude-code/releases/tag/v2.1.341)
