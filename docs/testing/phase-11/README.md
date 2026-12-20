# Phase 11 · FG-09 입고 결함 검증

[요구사항 맵](../../../generated/requirements-map.html)에서 FG-09의 관련 TC를 열고 아래 결함 ID를 검색한다. [결함 원장](../../../specifications/test-catalog-v2/fg-09/defects.json)은 증상과 수정 위치를 보관한다. [TC v2](../../../specifications/test-catalog-v2/fg-09/cases.json)의 defectRefs와 requirements를 통해 결함에서 요구사항까지 추적한다. [실행 이력](../../../specifications/test-catalog-v2/fg-09/results.json)은 TC 버전과 실행 조건별로 보관한다.

|결함|회귀 TC|관련 요구사항 예시|수정 전 → 수정 후|
|---|---|---|---|
|DEF-FG09-BUFFER|B01, B08, B09, C02, S08|UR-09-020·023, SR-09-002·008·011·014·015|창고 만재 시 자체 적재와 반출 불가 → 시설 용량 예약, 실제 운반, 반출 후 다음 산출 및 대기 재개 확인|
|DEF-FG09-HANDOFF|S03|UR-09-018, SR-09-009·010|생산 작업이 unknown-haul로 거절됨 → 일시정지 중 인계 후 동일 작업과 예약으로 판재 1개 입고|
|DEF-FG09-CAPACITY|E08|UR-09-020·023, SR-09-002·003·008|빈 제재소가 목적지 조회에서 누락됨 → 산출 공간에 입고 예약이 있으면 원료 소비를 보류하고, 정상 생산 후 창고 입고까지 총량 유지|

## 적용 범위

- [시설 정의](../../../packages/game-core/src/construction/types.ts)의 선택 속성 outputStore에 허용 자원 한 종류와 수량 한도를 지정한다. 예를 들어 농장 시험은 `outputStore: { resourceId: 'food', capacity: 2 }`를 쓴다. 생산 레시피가 있으면 첫 산출물과 outputCapacity를 사용한다. 실제량은 production.outputBuffer에만 저장한다. 시설 설정이 없는 일반 건물에 임의 용량을 부여하지 않았다.
- [입고 처리](../../../packages/game-core/src/economy/commands.ts)는 시설별 :output 예약과 일반 슬롯을 구분한다. [목적지 선택](../../../packages/game-core/src/logistics/storage-target.ts)은 접근 가능한 문까지의 경로 비용을 비교한다. 일반 산출·회수에는 자체 보관도 후보이며 창고행 반출은 공용 슬롯을 대상으로 한다. 농장·임업의 창고행은 테스트에서 startStorageTransfer로 한 단위씩 지시했다. 자동 배차 정책은 추가하지 않았다.
- [생산 인계](../../../packages/game-core/src/logistics/commands.ts)는 이미 획득한 생산 완제품의 창고행을 대상으로 한다. 새 작업자가 다른 작업이나 화물을 점유하면 거부한다. 회수 작업의 수동 인계나 인계 애니메이션은 이번 S03 범위에 포함하지 않았다.
- [회귀 시험](../../../packages/game-core/src/logistics/logistics-closure.test.ts)은 가까운 자체 보관과 공용 창고를 각각 선택하는 회수 사례를 포함한다. R02는 공용 슬롯 경쟁이 목적이므로 [기존 시드 실행기](../../../tools/specification/catalog-v2/fg09-hauls.mjs)에서 운반자가 창고 쪽으로 이동한 뒤 사망시킨다. 목적지 ID도 검사한다.
- B08·B09의 초기 재고 1 대조군은 수정 전에도 통과했다. 실패한 조건은 빈 자체 버퍼에 전체 산출량을 적재하는 경우였다. C02의 시설행은 신규 시험이고 창고행은 기존 INTERRUPT 시드로 확인했다.

## 재현

~~~sh
node docs/testing/phase-8/probe.mjs
node node_modules/typescript/bin/tsc -p packages/game-core --noEmit
node node_modules/vitest/vitest.mjs run packages/game-core/src tests --maxWorkers=4
node --test tools/specification/requirements-map.test.mjs tools/specification/catalog-v2/*.test.mjs
node tools/specification/catalog-v2/fg09-run.mjs
node tools/specification/requirements-map.mjs
~~~

새 이력을 남길 때만 fg09-run.mjs 뒤에 --record를 붙인다. Phase 8의 P1은 null에서 mill-1로, P2는 unknown-haul에서 성공으로 바뀌었다. 전체 52개 중 50개 통과, C07·D01 부분 실행, 실패와 미실행은 각각 0개다. 검증 완료 표시는 위 회귀 조건에 한정된다.
