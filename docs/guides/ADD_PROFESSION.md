# ADD_PROFESSION

시작 파일은 `packages/game-content/src/professions.ts`이다.

sawyer를 참고해 고유 id와 facilityKind, action을 정한다. 기존 시설은 한 직업만 연결한다. extra는 기본 2×2 작업장을 추가한다. 생산은 recipe를 지정하거나 스테이지에 기존 정의를 둔다. 두 곳에 중복 등록하면 실패한다. 화면은 profession-art.ts에서 연결한다. 시험용 second-worker는 tests/profession-binding.test.ts 참조.

저장소 루트에서 `pnpm exec vitest run tests/profession-binding.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

새 직업 전체를 구현할 때는 [직업 구현 프롬프트](PROFESSION_PROMPT.md)에서 작업별 완료 증거를 먼저 정한다.
