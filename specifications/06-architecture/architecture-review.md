# main 아키텍처 통합 검토

- Status: Draft / 06 단계. 게임 코드를 변경하거나 실행하지 않았다.
- 입력: main 3차 개정 명세, 05 기술 제약, 기존 MVP 06 문서 8개, `source_analysis(1).zip`의 `static-analysis/` 산출물, 사용자 제공 main Cursor 검증 보고.
- 원칙: 현재 main의 제품 요구사항이 우선이다. 기존 MVP 범위 및 역사적 검증 결과는 현재 main의 요구사항 또는 검증 결과가 아니다.

## 1. 확인한 실제 MVP 구조

정적 분석 summary: 소스 파일 122개, 함수 939개, 데이터 구조 280개, 호출 간선 4,021개(해결 1,952개). 분석 대상은 `packages/game-core/src` 및 `apps/web-game/src`; 테스트 제외. 실행하지 않은 AST/TypeChecker 결과로 동작이나 호출 순서 전체를 증명할 수 없다. `module-dependencies.json`에서 분석 범위의 Core → 앱으로 해결된 import 및 Core의 external import 표기는 0건이다. 미해결 참조, 외부 API 직접 사용 및 런타임 효과까지 배제했다는 뜻은 아니다. main의 현재 샘플과 MVP 구현을 구분한다.

| 확인 대상             | 정적 근거 (경로는 분석 당시)                                                                                                                                            | 판단                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Core와 앱 경계        | `modules.json`, `module-dependencies.json`; `packages/game-core/src`, `apps/web-game/src/application/game-session.ts`, `presentation/`, `infrastructure/frame-clock.ts` | 기존 패키지 구조 재사용; 새로운 Core 설계 불필요       |
| 실행 조율             | `game-session.ts` `onFrame`(528), `applyAdvance`(615); `time/advance.ts` `advance`(43), `applyLaborModules`(181)                                                        | 기존 명령·실행 경계 유지; 시간 분할 회귀 검증          |
| 상태                  | `data-structures.json`: `time/types.ts` GameState, StageDefinition, TimeState                                                                                           | 평면 필드 구조 유지, 별도 CityState 래퍼 강제하지 않음 |
| 물류                  | `logistics/inbound-priority.ts`, `inbound-queue.ts`, `schedule-inbound.ts`, `invariants.ts`; `assignInboundWorkers`, `checkLogisticsInvariants`                         | 예약·FIFO·검증 경계 재사용, 기존 한계 회귀 확인        |
| 생애주기 및 숙련 변경 | `population/life.ts` `isHero`(63), `adultSexCounts`(67); `population/judge.ts` `grantGrownEligibility`(27); `food/progress.ts` `endResident` → `recoverResidentLoads`   | 기존 예외 제거, 사망 정리 유지, 숙련 상태 추가         |
| 기존 개발용 Harness   | `apps/web-game/src/dev/harness/`의 runner, observe, gate, panel, seeds 및 registry                                                                                      | 09에서 재사용, 제품 동작과 분리                        |
| 저장                  | 상태 타입의 bigint 및 `GameSession` state 교체 경계 확인; 저장/복원 전용 구현은 확인되지 않음                                                                           | 저장 설계는 후보로 유지, 원본 확인 후 구현             |

파일 위치·함수명·줄 번호는 정적 분석 자료(`functions.json`, `call-edges.json`, `data-structures.json`, `modules.json`)의 근거다. 실제 최신 코드와 차이가 있으면 실제 소스를 우선 확인한다.

## 2. 기존 기능의 변경 영향

| 영역                   | 조치                | 확인할 구체적 대상                                                                                                                                                                                                |
| ---------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 월드·격자·경로·건설    | 재사용 우선         | world/, resident/path.ts, construction/; 배치/도로/이동 회귀                                                                                                                                                      |
| 경제·물류              | 재사용 우선         | EconomyState, LogisticsState, HaulRecord 및 기존 INV/TR/LIVE; 버프 때문에 예약·수량을 중복 변경하지 않음                                                                                                          |
| 노동                   | 변경                | labor/types.ts의 FacilityLaborState.generalTarget/generalAssignedIds/assignedHeroIds, labor/commands.ts의 assignHero/unassignHero, create-labor.ts의 copyAcquiredHeroes/copyHeroCatalog; 일반 배정·충원 규칙 보존 |
| 주민·인구·식사         | 변경 및 회귀        | population/life.ts, population/judge.ts의 isHero 호출; 식사·노화·사망 처리의 실제 예외 검색, 사망 시 회수 유지                                                                                                    |
| 초기 상태와 설정       | 변경                | time/types.ts의 acquiredHeroes, heroCatalog, initialAcquiredHeroes 및 time/create-play.ts의 복사·초기화 경계; dev seed의 기존 초기 영웅 데이터 정리                                                               |
| 전문가·도시 효과       | 신규                | 실제 업무 시간의 공급 경계, 분야별 숙련 상태, 자격 및 효과 조회; [전문가 설계](expertise-and-city-buffs.md)                                                                                                       |
| UI                     | 변경 및 재사용      | GameSession.queryLabor/assignHero/unassignHero, presentation/labor-panel.ts의 LaborHeroRow 및 replaceHeroes; 기존 노동 UI 유지, 전문 정보 표시 추가                                                               |
| 세션·저장·미션         | 원본 확인 후 상세화 | 기존 구현이 확인되지 않은 영역은 완료로 분류하지 않음; [저장 설계](persistence-and-restoration.md)                                                                                                                |
| 복수 도시·도시 간 연결 | 후속                | 제품 UR/SR 유지; 이번에 구현하거나 임의의 추가 추상화를 넣지 않음                                                                                                                                                 |

영웅·포고는 철회된 기능의 영향 분석용 이름이다. 새 전문가 시스템으로 기존 영웅 ID나 특화 예외를 그대로 이전하지 않는다. 정적 자료에서 별도의 포고 구현이 확인되지 않으므로 삭제할 코드가 실제로 있는지는 원본 검색으로 확인한다.

## 3. 통합 시 우선 검증해야 할 위험

- 프레임 분할에 따른 작업 단계 진행 차이: 기존 Harness 문서에 확인 제한이 있다. 실제 시간을 쓰는 숙련 시스템에 직접 영향. 원본과 테스트로 재현하고 필요한 범위만 수정한다.
- 물류 상태 중복 및 직접 배열 수정: 기존 문서의 이월 항목을 보존한다. 새로운 상태 관리 라이브러리나 전체 상태 불변화 리팩터링을 요구하지 않는다.
- 귀가 경계·채집 HaulRecord.acquired 관찰 제한: 기존 테스트 통과로 해결되었다고 판단하지 않는다. P1-06 보고의 귀가 오차 수정과 P2-01의 늦은 귀가 정책 구현을 구분한다.
- 저장 시 bigint, 비동기 경합 및 실패 무효화: 저장 구현 여부 확인 후 브라우저 검증.
- main의 현재 Prettier 실패: 사용자 보고상 기존 실패가 남아 있다. 전체 단계 종료 전에 변경 범위를 구분하여 해결하고 pnpm verify를 다시 실행한다.

## 4. 통합 경계와 완료 기준

기존 main 명세 및 현재 미커밋 변경을 보존한다. MVP 소스와 테스트를 가져올 때 명세·생성물의 과거 버전이 덮어쓰이지 않게 한다. Git 통합은 이후 구현 계획(08)에 명시하고 현재 수행하지 않는다. 먼저 07에서 기존 테스트와 SR의 대응을 재검토하고, 09에서 기존 Harness 카탈로그를 이관한다. 기존 문서에 기록된 Pass는 main에서 재실행하기 전 현재 Pass가 아니다.

현재 단계에서 필요한 산출물은 06 설계와 영향 분석이다. 명세 관리 도구는 이번에 수정하지 않는다. 현재 baseline 집계 F 90, UR 230, SR 108, NFR 9, TC 제약 6, F–UR 242, UR–SR 301, 의미 관계 46은 유지한다. 코드 또는 도구 검증이 필요한 경우 사용자에게 실행 명령과 실제 브라우저 URL을 제공한다. 제품 게임 UI는 MVP 코드가 통합된 후 실제 실행하여 확인하며 현재 main의 샘플 화면과 구분한다. 실제 게임의 조작성·재미는 사용자가 확인한다. 중간 Git commit/push는 금지; 전체 명세 개정 및 최종 검증 완료 후 git status/diff 검토 및 Git commit, push는 별도 승인.

## 5. 문서 이관 범위

기존 8개 문서 중 7개를 이관·개정하고, 기존 architecture-review-and-implementation-plan.md는 오래된 범위/집계/구현 순서가 있어 그대로 이관하지 않는다. 이 문서로 아키텍처 검토를 대체하며 구현 계획은 08에서 작성한다. 전문가 설계 문서 1개를 추가한다. 07/09 문서로 향하는 기존 링크는 해당 문서가 아직 main에 없으므로 경로를 텍스트로 남겼다. 물류의 기존 불변조건/전이/진행 조건과 과거 검증 표는 보존한다.

## 후속 시설 버퍼 개정

기존 중앙 창고 선예약은 역사 구현 기준이다. 현행 목표는 [물류 설계의 시설 출력 버퍼 개정](logistics-lifecycle-design.md) 및 SR-07-003/004·SR-09-008에 따른 생산/운반 분리다. 기존 구현 및 실행 결과를 새 정책의 증거로 사용하지 않는다. P2-01-B에서 실제 소스 기준으로 세부 설계를 확정한다.
