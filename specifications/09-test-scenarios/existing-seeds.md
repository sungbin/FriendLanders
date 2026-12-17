# 기존 MVP Seed 재사용

MVP `09-test-scenarios/README.md`의 4개 Seed를 이관 대상으로 유지한다. 실제 main 코드에는 아직 통합하지 않았다. 과거 MVP의 브라우저 결과 및 TC Pass는 main 결과가 아니다.

| 기존 Seed ID | 연결 시나리오        | 관찰 및 제한                                                                                       | 기존 TC 참고                                           |
| ------------ | -------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| SEED-LOG-001 | SCN-02-04            | 기존 MVP: 예약→접근→채집→carry→창고→입고 및 해제. P2-01에서 버퍼행·창고행 분리 및 새 판정으로 개정 | TC-A01 (예약 일부)                                     |
| SEED-LOG-002 | SCN-02-05            | 두 대기 작업 FIFO; 조작 전 실제 대기 필요. P2-01에서 이미 버퍼 적재된 산출물의 창고행 대기로 개정  | TC-A02, TC-S05 (일부)                                  |
| SEED-HOU-001 | SCN-03-05            | 배정, 접근 칸 idle+sleep 단계, 다음 근무, 배정 유지; 실제 귀가 미검증                              | 기존 UR-10-006/007 힌트                                |
| SEED-POP-001 | SCN-03-06, SCN-03-07 | 출생→성인, 아이 노동 제한, 성인 배정, 노화 사망                                                    | 기존 UR-17 힌트는 철회 ID 영역; 현행 SR-05/06으로 검토 |

## 이관 후 실행 방법

- 개발 앱 `pnpm dev` 후 Vite 출력 주소 사용. 기존 `http://localhost:5173/?scenario=list`, `?scenario=SEED-LOG-001` 등은 통합 후 확인할 예상 URL이다.
- 알 수 없는 ID는 오류; 프로덕션 빌드는 테스트 상태를 만들지 않아야 한다.
- LOG-001은 대상 노동자 1명을 setup에서 지정 후 Resume. LOG-002는 두 대기 상태가 보인 후 `Free one stored unit` 조작. 먼저 공간을 비우면 UNOBSERVABLE.
- 기존 `?forestryScenario=1` 등 별도 개발 장면은 그대로 유지한다.

## Seed 추가 기준

실제 구현 직전에 필요한 시나리오에 대해서만 기존 `apps/web-game/src/dev/harness/seeds`에 정의를 추가한다. `createStage`, 필요한 기존 Core 명령의 `setup`, 식별자 기반 `bind`, 명시적 `completion.met`, Assertion 종류와 제한 시간, `registry.ts`, `harness.test.ts`의 정상/오판 방지 케이스를 재사용한다. 모든 시나리오를 Seed로 만들지 않는다. 자세한 실행 계약은 [Harness 아키텍처](../06-architecture/test-scenario-architecture.md) 참조.

기존 FG-09 TC 원문은 07 단계에서 현행 요구사항 및 실제 코드와 비교하여 ID와 역사 증거를 보존한다. 기존 참고 연결은 해당 TC 하나가 시나리오 전체를 증명한다는 뜻이 아니다. 이번 단계에서 TC 상태나 코드를 수정하지 않는다.

시설 버퍼 도입 전 LOG-001/002의 통과는 이전 정책의 부분 회귀 증거로만 기록한다. P2-01에서 같은 Seed ID와 기존 Runner를 활용해 실제 버퍼 상태 및 창고행 FIFO를 검증한다.

## P1.5 생활 Seed

`SEED-LIFE-001`, `SEED-AUTO-001`~`006`, `SEED-SLEEP-001`~`009`는 registry 맨 뒤에 추가한다. 앞의 네 ID 순서는 유지한다. 각 Seed의 fixture 검사는 현재 Core가 읽는 인원, 나이, 주택, 배정, 시각만 본다. 행동 검사는 활동, 실내·야외 수면, 표시, Picking, 애니메이션이 관찰값에 없으므로 BLOCKED다. 시계의 sleep 단계로 통과시키지 않는다.
