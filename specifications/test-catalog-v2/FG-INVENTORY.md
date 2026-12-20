# 전체 FG 테스트 현황

> Phase 94~99 이후 FG-13은 설정 요구 두 건만 예외로 연결했다. [26개 TC와 43개 시험](fg-13/COVERAGE-REVIEW.md) 외 FG-13 범위는 보류다. 아래 조사 시점의 수량은 이력으로 유지한다.

> [Phase 81](PHASE-81.md) · 12 FG, 273 TC, 373 바인딩, 269 PASS, 4 NOT_RUN. FG-04에 1개, FG-14에 2개 추가했다. 아래는 이전 단계 기록이다.

## Phase 67~80 재집계

최신 카탈로그 수량은 이 절이 우선한다. 상세는 [PHASE-67-80.md](PHASE-67-80.md).

| FG | 소유 TC | 바인딩 | PASS | NOT_RUN |
| --- | ---: | ---: | ---: | --- |
| 01 | 35 | 40 | 34 | CASE-FG01-HUD |
| 02 | 7 | 7 | 6 | CASE-FG02-SCENERY |
| 03 | 17 | 21 | 17 | — |
| 04 | 30 | 38 | 29 | CASE-FG04-UI-ORDER |
| 05 | 14 | 20 | 14 | — |
| 06 | 16 | 18 | 16 | — |
| 07 | 35 | 37 | 35 | — |
| 08 | 23 | 50 | 23 | — |
| 09 | 68 | 81 | 68 | — |
| 10 | 13 | 30 | 13 | — |
| 14 | 6 | 21 | 5 | CASE-FG14-SLEEP |
| 16 | 6 | 7 | 6 | — |
| 합계 | 270 | 370 | 266 | 4 |

FULL은 없다. 아래 Phase 53 표는 당시 기록이다.

## Phase 53 재집계

아래 Phase 15 표의 이관 수량은 당시 기록이다. 최신 카탈로그 수량은 이 절이 우선한다. 작업 시작 기준은 TC 234, PASS 230, 미실행 4, 바인딩 317이었다. Codex Phase 38~48 뒤 최신 기준은 TC 239, 바인딩 327, PASS 235, 미실행 4였다. Cursor Phase 45·47·49·51·53 뒤:

| FG | 소유 TC | 바인딩 | PASS | NOT_RUN |
| --- | ---: | ---: | ---: | --- |
| 01 | 35 | 40 | 34 | CASE-FG01-HUD |
| 02 | 7 | 7 | 6 | CASE-FG02-SCENERY |
| 03 | 15 | 19 | 15 | — |
| 04 | 25 | 30 | 24 | CASE-FG04-UI-ORDER |
| 05 | 13 | 18 | 13 | — |
| 06 | 14 | 16 | 14 | — |
| 07 | 35 | 37 | 35 | — |
| 08 | 18 | 40 | 18 | — |
| 09 | 68 | 81 | 68 | — |
| 10 | 13 | 30 | 13 | — |
| 14 | 5 | 20 | 4 | CASE-FG14-SLEEP |
| 16 | 6 | 7 | 6 | — |
| 합계 | 254 | 345 | 250 | 4 |

미연결 테스트 제목은 247이다. FULL은 없다. 상세는 [PHASE-53.md](PHASE-53.md).

Phase 15 조사. 카탈로그를 새로 만들거나 이관하지 않았다. 다음 단계가 FG-04라면 이 문서의 Phase 16 절차만 따르면 된다.

수량은 2026-12-19에 `generated/traceability.json`과 소스 검색으로 센 것이다. 요구사항 본문을 이 조사에서 바꾸지 않았다.

- F, UR, SR은 추적 그래프의 활성 노드다. UR 수는 철회를 빼지 않은 활성 UR이다. 철회 UR은 FG-14에 1개, FG-15에 3개이고 다른 FG는 0개다. 활성 F 90, 활성 UR 235, 철회 UR 4, 활성 SR 111은 그래프 통계와 같다.
- CORE와 DEFERRED는 요구의 우선순위다. 검증 범위의 FULL이나 실행 PASS가 아니다.
- 문서 TC와 `it`/`test` 호출 수를 더하지 않는다. 호출 수는 테스트 함수다. 한 함수가 여러 요구와 여러 FG를 건드릴 수 있다. 폴더 귀속은 파일 위치이지 배타적 소유가 아니다.
- 문서 TC 열은 `specifications/07-test-cases`의 시나리오별 신규 TC다. README의 합은 신규 99, FG-09 고유 ID 52, P1.5 21이다. 표 행을 다시 세면 신규 파일 99행, `fg-09-inbound-storage.md`는 59행이지만 고유 ID는 52개다. 같은 시나리오가 여러 FG에 걸치면 한 FG의 개수로 확정하지 않았다.
- 정식 v2 카탈로그는 `fg-01`, `fg-02`, `fg-03`, `fg-04`, `fg-05`, `fg-06`, `fg-07`, `fg-08`, `fg-09`, `fg-10`, `fg-14`, `fg-16`다. `examples`는 공식 FG가 아니다. 아래 표의 자동 테스트 개수는 Phase 15 조사 수치이고, 이관 결과는 각 카탈로그 README가 우선한다.

## 현황

| FG | 이름 | F | UR | SR | CORE | DEFERRED | 문서 TC | 자동 테스트 | 재사용 Seed | 구현 | 난이도 | 순서 | 함께 볼 FG |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FG-01 | 시간 관리 | 5 | 8 | 7 | UR 7, SR 7 | UR 1 | SCN-01-02 신규 6. 다른 시나리오와 공유 | `time/` `it` 21, 파일 2. 플랫폼 테스트 포함 | 전용 월드 Seed 없음 | Codex Phase 38. 최신 TC 35, 바인딩 40, 통과 34, 수동 미실행 1. FULL 없음 | — | 완료 | FG-06, FG-15 |
| FG-02 | 월드 관리 | 5 | 7 | 3 | UR 5, SR 3 | UR 2 | SCN-01-03 신규 4는 FG-16과 공유 | `world/` `it` 13, 파일 2. 주민 이동 `resident/` `it` 11은 경로 규칙 | 하네스 `SEED-WORLD-001`. 카탈로그 `SEED-FG02-DETOUR` | Phase 21 이관. 최신 TC 7, 통과 6, 수동 미실행 1. 범위는 [COVERAGE-REVIEW](fg-02/COVERAGE-REVIEW.md). FULL 없음 | — | 완료 | FG-04, FG-09, FG-16 |
| FG-03 | 자원 관리 | 5 | 10 | 5 | UR 9, SR 5 | UR 1 | 입고 시나리오에 재고 조건이 섞여 있음. 단독 신규 TC 수를 확정하지 않음 | `economy/` `it` 29, 파일 3 | FG-09 월드 검사가 재고 조회를 사용. 카탈로그 월드 Seed 없음 | Phase 45. 최신 TC 15, 바인딩 19, 자동 통과 15. ALLOW·VOLUME·MIX v2가 UR-09-003·014·015·016을 추가 참조한다. 범위는 [COVERAGE-REVIEW](fg-03/COVERAGE-REVIEW.md). FULL 없음 | — | 완료 | FG-07, FG-09 |
| FG-04 | 건설 관리 | 6 | 25 | 8 | UR 25, SR 8 | 없음 | SCN-02-02 신규 5, SCN-02-03 신규 3 | `construction/` `it` 13. 프론트 `construction-scenario.test.ts` `it` 1. `build-hud.test.ts`는 UI | 개발 장면 `construction-scenario`. 카탈로그 월드 Seed 없음 | Codex Phase 48. 최신 TC 25, 바인딩 30, 통과 24, 수동 미실행 1. CASE-FG04-LAST-WORKSHOP이 마지막 건축소 코어 거부를 본다. FG-04 카탈로그는 이 단계에서 바꾸지 않음 | — | 완료 | FG-09, FG-02, FG-06 |
| FG-05 | 인구 관리 | 5 | 13 | 7 | UR 13, SR 7 | 없음 | SCN-03-06 신규 3, SCN-03-07 신규 3. P1.5 21은 FG-10과 공유 | `population/` `it` 10 | `SEED-POP-001`. 카탈로그 월드 Seed 없음 | Codex Phase 40. 최신 TC 13, 바인딩 18, 자동 통과 13. CASE-FG05-DEATH-RELIEF가 UR-05-008과 SR-05-007을 본다. FULL 없음 | — | 완료 | FG-06, FG-10, FG-09 |
| FG-06 | 노동 관리 | 5 | 17 | 6 | UR 16, SR 6 | UR 1 | SCN-02-01 신규 4 | `labor/` `it` 19, 파일 2. `labor-scenario.test.ts` `it` 1 | 노동 개발 장면. 카탈로그 월드 Seed 없음 | Phase 26 이관. 최신 TC 14, 자동 통과 14. 범위는 [COVERAGE-REVIEW](fg-06/COVERAGE-REVIEW.md). FULL 없음 | — | 완료 | FG-07, FG-09, FG-04 |
| FG-07 | 생산 관리 | 5 | 11 | 4 | UR 11, SR 4 | 없음 | SCN-03-01 신규 3 | `production/` `it` 15. 프론트 `logic/production.test.ts` `it` 5, `production-scenario.test.ts` `it` 1. 채석 `job-units.test.ts` 1 | 생산 개발 장면. 카탈로그 `SEED-FG07-CYCLE`, `SEED-FG07-STAY` | Phase 45. 최신 TC 35, 바인딩 37, 자동 통과 35. CASE-FG07-HAUL v2가 UR-09-011을 추가 참조한다. 범위는 [COVERAGE-REVIEW](fg-07/COVERAGE-REVIEW.md). FULL 없음 | — | 완료 | FG-09, FG-03, FG-06 |
| FG-08 | 농업 및 임업 | 5 | 12 | 3 | UR 12, SR 3 | 없음 | SCN-03-02 신규 2, SCN-03-03 신규 3 | `agriculture/` `it` 18, `forestry/` `it` 18. 각 개발 장면 `it` 1, 임업 장면은 `it` 2 | 농업·임업 개발 장면 | Phase 51. 최신 TC 18, 바인딩 40, 자동 통과 18. RESOW, FULL-GROW, FRUIT-FELL, TREE-VISUAL을 추가했다. 자동 재파종과 열매 현장 섭취는 남음. FULL 없음 | — | 완료 | FG-09, FG-07 |
| FG-09 | 물류 관리 | 5 | 23 | 17 | UR 21, SR 17 | UR 2 | 고유 문서 ID 52. 표 행 59. 시나리오 신규 9는 SCN-02-04~07이며 FG-03·07과 겹침 | `logistics/` `it` 68, 파일 7. `tests/fg09-*.test.ts`는 `it`/`test` 11과 `it.each` 1 | 카탈로그 `SEED-FG09-*`. 하네스 `SEED-LOG-001`, `SEED-LOG-002`. 저장 예약 개발 장면 | Phase 45·47·49. 최신 TC 68, 바인딩 81, 자동 통과 68. 직접 연결이 없던 UR 11건은 관찰한 절만 PARTIAL로 연결했다. 범위는 [COVERAGE-REVIEW](fg-09/COVERAGE-REVIEW.md). FULL 없음 | — | 완료 | FG-04, FG-07, FG-10, FG-03 |
| FG-10 | 주민 욕구 관리 | 5 | 18 | 10 | UR 17, SR 10 | UR 1 | SCN-03-04 신규 4, SCN-03-05 신규 4, SCN-04-01 신규 3. P1.5 21은 FG-05·06과 공유 | `food/` `it` 17, `housing/` `it` 10. 식사·수면 개발 장면과 그래픽 테스트가 따로 있음 | `SEED-HOU-001`, `SEED-LIFE-001`, `SEED-SLEEP-*`, `SEED-AUTO-*`. 카탈로그 월드 Seed 없음 | Phase 45·47. 최신 TC 13, 바인딩 30, 자동 통과 13. NEAR v2가 UR-09-017을 추가 참조하고 HARVEST-MEAL, HUNGRY-HAUL을 추가했다. FULL 없음 | — | 완료 | FG-09, FG-05, FG-06 |
| FG-11 | 도시 환경 관리 | 6 | 14 | 6 | UR 13, SR 6 | UR 1 | SCN-04-02 신규 3 | 이 이름으로 묶을 코어 테스트 파일을 찾지 못함 | 없음 | 구현 범위를 확인하지 못함. 완료로 적지 않음 | 상 | 12 | FG-02, FG-16 |
| FG-13 | 게임 진행 관리 | 6 | 17 | 5 | UR 15, SR 5 | UR 2 | SCN-06-01 신규 2, SCN-06-05 신규 3은 FG-15와 공유 | 전용 코어 폴더 없음 | 없음 | 미구현에 가깝다. 단정하지 않고 전용 테스트를 찾지 못한 것으로 둔다 | 상 | 13 | FG-15, FG-18 |
| FG-14 | 게임 정보 제공 | 5 | 9 | 6 | UR 8, SR 6 | UR 1 | 정보 표시는 SCN-05-06 신규 2와 겹쳐 FG-20과 공유. 단독 수를 확정하지 않음 | `presentation/stock` 등 HUD 테스트가 있음. FG-14 전용 함수 수를 확정하지 않음 | 없음 | Phase 33 이관. 최신 TC 5, 통과 4, 수동 미실행 1. 범위는 [COVERAGE-REVIEW](fg-14/COVERAGE-REVIEW.md). FULL 없음. 활성 UR은 UR-14-010을 포함한다 | — | 완료 | FG-16, FG-03 |
| FG-15 | 게임 상태 관리 | 6 | 8 | 8 | UR 8, SR 8 | 없음 | SCN-06-02~04 신규 9 | `behavior/session.test.ts`가 세션 쪽에 있음. 이 파일의 호출만으로 FG 전체를 세지 않음 | 없음 | 세션 테스트가 있음. 저장 포맷 전체의 완료 여부는 모름 | 상 | 11 | FG-01, FG-13 |
| FG-16 | 카메라 및 조작 | 5 | 7 | 2 | UR 4, SR 2 | UR 3 | SCN-01-03 신규 4는 FG-02와 공유 | `map-camera`, `grid-coordinates`, `world-layout` 등 프레젠테이션 테스트. 합산 수를 FG 소유로 확정하지 않음 | 없음 | Codex Phase 42. 최신 TC 6, 바인딩 7, 자동 통과 6. FULL 없음 | — | 완료 | FG-02, FG-14 |
| FG-18 | 도시 확장 관리 | 3 | 7 | 0 | 없음 | UR 7 | 현재 신규 TC 표에 없음 | 없음 | 없음 | 장기 범위. 활성 SR 없음 | 상 | 보류 | FG-13, FG-19 |
| FG-19 | 도시 간 연결 관리 | 4 | 12 | 0 | 없음 | UR 12 | 현재 신규 TC 표에 없음. UR-09-007·008이 여기를 가리킴 | `work/transport.test.ts`는 도시 내부 운반에 가깝다. 도시 간 운송 테스트로 세지 않음 | 없음 | 장기 범위. 활성 SR 없음 | 상 | 보류 | FG-09, FG-18 |
| FG-20 | 직업 숙련 | 4 | 18 | 15 | UR 16, SR 15 | UR 2 | SCN-05-01~06 신규 16 | `behavior/time-slice.test.ts` 등이 시간 분할을 본다. 숙련 전용 폴더의 함수 수를 확정하지 못함 | 없음 | 요구는 많고 전용 구현 테스트는 얇다. 부분 이하 | 상 | 14 | FG-06, FG-14 |

자동 테스트 합계를 만들지 않는다. `packages/game-core/src`는 파일 32개, 줄 시작 `it`/`test` 314개다. `apps/web-game/src`는 파일 42개, 138개다. `tests/`는 파일 4개에서 줄 시작 호출 14개와 `it.each` 1개다. 이 합은 FG 행의 합과 같지 않다.

결함 기록은 v2에서 FG-09의 DEF-FG09-BUFFER, DEF-FG09-HANDOFF, DEF-FG09-CAPACITY와 examples의 샘플 2건이다. 그 밖 별도의 결함 원장은 찾지 못했다. `07-test-cases/execution-record.md`는 결과 기록 안내다.

## 공통 실행기

지금 구조로 바로 쓸 수 있는 것:

- Vitest. 케이스 바인딩에 실제 파일과 테스트 제목을 한 건으로 적으면 FG마다 어댑터 없이 실행된다. FG-04의 `construction.test.ts`가 이 경우다.
- 수동 판정. 화면 품질과 조작감은 MANUAL로 남고 NOT_RUN이다. strict 통과 조건에 넣지 않는다.
- 예제 카탈로그의 월드 표본, 보행 표본, 장면 소켓 검사. 공식 FG 결과가 아니다.
- 요구 ID는 다른 FG 것을 한 케이스에 적을 수 있다. F01이 UR-10과 SR-09를 함께 가리키는 것이 그 예다. 이것은 연결이지 다른 카탈로그의 Seed를 가져오는 기능이 아니다.

확장이 필요한 것:

- `WORLD_CHECK`의 checkId는 FG-09 운반 어댑터와 `fg09-hauls.mjs`에 있다. 다른 FG의 월드 검사는 그 모듈을 재사용하지 않고 `fg-NN-adapter.mjs`를 새로 둔다.
- 브라우저 UI 테스트는 카탈로그 실행기가 띄우지 않는다. Vitest로 이미 도는 프레젠테이션 테스트만 제목 바인딩이 된다.
- 그래픽 자연스러움은 장면 소켓 검사 밖이다. SCENE_BINDING은 소유 관계만 본다.
- 여러 FG가 한 시뮬레이션에 있을 때는 한 카탈로그가 주 소유자가 되고, 다른 FG 요구는 requirements에 적는다. 카탈로그 사이 Seed 참조는 표준이 금지한다.
- 개발 하네스 Seed는 `?scenario=`로 돌아간다. 카탈로그 실행기가 이 레지스트리를 자동으로 읽지는 않는다. 이관할 때 필요한 Seed만 그 FG의 `seeds.json`으로 정의한다.

이번 단계의 설계 결론은 다음 한 줄이다. 코어 단위 테스트의 이관은 Vitest 바인딩으로 시작하고, 월드 시뮬레이션이나 UI 구동이 필요할 때만 어댑터를 추가한다.

## Phase 16 후보

정식 카탈로그는 아직 만들지 않는다. 후보는 세 개다. 첫 이관은 FG-04가 맞다.

### FG-04 건설

적합하다.

- 자동 테스트 13개가 이미 주문, 자재 운반, 총보유량, 일시정지, 저장소 완공 전 입고 거부를 본다. 제목 바인딩으로 재사용할 수 있다.
- UR 25, SR 8이 모두 CORE라 장기 항목을 빼는 판단이 없다. 문장 수는 많아 전체를 한 번에 이관하지 않는다.
- FG-09의 UR-09-013과 저장소 운영이 건설 완료에 의존한다. 건설 테스트가 그 경계의 코어 쪽을 이미 실행한다.
- 개발 장면이 하나 있다. 카탈로그 월드 Seed는 새로 필요할 수 있으나 첫 배치는 Vitest만으로 된다.
- 공통 실행기의 Vitest 경로를 두 번째 FG로 검증한다. 운반 어댑터를 복사할 필요가 없다.
- 작업량은 첫 배치를 저장소 완공과 자재 운반 테스트로 제한하면 중간이다. 도로, 철거, 배치 UI까지 첫 배치에 넣으면 크다.

한계는 사용자 지시 UI와 코어 `ordered()`가 같은 요구인지 아직 정하지 않은 점이다. UR-09-013 전체를 이 테스트에 FULL로 연결하지 않는다.

### FG-07 생산

Phase 20에서 이관하고 Phase 20.5에서 재개, 원료 수량, 열매 목록을 보강했다. 최신 TC 20개, Seed 2개, Assertion 21개, 자동 통과 20개, 보고된 결함 `DEF-FG07-FRUIT` 1개다. 산출물 운반 경로의 소유는 FG-09에 두었고, `CASE-FG07-HAUL`만 `SR-09-003`을 추가 참조한다. 게임 시간 표본은 `SEED-FG07-CYCLE`과 `SEED-FG07-STAY`다. 상세는 [fg-07/COVERAGE-REVIEW.md](fg-07/COVERAGE-REVIEW.md).

### FG-02 월드

Phase 21에서 이관했다. 최신 TC 7개, Seed 1개, Assertion 7개, 자동 통과 6개, 수동 미실행 `CASE-FG02-SCENERY` 1개다. 배치 거부와 도로 없는 통행은 FG-04가 소유하고, 운반 중 장벽은 `CASE-FG09-BARRIER` v2가 `UR-02-005`를 추가 참조한다. 상세는 [fg-02/COVERAGE-REVIEW.md](fg-02/COVERAGE-REVIEW.md).

### FG-01 시간

Phase 23에서 이관했다. 최신 TC 26개, Seed 0개, Assertion 31개, 자동 통과 25개, 수동 미실행 `CASE-FG01-HUD` 1개, 결함 0개다. 수면 중 자동 4배속은 확정된 기능이라 `DEF-FG01-NIGHT`는 제거했다. 생산 정지와 건설 배속은 각각 FG-07과 FG-04가 소유하므로 후보로만 적었다. 상세는 [fg-01/COVERAGE-REVIEW.md](fg-01/COVERAGE-REVIEW.md).

### FG-05 인구

Phase 27에서 이관했다. 최신 TC 12개, Seed 0개, Assertion 14개, 자동 통과 12개, 결함 0개다. 상세는 [fg-05/COVERAGE-REVIEW.md](fg-05/COVERAGE-REVIEW.md).

### FG-06 노동

Phase 26에서 이관했다. 최신 TC 14개, Seed 0개, Assertion 16개, 자동 통과 14개, 결함 0개다. 직업별 shift의 생산 정지는 `CASE-FG01-MILL`이 소유한다. 상세는 [fg-06/COVERAGE-REVIEW.md](fg-06/COVERAGE-REVIEW.md).

### FG-03 자원

Phase 25에서 이관했다. 최신 TC 15개, Seed 0개, Assertion 19개, 자동 통과 15개, 결함 0개다. 슬롯 예약 11개는 FG-09 후보로 남겼다. 상세는 [fg-03/COVERAGE-REVIEW.md](fg-03/COVERAGE-REVIEW.md).

FG-10은 Phase 29에서 이관했다. 식사 장소 우선순위와 나무 열매 섭취는 미정·미구현이라 기대값을 새로 만들지 않았다. FG-16은 Phase 31, FG-14는 Phase 33에서 이관했다. FG-08은 Phase 37에서 이관했다. 열매 현장 섭취와 임업소 화면 지시는 미구현·미정이라 기대값을 새로 만들지 않았다. FG-18과 FG-19는 DEFERRED이고 활성 SR이 없다.

## Phase 35 연결 검토

Phase 29·31·33에서 만든 세 카탈로그만 다시 읽었다. 다른 FG의 cases, results, HANDOFF는 고치지 않았다.

소유 TC는 FG-10 11, FG-16 5, FG-14 5다. 같은 Vitest 제목을 두 FG가 소유한 경우는 없다. `food.test.ts`의 기아 3건은 FG-05가 계속 소유한다. `CASE-FG09-F01` v3은 UR-10-019와 SR-10-002를 외부 참조한다. 그 시험이 본 것은 운반·회수 식량이 한 틱 동안 먹히지 않는 절이다. FG-10 CARRY는 짐 든 주민이 식사를 시작하지 않는 절이다. 둘을 한 TC로 합치지 않았다.

FG-01 HUD, FG-02 경관, FG-04 주문 UI, 11번 마을, 사망 뒤 노동 검증은 복제하지 않았다. FG-06 노동 패널과 FG-05 인구 합계도 그대로 두었다.

연결이 비어 있는 CORE 요구는 FG-10의 행복도·피로·여가, FG-14의 인구·배고픔·노동 요약과 알림, FG-16의 실제 확대·축소 입력과 카메라 동작의 시간 불변이다. 직접 근거가 없어 TC를 만들지 않았다. `CASE-FG14-SLEEP`는 수동 미실행이다.

`--all --strict`는 기록 없이 실행했고 결과 파일 해시는 그대로다. 종료 코드 1이다. 이번 세 FG는 FG-10 11 통과, FG-16 5 통과, FG-14 4 통과와 `CASE-FG14-SLEEP` 미실행이다. 기존 수동 미실행 `CASE-FG01-HUD`, `CASE-FG02-SCENERY`, `CASE-FG04-UI-ORDER`도 그대로다. `CASE-FG09-R02`는 현재 작업 트리에서 회수 재입고와 회수 순서가 실패한다. 마지막 저장 결과는 2026-12-19 02:55의 PASS다. FG-09 파일과 코어는 이 단계에서 고치지 않았다.

## Phase 16을 시작할 때

사용자 승인 뒤에 FG-04만 만든다.

1. 빈 폴더에만 `cases.json`, `seeds.json`, `assertions.json`, `defects.json`, `results.json`을 둔다. 일괄 생성하지 않는다.
2. 첫 TC는 기존 Vitest 제목을 그대로 바인딩한다. 우선 `activates storage only after the storage order is completed`와 자재 운반 중 총보유량을 유지하는 테스트다.
3. coverage는 PARTIAL로 시작하고 scope에 그 테스트가 실제로 보는 문장만 적는다. 자식 통과율로 FULL을 만들지 않는다.
4. UR-09-013을 FG-04 케이스에 적을 때는 완공 전 저장 거부처럼 테스트가 본 절만 PARTIAL로 적는다. 사용자 화면 지시는 별도 TC가 생기기 전에는 연결하지 않는다.
5. `fg-09` 파일은 복사하거나 고치지 않는다. 실행은 `node tools/specification/catalog-v2/run.mjs fg-04 --strict`와 기존 `fg-09 --strict`를 각각 한다.
6. 월드 검사가 필요해지기 전에는 `fg-04-adapter.mjs`를 만들지 않는다.

## 결정이 필요한 것

- Phase 16 대상을 FG-04로 확정하는지.
- UR-09-013의 사용자 지시를 코어 주문 테스트로 볼지, UI TC를 따로 둘지.
- UR-09-005, SR-09-001, SR-09-004의 신규 TC를 FG-04 이관과 같이 할지, FG-09에 나중에 추가할지.
- 사망이 아닌 운반 종료의 위치와, 시설·저장소 식사 우선순위를 정하기 전에는 해당 문장을 테스트로 닫지 않는다.
