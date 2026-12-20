# ADD_ANIMATION

시작 파일은 `apps/web-game/src/presentation/profession-art.ts`이다.

outfits에서 직업 ID를 WorkRole에 연결하고 productionArt에 가공 중 동작과 도구를 지정한다. resident-work.ts가 실제 작업 중인지 검사한다. models/resident-assets.ts에서 로딩을 확인한다. 출근 전·작업·운반·퇴근과 집중 모드를 대조한다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/presentation/resident-work.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

모델 ID를 등록한 뒤 남녀 실제 모델의 양손·도구 접점과 취소 후 잔상을 확대 확인한다. 한 틱보다 긴 동작은 진행률에 맞춰 중간 자세를 확인한다. [낚시 그래픽](FISHING.md) 참조.

게임 상태에서 작업 자세와 적재 모양을 계산하는 [공통 규칙](../GAME_DESIGN_RULES.md)을 적용한다.
