# 마을 실행 경로

기준 커밋 01c18e1. 기존 설계는 specifications/06-architecture/architecture-overview.md 참조.
마을 설정 → application/town.ts → StageDefinition → createPlay → work/frame.ts → GameSession 조회 → presentation. 역방향 입력은 GameSession 명령을 거친다.
캠페인 맵은 packages/game-content/src/maps에서 읽고 application/campaign.ts의 openingTownStage가 실제 stageId로 townStage를 호출한다. 행복도·건강 판정은 packages/game-core/src/wellbeing에 있고, 마을 통계와 재고 분류 조회는 GameSession이 제공한다. 목표 정의도 같은 맵 데이터에 있고, game-core/src/campaign/progress.ts가 틱마다 클리어와 실패를 판정한다. 해금 기록은 application/campaign-progress.ts가 마을 저장과 별도 키로 읽고 쓴다. MVP 16×16과 개발 시나리오 맵은 그대로 둔다. 목표 교체와 조회는 docs/guides/CAMPAIGN.md를 본다.
work/frame.ts의 운반, 건설, 생산, 농업, 임업, 복구, 묘목 순서를 유지한다. station.ts의 기록은 중복 배정을 막고 기존 산업별 진행 코드가 시간을 쓴다. executor.ts가 같은 단위를 다시 실행하면 안 된다.
기준 검증은 tests/production-batch.test.ts, tests/village-continuity.test.ts, tests/profession-scale.test.ts를 함께 실행한다. 예약은 실물 재고에 합산하지 않는다.

## 직업 추가 경로

[직업](guides/ADD_PROFESSION.md) · [시설](guides/ADD_BUILDING.md) · [레시피](guides/ADD_RECIPE.md) · [자원](guides/ADD_RESOURCE.md) · [행동](guides/ADD_ACTION.md) · [외형](guides/ADD_ANIMATION.md) · [밸런스](guides/BALANCE.md)

packages/game-content/src/professions.ts에 직업과 제재소 레시피, 벌목·채석 대상을 둔다. apps/web-game/src/application/professions.ts의 bindProfessions가 시설별 직업 하나를 연결한다. stage에 이미 레시피가 있으면 같은 시설에 별도 recipe를 지정하지 않는다. 농업과 임업의 성장 규칙은 기존 도메인이 담당한다.
packages/game-core/src/work/catalog.ts는 스테이지별 근무지와 생산·채집 정의를 조회한다. 전역 행동 등록기에 직업을 추가하지 않는다. workAction은 근무지 판별과 설정 호환성 검사에 쓰며 실행 순서는 기존 frame이 소유한다. 구형 데이터에는 labor/workplace.ts의 시설명 호환 목록을 쓴다. presentation/profession-art.ts에서 복장과 작업 도구를 연결한다. 새 3D 모델이나 메뉴는 별도 등록해야 한다.

## 확장 시험

pnpm exec vitest run tests/profession-scale.test.ts --silent=false 로 재현한다. 32×32 맵, 시설 50개, 시설당 한 명, advance 100ms 한 번이다. b60eb1f의 시설별 생산 정의에 직업 ID 50개를 연결했다. 모든 직업이 같은 가공 방식을 쓴다.

| 주민 | 기준 ms | 변경 후 ms | 경로 탐색 전후 동일 | 판단 횟수 전후 동일 |
| ---- | ------- | ---------- | ------------------- | ------------------- |
| 50   | 105     | 175        | 100                 | 150                 |
| 100  | 521     | 593        | 3781                | 300                 |
| 300  | 2560    | 2124       | 18860               | 900                 |
| 500  | 3714    | 4002       | 33980               | 1500                |

단일 실행으로 초기화·JIT 영향을 포함하며 렌더링은 제외한다. candidateQueries는 이 경로에서 양쪽 모두 0으로 실제 후보 수를 측정하지 못한다. 500명에서 실시간 처리 예산을 크게 초과한다. 다음 성능 조사에서는 유휴 주민의 경로 요청을 분리해 반복 측정한다.
tests/profession-binding.test.ts는 첫 입고까지 기존 생산 설정과 직업 연결 후의 상태를 비교한다. 별도 직업의 입고 및 세션 격리도 검사한다. 하루 전체 출퇴근 비교와 AI 토큰 절감량 측정은 별도 과제다.

## Phase 6 낚시

[물과 낚시](guides/FISHING.md)에서 지형, 작업장, 채집 시간과 화면 검증 경로를 확인한다.

[직업 구현 프롬프트](guides/PROFESSION_PROMPT.md) · [Phase 6.5 누락 원인과 남은 구조 과제](guides/PHASE_6_REVIEW.md)
