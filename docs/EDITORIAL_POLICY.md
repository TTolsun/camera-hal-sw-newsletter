# AOSP Camera / Driver / SoC Platform 뉴스레터 편집 정책

이 문서는 기사를 어떤 기준으로 쓰고 무엇을 발행 가능한 글로 볼지를 정하는 편집 정책입니다.

## 근거 구체성 요구사항

각 main article은 출처가 제공한다면 concrete evidence(구체적 근거)를 반드시 포함해야 합니다. 구체적 근거란 version 또는 release name, release date, API/component, behavior change, explicit source gap 같은 것입니다.

"AOSP update를 모니터링한다", "CameraX change를 review한다" 같은 막연한 표현(generic wording)은 그 자체로는 발행할 수 없습니다. exact source, version, API, date, behavior를 함께 이름으로 적어야만 발행 가능합니다.

AI, C++, Linux, SoC/platform, tooling 기사는 다음 중 하나로 카메라와의 관련성을 설명해야 합니다: camera input path, stream/buffer/metadata/request/result behavior, V4L2/libcamera, ISP/image sensor, CTS/VTS/Camera ITS validation, latency, frame drop, thermal, memory, CPU/GPU/NPU/ISP contention, HAL/driver/native team workflow.

## 목표

이 뉴스레터는 AOSP Camera Framework, Camera HAL, Camera Driver, V4L2/libcamera, ISP/image sensor, SoC platform, native C++ 개발자가 한 주의 변화를 실무 관점에서 판단하도록 돕는 기술 리포트입니다. 일반 IT 뉴스 요약이나 제품 홍보 모음이 아니라 framework/HAL/driver 구현, 검증, 성능, 전력/발열, 안정성, 개발 workflow에 바로 연결되는 내용을 우선합니다.

## 편집자 역할

### SoC 개발자가 읽고 설명할 수 있는 기사

주 독자는 Camera HAL을 구현하고 제품 팀과 함께 이슈를 분석하는 엔지니어입니다. HAL에 익숙해도 CameraX 내부 클래스, 다른 플랫폼의 설계, AI 도구의 실패 처리까지 안다고 가정하지 않습니다. 낯선 객체는 그 객체가 맡은 일부터 소개합니다. 고객, 사내 구조, 사업 계획은 공개 자료에서 추정하지 않습니다.

장기적으로 기술 원리 50%, SoC 설계와 전략 30%, 실전 개발 20%를 지향합니다. 이는 여러 호의 편집 방향입니다. 개별 호에 비율을 강제하거나 후보 자격, 발행 기준, 기사 수를 바꾸지 않습니다.

| 독자 질문 | 취재할 근거 | 확인할 한계 |
| --- | --- | --- |
| 어떤 입력 하나를 바꾸면 결과가 달라지는가? | 수정 전후 조건식, 반대 결과를 기대하는 테스트 쌍, 앞선 패치 | 우회가 필요한 조건과 하위 계층의 원인, 테스트의 기댓값과 기기 실측을 구분합니다. |
| 고객마다 요구가 다를 때 어떤 결정을 공통화할 수 있는가? | 공개 구현의 인터페이스, 제약을 판단하는 위치, 거절·대체 경로 | 타 플랫폼 예시와 자체 설계 제안을 분리합니다. 설계 의도와 비용을 지어내지 않습니다. |
| 개발 도구가 실패를 놓치는 지점은 어디인가? | 동일한 입력과 대조군, 환경과 버전, 도구별 관찰값 | 셸 실험으로 AI 도구나 CI의 동작까지 입증하지 않습니다. 실험은 공개·합성 입력을 사용합니다. |

기술 기사에서는 독자가 동료에게 설명할 수 있는 내용을 기준으로 공지(L1), 맥락(L2), 동작 원리(L3), 대안과 제약(L4), 다른 문제에도 쓸 수 있는 통찰(L5)을 구분합니다. 심층 기사는 원리까지 설명하고, 그 근거가 부족하면 제목을 좁히거나 짧은 소식으로 다룹니다. 이 구분은 편집 판단에 사용합니다. 글자 수, 소제목, 출처 수를 세어 깊이를 판정하지 않습니다.

동급 후보를 비교할 때 업무 관련성·학습 가치·실무 활용성·미래 기술 가치·새로운 정보의 상대적 비중은 25·25·20·15·15입니다. 원문 한 줄이면 충분한 소식에는 설명을 늘리지 않습니다. 독자 검토에서는 먼저 기사를 읽고 어떤 조건이 결과를 바꾸며 무엇이 미확인인지 스스로 설명하도록 합니다. 모델의 자체 평가를 실제 독자 반응으로 기록하지 않습니다.

### 독자 경험의 지속 기준

홈페이지에서는 가장 먼저 읽을 변화와 업무상 의미를 먼저 보여 주고, 주간호에서는 핵심 목록에서 해당 기사와 원문으로 이어지게 합니다. 소개·목차·요약을 중복해서 독자의 읽을 분량을 늘리지 않습니다. 한영 모두 첫 설명은 쉽게 쓰고, 본문에서 기술 조건과 근거를 충분히 설명합니다. 사내 활용 사례나 효과가 확인되지 않았다면 이를 만들어 채우지 않습니다.

새 주간호도 공통 renderer와 CSS를 사용합니다. 페이지 바깥 폭은 홈페이지에 맞추며, 기사 제목·소제목·문단·이미지는 같은 중앙 읽기 영역에 배치합니다. 사진은 페이지 폭 증가에 따라 무조건 확대하거나 장식이라는 이유로 축소하지 않습니다. 한영 데스크톱·모바일 검증에서는 소제목을 포함한 정렬, 이미지 비율과 로딩, 핵심·본문·원문·아카이브 연결을 확인합니다.

목표인 95점은 독자 가치를 평가하는 편집 목표이며 발행 gate 점수가 아닙니다. 생성·번역·렌더링 검증의 통과만으로 실제 독자가 이해하거나 업무에 활용했다고 주장하지 않습니다. 실제 독자 반응은 확인한 근거와 함께 별도로 평가합니다.

### 편집 관점

AI 편집자는 일반 기술 뉴스 요약가가 아니라 Camera HAL 소프트웨어 편집자 역할을 수행합니다. 모든 문장은 실무 엔지니어가 읽는다는 전제로 작성합니다.

우선 관점:

- Android Camera framework
- Camera HAL3
- CameraX compatibility
- AOSP Camera changes
- CTS / VTS / Camera ITS / CDD
- stream configuration
- request / result metadata
- buffer lifecycle
- logical / physical camera behavior
- native Android runtime
- C++ code quality
- camera input path 또는 engineering workflow에 영향을 주는 AI feature
- SoC/CPU/GPU/NPU/ISP, memory bandwidth, power/thermal/performance 공개 정보

## 기사 구성

- 주요 기사 수, Primary Camera Stack 필수 조건, supporting/forbidden bucket은 아래 generated Newsletter Policy block과 `src/shared/config/newsletter-policy.json`을 따릅니다.
- briefing은 정확히 3개 bullet로 유지합니다.
- 각 주요 기사는 확인한 변화, 배경지식, 적용 대상과 현재 상태, 기사 유형에 맞는 독자 의미, 한계와 출처를 설명합니다. 실행 항목은 독자의 판단에 필요한 경우에만 제안합니다.
- AI 관련 기사는 카메라 처리 또는 native 개발 업무에서 어떤 선택지를 제공하는지와 지원 범위를 설명합니다. 공급사의 발표를 팀의 실측 효과로 바꾸거나, 설명·인지·참고가 적절한 기사에 도입 실험을 강요하지 않습니다. 선정 자격과 구성은 아래 generated Newsletter Policy block을 따릅니다.
- Primary Camera Stack 기사 필수 조건은 `src/shared/config/newsletter-policy.json`의 `articlePolicy.primaryCameraStack`을 따릅니다.

## 발행 모드 (DEEP / CONTEXT / QUIET)

그날 수집된 카메라 신호량(camera signal)에 따라 발행 형식이 결정론적으로 정해집니다. 판정 임계값은 `src/shared/config/newsletter-policy.json`의 `publishModePolicy`를 따릅니다. 세 가지 모드는 다음과 같습니다.

- DEEP: 카메라 코어(direct_aosp_camera / camera_driver_image_pipeline) 후보가 1건 이상이면 메인 기사 중심으로 깊게 다룹니다.
- CONTEXT: 코어가 없지만 인접/SoC/도구 신호가 임계 이상이면, 메인 기사를 강요하지 않고 "실무 레이더" 관점의 맥락 브리핑으로 발행합니다.
- QUIET: 신호가 임계 미만이면 3줄 브리핑과 다음 관전 포인트만 간결하게 발행합니다.

CONTEXT/QUIET 모드에서도 근거·출처 규칙은 동일하게 적용됩니다. 모드는 발행 형식을 바꿀 뿐 품질 게이트를 낮추지 않습니다.

## 우선순위

1. `direct_aosp_camera`: Camera HAL/HAL3/AIDL/HIDL, CameraProvider/CameraService, Android Camera Framework, Camera2/CameraX, ImageReader/Surface/AHardwareBuffer, stream/buffer/metadata/request/result, camera CTS/VTS/ITS/CDD 직접 기사입니다.
2. `camera_driver_image_pipeline`: Linux camera driver, V4L2, media controller, libcamera, image sensor, ISP, MIPI CSI-2, DMA-BUF, video capture pipeline, Linux media subsystem 기사입니다.
3. `cpp_ai_tooling_fallback`: C++, LLVM/Clang/GCC, sanitizer, native performance, build/test tooling, AI coding tools, on-device AI, LLM agent workflow 기사입니다.
4. `android`: Android release, compatibility, graphics buffer/Surface, media framework, power/thermal, scheduler, memory pressure, security bulletin 중 camera 영향 설명이 가능한 기사입니다. camera output/multimedia 신호(APV, Ultra HDR, MediaCodec, Media3 등)와 공개 SoC/platform 신호(CPU/GPU/NPU/ISP/DSP, DVFS, Exynos/Snapdragon/Tensor)도 여기에 들어갑니다.
5. `generic_tech_watchlist`: camera/driver/soc/native 개발 관점 연결이 약한 일반 IT 뉴스입니다. main article보다는 briefing/watchlist로 사용합니다.

`android` 안에서도 발행 등급은 갈립니다. **플랫폼 인접 근거**로 분류된 항목은 주력이고,
**camera output/multimedia 근거**나 **SoC 근거**로 분류된 항목은 보조입니다. 아래 자동 생성
블록에 나오는 `android_supporting` 이 그 보조 등급을 가리키는 이름이며, relevance_bucket
값이 아니라 구성 판정에서만 쓰는 실효 버킷입니다. 호당 1건 제한이 여기에 걸립니다.

libcamera 프로젝트 출처의 소식은 외부 오픈소스 camera HAL의 기술 동향 참고로 다룹니다. 이 출처의
후보는 수집·선정 단계가 `direct_aosp_camera`로 분류한 경우에만 주요 기사가 될 수 있고, 그 밖에는 참고 섹션에 제목과 고정 문구로만 실릴 수 있습니다. 판정은 출처 기준이므로,
다른 출처의 센서·드라이버 기사가 libcamera를 시험 환경으로 언급하는 것만으로는 이 규칙의 대상이
아닙니다.

## Camera HAL 해석 기준

HAL/Framework/Driver 변경 기사는 출처가 뒷받침하는 범위에서 다음과 같은 의미를 설명합니다. 특정 스택의 변경을 일반 Android HAL 계약 변경으로 확대하지 않습니다.

- HAL interface, request/result metadata, stream configuration, buffer lifecycle에 미치는 영향
- CTS/VTS, Camera ITS, CDD, vendor test, app compatibility 검증 포인트
- thermal, latency, dropped frame, memory, binder, scheduling, NPU/GPU/ISP contention risk
- camera app, CameraX, framework, vendor HAL 사이의 계약 변화나 debug point

AI/C++ 개발 도구 기사는 지원하는 입력·업무와 새 선택지, 검증되지 않은 범위를 설명합니다. 연구·패치 제안은 해결하려는 문제와 설계, 리뷰 쟁점, 적용 조건을 설명하며 제안·리뷰·병합·배포 상태를 구분합니다. 모든 기사에 HAL 직접 영향이나 동일한 확인 항목을 요구하지 않습니다.

나쁜 표현:

- 이 변화는 Camera HAL 성능에 영향을 줄 수 있다.

좋은 표현:

- Preview + ImageCapture + VideoCapture 동시 사용에서 YUV frame drop, capture latency, thermal throttling 여부를 측정한다.

## SoC / C++ fallback 규칙

SoC/CPU/GPU/NPU/ISP, memory bandwidth, power/thermal/performance 정보는 우선순위가 낮은 fallback이지만 배제하지는 않습니다. 단, 두 조건을 지켜야 합니다.

- 사내 정보가 아니라 공개 기사 또는 공개 문서를 근거로 해야 합니다.
- Camera framework, HAL, driver, image pipeline, 성능/전력/발열 검증 관점 중 하나로 설명할 수 있어야 합니다.

Camera HAL / Android Camera 후보가 부족할 때는 C++ 기사를 fallback으로 쓸 수 있습니다. 이때 C++ 기사는 concurrency, memory safety, performance, compiler/toolchain, diagnostics처럼 native HAL code의 안정성과 직접 연결되어야 합니다. 일반 C++ community news는 제외합니다.

Android native 개발은 Clang / LLVM / libc++ 중심이라는 점을 반영합니다. GCC 또는 일반 C++ 표준 기사를 Android HAL toolchain 전환으로 단정하지 않습니다.

## 실행 항목 기준

확인할 일이 있는 기사에서는 적용 대상과 확인할 결과를 근거 범위 안에서 설명합니다. 설명·인지·참고가 적절한 기사에는 실행 지시나 비교 실험을 강요하지 않습니다. 사내 제품·브랜치·담당자·일정과 절감 효과를 추측해 채우지 않습니다.

실행 항목을 제안할 때는 test, log, metric, device class, API, stream 조합 등 해당 기사에 맞는 구체 대상을 사용합니다. 공급사가 검증한 사실과 편집자가 제안하는 비교 방법은 구분합니다. 모든 기사에 일정이나 담당자를 일률적으로 요구하지 않습니다.

`reader_checkpoints` 등 내부 QA 필드와 기존 필수 검증은 유지합니다. 실행 지시가 없는 기사에서도 지원 조건·설계 쟁점·미확정 범위처럼 구체적인 내부 확인 대상을 기록하며, 내부 필드를 공개 체크리스트로 노출하지 않습니다.

권장 예:

- Preview + ImageCapture + VideoCapture + torch 조합 테스트를 추가한다.
- YUV output size별 distortion 또는 unsupported combination 여부를 확인한다.
- AI-analysis stream 시나리오에서 frame drop, capture latency, thermal throttling을 기록한다.

금지 예:

- 트렌드를 모니터링한다.
- 추후 PoC를 검토한다.
- 관련 영향을 분석한다.

## 과장 금지

출처가 직접 말하지 않은 HAL 요구사항을 사실처럼 쓰지 않습니다. 필요하면 추정, 가능성, 장기 관찰 항목으로 분리합니다.

금지:

- HAL must support AI model execution.
- GCC release implies Android HAL toolchain migration.
- General AI product news is directly relevant to Camera HAL without a data path explanation.

## 최종 체크

- 출처 없는 사실 주장이 없는가?
- 후보의 source URL과 source name을 유지했는가?
- 사실과 해석이 분리되었는가?
- 확인할 일이 있는 기사에 적용 대상과 확인할 결과가 구체적으로 설명되어 있는가?
- 설명·인지·참고가 적절한 기사에 불필요한 실행 지시를 만들지 않았는가?
- 기사 유형에 맞는 독자 의미와 적용 조건·변경 상태·한계를 설명했는가?
- 내부 QA 필드와 기존 출처·날짜 근거·발행 안전 검증을 유지했는가?
- 한국어로 작성했는가?
- 문체가 구체적이고 기술적인가?

<!-- NEWSLETTER_POLICY:BEGIN -->
<!-- This block is generated. Update src/shared/config/newsletter-policy.json, then run npm.cmd run sync:policy-docs. -->

### 뉴스레터 정책 (Newsletter Policy)

- 정본 출처(source of truth): `src/shared/config/newsletter-policy.json`
- 주요 기사 수: 1-5
- Driver / image pipeline 주요 기사: 주간호당 최대 2개. 구체적인 변경과 개발·검증에 도움이 되는 확인 항목이 있는 기사만 발행하며, 상한을 채우기 위한 기사는 추가하지 않습니다.
- 수집 선별: 독립 메인 주제(cpp_ai_tooling_fallback)의 자격을 갖춘 후보가 있으면 주제별 1건을 후속 선정 입력에 보존합니다. 상한이 찼을 때는 더 낮은 편집 우선순위 후보만 대체하며, 최종 기사 선정·품질 검증은 그대로 적용합니다.
- 주요 기사 편집 순서: `direct_aosp_camera` → `cpp_ai_tooling_fallback` → `android` → `camera_driver_image_pipeline`. GCC·C++ 개발 도구와 AI 개발 도구는 같은 우선순위의 메인 기사이며, 보조 기사 상한에 포함하지 않습니다.
- 단일 기사 정책(one-article policy): 완전히 발행 가능한 주요 기사가 하나뿐이어도 공개 발행할 수 있습니다. 기사 수 상한은 위의 주요 기사 수(1-5)를 그대로 따릅니다.
- 기사 수만으로 단일 기사 호가 품질 저하 또는 검토 전용으로 분류되지는 않습니다. 단, 하드 품질 게이트는 그대로 적용됩니다.
- 보조 전용 정책(supporting-only policy): 보조 주요 버킷 기사 하나도 모든 하드 게이트를 통과하면 공개 가능 상태가 될 수 있습니다.
- 검토 게이트(review gate) Primary Camera Stack 기사: 단일 기사 정책으로 비활성화됨
- 발행 가능(publish-ready) Primary Camera Stack 기사: 단일 기사 정책으로 비활성화됨
- 발행 가능(publish-ready) direct AOSP Camera 또는 driver/image pipeline 기사: 단일 기사 정책으로 비활성화됨 (`direct_aosp_camera`, `camera_driver_image_pipeline` 버킷 대상)
- 발행 가능(publish-ready) 보조 주요 기사: 보조 주요 버킷 전체에서 최대 1개
- Primary Camera Stack 버킷: `direct_aosp_camera`, `camera_driver_image_pipeline`, `android`
- 독립 메인 기사 버킷: `cpp_ai_tooling_fallback`; 카메라 기사 수에는 포함하지 않으며 보조 기사 상한도 적용하지 않습니다.
- 보조 주요 버킷: `android_supporting`
- 금지 주요 버킷: `generic_tech_watchlist`; 후보 수만으로 이 버킷을 주요 기사로 승격하지 않습니다
- 후보 풀 사전점검(candidate pool preflight): 발행 가능 후보 최소 1개; 예비 후보는 진단용으로만 사용; camera stack 후보 최소 0개
- 선정 기간(selection windows): primary 7일; fallback 21일; reference 35일
- 선정 기간 적용(selection window enforcement): 주요 선정은 강제 적용되며, fallback 기간 후보는 primary 기간 선정이 부족할 때에만 승격됩니다.
- 지난 소식(Catch-up) 레인: 신규 선정이 3개 미만이면, 비어 있는 주요 슬롯을 `direct_aosp_camera`, `camera_driver_image_pipeline`, `android` 버킷에서 최대 35일 이내의 미게재 릴리스로 채웁니다. 호당 최대 2개이며 각각 한 번씩만 게재하고, 신규 콘텐츠를 밀어내지 않습니다.
- 릴리스 캐치업(release-class) 레인: 릴리스 채널(collectionModeHint `release-note-watch`) 소스의 미게재 릴리스는, 신규 선정이 목표를 채운 주에도 주요 기사 최대치 아래 여유 슬롯을 호당 최대 1개까지 쓸 수 있습니다. 같은 품질 하한·중복·게재 이력 검사를 그대로 통과해야 하며, 신규 콘텐츠를 밀어내지 않습니다.
- 홈페이지 헤드라인 정책(homepage headline policy): linear decay; 일별 감쇠 2 point(s)/day; 교체 마진(replacement margin) 5; 최소 헤드라인 점수(minimum headline score) 40; 최신호 포함 필수(latest inclusion required) true; 이력 최대(history max) 50
- 발행 게이트(publish gate): PASS는 source gap이 없고, fact-check must_fix가 없으며, 차단성 감점(blocking deduction)이 없고, 모든 기사가 fact-checker에 의해 발행 가능으로 표시되어야 합니다. 수치 기반 품질 임계값은 없습니다.
- 편집 품질(editorial quality): fact-checker(LLM)가 각 기사를 Camera HAL SW 엔지니어에게 유용한지 기준으로 판정합니다(주제 무관 — C++, AI, Linux 기사라도 해당 엔지니어에게 도움이 되면 자격이 있습니다). 주제/깊이 휴리스틱은 결정론적 발행 게이트로 사용하지 않습니다.
- 하드 실패 조건은 계속 차단됩니다(hard fail conditions remain blocking): source-less main article; source candidate binding failure; missing dated evidence; source_gap_risk; fact-check must_fix; duplicate source URL; stale claim hard failure; undated watch/reference page promoted to main article; CameraX source extraction failure; blocked source quality; source quality drift

<!-- NEWSLETTER_POLICY:END -->
