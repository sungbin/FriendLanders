# 08. Implementation Plan — main

> 2026-12-18 변경: 기존 P2-01-B의 필수 시설 버퍼 경유 정책은 폐기하고 P1.5-03-B의 가장 가까운 적격 저장 정책으로 대체한다. 아래 역사적 P2-01-B 설명은 구현 계약이 아니다. Plan 2의 나머지 기능 및 검증 범위는 유지한다.

상태: 시설 버퍼 개정 / Plan 1 진행 중. 기준선 및 기존 구현의 실제 실행 결과는 Cursor 보고·저장소에서 확인한다. 이 명세 개정 자체는 신규 코드 실행이나 Git 변경을 수행하지 않았다.

## 1. 계획의 경계

**Plan 1.5 — 플레이 및 시각 완성도 개선:** Plan 1의 복원 기준점은 보존하고 Plan 2 진입 전에 [Plan 1.5](plan-1.5-gameplay-visual-enhancement.md)를 수행한다. 새 요구사항의 구현 및 검증은 여기에서 진행한다. 버퍼(P2-01-B)와 늦은 귀가(P2-01 일부)의 선행 이관은 사용자 검토안이며, 승인되면 Plan 2에서 중복 구현하지 않는다.

- **Plan 1 — 기존 MVP 복원 및 통합:** 기존 `mvp/single-city`의 실제 구현 지점까지 재현한다. 기존 Core/App/테스트/Harness를 최대한 그대로 재사용하고 현재 main과 충돌하는 영웅 전용 규칙을 제거한다. 기존 기능의 회귀 및 명세 차이를 검증한다. 과거 MVP 계획상의 목표를 이미 구현된 것으로 간주하지 않는다.
- **Plan 2 — 이후 개발:** Plan 1에서 확인한 실제 미구현 요구사항, 행복도·미관, 전문가·도시 상시 버프, 미션·저장·복원, 단일 도시 제품 완결을 개발한다. 복수 도시·교통·캠페인 등 미래 제품 확장도 Plan 2의 후속 작업으로 보존하되 단일 도시 완결 전에 선행 구현하지 않는다.

Plan 1 종료 상태는 "기존 MVP의 현행 main 호환 기준점"이지 전체 main의 제품 완성이 아니다. Plan 1에서 기존 기능이 명세와 일치하지 않으면 기존 행동/결함/신규 기능을 분류한다. 기존 기능의 회귀나 현행 명세와 충돌하는 영웅 예외는 Plan 1에서 처리한다. 없었던 기능 자체는 Plan 2로 넘긴다. Plan 2 착수 전에 사용자가 Plan 1의 실제 UI를 확인하고 경계를 승인한다.

| 계획     | 문서                                                                               | 종료 목표                                                                          |
| -------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Plan 1   | [plan-1-mvp-reintegration.md](plan-1-mvp-reintegration.md)                         | 기존 MVP 수준의 작동하는 앱, Core 및 Harness 복원; 신규 전문가 기능 없음           |
| Plan 1.5 | [plan-1.5-gameplay-visual-enhancement.md](plan-1.5-gameplay-visual-enhancement.md) | 자율 운영, 농장 중심 농업, 시각화, 조작 및 HUD 개선                                |
| Plan 2   | [plan-2-product-development.md](plan-2-product-development.md)                     | 신규 단일 도시 기능과 전체 플레이 완결; 이후 미래 범위 순차 상세화                 |
| 공통     | [scenario-plan-map.md](scenario-plan-map.md)                                       | 기존 33개 SCN 및 151개 TC 활용(기존 147 + 버퍼 개정 4); 검증 범위와 담당 단계 구분 |

시설 버퍼 개정은 기존 MVP 복원 범위를 늘리지 않는다. P1-04~07은 이전 정책의 회귀를 기록하고 새 산출·운반 분리 조건은 Not Run으로 둔다. P2-01에서 먼저 버퍼 정책을 구현·검증한 후 전문가 계측(P2-03)과 저장(P2-06)을 진행한다. 이미 통과한 이전 TC 증거는 폐기하지 않되 새 정책의 PASS로 승계하지 않는다.

## 2. 기준 자료와 사실 수준

- [현행 SR](../03-system-requirements/system-requirements.md), [NFR](../04-non-functional-requirements/non-functional-requirements.md), [기술 제약](../05-technical-constraints/technical-constraints.md), [아키텍처 검토](../06-architecture/architecture-review.md), [시나리오](../09-test-scenarios/README.md), [TC](../07-test-cases/README.md).
- 원본 `mvp_specifications.zip`의 P0.3.5 계획과 Harness 카탈로그: 역사적 설계·테스트 기록. P0.4 번호는 구현 완료의 증거가 아니므로 새 단계 ID P1/P2와 일대일로 매핑하지 않는다.
- `source_analysis(1).zip`: 122개 파일, 939개 함수의 AST/TypeChecker 정적 분석. 테스트 파일 제외, 실제 제품 실행 없음. 모듈 존재는 확인되나 모든 조건의 충족은 입증하지 못한다. 실제 소스와 Git SHA를 Plan 1에서 확인한다.
- 사용자 제공 Cursor 보고: main은 Babylon 샘플 앱, 별도 Core 패키지 없음. 명세 파서/지도는 검증되었고 `pnpm verify`는 Prettier 실패가 남았다. 이전 `typecheck`, `test`, `build` 결과는 통합 이후 재실행한다.

## 3. 공통 구현·검증 방식

각 단계에서 대상 SCN과 TC를 확인 → 기존 구현/테스트 재사용 검토 → 필요한 최소 구현 또는 수정 → 논리 recipe를 실제 fixture/Seed로 구체화 → Condition/Expected에 대응하는 Assertion 실행 → 실제 UI 확인 → [결과 기록](../07-test-cases/execution-record.md). 실패 재현 테스트는 필요하면 구현 전에 작성한다. 기존 TypeScript Harness를 재사용하며 새 범용 실행기, 요구사항 시각화 기능, 모든 TC마다 별도 Seed를 만들지 않는다.

자동화는 상태 정확성 및 반복 가능한 규칙을 확인한다. UI 확인이 필요한 경우 실제 Chrome으로 실행하고 사용자에게 명령, 실제 URL, Seed ID 또는 조작 순서, 기대 결과, 실제 결과를 제공한다. Core PASS만으로 UI PASS를 기록하지 않는다. 재미, 조작감, 가독성 및 체감 성능은 사용자가 평가한다. 수치 목표는 임의로 추가하지 않는다. 독립된 테스트 초기 상태를 사용하며 이전 단계의 실행 상태를 필수 입력으로 삼지 않는다. 미확정 정책·관찰 불가는 BLOCKED/UNOBSERVABLE로, 미실행은 Not Run으로 표시한다.

## 4. 명세 기준선 확정 및 Git

구현 전에 현행 명세의 마지막 검토를 수행한다. 기대치는 F 90, FG 18, UR 230(CORE 194/DEFERRED 36), SR 108, NFR 9, 기술 제약 6, F–UR 242, UR–SR 301, 의미 관계 46, SCN 33, TC 151(신규 99, 기존 52), 논리 recipe 33이다. 기존 경고 F-07-04/F-14-02, SR 미연결 CORE UR 3개는 임의 연결 금지. NFR/기술 제약/SCN/TC는 기존 Requirements Map의 집계 대상에 추가하지 않는다.

1. 현재 작업 트리와 사용자 변경 확인(`git status --short`, `git diff`, `git diff --cached`). Prettier 실패 파일을 현재 개정/생성물/기존 사용자 변경으로 구분하고 필요한 포맷 정리만 수행한다. 사용자 코드에 미승인 일괄 수정 금지. 명세 검사, `pnpm verify`, Requirements Map의 실제 UI(필요한 변경 확인)를 다시 실행한다. 검사 실패는 숨기지 않는다.
2. 전체 명세 개정과 검증이 끝나고 사용자가 확인한 뒤 **명세 기준선 Git commit**을 수행한다. 기존 기준선은 이미 별도 커밋되었으며 이번 개정은 통합 브랜치의 미커밋 변경으로 관리한다. push는 별도 승인. 이전 명세 단계의 변경은 이때 함께 정리하며 중간 커밋은 하지 않는다.
3. Plan 1은 명세 기준선에서 통합 브랜치를 만들어 진행한다(예: `integration/revised-baseline`). 기존 MVP ref/SHA와 미커밋 작업을 확인한다. 기존 MVP를 통째로 병합해 최신 명세나 사용자 수정 파일을 덮지 않는다. 코드/테스트/필요한 설정만 비교하여 이관한다. 원래 MVP 브랜치는 그대로 보존한다.
4. Plan 1 종료 시 검증 증거와 diff를 사용자에게 보여주고 Plan 2 진입 여부를 결정한다. 복원 기준점을 별도 커밋으로 보존하는 것은 권장하지만 사용자 확인 없이 중간 커밋/push하지 않는다. Plan 2의 단일 도시 최종 검증 후에도 git status/diff를 검토하고 승인된 Git commit을 수행한다. 미래 기능 개발은 별도 승인 범위.

## 5. 최초 착수

최초 착수 안내는 역사적 내용이다. 현재는 기존 P1-05 검증 과정에서 시설 버퍼 정책 차이가 발견된 상태이며, 이번 개정은 Plan 1 복원 경계를 유지한다. Cursor가 실제 최신 진행 상태를 확인하고 남은 Plan 1 검증을 이어간다. 새 버퍼 정책 구현은 원래 P2-01-B 범위이며, Plan 1.5 선행 이관안은 별도 승인 후 적용한다.
