# Phase 7 · FG-09 운반 시드

[시드 정의](../../../apps/web-game/src/dev/harness/seeds/fg09-hauls.ts) · [관측과 판정](../../../tools/specification/catalog-v2/fg09-hauls.mjs) · [카탈로그](../../../specifications/test-catalog-v2/fg-09/cases.json) · [실행 기록](../../../specifications/test-catalog-v2/fg-09/results.json)

네 시드는 game-core의 createPlay에 전달할 StageDefinition을 매번 새로 만든다. 같은 지형, 부피 1인 창고 한 칸, 제재소와 판재 레시피를 사용한다. 시드가 초기 조건을 설정하고 실행기가 실제 작업자 배정, 시간 진행, 소비, 일시정지와 재개를 수행한다. 요구사항 맵과 Node 검증기에서 사용한다. 웹 게임의 시나리오 선택기에는 등록하지 않았다.

|Seed ID|초기 조건|TC와 확인 항목|
|---|---|---|
|SEED-FG09-BUFFER|판재 4, 주민 2, 빈 창고|B06 한 회차에 1개 예약·반출, 버퍼 잔여 3, 총량 4|
|SEED-FG09-QUEUE|제재소 두 곳에 판재 1개씩, 돌 1개로 창고 만재|B03·B04·B05·B07 대기 두 건 생성 후 돌을 소비한다. 선순위 작업이 예약과 Carry를 얻고 후순위 작업은 점유를 풀고 버퍼에 남긴다|
|SEED-FG09-INTERRUPT|제재소 한 곳, 판재 1, 주민 1|B07·C04·D02·S06·R01 운반 중 10초 정지, 수량 불일치, 자기 예약 입고, 고아 예약 제거|
|SEED-FG09-RECOVERY|판재 1, 운반자와 회수자 각 1|C07 창고행과 R02 사망 위치의 자원, 기존 예약 해제, 새 회수 예약 및 단일 입고|

## 결과 해석

- 기존 25개에서 B03·B04·B05·B06·B07·S06·R01·R02가 추가 통과했다. C04와 D02는 기존 Vitest와 새 월드 실행을 모두 유지했다. B07은 막힌 창고와 빈 창고 양쪽을 확인했다. 예약과 반출이 한 전이에서 이뤄지므로 실행기는 전후 상태를 비교한다. 내부 처리 순서는 [stepOutputPickup](../../../packages/game-core/src/production/progress.ts)에서 예약 실패 시 반출 전 반환하는 코드를 대조했다.
- 총 52개 TC와 62개 binding 중 38개 binding을 실행했다. TC 기준 통과 33, 부분 실행 2, 미실행 17, 실패 0이다. C07은 시설 자체 버퍼행, D01은 목재 2개를 들고 도착한 전후 총량 확인이 남았다.
- D02는 Carry 수량을 2로 바꿔 예약 1과 불일치를 만든다. R01은 실제 주인이 없는 돌 예약을 심는다. 사망은 운반자의 마지막 식사 시각과 게임 시계를 조정한 뒤 실제 게임 전이로 처리한다. R02는 사망 후 후발 회수용 돌을 추가한다. 판재가 먼저 예약한 한 칸을 후발 돌이 빼앗지 못하는지 확인하며, 두 회수 작업이 모두 대기 중인 상태의 순서 검증까지 포함하지 않는다.
- 기존 제재소 버퍼와 채집·농장·임업의 자체 버퍼는 적용 범위가 다르다. B01·B02·B08·B09·C01·C02·E07·E08, S01~S05·S08, F01·C08·C09는 [Phase 6 대조표](../phase-6/README.md)의 조건을 유지한다.

## 실행

프로젝트 루트에서 아래 순서로 실행한다. 기록을 남기지 않으려면 첫 명령에서 --record를 뺀다. 실행기는 새 시드의 각 binding을 역순으로 다시 실행해 결과 일치를 확인한다.

~~~sh
node tools/specification/catalog-v2/fg09-run.mjs --record
node tools/specification/requirements-map.mjs
~~~

맵에서 FG-09를 선택한 다음 SEED-FG09-QUEUE로 검색하면 공유 TC 4개를 비교할 수 있다. C07의 두 실행 조건을 열면 미실행과 통과를 구별할 수 있다.
