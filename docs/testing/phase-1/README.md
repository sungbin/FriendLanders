# Phase 1 · 테스트 자산 전수 대조

2026-12-19 · [읽기 전용 검색 화면](index.html) · [FG-09 대조표](fg-09.md) · [전체 데이터](inventory.json) · [수정된 계획](../../tc-rebuild-plan.md)

현재 단계는 이관 전 조사다. 기존 명세와 실행 코드는 유지한다. 브라우저에서는 조회·검색하고, 수정은 에이전트가 원본과 테스트를 대조한 뒤 반영한다. 요구사항 맵에 직접 저장하는 화면은 만들지 않는다.

## 결과 요약

| 분류 | 조사 수량 | 해석 |
|---|---:|---|
| 기존 TC | 172 | SCN 기반 99 + FG-09 기존 52 + 주민 생활 21. 추가 7행은 이관 주의 사항으로 연결 |
| 설계 시나리오 | 49 | SCN 33과 대응 FIX, 주민 생활 16 |
| 월드 시드 | 21 | 선언과 상속을 포함한 판정 사용 78건. 공유 판정을 별개 TC로 세지 않음 |
| 독립 장면 표본 | 1 | 사용자 제공 sample_TC(detail-001).ts의 SCENE-001 |
| 기존 개발 주소 | 22 | main.ts의 전용 시나리오 13개와 showcaseVillage 9개. URL 변형은 별도 TC로 세지 않음 |
| Vitest | 74개 파일, 선언 450개 | it.each 등 매개변수 선언 7개 포함. 런타임 실행 건수와 다름 |
| 과거 기록 | 43행 | 실행 기록 표 22행과 주민 생활 기록 21행. 미실행과 포괄 요약 포함 |

TC 24개는 시드 또는 판정이 명시적으로 참조한다. Vitest의 ID와 경제 모듈의 테스트 제목으로 비교 후보를 찾은 TC는 23개다. 3개가 겹쳐 합계 44개이며, 나머지 128개에는 추가 의미 대조가 필요하다. 미연결은 미구현을 뜻하지 않는다. TC가 없는 SEED-HOU-001, SEED-POP-001도 삭제 대상이 아니다.

이관 초안은 명세 유지 후보 96개, 대상별 분할 검토 39개, 연결 검토 32개, 범위 재대조 2개, 품질 항목 검토 3개다. 대표 사유 하나로 집계했다. 대상과 성격은 복수 태그다. TC 필터에서 FG-09를 선택하면 요구사항의 소속을 따라 65개가 표시된다. [FG-09 파일](fg-09.md)은 원본 입고 명세 52개만 다룬다.

## 태그 원칙

| 필드 | 의미와 예 |
|---|---|
| level | L1 개별 규칙, L2 기능 간 상호작용, L3 시스템 흐름, L4 사용자 수용 |
| purpose[] | HAPPY 정상 흐름, EXCEPTION 예외·거부, BOUNDARY 경계, INTERRUPTION 중단, RECOVERY 복구, CONCURRENCY 경합, INVARIANT 불변 조건, PERFORMANCE 성능 |
| purpose[] 추가 | REGRESSION은 과거 결함 재발 방지. defectRef로 결함 근거를 연결한다. 일반적인 기존 동작 유지는 COMPATIBILITY로 분리한다. |
| target[] | LOGIC 게임 규칙·상태, GRAPHIC 실제 외형·모션·렌더링, UI 화면 조작·정보 표시, PERSISTENCE 저장·복원, PERFORMANCE 성능 |
| method | AUTO, MANUAL, HYBRID. 조사 중 추정치는 _REVIEW로 표시한다. |
| seedRefs[] | 시드가 필요 없거나 아직 정하지 않았으면 빈 배열. 연결 시 seedId와 판정 또는 관찰 지점만 둔다. |
| defectRef | 실제 이슈·수정 커밋 또는 재현 기록을 가리킨다. 사용자 보고 01·02는 이번 요청에 붙인 임시 표식이다. |

같은 TC가 정상 경로의 결함을 재현하면 HAPPY와 REGRESSION을 함께 사용한다. 예외 복구 후 정지하는 문제에는 EXCEPTION, RECOVERY, REGRESSION을 함께 둔다. 자동화 여부와 회귀 여부는 독립적이다. 화면 계산 함수가 통과해도 실제 모델의 외형과 클릭 동작은 각각 따로 확인한다.

태그와 수준은 이관 초안이다. FG-09의 기존 Level은 우선 유지했다. 다른 명세는 시나리오군과 조건에 따라 분류했다. 지정한 예외·경계 등 목록에 없는 경우 HAPPY를 기본 후보로 두었으며 검토 전 확정하지 않는다. Vitest 선언의 제목·경로 기반 분류에서 불명확한 성격은 REVIEW로 남겼다.

## TC와 시드를 한 번씩만 정의하기

TC가 검증 의도, 요구사항, 기대 결과, 성격·대상, 시드 연결의 원본이다. 시드는 재현 설정의 원본이다. 한 TC에 여러 시드를 연결할 수 있고 한 시드도 서로 다른 TC가 공유한다. 시드의 유형과 버전은 ID로 조회하고 실행 당시 버전은 결과에 남긴다.

| 소유자 | 관리할 내용 |
|---|---|
| TC | 어떤 요구사항을 왜 확인하며 무엇이 성립해야 하는가 |
| 월드 시드 | 지도·시설·주민·초기 명령, 관찰 가능한 판정 함수와 판정 ID |
| 독립 장면 | GLB·위치·카메라·타임라인·소품 이동 |
| 실행 기록 | 시드 버전, TC 개정, 관찰한 결과, 증거, 결함 링크 |

아래는 검토용 예시다. 실제 기존 소스의 testCases와 requirements는 읽어서 대조에만 사용했다. 신규 체계에서는 TC에서 역방향 색인을 계산해 양쪽에 같은 ID 목록을 수작업으로 유지하지 않는다.

~~~json
[
  {
    "id": "DRAFT-CROSS",
    "purpose": ["HAPPY"],
    "target": ["LOGIC"],
    "seedRefs": [{"seedId": "SEED-WORLD-001", "assertionIds": ["WORLD001-CROSS"]}],
    "then": "주민이 지정 통로에 도달한다."
  },
  {
    "id": "DRAFT-CARRY",
    "purpose": ["HAPPY"],
    "target": ["GRAPHIC"],
    "seedRefs": [{"seedId": "SCENE-001", "observe": "운반"}],
    "then": "운반 중 석재 한 개가 양손 사이에 유지된다."
  },
  {
    "id": "DRAFT-SEEK",
    "purpose": ["BOUNDARY"],
    "target": ["UI"],
    "seedRefs": [{"seedId": "SCENE-001", "observe": "운반 → 집기"}],
    "then": "되감으면 선택 버튼과 시각, 슬라이더가 함께 바뀐다."
  }
]
~~~

관찰 구간명은 첨부본에 안정적인 구간 ID가 없어 임시로 사용한다. 정식 형식에서는 구간에 ID를 두고 TC가 그 ID를 참조한다. 초 단위 수치와 좌표는 시드에서만 바꾼다. 단위 검증 전용 TC는 시드 없이 Vitest에만 연결할 수 있다.

### 두 첨부본을 대조한 결과

- sample_scenario(world-001).ts와 프로젝트의 [world-001.ts](../../../apps/web-game/src/dev/harness/seeds/world-001.ts)는 SEED-WORLD-001을 사용한다. LOG-001의 판정 11개를 재사용하고 통로 통과 판정 하나를 더한다. 통로 판정은 TC-A01을 참조하지만 빈 슬롯 예약이 검증 목적은 아니다. 별도 TC 후보로 분리한다. 통로에 한 번 도달한 것만으로 전체 경로가 물을 피했다고 단정하지 않는다.
- sample_TC(detail-001).ts는 world가 null인 SCENE-001이다. 실제 게임의 재고 변화는 관찰할 수 없다. 그림과 재생 UI는 같은 시드를 쓰고 각각 평가한다. 현재 프로젝트에서는 registry.ts와 detail-001.ts, detail/plan.ts 및 viewer.ts가 누락된 상태로 조사했다. 첨부본은 읽기만 했고 프로젝트에 복원하지 않았다.
- SEED-LOG-002에는 시드 상단 testCases와 개별 판정의 참조가 다른 경우가 있다. TC-A01과 TC-A02는 단위 조건을 운반 시드 전체와 구분한다. TC-A01의 더 직접적인 후보는 [inbound-reservation.test.ts 87행](../../../packages/game-core/src/economy/inbound-reservation.test.ts#L87)이다. 실제량과 총량 0, 예약 2, 여유 2를 각각 확인한다.

## 사용자 보고 결함 두 건

**REG-CAND-01 · 고아 노드 이후 주민 정지**  
LOGIC / EXCEPTION / RECOVERY / REGRESSION. [고아 예약·대기 감지](../../../packages/game-core/src/logistics/logistics-architecture.test.ts#L406), [TC-R01 다음 예약 허용](../../../packages/game-core/src/logistics/logistics-closure.test.ts#L671), TC-S08은 관련 후보다. 최초 결함의 노드 종류와 수정 이력은 확인되지 않았다. 재현 시 같은 주민의 ID를 추적하고 점유 해제, 다음 유효 작업 시작과 완료, 중복 점유 없음을 확인해야 한다. 단순히 고아 레코드가 0인 것으로 종료하지 않는다.

**REG-CAND-02 · 목과 몸통 사이 단면 노출**  
GRAPHIC / REGRESSION. 원래 모델, 복장, 동작과 문제가 발생한 시점을 특정해야 한다. 정면·측면·후면에서 정지·걷기·집기 및 전환 프레임을 확대해 배경이나 절단면이 드러나지 않는지 확인한다. SCENE-001은 관찰 후보이며 모델과 결함을 특정하기 전까지 확정 시드로 두지 않는다. 기존 전용 테스트를 확인하지 못했다.

## 확인이 필요한 연결과 검증

- 기존 generated/traceability.json에서 8개 TC가 참조하는 4개 ID를 찾지 못했다. UR-10-020, SR-10-010은 원본 명세에 정의 행이 있어 생성물과 파서 범위를 대조해야 한다. UR-14-010, SR-14-006은 참조 문구를 찾았으며 정의 위치를 추가 확인해야 한다. 자동으로 대체하거나 삭제하지 않는다.
- 관련 Vitest 3개 파일(inbound-reservation, logistics-closure, logistics-architecture)의 테스트 35개가 통과했다. 전체 TC, 브라우저 시드 또는 두 결함 재현의 통과 판정은 아니다.
- 프로젝트 루트에서 `node tools/specification/tc-inventory.mjs`를 실행하면 조사 JSON, HTML 및 FG-09 표를 갱신한다. 기존 generated/traceability.json을 입력으로 읽는다. 프로젝트의 로컬 시드 모듈은 Vite로 로드하고 첨부 파일은 실행하지 않는다. 첨부 독립 장면 요약, 결함 후보, 검토 기준과 이 문서의 집계는 조사 시점 자료다.
- 다음 단계는 두 범위 충돌과 미해결 요구사항을 우선 대조하고 FG-09에서 시드 참조와 판정 ID 무결성을 검증하는 것이다. 기존 TC의 이관·삭제 및 게임 코드는 이번 범위에서 변경하지 않았다.

