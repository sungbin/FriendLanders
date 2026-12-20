# ADD_ANIMATION

시작 파일은 `apps/web-game/src/presentation/profession-art.ts`이다.

outfits에서 직업 ID를 WorkRole에 연결하고 productionArt에 가공 중 동작과 도구를 지정한다. resident-work.ts가 실제 작업 중인지 검사한다. models/resident-assets.ts에서 로딩을 확인한다. 출근 전·작업·운반·퇴근과 집중 모드를 대조한다.

저장소 루트에서 `pnpm exec vitest run apps/web-game/src/presentation/resident-work.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.
