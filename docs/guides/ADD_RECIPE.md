# ADD_RECIPE

시작 파일은 `packages/game-content/src/professions.ts`이다.

millRecipe처럼 유효한 자원 ID와 양의 정수 수량, jobId, outputCapacity를 지정한다. 현재 실행 범위는 시설 종류별 레시피 하나, 입력 한 종류, 출력 한 종류다. 출력 수량과 저장 용량 및 입고 예약을 검증한다.

저장소 루트에서 `pnpm exec vitest run tests/production-batch.test.ts tests/profession-binding.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

생산시설 우선 보관과 창고 초과분 처리에 관한 [공통 규칙](../GAME_DESIGN_RULES.md)을 적용한다.
