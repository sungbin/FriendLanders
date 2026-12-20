# ADD_RESOURCE

시작 파일은 `packages/game-content/src/goods.ts`이다.

TOWN_GOODS와 titles를 확인하고 스테이지의 resourceCatalog에 단위 부피를 정한다. 창고 허용 목록과 슬롯, 식용 여부, HUD 집계 및 모델 연결을 확인한다. 식품은 foodCatalog와 FOOD_ITEM_IDS를 함께 점검한다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/application/town-storage.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.
