# Phase 6 · 다른 FG로 이관하기 전에

[요구사항 맵](../../../generated/requirements-map.html) · [스키마](../../../specifications/test-catalog-v2/catalog.schema.json) · [FG-09 실행 결과](../../../specifications/test-catalog-v2/fg-09/results.json) · [공통 실행 예제](../../../specifications/test-catalog-v2/examples/cases.json)

기존 인벤토리 172건은 LOGIC 170, UI 23, GRAPHIC 11, PERSISTENCE 12, PERFORMANCE 1로 중복 분류된다. 이번 검증 범위는 앞의 세 대상이다. FG-09 원본은 모두 LOGIC이다. 그래픽과 UI의 검증은 별도 예제로 유지한다.

## 다른 FG에 적용할 순서

1. 원본 파일과 ID를 한 쌍으로 식별한다. 설명 행은 합치고 서로 다른 요구사항이나 목적을 가진 TC는 유지한다. 기존 ID, 원본 위치, 새 ID와 해석 메모를 migration.json에 남긴다.
2. 원문에 명시된 요구사항만 TC에 넣고 F·UR 상위 관계는 그래프에서 계산한다. 연결만으로 전체 요구사항 충족을 선언하지 않는다. 회귀 목적은 실제 결함 ID를 확인한 경우만 부여한다.
3. 초기 자원, 용량, 대상, 시작 시점이 같은 경우에만 초기 상태를 공유한다. 각 실행은 새 상태를 만든다. 출발지나 목적지가 달라지면 binding을 분리한다. 결과는 TC 버전과 binding별로 선택한다.
4. 조작, 관측 시점, 기대값, 금지된 부작용을 기존 테스트 본문과 대조한다. 제목이나 테스트 ID 일치는 후보를 찾는 단서다. 누락된 조건은 수동 판정으로 남기고 다른 테스트의 PASS를 복사하지 않는다.
5. 실행 근거가 바뀌면 TC 버전을 올린다. 이전 결과와 TC는 보존한다. 최신 버전으로만 개수를 집계하고 전체 binding의 모든 판정이 통과한 경우에만 통과 처리한다.
6. 새 FG를 연결할 때 [맵 로더](../../../tools/specification/catalog-v2/test-map.mjs)와 [변경안 적용기](../../../tools/specification/catalog-v2/apply-changes.mjs)의 FG-09 경로와 화면 필터를 함께 확장한다. 현재 다른 FG 폴더는 자동 탐색하지 않는다.

## 대상별 실행 계약

|대상|초기 상태 및 공유 경계|자동 검증|추가로 필요한 증거|
|---|---|---|---|
|LOGIC|월드 시드+WORLD_CHECK 또는 Vitest 내부 fixture|WORLD-001 경로 115개 표본과 통행 불가 0개. FG09-SLOT은 20개 TC를 정순·역순 실행|D01은 실제 도착 전후 Carry와 총량 보존|
|GRAPHIC|world=null인 SCENE-001의 객체·타임라인·소유권 이전|GLB 4개, carry-stone 클립, 양손 소켓과 2~6초 구간 연결 확인|정면·측면·되감기에서 석재의 이탈과 중복 확인. 목 단면은 별도 장면 필요|
|UI|[opening()](../../../tests/catalog-pilot.test.ts)으로 E09와 CASE-UI-STOCK 각각 새 도시 생성|E09는 원천과 창고, UI는 Wood 24·Stone 16·Food 8의 행 변환을 검사|DOM 배치, 실제 렌더링, 도시 전환 후 갱신은 별도 관측 필요|

[Vitest 실행기](../../../tools/specification/catalog-v2/vitest-binding.mjs)는 테스트 파일과 정확한 단일 제목으로 결과를 선택한다. 자체 초기화하는 Vitest binding은 seedId를 생략하고 다른 종류의 판정과 섞지 않는다. 같은 제목이 없거나 둘 이상이면 기록을 중단한다. 건너뛴 테스트는 NOT_RUN이다. C03·C04는 하나의 S03 테스트 전체를 공유해 두 결과가 함께 실패할 수 있다. 실패를 인계와 정지로 구분하려면 각각 별도 it으로 분리한다.

## FG-09 미실행 32개 대조표

아래 근거는 packages/game-core/src 하위 테스트 파일이다. 별도 표시한 pilot은 tests/catalog-pilot.test.ts다. ‘보류’는 기존 근거로 전체 조건을 입증하지 못했다는 뜻이다.

|ID|판정|확인한 근거와 추가 조건|
|---|---|---|
|B01|보류|inbound-haul의 슬롯 경쟁을 시설 버퍼 1과 창고 만재 조건으로 분리|
|B02|보류|inbound-haul에서 버퍼 반출 실패와 별도 생산 가능성 동시 관찰 필요|
|B03|보류|inbound-haul에서 창고행과 버퍼행 Carry를 회차별 구분|
|B04|보류|inbound-haul에서 두 번째 창고행의 점유 해제까지 확인|
|B05|보류|logistics-compliance LIVE-LOG-002에 적재된 두 버퍼와 소비 1 조건 추가|
|B06|보류|inbound-scenarios S01의 자연 원천 4를 버퍼 4로 바꾸고 잔량 3 관찰|
|B07|보류|production의 가득 찬 슬롯 해소 테스트에 반출 직전 예약 순서 확인 추가|
|B08|보류|agriculture의 만재 대기는 시설 버퍼 0/1과 수확 Q=2의 두 상태를 대체하지 못함|
|B09|보류|forestry에 버퍼 0/1과 Q=3, 나무 제거 및 다음 벌목 조건 필요|
|C01|보류|inbound-haul은 좌석 해제 후 예약 유지. 목표 0과 실제 작업 취소 구분 필요|
|C02|보류|inbound-scenarios S03의 운반 중 예약을 두 목적지에서 각각 관찰|
|C03|통과|inbound-scenarios S03에서 resident-2 인계 후 동일 haul, 자원과 예약 확인|
|C04|통과|같은 S03에서 10초 정지 전후 Carry·예약과 저장량 0 확인|
|C07|보류|logistics-closure의 채집자 사망을 시설 버퍼행과 창고행으로 분리|
|C08|보류|logistics-closure 건설 자재 회수에 공급 예약·가용량·재입고 예약 시점 대조 필요|
|C09|보류|logistics-closure 생산 원료 회수에 미소비·공급 예약·중복 획득 방지 대조 필요|
|D02|통과|inbound-scenarios S04의 불일치 분기에서 저장 0, Carry 2, 기존 예약 유지|
|E02|통과|resident/movement에서 통행 가능 경로, 물 목표 거부 및 고립된 목표 경로 없음 확인|
|E06|통과|pilot에서 주민 한 명에 두 시설이 경쟁하고 배정 해제 후 빈 목록 확인|
|E07|보류|inbound-haul의 좌석 변경과 실제 취소를 구분하고 두 목적지에서 획득 전후 비교|
|E08|보류|production의 plank 총량 보존에 공통 버퍼 용량 계약 대조 필요|
|E09|통과|pilot에서 실제 MVP 초기 자연 원천 없음, 창고 한 곳과 자원별 총량 일치 확인|
|F01|보류|logistics-diagnosis의 운반 중 식사 금지에 입고 전 회수 식량의 공급원 제외 추가|
|R01|보류|logistics-closure R01의 고아 예약 정리에 Carry·대기 제거와 자원 위치 유일성 대조 필요|
|R02|보류|logistics-compliance LIVE-LOG-003에 입고 전 공급량과 회수 중 매 단계 수량 검증 필요|
|S01|보류|inbound-scenarios S01의 원천이 tree-1이다. 버퍼 반출과 총량 보존 필요|
|S02|보류|기존 S02에 버퍼 또는 회수 출발지와 새 작업의 추월 금지 조건 필요|
|S03|보류|C03·C04는 충족하지만 창고행 출발지와 경쟁 작업의 공간 사용 금지는 별도|
|S04|보류|D02만 충족. 좌석 해제와 취소를 구분하고 두 목적지에서 재현|
|S05|보류|기존 S05에 적격 버퍼·회수 출발과 취소 후 순번 검증 필요|
|S06|보류|logistics-diagnosis의 자기 예약 확정은 Carry 제거까지 확인하지 않음|
|S08|보류|LIVE-LOG-001 식재 진행에 버퍼 비우기, 점유 해제 및 동일 작업 ID 재개 추가|

## 재현

프로젝트 루트에서 아래 명령을 실행한다. 실행 이력을 추가할 때만 앞의 두 명령에 --record를 붙인다. 기록한 뒤 맵을 재생성한다.

~~~sh
node tools/specification/catalog-v2/fg09-run.mjs
node tools/specification/catalog-v2/run-examples.mjs
node --test tools/specification/requirements-map.test.mjs tools/specification/catalog-v2/*.test.mjs
node tools/specification/requirements-map.mjs
~~~

첫 검증에서 52개 중 25개 통과, D01 부분 실행, 26개 미실행이다. 관련 Vitest 13개 파일 128건 통과는 별도 집계다. 다음 자동화 우선순위는 목적지별 시설 버퍼 시드와 이미 적재된 버퍼에서 출발하는 FIFO 시드다.
