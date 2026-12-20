# ADD_BUILDING

시작 파일은 `apps/web-game/src/application/town.ts`이다.

baseTownStage에서 기존 시설 우선순위와 작업 인원을 확인한다. 이름은 goods.ts, 분류는 presentation/town-menu.ts, 모델과 크기는 presentation/models/building-assets.ts 및 facility-model.ts에서 연결한다. 배치·회전·입구·취소·철거와 창고 예약 해제를 확인한다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/application/town.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.
