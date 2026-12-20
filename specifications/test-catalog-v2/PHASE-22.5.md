# Phase 22.5 생산과 물류

## 회차별 판정

- 1A · 자체 보관 공간이 부족하면 접근 가능하고 전량을 수용하는 창고나 호환 작업장 중 가장 가까운 한 곳을 선택한다. 여러 곳의 여유를 합치지 않는다. 예약이 불가능하면 대기하고 공간이 생기면 재평가한다. 외부로 보낼 때 주민이 한 번에 한 단위씩 운반하며 마지막 입고 이후에 다음 회차를 시작한다.
- 2A · 자체 용량이 3이고 회차당 산출이 1이면 처음 세 개를 그대로 둔다. 네 번째와 다섯 번째 산출물은 각각 외부로 직송한다. 기존 세 개는 실제 건설·생산 수요 또는 명시적 이송 요청이 있을 때 꺼낸다. requestOutputTransfer는 코어 API다.
- 3A · 완료 시 레시피 수량만큼 소비한다. 일시정지, 근무 종료, 작업자 교체 중에는 원료와 진행도, 예약을 보존한다. 영구 취소 시 미소비 원료와 미발송 물량을 회수하고 관련 예약을 푼다. 이미 운반 중인 산출물은 목적지가 유효하면 입고를 마친다. 목적지가 사라지면 회수한다.

## 검증 근거

신규 회귀 테스트는 tests/production-batch.test.ts에 있다. 아래 이름에는 각 FG의 CASE-FG07- 또는 CASE-FG09- 접두사가 붙는다.

| 범위 | FG-07 | FG-09 |
| --- | --- | --- |
| 외부 목적지 선택과 회차 공간, UR-07-009·011 | NEAR-MILL, ONE-DEST, PARTIAL-ROOM, DEST-LOSS | EXTERNAL-BATCH |
| 자체 보관과 수요에 따른 출고 | LOCAL-SOURCE | EARLY-TRANSFER |
| 원료와 작업 보존 및 취소 | PAUSE-HOLD, SHIFT, RELIEF, CANCEL, CANCEL-REST, INPUT-CANCEL | |

기존 MAKE, FULL, WAIT, RESUME 및 ROUTE, TRANSIT, BARRIER는 버전을 올렸다. 운반 경로 시험은 출고를 명시적으로 요청한다. CYCLE과 STAY는 공간 회복 여부에 따른 재개를 대조한다. 요구사항 전체 충족 여부는 각 TC가 실제 판정하는 범위에 한정해 해석한다.

## 재현

프로젝트 루트에서 다음 명령을 실행한다.

~~~sh
node node_modules/vitest/vitest.mjs run packages/game-core/src tests --maxWorkers=2
node tools/specification/catalog-v2/production-audit.mjs
node tools/specification/catalog-v2/run.mjs fg-07 --strict
node tools/specification/catalog-v2/run.mjs fg-09 --strict
node tools/specification/requirements-map.mjs
~~~

기록 시점의 FG-07은 31건, FG-09는 59건 모두 통과했다. 코어와 tests 디렉터리의 Vitest 378건이 통과했다.
