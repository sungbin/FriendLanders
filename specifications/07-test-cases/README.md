# 07. Test Cases — 시나리오 기반 검증 명세

상태: Draft / 미실행. 작업 순서는 06 Architecture → 09 Test Scenarios → 07 Test Cases → 08 Implementation Plan이다. 시설 버퍼 개정분은 관련 기존 ID를 유지하고 4개 TC를 추가한다. 이전 정책의 실행 증거와 개정된 기대 결과를 구분한다.

## 선택한 작성 수준

실행 가능한 JSON/YAML Seed를 미리 정의하지 않는다. 아직 확정되지 않은 `GameState`, 업무 계측, 저장 포맷에 테스트 정의가 결합될 위험이 크다. 대신 각 SCN에 공통 논리 Seed recipe(`FIX-xx-yy`)를 두고 개별 TC의 Condition(Given/When) → Expected Output(Then)을 기록한다. 구체 숫자는 테스트 데이터이며 제품 밸런스가 아니다. Core 테스트에 브라우저 Seed를 강제하지 않는다. 기존 Seed는 구현 이관 후 부분 회귀로 재사용한다.

- 신규 TC 99개, 기존 FG-09 TC 52개, 시나리오 33개, 논리 recipe 33개. 모든 신규/이관 TC는 Not Run. 기존 MVP Pass는 역사 증거다.
- 신규 ID `TC-SCN-xx-yy-nn`은 시나리오와 연결되며 기존 `TC-A01` 등 및 기술 제약 `TC-001`과 충돌하지 않는다. 재사용 TC ID는 그대로 유지한다.
- 각 TC의 Condition은 공통 recipe의 독립 변형에서 실행한다. 전 TC 결과를 넘기지 않는다. 테스트 데이터 생성은 허용하나 제품 동작의 증명은 실제 Core 명령/시간/조회 경로로 한다. 임의 불가능 상태로 정상 경로를 대신하지 않는다.
- 기존 테스트를 구현할 때 실제 동일 범위가 있으면 해당 TC에 연결한다. 새 파일/테스트 개수를 맞추기 위해 중복 구현하지 않는다. 여러 condition 변형은 parameterized test 가능.
- 미확정 정책은 BLOCKED로 기록. 기존 REVIEW인 SCN-02-03은 08에서 이번 범위 결정. 복수 도시, 미션 보상 및 스테이지 선택의 상세화 등은 [future-scope](../09-test-scenarios/future-scope.md) 유지. 단일 도시로 다중 도시 전체 조건을 입증하지 않는다.

## 구현 단계별 실행 계약

1. 해당 단계의 SCN/TC 및 실제 코드에 있는 기존 테스트를 검토한다. 필요 시 먼저 실패 재현 테스트를 작성하고, 구현 직후 실제 fixture/Seed와 assertions를 완성한다. 검증 조건은 구현 결과에 맞추어 약화시키지 않는다.
2. 공통 recipe를 실제 StageDefinition/GameState setup으로 구체화한다. 초기 값, 게임 시각, 고정 난수, 대상 ID, 실제 조작, 종료 조건, 실패/시간 초과 조건을 확정한다. Core fixture, Harness Seed, UI 직접 검증 중 필요한 방식만 선택한다. 기존 `createStage`, `setup`, `bind`, `completion.met`, `registry.ts`, `harness.test.ts`를 재사용하고 새 범용 YAML/JSON 실행기를 만들지 않는다.
3. 개별 TC 결과는 기대/실제/상태/증거(테스트 경로, 명령, Seed ID, 실행 환경)를 기록한다. 실제 사용된 Seed 또는 Core fixture를 연결한다. Not Run/BLOCKED/UNOBSERVABLE/FAIL/TIMEOUT/PASS는 구분한다. Runner 관찰 불가와 사람 조작 대기를 PASS로 취급하지 않는다.
4. 필요한 실제 게임 UI를 실행하고 사용자에게 `pnpm dev`, Vite 출력 URL, 실행 가능한 Seed URL 또는 일반 플레이 조작 순서, 확인할 기대 상태를 안내한다. 사용자에게 재미·가독성·조작감 확인을 요청하고 자동화와 구분한다. 미구현 URL을 실제 실행 가능하다고 제시하지 않는다.
5. 단계별 검증이 끝나면 다음 구현 단계로 이동한다. 전체 명세 및 통합 검증 완료 후 Prettier 이슈를 검토·정리하고 `pnpm verify`, 실제 UI 및 git status/diff 확인 후 사용자 지시에 따른 Git commit을 수행한다. 중간 commit/push 금지; push 별도 승인.

## 시나리오–TC 색인

| Scenario  | 문서                                                               | 논리 recipe | 신규 TC 수 | 기존 TC 재사용                                                                                                                                                                                         |
| --------- | ------------------------------------------------------------------ | ----------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SCN-01-01 | [새 플레이와 스테이지 설정](01-foundation.md)                      | FIX-01-01   | 3          | —                                                                                                                                                                                                      |
| SCN-01-02 | [시계·일시정지·배속·시간 경계](01-foundation.md)                   | FIX-01-02   | 6          | —                                                                                                                                                                                                      |
| SCN-01-03 | [격자·카메라·선택·배치와 도로 이동](01-foundation.md)              | FIX-01-03   | 4          | TC-E02                                                                                                                                                                                                 |
| SCN-02-01 | [노동 배정과 충원 대기](02-city-operations.md)                     | FIX-02-01   | 4          | TC-E06                                                                                                                                                                                                 |
| SCN-02-02 | [건설 지시부터 완공까지](02-city-operations.md)                    | FIX-02-02   | 5          | —                                                                                                                                                                                                      |
| SCN-02-03 | [취소·철거·도로 제거](02-city-operations.md)                       | FIX-02-03   | 3          | —                                                                                                                                                                                                      |
| SCN-02-04 | [채집에서 입고까지](02-city-operations.md)                         | FIX-02-04   | 4          | TC-A01, TC-A02, TC-A03, TC-A04, TC-A05, TC-A06, TC-A07, TC-A08, TC-B01, TC-B06, TC-C02, TC-D01, TC-D02, TC-D03, TC-D04, TC-D05, TC-D06, TC-S01, TC-E01, TC-E03, TC-E04, TC-E05, TC-E09, TC-S06, TC-S07 |
| SCN-02-05 | [저장 부족·FIFO·작업 재개](02-city-operations.md)                  | FIX-02-05   | 2          | TC-A02, TC-A03, TC-A04, TC-A06, TC-A08, TC-B02, TC-B03, TC-B04, TC-B05, TC-S01, TC-S02, TC-S05, TC-S08, TC-R01                                                                                         |
| SCN-02-06 | [운반 중단·취소·인계와 원자성](02-city-operations.md)              | FIX-02-06   | 1          | TC-C01, TC-C02, TC-C03, TC-C04, TC-C05, TC-C06, TC-D01, TC-D02, TC-D03, TC-D04, TC-D05, TC-D06, TC-S03, TC-S04, TC-E07, TC-R01, TC-S07                                                                 |
| SCN-02-07 | [운반 중 사망과 회수](02-city-operations.md)                       | FIX-02-07   | 2          | TC-C07, TC-R02, TC-C08, TC-C09                                                                                                                                                                         |
| SCN-03-01 | [원료 공급·생산·완성품 입고](03-production-and-residents.md)       | FIX-03-01   | 3          | TC-B07, TC-E08                                                                                                                                                                                         |
| SCN-03-02 | [농업 순환](03-production-and-residents.md)                        | FIX-03-02   | 2          | TC-B08                                                                                                                                                                                                 |
| SCN-03-03 | [임업·벌목·열매 순환](03-production-and-residents.md)              | FIX-03-03   | 3          | TC-B09                                                                                                                                                                                                 |
| SCN-03-04 | [식량 탐색·섭취·기아 방지](03-production-and-residents.md)         | FIX-03-04   | 4          | TC-F01                                                                                                                                                                                                 |
| SCN-03-05 | [주택 배정·일과·귀가 및 수면](03-production-and-residents.md)      | FIX-03-05   | 4          | —                                                                                                                                                                                                      |
| SCN-03-06 | [출산·성장·노동 진입](03-production-and-residents.md)              | FIX-03-06   | 3          | —                                                                                                                                                                                                      |
| SCN-03-07 | [노화·기아 사망 경계](03-production-and-residents.md)              | FIX-03-07   | 3          | —                                                                                                                                                                                                      |
| SCN-04-01 | [주거·식량·근무·휴식과 행복도·피로](04-wellbeing.md)               | FIX-04-01   | 3          | —                                                                                                                                                                                                      |
| SCN-04-02 | [실제 이동 경로 기반 미관](04-wellbeing.md)                        | FIX-04-02   | 3          | —                                                                                                                                                                                                      |
| SCN-05-01 | [실제 작업 시간 누적과 전문가 전환](05-expertise.md)               | FIX-05-01   | 3          | —                                                                                                                                                                                                      |
| SCN-05-02 | [직업 변경과 복수 전문 자격](05-expertise.md)                      | FIX-05-02   | 2          | —                                                                                                                                                                                                      |
| SCN-05-03 | [도시 버프의 자동 적용과 체감 증가](05-expertise.md)               | FIX-05-03   | 4          | —                                                                                                                                                                                                      |
| SCN-05-04 | [시간 분할·업무 경계 독립성](05-expertise.md)                      | FIX-05-04   | 2          | —                                                                                                                                                                                                      |
| SCN-05-05 | [전문가의 일반 생애주기 및 버프 제거](05-expertise.md)             | FIX-05-05   | 3          | TC-C07, TC-R02, TC-C08, TC-C09                                                                                                                                                                         |
| SCN-05-06 | [주민·도시 전문 정보 표시](05-expertise.md)                        | FIX-05-06   | 2          | —                                                                                                                                                                                                      |
| SCN-06-01 | [미션 진행과 성공·실패 판정](06-session-and-persistence.md)        | FIX-06-01   | 2          | —                                                                                                                                                                                                      |
| SCN-06-02 | [자정 자동 저장과 이어하기](06-session-and-persistence.md)         | FIX-06-02   | 3          | —                                                                                                                                                                                                      |
| SCN-06-03 | [복합 상태 저장·복원](06-session-and-persistence.md)               | FIX-06-03   | 3          | —                                                                                                                                                                                                      |
| SCN-06-04 | [저장 실패·경합·실패 무효화](06-session-and-persistence.md)        | FIX-06-04   | 3          | —                                                                                                                                                                                                      |
| SCN-06-05 | [새 플레이 확인·재도전·클리어 기록](06-session-and-persistence.md) | FIX-06-05   | 3          | —                                                                                                                                                                                                      |
| SCN-07-01 | [단일 도시 전체 플레이](07-playthrough.md)                         | FIX-07-01   | 2          | —                                                                                                                                                                                                      |
| SCN-07-02 | [개발 Harness 회귀 및 제품 모드 격리](07-playthrough.md)           | FIX-07-02   | 3          | —                                                                                                                                                                                                      |
| SCN-07-03 | [직접 플레이 품질 평가](07-playthrough.md)                         | FIX-07-03   | 2          | —                                                                                                                                                                                                      |

[기존 FG-09 테스트 원문 이관본](fg-09-inbound-storage.md) · [P1.5 주민 생활 TC](p15-resident-life.md) · [실행 결과 기록 안내](execution-record.md)

P1.5 주민 생활 TC 21개는 모두 Not Run이다. 기존 TC ID와 기대 결과는 바꾸지 않았다.

## 범위 및 검증

현재 활성 SR 108개 중 108개에 신규 또는 기존 TC의 직접 참조가 있다. 이는 설계 참조이지 실행 커버리지가 아니며 다중 도시 등 일부 조건은 현재 검증에서 제외된다. 미연결 SR: 없음. 요구사항 지도에 새 시각화 기능을 만들지 않는다. 기존 도구가 TC 형식을 읽지 못하면 무리하게 파서를 확장하지 말고 이번 문서의 수동 매핑을 사용하거나 최소 호환성 필요 여부만 보고한다.
