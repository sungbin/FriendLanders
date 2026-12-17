# 02. city-operations — 검증 케이스

상태: Draft / Not Run. 숫자·ID는 테스트 전용 논리 데이터이며 제품 밸런스 또는 실행 가능한 스키마가 아니다. 아래 Seed recipe는 같은 SCN의 공통 초기 상태이며 각 Condition별 독립 변형/리셋을 사용한다. 실제 Seed·Vitest는 구현 단계에서 연결한다.

## SCN-02-01 — 노동 배정과 충원 대기

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-01`): 시설 A/B 각각 정원 2, 가용 성인 1명, 어린이 1명, 노인 및 추가 성인은 비교 실행에서 투입. A 먼저 요청.
- 검증 수단: Core+UI
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: TC-E06

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-01-01 | SR-06-001, SR-06-003 | A 목표 2, B 목표 2 요청; 정원 초과 요청과 어린이 포함 조건 확인 | 정원 내 목표 유지, 자격 없는 어린이 배정 없음, 가용 1명만 배정; 정원 초과 실제 배정 없음. |
| TC-SCN-02-01-02 | SR-06-003 | A와 B가 모두 부족한 상태에서 가용 주민 1명 추가 | 최초 요청 A의 부족 인원부터 충원, B 목표는 유지된다. |
| TC-SCN-02-01-03 | SR-06-005, SR-14-001 | 배정 주민이 욕구 행동/배회 후 복귀; 이후 배정 해제 요청 | 일시 행동만으로 목표·배정 인원 불변; 해제 후 배정 상태 반영, UI 수치 Core와 일치. |
| TC-SCN-02-01-04 | SR-06-006 | 같은 행복도·피로·업무 조건의 성인과 노인 작업 비교 | 노인이라는 이유만으로 기본 노동 능력 저하 없음. |

## SCN-02-02 — 건설 지시부터 완공까지

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-02`): 완성 건축소, 작업자, 자재 부족 지시 A 및 충족 지시 B. 테스트 건설 정의에 필요한 자원·작업량 명시.
- 검증 수단: Core+UI
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: 없음

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-02-01 | SR-04-003 | 건설 기능이 있는 신규 도시 시작 | 사용 가능한 완성 건축소 적어도 하나 존재. |
| TC-SCN-02-02-02 | SR-04-004, SR-14-002 | A 먼저 B 다음 지시 후 작업 배정 | A는 순서와 ID를 유지하며 부족 알림이 판정과 일치; 실행 가능한 B가 선택된다. |
| TC-SCN-02-02-03 | SR-04-005, SR-09-003, SR-03-002, SR-03-003 | B에 필요한 자재 운반 전/후와 작업량 경계 관찰 | 실제 운반 전 자재가 현장에 도착한 것으로 계산하지 않음; 정의된 자재 수량·작업량에 따라 진행, 소비는 한 번이고 음수 없음. |
| TC-SCN-02-02-04 | SR-04-006 | B 완공 전과 완료 직후 본래 기능 이용 시도 | 완료 전 기능 이용 불가, 완료 후 이용 가능. 저장 기능 결합 시설도 동일. |
| TC-SCN-02-02-05 | SR-04-004 | B 종료 후 A 자재를 확보하고 배정 재평가 | A의 기존 지시가 재개된다. 별도 중복 지시 생성 없음. |

## SCN-02-03 — 취소·철거·도로 제거

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-03`): 미완성 지시 1개, 완성 건축소 2개, 일반 시설, 도로, 현재 선택 대상. 이번 구현 범위 결정 전 실행 보류.
- 검증 수단: Core+UI
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: 없음

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-03-01 | SR-04-007 | 미완성 지시에 취소, 완성 시설에 철거; 반대 대상 요청도 시도 | 각 허용 대상에만 처리; 취소와 철거 구분. 환급·소요시간은 규칙 확정 전 판정하지 않는다. |
| TC-SCN-02-03-02 | SR-04-003 | 완성 건축소 2개 중 하나 철거 완료 후 마지막 철거 요청 | 마지막 완성 건축소 철거는 거부되고 1개가 유지된다. |
| TC-SCN-02-03-03 | SR-04-008, SR-16-002, SR-14-003 | 선택 객체 제거 및 도로 제거 이후 주민 이동 | 제거 객체 선택·표시 제거, 이동 가능 비도로 칸은 계속 이동 가능. |

## SCN-02-04 — 채집에서 입고까지

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-04`): 기존 SEED-LOG-001 우선; 원천 목재 3, 빈 저장소, 주민 1명, 회차 1인 별도 논리 fixture. 원천·carry·저장·총량의 동일 회차 ID를 기록.
- 검증 수단: Core+Harness+UI
- 실행 Seed: 기존 SEED-LOG-001 (부분 회귀)
- 기존 TC 재사용: TC-A01, TC-A02, TC-A03, TC-A04, TC-A05, TC-A06, TC-A07, TC-A08, TC-B01, TC-B06, TC-C02, TC-D01, TC-D02, TC-D03, TC-D04, TC-D05, TC-D06, TC-S01, TC-E01, TC-E03, TC-E04, TC-E05, TC-E09, TC-S06, TC-S07

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-04-01 | SR-09-001, SR-09-004, SR-03-001, SR-03-002, SR-03-003, SR-03-005 | 주민을 배정하고 예약→원천 도착→목재 1 획득→창고 도착 및 입고까지 진행 | 획득 전 총량 0, 획득 후 원천 2/carry 1/저장 0/총량 1, 입고 후 carry 0/저장 1/총량 1. 실제 이동 관찰; 출발·도착 재고 중복 사용 없음; 화폐 지출 요구 없음. |
| TC-SCN-02-04-02 | SR-09-001 | 같은 원천 또는 저장소로 유효 경로가 없는 비교 실행 | 불가 경로에서 원격 운반·입고 없음. 재고는 유효한 자원 상태에 남는다. |

## SCN-02-05 — 저장 부족·FIFO·작업 재개

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-05`): SEED-LOG-002와 기존 TC 우선. 슬롯 가득 참, 동일 슬롯을 기다리는 작업 A(선행), B(후행), 조건을 제어할 수 있는 작업자.
- 검증 수단: Core+Harness
- 실행 Seed: 기존 SEED-LOG-002 (부분 회귀)
- 기존 TC 재사용: TC-A02, TC-A03, TC-A04, TC-A06, TC-A08, TC-B02, TC-B03, TC-B04, TC-B05, TC-S01, TC-S02, TC-S05, TC-S08, TC-R01

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-05-01 | SR-09-011, SR-09-015 | 두 작업 대기 관찰 후 A의 원천/자격/경로 중 하나를 불가 상태로 하고 한 단위 공간 확보 | 최초 적격인 B가 먼저 예약한다. A는 종료하지 않았다면 최초 대기 순서를 유지; 부적격 A가 공간을 점유하지 않는다. |
| TC-SCN-02-05-02 | SR-09-011, SR-09-015 | A·B 대기 중 A 재시도, 새 작업 C 추가, 한 단위씩 두 번 공간 확보 | 적격 상태인 A→B가 C보다 우선; 재개 작업은 기존 ID 사용. 대기 순서의 변화가 없다. |

## SCN-02-06 — 운반 중단·취소·인계와 원자성

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-06`): 기존 FG-09 TC 중심. 획득 전 예약과 획득 후 carry를 별도 초기 상태로 준비; 실패는 유효한 테스트 오류 주입으로 재현.
- 검증 수단: Core
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: TC-C01, TC-C02, TC-C03, TC-C04, TC-C05, TC-C06, TC-D01, TC-D02, TC-D03, TC-D04, TC-D05, TC-D06, TC-S03, TC-S04, TC-E07, TC-R01, TC-S07

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-06-01 | SR-09-005, SR-09-009, SR-09-013 | 획득 후 작업 영구 종료를 요청하고 선택된 합법 처리 경로 완료 | 종료 후 carry/활성 예약/대기 없음; 자원은 입고·반환·인계·회수 중 유효한 한 위치에 보존. 구체 경로 정책은 확정 전 보류. |

## SCN-02-07 — 운반 중 사망과 회수

- 시나리오: [원문](../09-test-scenarios/02-city-operations.md)
- 논리 Seed recipe (`FIX-02-07`): 기존 TC-C07/C08/C09/R02 재사용. 자연 채집/건설 자재/생산 원료 운반 회차 각각, 실제 사망 전이.
- 검증 수단: Core+Harness
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: TC-C07, TC-R02, TC-C08, TC-C09

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-02-07-01 | SR-05-007, SR-09-016, SR-09-017, SR-03-003 | 운반 중인 주민 A의 제품 사망 조건 충족 후 기존 작업을 종료하고 B로 회수 완료 | A 생존 집계·노동·점유에서 제외; 사망 위치에 정확한 수량, 기존 예약 해제, B의 새 예약 후 입고. 총보유량은 회수로 증가하지 않는다. 사망 원인 및 회수 종류별 기존 TC 증거 병행. |

