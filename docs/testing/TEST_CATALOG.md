# 테스트와 시나리오

무엇을 어떤 방법으로 확인하는지 현재 저장소 기준이다. 자동 테스트는 Vitest다. 브라우저 시나리오는 개발 서버의 주소 인자로 연다. `specifications/09-test-scenarios`는 설계 목록이고 테스트 러너가 아니다.

게임 규칙은 `createPlay`로 상태를 만들고 `advance(state, deltaMs)`로 밀리초를 진행한 뒤 상태나 조회 값을 `expect`한다. 화면 테스트는 Babylon을 띄우지 않고 배치, 라벨, 모델 선택 함수만 호출한다. 환경은 Node다.

## 실행 방법

루트 `package.json`과 `vitest.config.ts`.

| 명령                 | 하는 일                                                                          |
| -------------------- | -------------------------------------------------------------------------------- |
| `pnpm test`          | `vitest run`. `apps/**/*.test.ts`, `packages/**/*.test.ts`, `tests/**/*.test.ts` |
| `pnpm test:watch`    | 같은 파일을 감시하며 다시 실행                                                   |
| `pnpm test:coverage` | 같은 실행에 v8 커버리지. 대상은 `packages/*/src`와 `apps/web-game/src/logic`     |
| `pnpm verify`        | `lint` → `format:check` → `typecheck` → `test` → `web-game` 빌드                 |
| `pnpm dev`           | Vite 개발 서버. 아래 주소 시나리오는 여기서만 열린다                             |
| `pnpm art:check`     | Blender 실행 파일 확인                                                           |
| `pnpm art:smoke`     | 임시 큐브와 구를 GLB로 내보내 축 변환을 확인. 주민 테스트가 아니다               |

한 파일만 돌릴 때는 저장소 루트에서 `pnpm exec vitest run packages/game-core/src/time/time.test.ts`처럼 경로를 준다.

커버리지 리포트는 `coverage/`에 생긴다. `tests/` 폴더는 설정에만 있고 테스트 파일은 없다.

## 브라우저에서 여는 시나리오

`pnpm dev` 뒤 주소에 인자를 붙인다. 프로덕션 빌드에서는 이 분기가 없고 마을 스테이지로 연다. 구현은 `apps/web-game/src/main.ts`의 `openingStage`다. 각 스테이지는 `apps/web-game/src/dev/*-scenario.ts` 또는 `showcase-*.ts`가 `StageDefinition`을 만든다.

| 주소 인자                       | stageId                     | 확인하는 것                                                                            |
| ------------------------------- | --------------------------- | -------------------------------------------------------------------------------------- |
| `?forestryScenario=1`           | `dev-forestry-scenario`     | 나무 심기, 성장, 벌목, 열매                                                            |
| `?logisticsLifecycleScenario=1` | `dev-logistics-lifecycle`   | 운반이 생기고 입고된 뒤 사라지는 과정                                                  |
| `?forestryRoomyScenario=1`      | `dev-forestry-roomy`        | 창고 여유가 있는 임업                                                                  |
| `?agricultureScenario=1`        | `dev-agriculture-scenario`  | 밭, 파종, 성장, 수확                                                                   |
| `?foodScenario=1`               | `dev-food-scenario`         | 식사와 배고픔                                                                          |
| `?productionScenario=1`         | `dev-production-scenario`   | 제재 레시피                                                                            |
| `?constructionScenario=1`       | `dev-construction-scenario` | 건설 주문                                                                              |
| `?storageReservationScenario=1` | `dev-storage-reservation`   | 슬롯이 하나일 때의 입고 예약                                                           |
| `?gatherScenario=1`             | `dev-gather-scenario`       | 채집 시설과 채집원                                                                     |
| `?laborScenario=1`              | `dev-labor-scenario`        | 일터 인원 배정                                                                         |
| `?workScheduleScenario=1`       | `dev-work-schedule`         | 출퇴근 시간                                                                            |
| `?housingScenario=1`            | `dev-housing-scenario`      | 집과 귀가                                                                              |
| `?populationScenario=1`         | `dev-population-scenario`   | 출생, 성장, 노화                                                                       |
| `?showcaseVillage=1`            | 쇼케이스 마을               | 낮에 사람이 배정된 마을. 새 규칙 없음                                                  |
| `?showcaseVillage=2`            | 갤러리                      | 현재 모델을 세워 둔다. 작업 배정 없음                                                  |
| `?showcaseVillage=3`            | 자원                        | 자원 외형. 작업 배정 없음                                                              |
| `?showcaseVillage=5`            | 작업 방문                   | 남쪽 문으로 나가 일터에서 옷을 갈아입고 건설과 벌목                                    |
| `?showcaseVillage=6`            | 독립 타임라인               | 초 단위로 자세와 통나무를 계산. `startGame`을 타지 않음                                |
| `?showcaseVillage=7`            | 아침 마을                   | 08:00에 10명. 어른은 일터 복장, 아이는 미배정                                          |
| `?showcaseVillage=8`            | 독립 타임라인               | 묘상, 채석, 창고를 초 단위로 점프. `startGame`을 타지 않음                             |
| `?showcaseVillage=9`            | `village-nine`              | 마을에 농장, 채석장, 임업소를 얹음. `shift=male` 또는 `female`이면 그 성별만 노동 가능 |
| `?showcaseVillage=10`           | 여섯 일터                   | 개장부터 자정. 프레임 크기와 배속이 달라도 하루 결과가 같은지 테스트가 비교            |
| `?stage=1`                      | `island-1`                  | 작은 어촌. 첫 실행에서 열리는 캠페인                                                   |
| `?stage=2`                      | `island-2`                  | 1 클리어 뒤에만 열림. 잠기면 월드맵                                                    |
| `?stage=3`                      | `island-3`                  | 2 클리어 뒤에만 열림. 잠기면 월드맵                                                    |
| `?campaignStore=test`           | 시험용 기록 키              | 실제 `friendlanders.campaign.v1`을 건드리지 않음                                       |
| 인자 없음                       | 월드맵                      | 해금된 스테이지만 입장                                                                 |

6번과 8번은 `main.ts` 앞부분에서 게임을 시작하기 전에 전용 화면으로 빠진다.

이 주소 시나리오의 Vitest는 대부분 “MVP 도시와 데이터가 섞이지 않는가”와 “그 스테이지에서 명령이 한 번 되는가”만 본다. 화면을 클릭하는 테스트는 없다.

## 시드 시나리오

시드 파일은 `apps/web-game/src/dev/harness/seeds/`에 있다. 각 시드는 `ScenarioSeed`로 스테이지를 만들고, 판정은 `INITIAL`, `EVENTUAL`, `ALWAYS`, `SEQUENCE`, `NEVER`, `FINAL` 중 하나다. `observe.ts`가 `GameState`를 시계, 주민, 채집원, 운반, 예약, 대기, 재고, 짐, 사망, 배정으로 평탄화한다. `runner.ts`가 그 관찰로 판정한다.

개발 서버에서 `?scenario=list`로 목록을 연다. [월드 시드](../world-scenario-guide.md) `SEED-WORLD-001`은 실제 주민 운반을, [독립 장면](../detail-scene-guide.md) `SCENE-001`은 석재 운반 동작을 확인한다. `SCENE-008`은 기존 생산 검증 화면을 연다.

시드가 파일로 있는 항목은 아래와 같다. 자동 판정을 돌리려면 없는 registry가 필요하다.

| id               | 이름                             | 판정이 보는 것                                                     |
| ---------------- | -------------------------------- | ------------------------------------------------------------------ |
| `SEED-LOG-001`   | Resource gathering and deposit   | 채집 순서, 운반 하나, 예약, 채집, 운반, 입고, 물류 불변식          |
| `SEED-LOG-002`   | Storage capacity and FIFO        | 가득 찬 창고, 대기 둘, 한 칸을 비우면 먼저 기다린 운반이 입고      |
| `SEED-HOU-001`   | Housing and sleep                | 한 명만 입주, 집 앞에서 수면, 다음 근무, 배정 유지, 정원           |
| `SEED-POP-001`   | Population lifecycle             | 시작 나이, 노화 사망, 출생, 성장, 아이는 미배정, 어른이 된 뒤 배정 |
| `SEED-LIFE-001`  | Evening through the next morning | 17:00의 입주 주민 12명이 밤을 지나 아침까지                        |
| `SEED-AUTO-001`  | Child wander                     | 낮에 아이는 배정 없이 배회                                         |
| `SEED-AUTO-002`  | Unassigned adult wander          | 미배정 어른의 근무 시간 배회                                       |
| `SEED-AUTO-003`  | Idle assigned worker             | 일이 없어도 배정은 유지                                            |
| `SEED-AUTO-004`  | Work interrupts wander           | 일이 생기면 배회가 작업으로 바뀜                                   |
| `SEED-AUTO-005`  | Hunger during wander             | 배고프면 음식까지 걸어감                                           |
| `SEED-AUTO-006`  | Food search fails                | 음식이 없으면 배고픈 채로 남음                                     |
| `SEED-SLEEP-001` | Early return                     | 17:00 이후 집에 갈 수 있고, 도착해야 실내 수면                     |
| `SEED-SLEEP-002` | Night switch                     | 23:00에 입주자는 귀가, 무주택은 야외 수면                          |
| `SEED-SLEEP-003` | Midnight village                 | 짧은 귀가면 자정 전에 실내                                         |
| `SEED-SLEEP-004` | Homeless outdoor sleep           | 집 없는 주민은 23:00부터 그 칸에서 잠                              |
| `SEED-SLEEP-005` | Late return                      | 맨땅 28칸을 넘는 귀가는 자정 전에 끝나지 않음                      |
| `SEED-SLEEP-006` | Morning wake                     | 실내 수면은 08:00까지, 이후 집 접근 칸                             |
| `SEED-SLEEP-007` | State preserved across sleep     | 수면이 주민을 지우거나 배정을 풀지 않음                            |
| `SEED-SLEEP-008` | Time scale consistency           | 1x, 2x, 4x, 일시정지, 다른 간격이 같은 결과                        |
| `SEED-SLEEP-009` | Sleep presentation               | 걷기, 대기, 야외 수면, 실내 숨김                                   |

`resident-life.test.ts`는 위 16개 시드를 Core 활동과 비교하고, `SEED-SLEEP-008`만 배속과 일시정지, 불균등한 간격으로 다시 돌린다. registry가 없으면 이 파일은 실행되지 않는다.

## 설계 문서에만 있는 시나리오

`specifications/09-test-scenarios/README.md`는 상태를 “실행 전”으로 적는다. 그룹은 기반 3, 건설·노동·물류 7, 생산·생존 7, 행복 2, 숙련 6, 세션 5, 전체 플레이 3이다. 주민 생활 16개는 `p15-resident-life.md`에 있고, 그중 LIFE, AUTO, SLEEP id는 위 시드와 이름이 같다. SCN-04 행복, SCN-05 숙련, SCN-06 저장과 미션은 대응하는 Vitest 시드가 없다.

## Core 테스트

`packages/game-core`. 모두 Node에서 상태 기계만 돌린다.

### 시간, 하루, 이동

`time/time.test.ts`. 새 플레이는 1일 00:00, 1x, 진행 중. 1배에서 실제 60초가 게임 하루이고, 1초는 게임 24분이다. 나눈 진행과 한 번의 진행이 같다. 08:00, 17:00, 23:00, 자정 경계는 한 번씩만 나온다. 일시정지와 배속 변경, 잘못된 `deltaMs`를 거절한다.

`time/platform.test.ts`. `game-core` 소스에 Babylon과 브라우저 API가 없는지, 렌더러 없이 시간이 가는지.

`labor/schedule.test.ts`. 근무, 휴식, 수면. 08:00 전에 운반을 시작하지 않고 17:00에 새 운반을 멈춘다. 이미 든 짐과 예약은 남는다. 1x, 2x, 4x의 같은 게임 분은 같은 구간이다.

`resident/movement.test.ts`. 스테이지에 적힌 주민만 만든다. 물과 막힌 목표는 거절하고, 도로가 더 길어도 시간이 짧으면 그 길을 고른다. 동률이면 동, 북, 서, 남 순이다. 건물 발자국은 돌아간다. 일시정지와 거절된 delta에서는 움직이지 않는다.

`behavior/time-slice.test.ts`. 진행을 잘게 나눠도 예산과 채집, 건설, 제재, 작물, 나무가 한 번 진행과 같다. 16:59와 22:59에 이미 돈 작업은 끝내고 새 작업은 시작하지 않는다. AC-02는 입장과 환복이 식사보다 먼저다. AC-24, AC-32는 배정 해제와 배고픔이 겹쳐도 입고가 한 번이다.

`behavior/contract.test.ts`. 작업 단위의 예약, 획득, 확정이 한 번씩이고 프레임 크기와 무관하다. 근무 밖에는 새 단위를 거절한다.

`behavior/session.test.ts`. 원하는 자리와 실제 근무, 퇴근을 분리한다. 17:00 이후 퇴근해도 자리는 남고 다음 아침 다시 출근한다.

`behavior/legacy-global.test.ts`. 쉬는 주민을 늘려도 건설과 성장이 빨라지지 않는다. 옛 전역 갱신과 작업 단위가 한 주민을 같이 밀지 않는다.

`behavior/perf-baseline.test.ts`. 주민 10, 50, 100, 300, 500명의 `advance` 비용과, 근무와 귀가 중 길찾기 횟수를 기록한다. 정답 수치를 제품 규칙으로 고정하지는 않는다.

### 월드, 건설, 경제, 노동

`world/world.test.ts`. 플레이마다 월드가 독립이다. 초기 건축소가 칸을 차지한다. 자연물은 조회에만 있고 배치 조건이 아니다. 회전은 앵커 기준 시계 방향이다. 지도 밖, 건설 불가, 점유, 금지된 회전은 상태를 바꾸지 않는다. 시간만 보내면 주문이 건물이 되지 않는다.

`world/door.test.ts`. 회전 0의 문은 남쪽이다. 1×1, 2×2, 3×3은 회전해도 같은 칸이고 문만 돈다.

`construction/construction.test.ts`. 주문은 자재 없이 등록된다. 부족한 주문은 남고, 공급이 되는 다음 주문을 고른다. 목재를 현장으로 옮겨도 총량은 완공 때까지 같다. 건축 일꾼 둘은 한 주문을 나누고 셋은 거절한다. 창고는 완공 뒤에만 저장소가 된다. 일시정지는 건설 시계를 멈춘다. MVP에는 건설 주문이 진행되지 않는다. 철거는 건물까지 걸어가 그 칸에 자재를 둔다.

`economy/economy.test.ts`. MVP 자원과 빈 슬롯, 입고와 출고, 용량, 섞기 금지, 건설 주문은 창고가 아님.

`economy/mvp-content.test.ts`. 시작 창고 재고가 건축소에는 없고, 시간이 가도 유지된다.

`economy/inbound-reservation.test.ts`. 예약은 보관 수량을 바꾸지 않는다. 용량, 다른 자원, 확정 한 번, 예약된 부피를 일반 입고가 쓰지 못함.

`labor/labor.test.ts`. 한 주민은 한 시설이다. 상한을 넘는 목표는 거절한다. 빈 자리는 오래된 요청부터 채운다. 배정은 주민을 이동시키지 않는다.

`population/population.test.ts`. 같은 시드는 같은 아이다. 성인 남녀가 모두 있어야 출생한다. 아이는 어른 나이 전에 일하지 않는다. 노인도 같은 자리를 받을 수 있다. 노화 사망은 집을 비운다.

`housing/housing.test.ts`. 생성 순으로 집을 주고 넘치면 무주택이다. 같은 시드는 같은 집이다. 23:00에 늦는 사람은 길에 있고 무주택은 야외에서 잔다. 이미 든 짐은 휴식에 입고할 수 있다.

### 물류

`logistics/logistics.test.ts`. 채집 전에는 도시 재고가 아니다. 배정된 주민만 같은 속도로 채집한다. 자리가 빠져도 이미 시작한 채집과 이미 든 짐은 남는다. 창고가 가득 차면 집지 않고, 공간이 생기면 다시 한다. 접근 칸이 없으면 건너뛴다. 일시정지는 채집 시계를 멈춘다.

`logistics/inbound-haul.test.ts`. 예약한 운반만 채집물을 집는다. 자리 해제, 일꾼 교체, 일시정지 뒤에도 예약이 남고, 입고 뒤에 기다리던 주민이 예약한다.

`logistics/inbound-scenarios.test.ts`. TC-S01부터 TC-S05. 슬롯이 하나면 한 주민만 집고, 대기 순서는 일시정지와 일꾼 교체 뒤에도 유지된다.

`logistics/logistics-architecture.test.ts`. 음식 운반과 목재 운반의 순서. 쓸 수 없는 앞 대기가 뒤의 호환 운반을 막지 않는 경우와 막는 경우. 심어 둔 불변식 위반 id.

`logistics/logistics-closure.test.ts`. 가상 슬롯은 한 일꾼이 앞자리 하나만 잡는다. 임업과 수확 중 먼저 기다린 쪽이 슬롯을 받는다. 채집, 회수, 건설, 생산, 수확, 판자의 운반자가 죽으면 입고 경로로 남는다. TC-S07은 같은 수량의 두 번째 예약 거절, TC-R01은 사라진 운반의 예약 해제.

`logistics/logistics-compliance.test.ts`. LIVE-LOG-001 식재는 끝나고 벌목과 열매는 일꾼이 없으면 대기. LIVE-LOG-002 출고 뒤 가장 이른 호환 대기. LIVE-LOG-003 회수품 입고. LIVE-LOG-004 목재 대기가 맞지 않는 음식 대기를 지나감.

`logistics/logistics-diagnosis.test.ts`. 사망 시 임업, 생산, 수확, 건설 짐이 회수품이 된다. 막힌 임업 운반을 풀어 식재가 진행된다.

`work/transport.test.ts`. 예약, 두 구간 이동, 입고가 한 번. 목적지가 사라지면 취득 전 짐은 놓고, 이미 든 짐은 회수로 옮긴다. 가까운 창고를 고른다. AC-05, AC-20은 건설 자재를 식사 전에 마치고, 취소 뒤에도 식사는 남는다. 17:00 이후에도 이미 걷는 수확 운반은 끝낸다.

`work/job-units.test.ts`. AC-03 벌목 한 단위만 확정. AC-04 바위는 마지막 단위까지 칸을 차지. AC-06 집기 전 건설 취소는 창고를 안 건드림. AC-07 이미 든 짐은 취소된 현장에 넣지 않음. AC-08 다른 건축 일꾼이 이어받아도 진행이 남음. AC-09 취소해도 현장 자재는 남음. AC-10 제재 중간에 식사하고 목재를 다시 쓰지 않음. AC-11 교대 뒤 레시피를 한 번만 확정. AC-12 근무가 끝나도 열린 파종은 끝내고 그 다음 성장은 혼자 진행. AC-14 화분은 일꾼이 떠난 뒤 자람. AC-15 묘목은 두 번 심지 않음. AC-21, AC-28, AC-29, AC-31은 완료와 취소, 수확물 인계가 한 번이다.

### 농업, 임업, 생산, 식사

`agriculture/agriculture.test.ts`. MVP에는 밭이 없다. 물, 제한 지형, 건물, 주문, 도로, 자연물, 중복 밭은 거절한다. 밭마다 예약 하나, 주민마다 예약 하나다. 농장에 배정된 인원이 익은 밭을 수확한다. 경작 1시간, 파종 1시간, 이틀에 익는다. 성장은 게임 시간이고 일시정지와 배속 차이를 무시한다. 산출물은 집기 전에 밭에 있고, 창고가 가득 차면 짐인 채로 기다린다. 수확 식량은 한 번만 입고되고 배고픈 주민이 먹는다. 산출물이 없어진 뒤에 같은 밭을 다시 심는다.

`agriculture/farm-range.test.ts`. 농장이 하나면 모든 밭을 맡고, 여러 곳이면 더 가까운 농장이 맡는다. 거리가 같으면 함께 맡는다.

`forestry/forestry.test.ts`. MVP에는 나무가 없다. 열린 땅이 아니면 거절한다. 심기는 옆 칸에서 되고, 성장은 남은 게임 분으로 이어진다. 바닥 목재는 집기 전에 총량에 넣지 않는다. 열매는 성숙 때 따고, 재생 중에는 벌목과 동시에 못 한다. 임업 작업 중 플레이어 이동은 거절한다. 창고가 모두 거절하면 목재는 총량 밖에 남는다.

`production/production.test.ts`. 카탈로그가 비면 MVP는 생산하지 않는다. 목재가 레시피에 부족하면 만들지 않는다. 운반 중 총량은 유지되고, 판자 하나가 생긴 뒤 입고해도 총량은 같다. 출력 버퍼가 가득 차면 멈추고, 비면 다시 한다. 시설 시계는 일꾼이 둘이어도 한 번이다. 배정된 주민만 생산한다.

`food/food.test.ts`. MVP는 식사 규칙이 없다. 더 가까운 음식을 먹고, 걷는 동안 총량은 그대로이며 도착 때 한 번 줄어든다. 마지막 단위는 앞선 id가 받는다. 재고가 그대로면 다시 찾지 않는다. 이미 짐을 든 주민은 식사를 시작하지 않는다. 23:00에 식사 걷기를 멈추고 밤에는 먹지 않는다. 굶주림 판정은 08:00 경계를 지날 때다. AC-33, AC-34는 사흘 미만의 배고픔이 식사 뒤 사라진다.

## 웹 게임 테스트

`apps/web-game`. 상태를 만들어 조회하거나, 순수 함수의 반환만 본다.

### 세션과 마을

`application/game-session.test.ts`. 화면이 보일 때만 흐르고, 숨은 시간은 따라잡지 않는다. 4배 프레임은 08:00에서 멈출 수 있다. 밤에는 고른 배속이 유지되고 08:00에 돌아온다. 밤에는 배속 변경이 거절된다. 배치, 도로, 목적지 명령은 시계를 밀지 않는다. 수확 짐은 입고 전까지 운반 조회에 있다.

`application/campaign.test.ts`. 섬마다 맵 크기와 stageId가 갈리고, 1스테이지 필수 목표 네 개가 붙는다.

`application/campaign-goals.test.ts`. 예약·취소는 목표에 안 넣고, 완공 후 해체해도 최초 기록이 남는다. 모닥불 조리가 성공한 뒤에만 굽기 수가 오르고 하루 한 번을 지킨다. 임시 농장·채석장 완공으로 2·3이 클리어된다. 재도전은 이번 누계만 되돌린다.

`application/campaign-progress.test.ts`. 첫 기록은 1만 열고, 클리어하면 다음 섬이 열린다. 손상 데이터와 저장 실패를 처리한다.

`packages/game-core/src/campaign/progress.test.ts`. 빈 목표는 자동 클리어하지 않는다. 9에서 10, 같은 틱 아사 우선, 노화 제외, 선택 목표 미완료, 클리어 뒤 결과 유지를 본다.

`presentation/campaign-panel.test.ts`. 진행도 패널 문구, `?` → 진행도 → 취소 순서, 마지막 섬의 다음 버튼 생략.

`application/town.test.ts`. 기본 스테이지로 플레이가 된다. 철거는 한 번만 적용되고, 재고가 있거나 이미 없는 선택은 통째로 거절한다. 밭 위 건설은 거절한다. 식재 예약을 지우면 걷기도 멈춘다. 순서 올리기는 id를 유지한다. 도로는 망치 작업 뒤에 칸마다 깔린다. 실내 수면은 숨고 야외 수면은 보인다.

`presentation/town-menu.test.ts`. 건설 메뉴 묶음, 벼와 당근은 카탈로그에 있을 때만 선택, 집 정원과 무주택, 마지막 건축소는 남김.

`presentation/road-route.test.ts`. 열린 땅에서는 긴 꺾임을 유지하고, 모서리가 막히면 다른 꺾임, 둘 다 건물을 지나면 둘레로 돌아간다.

`presentation/labor-panel.test.ts`. 노동 시설이 아니면 패널이 숨는다. 목표를 바꾸면 배정과 대기 인원, 대기열 순서가 조회와 같다. 한 주민을 두 시설에 넣지 않는다.

`infrastructure/frame-clock.test.ts`. 보이는 간격은 1초보다 길어도 유지한다. 숨은 시간은 기준 시각을 바꿔 버린다. 유한하지 않거나 음수인 표본은 적용하지 않는다.

### 화면 배치와 모델 선택

이 파일들은 메시를 렌더하지 않는다. 좌표, 라벨, 파트 목록, 더미 단계를 계산한다.

| 파일                           | 확인                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `grid-coordinates.test.ts`     | 동쪽은 +x, 북쪽은 +z, 마우스는 그 반대                                                                   |
| `map-camera.test.ts`           | 시작 각도, 90도 회전, 화면 비율, 우클릭 회전과 기울기, WASD, 한 바퀴를 더 돌지 않음                      |
| `world-layout.test.ts`         | 회전한 건물이 점유 칸 안, 선택 상태가 월드에 저장되지 않음, 주민은 칸 중심 사이, 도로는 이웃 도로만 연결 |
| `build-hud.test.ts`            | 문 방향 이름이 남쪽에서 시계 방향                                                                        |
| `crop-visual.test.ts`          | 빈 밭의 고랑, 파종 예약은 모래, 진행도에 따른 키, 수확 단위마다 토큰 하나                                |
| `tree-visual.test.ts`          | 진행도 0은 짧은 묘목, 성숙은 고정 높이, 열매는 딸 수 있을 때만                                           |
| `resource-hud.test.ts`         | MVP 자원 라벨과 수량, 새 자원은 0으로 한 줄                                                              |
| `stored-piles.test.ts`         | 자원마다 아이콘과 모델, 수량만큼 단위, 0이면 더미 제거, 시설마다 다른 더미                               |
| `stock/stock-stage.test.ts`    | 0은 숨김, 양수면 최소 한 단, 25·50·75% 경계, 최대 4단                                                    |
| `stock/slot-map.test.ts`       | `food`는 밀 더미, 다른 상자는 비움. 제재소 입력과 출력은 다른 더미                                       |
| `stock/building-stock.test.ts` | 예약은 더미에 보이면서 따로 보고, 다른 건물로 복사하지 않음                                              |
| `stock/transit-clock.test.ts`  | 24fps 문 시계. 35프레임에 102도, 64까지 유지, 80에 닫힘. 들어간 주민은 숨고 나오는 주민은 보임           |
| `resident-figure.test.ts`      | 어른 전에는 아이 모델, 이후에는 성별 모델                                                                |
| `resident-work.test.ts`        | 출근 게이트가 있고, 도구는 작업 중에만 선택                                                              |

`logic/production.test.ts`는 `calculateProduction(일꾼, 속도)`가 곱인지, 0인지, 음수면 `RangeError`인지만 본다. 제재소 시뮬레이션이 아니다.

### 개발 시나리오의 자동 테스트

각 파일은 해당 `*ScenarioStage()`로 `createPlay`한 뒤 MVP와 재고나 카탈로그가 섞이지 않는지 본다. 일부는 명령 한 번을 더 호출한다.

| 파일                                   | 추가 확인                                                                                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `agriculture-scenario.test.ts`         | 작물 정의가 MVP에 없음                                                                                                             |
| `food-scenario.test.ts`                | 음식 정의가 MVP에 없음                                                                                                             |
| `production-scenario.test.ts`          | 레시피가 시나리오에만 있음                                                                                                         |
| `construction-scenario.test.ts`        | 완공 전에 주문을 등록할 수 있음                                                                                                    |
| `gather-scenario.test.ts`              | MVP가 아니고 채집 목표를 올릴 수 있음                                                                                              |
| `labor-scenario.test.ts`               | MVP가 아니고 배정한 뒤 이동할 수 있음                                                                                              |
| `storage-reservation-scenario.test.ts` | 한 주민이 유일한 슬롯을 예약                                                                                                       |
| `forestry-scenario.test.ts`            | 시작 수량과 수종, 여러 날 열매, 다음 열매가 자라는 동안 벌목                                                                       |
| `showcase-village.test.ts`             | 낮의 배정 마을이 새 규칙 없이 열림                                                                                                 |
| `showcase-gallery.test.ts`             | 모델을 세우되 일을 배정하지 않음                                                                                                   |
| `showcase-resources.test.ts`           | 자원 외형을 세우되 일을 배정하지 않음                                                                                              |
| `showcase-work.test.ts`                | 남쪽 문으로 나가 일터에서 환복한 뒤 건설과 벌목                                                                                    |
| `showcase-morning.test.ts`             | 08:00의 10명, 밭을 심은 뒤에도 진행                                                                                                |
| `six-plan.test.ts`                     | 어른 작업복이 소품을 남기지 않음. 통나무 8개가 되감아도 유지                                                                       |
| `eight-plan.test.ts`                   | 1배는 프레임과 무관한 실제 초. 묘상마다 식물 하나. 채석 수량이 용량 안. 창고 전에는 채석이 멈춤                                    |
| `showcase-ten.test.ts`                 | 여섯 일터가 자정까지. AC-25는 프레임과 배속이 달라도 하루 결과가 같음. AC-07, AC-18, AC-27, AC-35는 세 대체 장면에서 실패가 관찰됨 |
| `long-run.test.ts`                     | 10번 스테이지를 1일, 7일, 30일로 보내고 배속과 나눈 진행의 통계가 같은지                                                           |

`harness/harness.test.ts`가 불러야 하는 판정은 아래다. registry와 gate가 없어 현재는 파일이 로드되지 않는다.

- 일반 게임과 프로덕션 빌드에서는 시나리오 게이트가 꺼진다.
- 없는 id는 도시를 시작하지 않는다.
- 시드 id가 중복되지 않는다.
- 묶인 채집 운반이 통과한다.
- FIFO는 대기가 생긴 뒤에만 통과하고, 대기 전에 창고를 비우면 통과하지 않는다.
- AC-26은 LIFE-001을 21:00, 23:00, 자정, 다음 아침에 본다.
- 집에서의 수면과 다음 근무 배정, 출생 하나, 노화 사망 하나, 원래 아이의 배정이 통과한다.
- 운반 id 둘을 하나의 생애로 보지 않는다.
- 호출자가 스냅샷을 바꿔도 이전 관찰이 남는다.
- 앞선 판정이 통과해도 순서가 닫히지 않는다.
- 든 적 없는 입고는 통과하지 않는다.
- 사용자를 기다리는 동안 제한 시간이 시작하지 않는다.
- 실패 기록에 기대와 실제 문장이 남는다.
- 리셋은 이전 실행을 버리고, 폐기된 러너는 무시한다.
- 끝난 기록은 게임이 계속 돌아도 바뀌지 않는다.
