# BALANCE

시작 파일은 `packages/game-content/src/town-balance.json`이다. 캠페인 섬의 stageId는 `island-1`, `island-2`, `island-3`이다. 맵 크기와 지형은 [ADD_MAP](ADD_MAP.md)에서 바꾼다.

defaults → stages[stageId] → 시험 재정의 순으로 적용한다. 배열은 통째로 교체한다. 단위와 범위는 apps/web-game/src/application/README.md 참조. 새 플레이를 시작하고 기존 저장을 복원해 재고가 유지되는지 비교한다. 10번 마을은 별도 경로다. 출산 기본값과 캠페인 재정의는 `population`, 행복도·건강 산식은 `happiness`에 있다. 자세한 계산은 [HAPPINESS](HAPPINESS.md)를 본다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/application/town-balance`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.
