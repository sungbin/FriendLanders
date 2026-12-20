# Phase 8 · FG-09 미실행 17개 대조

**바로 자동화 5개, 구현 보완 7개, 요구사항·TC 명확화 5개.** 먼저 B02와 S02를 QUEUE에서, C08과 C09를 RECOVERY에서 확장한다. F01은 별도 식량 대조군이 필요하다. 구현 쪽에서는 자체 보관을 공통 입고 후보로 연결하는 일이 가장 많은 항목에 영향을 준다.

[TC 원문과 공통 메모](../../../specifications/07-test-cases/fg-09-inbound-storage.md) · [현재 카탈로그](../../../specifications/test-catalog-v2/fg-09/cases.json) · [진단 스크립트](probe.mjs)

최신 TC 버전의 각 실행 조건별 최신 결과를 사용했다. 52개 중 통과 33개와 부분 실행 C07·D01을 제외했다. 분류는 전체 TC를 검증하는 데 필요한 첫 조치로 정했다. 명세가 모호하면 C, 기대가 명확하지만 전체 경로가 없으면 B, 현재 경로와 관측값으로 테스트를 작성할 수 있으면 A다. 부분 검증 가능한 B·C도 있다. 이 분류는 실행 판정이나 결함 등록을 변경하지 않는다.

## 해석에 영향을 주는 결정

- [UR-09-023과 Q-09-06](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L127) 및 [SR-09-008~011](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178)은 공용 창고와 자체 보관을 같은 후보로 두고 실제 경로 거리와 적격 FIFO를 적용한다. B01·B08·B09에서는 창고가 만재라 자체 보관만 적격인 조건이 유효하다. 창고에 여유가 있는 모든 경우에 자체 보관을 우선하는 규칙으로 일반화하면 안 된다.
- [작업 단위 규칙](../../../specifications/02-user-requirements/resident-behavior-work-unit-requirements.md#L204)은 작업자 이탈과 예약 해제를 구분한다. 취소는 작업이 실제로 종료되는 사건이 필요하다. C01·E07·S04는 먼저 TC 절차를 고칠 사안이다.
- 아래 표의 요구사항은 카탈로그에 기록된 직접 참조다. 추가로 B01·B08·B09·C02·E08은 UR-09-023, S02·S05는 SR-09-011, E08은 SR-09-002·003·008의 연결을 검토한다. S03은 명시된 인계 명령과 실행 경로의 불일치다. 모든 운반에 수동 인계 기능이 필수라는 제품 결정은 확인되지 않았다.

## A · 기존 구현으로 자동화 가능

### [TC-B02](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L16) · 예약 실패 시 반출 차단

생산 작업은 예약 실패 시 Carry 생성과 버퍼 차감 전에 반환한다. 별도 생산은 산출 용량을 따로 검사한다. QUEUE의 돌 만재 단계를 지나 첫 운반이 슬롯을 예약한 시점부터 두 번째 버퍼 1과 Carry 0을 확인한다. 여유 용량과 원료를 갖춘 별도 시설의 생산도 관측한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178)

[production/progress.ts:395](../../../packages/game-core/src/production/progress.ts#L395) · [production/progress.ts:653](../../../packages/game-core/src/production/progress.ts#L653)

### [TC-S02](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L38) · 먼저 기다린 적격 작업 우선

입고 승격은 최초 대기 순서로 순회하고 적격 선행 작업을 검사한다. S01의 저장 완료 상태를 독립적으로 만들 수 있다. 버퍼 두 곳 또는 회수 두 건을 준비하고 후발 작업을 추가한다. 1개 소비 후 선두의 예약과 후발 대기를 확인하고 주민 ID를 뒤집어 반복한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179)

[logistics/inbound-queue.ts:62](../../../packages/game-core/src/logistics/inbound-queue.ts#L62) · [logistics/inbound-priority.ts:28](../../../packages/game-core/src/logistics/inbound-priority.ts#L28) · [production/progress.ts:906](../../../packages/game-core/src/production/progress.ts#L906)

### [TC-F01](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L53) · 운반·회수 식량의 섭취 제외

P4에서 Carry, 미입고 회수, 실제 버퍼를 각각 넣었을 때 공급량은 0·0·1이었다. 기존 배고픔 테스트도 있다. 다른 음식과 나무 열매가 없는 상태로 한 프레임 진행해 식사 미발생, Carry·작업·예약 유지까지 확인한다. 실제 버퍼 식량은 별도 양성 대조로 둔다.

[UR-10-019](../../../specifications/02-user-requirements/cat-03-c-user-requirements.md#L94) · [SR-10-002](../../../specifications/03-system-requirements/cat-03-residents-system-requirements.md#L49)

[food/sources.ts:136](../../../packages/game-core/src/food/sources.ts#L136) · [food/progress.ts:317](../../../packages/game-core/src/food/progress.ts#L317) · [logistics/logistics-diagnosis.test.ts:157](../../../packages/game-core/src/logistics/logistics-diagnosis.test.ts#L157)

### [TC-C08](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L57) · 건설 자재 운반자 사망

사망 처리에서 건설 Carry를 회수 대상으로 모으고 작업을 제거한다. 기존 테스트는 미인도와 재입고를 다룬다. RECOVERY의 사망 전이를 건설 자재에 적용한다. 사망 좌표, 현장 미인도, 공급 예약·가용량과 총량을 비교하고 새 창고행 예약을 확인한다.

[UR-09-019](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L123) · [SR-03-003](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L26) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179) · [SR-09-010](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L180) · [SR-09-012](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L182) · [SR-09-013](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L183) · [SR-09-016](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L186) · [SR-09-017](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L187)

[logistics/recover.ts:44](../../../packages/game-core/src/logistics/recover.ts#L44) · [logistics/recover.ts:121](../../../packages/game-core/src/logistics/recover.ts#L121) · [logistics/logistics-closure.test.ts:518](../../../packages/game-core/src/logistics/logistics-closure.test.ts#L518)

### [TC-C09](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L58) · 생산 원료 운반자 사망

생산 Carry 회수와 내부 원료 불변을 검사하는 기존 테스트가 있다. Phase 7의 완성품 반출과 방향이 다르다. 원료 공급 중 사망시킨다. 미소비·미도착, 공급 예약과 총량을 검사하고 다른 주민이 한 번만 회수하는지 추적한다.

[UR-09-019](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L123) · [SR-03-003](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L26) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179) · [SR-09-010](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L180) · [SR-09-012](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L182) · [SR-09-013](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L183) · [SR-09-016](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L186) · [SR-09-017](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L187)

[logistics/recover.ts:38](../../../packages/game-core/src/logistics/recover.ts#L38) · [logistics/logistics-closure.test.ts:543](../../../packages/game-core/src/logistics/logistics-closure.test.ts#L543) · [logistics/advance-recovery.ts:181](../../../packages/game-core/src/logistics/advance-recovery.ts#L181)

## B · 현행 요구사항 또는 TC와 구현의 차이

### [TC-B01](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L15) · 창고 만재 시 채집시설 적재

채집이 사용하는 공통 예약 경로는 경제 저장 슬롯만 조회한다. 별도의 시설 산출 버퍼 여유를 목적지로 예약하는 경로가 없다. 공용 만재, 자체 여유 1인 상태에서 주민 둘 중 한 명만 원천 1을 획득하고 실제 자체 보관에 적재하도록 후보와 입고를 연결한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178)

[logistics/advance-haul.ts:432](../../../packages/game-core/src/logistics/advance-haul.ts#L432) · [logistics/inbound-queue.ts:160](../../../packages/game-core/src/logistics/inbound-queue.ts#L160) · [logistics/storage-target.ts:23](../../../packages/game-core/src/logistics/storage-target.ts#L23)

### [TC-B08](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L22) · 농장 수확 Q=2

수확량 전체로 예약을 시도하지만 공통 후보 목록에 농장 산출 버퍼가 자동으로 들어가지 않는다. 창고 만재 시 빈 농장 버퍼만으로 성공하는 조건이 빠진다. 농장 허용 자원과 예약 포함 여유량을 연결한다. 용량 2에서 기존량 0이면 실제 2 입고, 1이면 작물 유지와 Carry 0을 비교한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-08-001](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L146) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178)

[agriculture/progress.ts:436](../../../packages/game-core/src/agriculture/progress.ts#L436) · [logistics/storage-target.ts:23](../../../packages/game-core/src/logistics/storage-target.ts#L23) · [time/create-play.ts:256](../../../packages/game-core/src/time/create-play.ts#L256)

### [TC-B09](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L23) · 임업소 벌목 Q=3

벌목량 전체를 예약한 다음 현장 임시 더미를 만들고 나무를 제거한다. 더미는 임업소의 목재 보관 공간이 아니다. 창고 만재 시 임업소가 적격이면 실제 운반까지 확인한다. 자체 여유 2이면 나무 유지, 여유 3이면 벌목과 총량 보존을 판정한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-08-002](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L147) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178)

[forestry/progress.ts:383](../../../packages/game-core/src/forestry/progress.ts#L383) · [forestry/progress.ts:394](../../../packages/game-core/src/forestry/progress.ts#L394) · [logistics/storage-target.ts:23](../../../packages/game-core/src/logistics/storage-target.ts#L23)

### [TC-C02](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L25) · 획득 후 예약 유지

창고행은 실제 생산 Carry와 입고 전 예약을 관측할 수 있다. 원본 공통 메모가 요구하는 자체 버퍼행 예약·실제 도착 경로가 빠져 있다. 창고행은 먼저 자동화하고 자체 보관 경로 구현 후 같은 작업 ID와 예약 유지, 도착 전 재고 불변을 두 목적지에서 비교한다.

[UR-09-018](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L122) · [UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179)

[production/progress.ts:395](../../../packages/game-core/src/production/progress.ts#L395) · [production/progress.ts:528](../../../packages/game-core/src/production/progress.ts#L528) · [logistics/storage-target.ts:23](../../../packages/game-core/src/logistics/storage-target.ts#L23)

### [TC-S03](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L39) · 버퍼 출발 운반의 인계

P2에서 실제 생산 운반 작업을 정지한 뒤 인계 명령이 unknown-haul을 반환했다. 명령은 채집 활동만 검색한다. 기존 S03은 자연 원천 출발이다. TC에 명시된 호출을 생산·회수 운반까지 지원하거나 지원되는 실제 인계 전이로 대체한다. 재개 후 경쟁 예약 차단과 최종 저장 1까지 본다.

[UR-09-018](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L122) · [UR-09-019](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L123) · [UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179) · [SR-09-010](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L180)

[logistics/commands.ts:126](../../../packages/game-core/src/logistics/commands.ts#L126) · [logistics/inbound-scenarios.test.ts:185](../../../packages/game-core/src/logistics/inbound-scenarios.test.ts#L185) · [logistics/inbound-queue.ts:289](../../../packages/game-core/src/logistics/inbound-queue.ts#L289)

### [TC-E08](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L49) · 제재소 완제품과 공통 용량 계약

기존 제재소는 내부 수량과 outputCapacity를 검사해 버퍼에 직접 더한다. 현행 공통 계약의 후보 비교·사전 공간 확보와 별도다. 기존 목재 소비·판재 1·총량 보존은 독립 실행 가능하다. 자체 공간 부족 시 다른 적격 후보를 검토하고 실제 이전 필요 조건을 명시한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124)

[production/progress.ts:653](../../../packages/game-core/src/production/progress.ts#L653) · [production/progress.ts:723](../../../packages/game-core/src/production/progress.ts#L723) · [production/production.test.ts:191](../../../packages/game-core/src/production/production.test.ts#L191)

### [TC-S08](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L52) · 대기 중 식재와 적격 반출 병행

기존 LIVE-LOG-001은 벌목·열매 대기 중 식재를 다룬다. 원본 공통 메모의 자체 보관 부족과 적격 버퍼 비우기 병행은 공통 목적지 경로가 필요하다. 기존 식재·점유 해제부터 분리한다. 자체 공간 및 창고 여유를 차례로 바꿔 노동 배정, 작업 ID, 순번과 동시 배정 금지를 관찰한다.

[UR-09-021](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L125) · [UR-09-022](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L126) · [SR-09-011](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L181) · [SR-09-014](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L184) · [SR-09-015](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L185)

[logistics/logistics-compliance.test.ts:169](../../../packages/game-core/src/logistics/logistics-compliance.test.ts#L169) · [logistics/schedule-inbound.ts:9](../../../packages/game-core/src/logistics/schedule-inbound.ts#L9) · [logistics/storage-target.ts:23](../../../packages/game-core/src/logistics/storage-target.ts#L23)

## C · 요구사항 해석 또는 TC 절차 명확화

### [TC-C01](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L24) · 작업자 목표 0과 취소

원문은 목표 0을 획득 전 취소로 취급한다. 작업 단위 문서와 기존 테스트는 작업자 이탈만으로 예약을 해제하지 않는다. 목표 0에 따른 현 작업 유지와 명시적 취소를 분리한다. 후자에서 예약 해제, 원천 수량 불변과 Carry 0을 확인한다.

[UR-09-018](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L122) · [UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179)

[logistics/inbound-haul.test.ts:126](../../../packages/game-core/src/logistics/inbound-haul.test.ts#L126) · [logistics/advance-haul.ts:916](../../../packages/game-core/src/logistics/advance-haul.ts#L916)

### [TC-E07](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L48) · 획득 후 취소의 허용 결과

목표 0을 취소로 놓고 획득 후 입고만 정상으로 요구한다. SR-09-009는 반환·인계·회수도 허용한다. 입고 완료를 요구할 구체적 조건을 정하거나 허용 전이별로 나눈다. 모든 분기에서 자원 보존과 종료 시 예약 정리는 공통이다.

[UR-09-018](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L122) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179)

[logistics/inbound-haul.test.ts:126](../../../packages/game-core/src/logistics/inbound-haul.test.ts#L126) · [logistics/advance-haul.ts:632](../../../packages/game-core/src/logistics/advance-haul.ts#L632)

### [TC-S01](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L37) · 같은 버퍼에서 두 작업이 경쟁하는지

P3에서 두 주민을 배정해도 같은 시설·자원의 산출 운반은 동시에 한 건만 생성됐다. 창고 1칸이 찬 후 두 번째 입고를 위한 공간 회복 단계도 원문에 없다. 경쟁 검증이면 독립 버퍼 두 곳과 창고 소비 단계를 명시한다. 단일 버퍼 유지가 목적이면 작업 직렬화와 수량 보존을 검증하고 B의 예약 실패를 추론하지 않는다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-007](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L177) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178) · [SR-09-010](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L180) · [SR-09-002](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L172)

[production/progress.ts:192](../../../packages/game-core/src/production/progress.ts#L192) · [production/progress.ts:897](../../../packages/game-core/src/production/progress.ts#L897)

### [TC-S04](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L40) · 취소와 수량 불일치의 연결

A의 목표 0이 예약을 해제한다고 가정한다. 기존 S04는 A의 작업을 남기고 B는 별도 플레이에서 시작한다. 따라서 A에서 B로의 인과관계를 증명하지 않는다. 동일 플레이에서 A의 명시적 종료와 공간 해제를 관측한 뒤 B를 배정한다. 불일치 분기는 D02를 재사용한다.

[UR-09-018](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L122) · [UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179) · [SR-09-010](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L180)

[logistics/inbound-scenarios.test.ts:215](../../../packages/game-core/src/logistics/inbound-scenarios.test.ts#L215) · [logistics/inbound-haul.test.ts:126](../../../packages/game-core/src/logistics/inbound-haul.test.ts#L126) · [production/progress.ts:528](../../../packages/game-core/src/production/progress.ts#L528)

### [TC-S05](../../../specifications/07-test-cases/fg-09-inbound-storage.md#L41) · 대기자 교환과 취소의 의미

대기 작업은 작업자 점유가 없을 수 있다. 원문은 작업자 교환과 취소를 입력에 적었지만 취소 대상·시점과 교환 방식이 절차에 없다. 내부 대기 해제 함수만 호출하면 실제 취소 전이를 우회한다. 선두·중간 중 취소 대상을 정하고 노동 배정 교환과 운반자 인계를 구분한다. 적격 작업 셋의 최초 순번과 취소 직후 잔여 순서, 후발 추월 금지를 판정한다.

[UR-09-020](../../../specifications/02-user-requirements/cat-03-a-user-requirements.md#L124) · [SR-09-008](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L178) · [SR-09-009](../../../specifications/03-system-requirements/cat-03-operations-system-requirements.md#L179)

[production/progress.ts:906](../../../packages/game-core/src/production/progress.ts#L906) · [logistics/inbound-queue.ts:119](../../../packages/game-core/src/logistics/inbound-queue.ts#L119) · [logistics/inbound-scenarios.test.ts:260](../../../packages/game-core/src/logistics/inbound-scenarios.test.ts#L260)

## 실행으로 확인한 범위

프로젝트 루트에서 아래 명령으로 재현한다. 진단은 매번 새 플레이를 만들며 카탈로그 결과를 기록하지 않는다.

~~~sh
node docs/testing/phase-8/probe.mjs
node tools/specification/catalog-v2/fg09-run.mjs
node node_modules/vitest/vitest.mjs run packages/game-core/src/logistics packages/game-core/src/food/food.test.ts packages/game-core/src/forestry/forestry.test.ts packages/game-core/src/agriculture/agriculture.test.ts packages/game-core/src/production/production.test.ts --maxWorkers=3
~~~

|진단|관측 결과|해석 범위|
|---|---|---|
|P1|QUEUE에서 초기 판재를 비웠다. 제재소 산출 용량 4, 경제 슬롯 시설은 storage-1 하나, 판재 목적지 null|[경제 슬롯 생성](../../../packages/game-core/src/economy/create-economy.ts#L128)은 storageCatalog를 사용한다. [산출 버퍼](../../../packages/game-core/src/time/create-play.ts#L256)는 별도 상태다. 제재소로 공통 조회를 확인했고 농장·임업·채집은 소스 경로로 대조했다.|
|P2|BUFFER에서 3초 후 resident-1의 haul-1을 정지하고 resident-2로 인계를 요청하자 unknown-haul|생산 운반에 대한 명령 거절을 재현했다. 회수 운반은 코드 검색 범위로 판단했다.|
|P3|BUFFER 30초 동안 haul-1과 haul-2가 순차 생성됐다. 100ms 표본에서 동시 작업과 Carry 최대 각 1, 최종 저장 1과 총량 4|동일 시설·자원에서 두 주민이 실제로 경쟁했다는 증거가 없다.|
|P4|식량 한 개의 위치를 바꾼 공급량 조회 결과 Carry 0, 회수 0, 버퍼 1|공급량 함수에 상태를 주입한 대조 실험이다. 배고픔과 실제 식사 전이는 별도 검증한다.|

기존 실행기는 통과 33, 부분 실행 2, 미실행 17, 실패 0을 재현했다. 관련 Vitest 11개 파일의 123개 테스트가 통과했다. 기존 테스트와 네 진단은 이 17개 TC의 완료 근거로 합산하지 않았다.
