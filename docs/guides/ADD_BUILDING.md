# ADD_BUILDING

시작 파일은 `apps/web-game/src/application/town.ts`이다.

baseTownStage에서 기존 시설 우선순위와 작업 인원을 확인한다. 이름은 goods.ts, 분류는 presentation/town-menu.ts, 모델과 크기는 presentation/models/building-assets.ts 및 facility-model.ts에서 연결한다. 배치·회전·입구·취소·철거와 창고 예약 해제를 확인한다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/application/town.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

생산시설은 [공통 게임 디자인 규칙](../GAME_DESIGN_RULES.md)에 따라 생산물을 자체 보관하고 소품을 실재고와 연동한다. packages/game-core/src/economy/output-store.ts에서 용량과 인계 시점을 확인한다.

채집 시설에서 자체 보관과 초과분 창고 입고가 필요하면 [낚시 가이드](FISHING.md) 및 packages/game-content/src/professions.ts의 fishingHut, fishGather를 참조한다. tests/workplace-output.test.ts에서 유휴 인력이 없는 경우도 검증한다.

무인 휴식시설은 직업이나 작업대에 등록하지 않는다. 모닥불 예시는 game-content/src/campfire.ts, game-core/src/life/campfire.ts와 presentation/models/campfire.ts를 참고한다. G05에서 꺼짐·불멍을 비교하고 pnpm exec vitest run apps/web-game/src/application/campfire.test.ts 로 검증한다.
