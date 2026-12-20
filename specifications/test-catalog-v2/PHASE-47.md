# Phase 47 · 미연결 테스트 재집계와 재사용 연결

Phase 41 문서는 제목 529, 연결 257, 미연결 272였다. 이번 재집계는 `packages/game-core/src`, `apps/web-game/src`, `tests/`의 `it`/`test` 제목과 카탈로그 Assertion `file#testName`을 대조했다. `it.each` 제목은 호출 문자열 그대로 센다.

연결 작업 전 최신 수집은 제목 528, 연결 263, 미연결 265였다. 신규 cursor 시험과 Codex가 추가한 바인딩이 반영된 값이다. 문서의 272보다 최신 값을 우선한다.

연결 후 제목 528, 연결 281, 미연결 247이다. 이번에 새로 묶은 제목은 18개다. `it.each` 제목은 호출 문자열 그대로 센다. `logistics-closure.test.ts`의 `B08 harvest with initial load `와 `B09 felling with initial load `는 끝에 공백이 있어 기존 바인딩 제목과 문자열이 다르다. 같은 질문의 중복으로 분류하고 다시 묶지 않았다.

## 분류

미연결 247개는 모두 신규 TC가 아니다.

| 분류 | 대표 | 이번 조치 |
| --- | --- | --- |
| 중복 | `inbound-reservation.test.ts` 11, `tests/fg09-route.test.ts` 4, `fg07-production.test.ts` 3, `inbound-haul`·`inbound-scenarios`의 S/C 제목 | FG-09 A/D, ROUTE/BARRIER/TRANSIT, FG-07 CYCLE/STAY와 같은 질문이라 복제하지 않음 |
| 보조 | harness 15, time-slice, contract, presentation 계산, showcase 장면, long-run, perf | 개발·분할·표시 보조. 제품 요구 TC로 올리지 않음 |
| 재사용 | 아래 연결 목록과 남은 물류·농업·임업 제목 | 담당 FG가 관찰한 절만 연결 |
| 신규 필요 | 자동 재파종, 열매 현장 섭취, 행복도·피로, 화폐 부재 직접 시험 | 구현 또는 기획 뒤에 작성 |
| 다른 소유·보류 | death-relief는 이미 FG-05 소유. showcase-ten 4, eleven-plan 11, village-continuity 2, harness 15, FG-11·13·15·18·19·20 | 제안만. Codex 또는 보류 |

남은 미연결 파일별 수량:

| 파일 | 미연결 | 분류 |
| --- | ---: | --- |
| `logistics-closure.test.ts` | 16 | 중복. B08/B09 끝 공백 포함 |
| `harness.test.ts` | 15 | 보조. Codex |
| `time-slice.test.ts` | 13 | 보조 |
| `eleven-plan.test.ts` | 11 | Codex 마을 |
| `inbound-reservation.test.ts` | 11 | 중복. FG-09 A/D |
| `logistics-architecture.test.ts` | 10 | 재사용 후보. 기존 FIFO TC와 겹침 |
| `logistics.test.ts` | 10 | 재사용 후보. 정원·일시정지·접근 칸은 보류 |
| `job-units.test.ts` | 10 | 건설은 FG-04 제안. 생산은 FG-07 후보 |
| `transport.test.ts` | 8 | 재사용 후보. 기존 운반 TC와 겹치는 절이 있음 |
| `town.test.ts` | 7 | UI. Codex |
| `contract.test.ts` | 7 | 보조 |
| `schedule.test.ts` | 7 | FG-06 후보 |
| `logistics-diagnosis.test.ts` | 7 | 재사용 후보. 사망 회수는 기존 FG-09 |
| `logistics-compliance.test.ts` | 6 | 재사용 후보 |
| `detail/plan.test.ts` | 5 | 보조 |
| `logic/production.test.ts` | 5 | 보조. 곱셈 함수 |
| `stored-piles.test.ts` | 5 | 보조. 표시 |
| `movement.test.ts` | 5 | 보조·경로 |
| `eight-plan.test.ts` | 4 | Codex·보조 |
| `blueprint.test.ts` | 4 | Codex·보조 |
| `transit-clock.test.ts` | 4 | 보조. 표시 |
| `world-layout.test.ts` | 4 | 보조. 표시 |
| `showcase-ten.test.ts` | 4 | Codex 마을 |
| `town-menu.test.ts` | 4 | UI. 마지막 건축소 화면 가드 포함 |
| `forestry.test.ts` | 4 | 더미 인계·보유자 소실은 FG-09 후보. JSON 왕복은 FG-15 |
| `inbound-haul.test.ts` | 4 | 중복 |
| `fg09-phase10.test.ts` | 4 | 중복. 템플릿 제목 |
| `fg09-route.test.ts` | 4 | 중복. ROUTE/BARRIER/TRANSIT |
| `frame-clock.test.ts` | 3 | 보조. 시간 |
| `map-camera.test.ts` | 3 | UR-16-004 DEFERRED |
| `road-route.test.ts` | 3 | 보조. 표시 |
| `legacy-global.test.ts` | 3 | 보조 |
| `session.test.ts` | 3 | FG-06 후보 |
| `inbound-scenarios.test.ts` | 3 | 중복 |
| `door.test.ts` | 3 | 보조 |
| `fg07-production.test.ts` | 3 | 중복. CYCLE/STAY |
| `game-session.test.ts` | 2 | Codex·세션 |
| `agriculture.test.ts` | 2 | JSON 왕복은 FG-15. 채집 점유는 FG-09 후보 |
| `perf-baseline.test.ts` | 2 | 보조 |
| `food.test.ts` | 2 | 기아 3건은 FG-05. 남은 2건은 운반·분할 |
| `fg02-detour.test.ts` | 2 | FG-02 후보 |
| `village-continuity.test.ts` | 2 | Codex 마을 |
| 나머지 1건 파일 | 13 | 개발 장면·플랫폼·장기 |

## 이번에 연결한 재사용 시험

| TC | 시험 | 소유 |
| --- | --- | --- |
| CASE-FG09-SOURCE-HOLD | keeps unharvested sources out of city holdings until a resident is carrying them | FG-09 |
| CASE-FG09-SLOT-REUSE | reuses the slot that already holds the resource | FG-09 |
| CASE-FG09-FULL-RESUME | does not pick up when storage is full and resumes after space returns | FG-09 |
| CASE-FG09-NEAR-STORE | delivers to the nearer eligible storage | FG-09 |
| CASE-FG09-ONE-PLACE | acquires a gather load once and keeps it in one place until deposit | FG-09 |
| CASE-FG09-HARVEST-WAIT | waits with the load when storage is full and uses another warehouse | FG-09 |
| CASE-FG09-HARVEST-RETRY | retries a deposit after every warehouse rejects the load | FG-09 |
| CASE-FG09-FELL-REJECT | keeps wood outside the total when every warehouse rejects the load | FG-09 |
| CASE-FG08-TREE-VISUAL | tree-visual 2건 | FG-08 |
| CASE-FG10-HARVEST-MEAL | stores harvested food once and lets a hungry resident eat it | FG-10 |
| CASE-FG10-HUNGRY-HAUL | 임업 배고픈 운반 3건 | FG-10 |

`town-menu.test.ts`의 `keeps the last builders workshop`는 UI 가드다. FG-04 코어 TC와 별개로 남겼다.

## 소유 범위 밖 제안

- `death-relief.test.ts`, `showcase-ten.test.ts`, `eleven-plan.test.ts`, `village-continuity.test.ts`, `harness.test.ts`는 Codex 연결 대상이다. death-relief는 CASE-FG05-DEATH-RELIEF가 이미 소유한다.
- 건설 UI와 FG-04 카탈로그는 이 단계에서 바꾸지 않았다.
- 남은 `logistics.test.ts` 제목 중 정원·일시정지·접근 칸은 기존 FG-09 TC와 겹치는 절이 있어 추가 연결을 보류했다.

통과는 요구 충족이 아니다. FULL은 없다.
