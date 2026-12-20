# ADD_RESOURCE

시작 파일은 `packages/game-content/src/goods.ts`이다.

TOWN_GOODS와 titles를 확인하고 스테이지의 resourceCatalog에 단위 부피를 정한다. 창고 허용 목록과 슬롯, 식용 여부, HUD 집계 및 모델 연결을 확인한다. 식품은 foodCatalog와 FOOD_ITEM_IDS를 함께 점검한다. 마을 재고 탭에 쓰려면 `RESOURCE_CATEGORIES`에 `food`, `raw`, `processed` 중 하나를 적는다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/application/town-storage.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

presentation/world-view.ts에서 updateGatherGoods, updateStoredGoods, updateBuildingStock을 각각 확인한다. usesPackedStock 경로에서는 일반 슬롯 모델이 생략된다. 운반 중인 양과 창고 입고량을 나누어 대조한다.

입고와 운반 중 수량을 구분하는 [공통 규칙](../GAME_DESIGN_RULES.md)을 적용한다.
