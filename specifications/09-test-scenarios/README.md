# Test Scenarios — main

상태: Draft / 설계 완료 후보, 실행 전. 기존 MVP 4개 Seed와 FG-09 테스트를 재사용하며 현재 main의 UR/SR 및 06 Architecture를 기준으로 한다.

작업 순서는 06 → 09 → 07 → 08이다. 기존 번호와 경로는 변경하지 않는다. [설계 원칙 및 TC 도출 방법](scenario-design.md) · [기존 Seed 이관](existing-seeds.md) · [SR 연결](sr-scenario-map.md) · [미래 범위](future-scope.md).

현재 시나리오 33개 (7개 그룹), 미래 상위 흐름 5개. 기존 SCN ID는 유지한다. P1.5 주민 생활 시나리오 16개(LIFE 1, AUTO 6, SLEEP 9)는 [p15-resident-life.md](p15-resident-life.md)에 둔다. SR 참조는 기능 충족이 아니다.

| 그룹                                               | 시나리오 수 | 목적                                                                      |
| -------------------------------------------------- | ----------: | ------------------------------------------------------------------------- |
| [01 기반 및 관찰](01-foundation.md)                |           3 | 기존 MVP 실행 환경부터 시간·월드·입력의 공통 기반을 검증한다.             |
| [02 건설·노동·물류](02-city-operations.md)         |           7 | 자원 획득에서 저장, 건설, 노동 배정까지 도시 운영의 기본 순환을 확인한다. |
| [03 생산 및 생존](03-production-and-residents.md)  |           7 | 생산·농업·식량·주거·인구가 하나의 지속적인 도시 운영으로 연결된다.        |
| [04 행복도 및 환경](04-wellbeing.md)               |           2 | 주민의 실제 생활 경험이 효율과 인구에 미치는 영향을 확인한다.             |
| [05 직업 숙련 및 도시 버프](05-expertise.md)       |           6 | 실제 업무 시간에서 전문 자격·도시 효과·사망까지의 새 시스템을 검증한다.   |
| [06 세션·저장·미션](06-session-and-persistence.md) |           5 | 정상 플레이의 결과 판정, 저장·복원과 실패 후 재도전을 검증한다.           |
| [07 전체 플레이 및 품질](07-playthrough.md)        |           3 | 제품 UI에서 연결된 전체 게임을 플레이하고 실제 품질을 평가한다.           |

## 시나리오 목록 및 선행 검증

| ID            | 시나리오                                                           | 선행 SCN                                                                                                                | 검증 방식                   |
| ------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| SCN-01-01     | [새 플레이와 스테이지 설정](01-foundation.md)                      | —                                                                                                                       | Core + UI                   |
| SCN-01-02     | [시계·일시정지·배속·시간 경계](01-foundation.md)                   | SCN-01-01                                                                                                               | Core + UI                   |
| SCN-01-03     | [격자·카메라·선택·배치와 도로 이동](01-foundation.md)              | SCN-01-02                                                                                                               | Core + UI                   |
| SCN-02-01     | [노동 배정과 충원 대기](02-city-operations.md)                     | SCN-01-03                                                                                                               | Core + UI                   |
| SCN-02-02     | [건설 지시부터 완공까지](02-city-operations.md)                    | SCN-02-01                                                                                                               | Core + UI                   |
| SCN-02-03     | [취소·철거·도로 제거](02-city-operations.md)                       | SCN-02-02                                                                                                               | Core + UI                   |
| SCN-02-04     | [채집에서 입고까지](02-city-operations.md)                         | SCN-02-01                                                                                                               | Harness + Core + UI         |
| SCN-02-05     | [저장 부족·FIFO·작업 재개](02-city-operations.md)                  | SCN-02-04                                                                                                               | Harness + Core + UI         |
| SCN-02-06     | [운반 중단·취소·인계와 원자성](02-city-operations.md)              | SCN-02-04                                                                                                               | Core + 필요 시 Harness      |
| SCN-02-07     | [운반 중 사망과 회수](02-city-operations.md)                       | SCN-02-06                                                                                                               | Core + Harness 후보         |
| SCN-03-01     | [원료 공급·생산·완성품 입고](03-production-and-residents.md)       | SCN-02-05                                                                                                               | Core + UI                   |
| SCN-03-02     | [농업 순환](03-production-and-residents.md)                        | SCN-02-04                                                                                                               | Core + UI                   |
| SCN-03-03     | [임업·벌목·열매 순환](03-production-and-residents.md)              | SCN-02-04                                                                                                               | Core + UI                   |
| SCN-03-04     | [식량 탐색·섭취·기아 방지](03-production-and-residents.md)         | SCN-03-01                                                                                                               | Core + UI                   |
| SCN-03-05     | [주택 배정·일과·귀가 및 수면](03-production-and-residents.md)      | SCN-02-01, SCN-03-04                                                                                                    | Harness + Core + UI         |
| LIFE-001      | [저녁부터 다음날 기상](p15-resident-life.md)                       | SCN-03-05                                                                                                               | Harness + Core + UI         |
| AUTO-001~006  | [자율 배회](p15-resident-life.md)                                  | SCN-03-05                                                                                                               | Harness + Core              |
| SLEEP-001~009 | [귀가와 수면](p15-resident-life.md)                                | LIFE-001                                                                                                                | Harness + Core + UI         |
| SCN-03-06     | [출산·성장·노동 진입](03-production-and-residents.md)              | SCN-03-05                                                                                                               | Harness + Core + UI         |
| SCN-03-07     | [노화·기아 사망 경계](03-production-and-residents.md)              | SCN-03-04, SCN-03-06                                                                                                    | Core + Harness 후보         |
| SCN-04-01     | [주거·식량·근무·휴식과 행복도·피로](04-wellbeing.md)               | SCN-03-05                                                                                                               | Core + UI + 사용자          |
| SCN-04-02     | [실제 이동 경로 기반 미관](04-wellbeing.md)                        | SCN-04-01                                                                                                               | Core + UI + 사용자          |
| SCN-05-01     | [실제 작업 시간 누적과 전문가 전환](05-expertise.md)               | SCN-03-01, SCN-03-05                                                                                                    | Core + Harness 후보 + UI    |
| SCN-05-02     | [직업 변경과 복수 전문 자격](05-expertise.md)                      | SCN-05-01                                                                                                               | Core + Harness 후보         |
| SCN-05-03     | [도시 버프의 자동 적용과 체감 증가](05-expertise.md)               | SCN-05-01                                                                                                               | Core + Harness 후보 + UI    |
| SCN-05-04     | [시간 분할·업무 경계 독립성](05-expertise.md)                      | SCN-05-01, SCN-01-02                                                                                                    | Core 자동 비교              |
| SCN-05-05     | [전문가의 일반 생애주기 및 버프 제거](05-expertise.md)             | SCN-05-02, SCN-05-03, SCN-03-07, SCN-02-07                                                                              | Core + Harness 후보 + UI    |
| SCN-05-06     | [주민·도시 전문 정보 표시](05-expertise.md)                        | SCN-05-02, SCN-05-03, SCN-05-05                                                                                         | UI + Core 비교              |
| SCN-06-01     | [미션 진행과 성공·실패 판정](06-session-and-persistence.md)        | SCN-03-07                                                                                                               | Core + UI                   |
| SCN-06-02     | [자정 자동 저장과 이어하기](06-session-and-persistence.md)         | SCN-01-02, SCN-03-05                                                                                                    | Core + 브라우저 통합 + UI   |
| SCN-06-03     | [복합 상태 저장·복원](06-session-and-persistence.md)               | SCN-06-02, SCN-05-02, SCN-05-03, SCN-02-05                                                                              | Core + 브라우저 통합 + UI   |
| SCN-06-04     | [저장 실패·경합·실패 무효화](06-session-and-persistence.md)        | SCN-06-02, SCN-06-01                                                                                                    | Core/어댑터 + 브라우저 통합 |
| SCN-06-05     | [새 플레이 확인·재도전·클리어 기록](06-session-and-persistence.md) | SCN-06-01, SCN-06-03, SCN-06-04                                                                                         | Core + 브라우저 통합 + UI   |
| SCN-07-01     | [단일 도시 전체 플레이](07-playthrough.md)                         | SCN-01-03, SCN-02-02, SCN-02-05, SCN-03-01, SCN-03-02, SCN-03-03, SCN-03-05, SCN-03-06, SCN-04-02, SCN-05-06, SCN-06-05 | 실제 제품 UI + 사용자       |
| SCN-07-02     | [개발 Harness 회귀 및 제품 모드 격리](07-playthrough.md)           | SCN-01-02                                                                                                               | Core/Runner + 브라우저 UI   |
| SCN-07-03     | [직접 플레이 품질 평가](07-playthrough.md)                         | SCN-07-01                                                                                                               | 사용자 + 측정/정적 검사     |

기존 `?scenario=list`는 구현 통합 후 사용한다. 이 문서의 SCN ID는 새로운 제품 URL 또는 실행된 Seed를 뜻하지 않는다.

## 근거

- [현재 SR 색인](../03-system-requirements/system-requirements.md)
- [전문가 설계](../06-architecture/expertise-and-city-buffs.md)
- [시뮬레이션 실행](../06-architecture/simulation-execution.md)
- [물류 불변조건](../06-architecture/logistics-state-invariants.md)
- [저장 및 복원](../06-architecture/persistence-and-restoration.md)
- [기존 Harness 구조](../06-architecture/test-scenario-architecture.md)
- [NFR](../04-non-functional-requirements/non-functional-requirements.md)
- 원본 MVP `09-test-scenarios/README.md`, `07-test-cases/fg-09-inbound-storage.md` 및 `source_analysis(1).zip` (정적 분석, 테스트 실행 자료 아님).
