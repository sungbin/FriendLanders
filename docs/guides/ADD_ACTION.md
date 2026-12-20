# ADD_ACTION

시작 파일은 `packages/game-core/src/work/frame.ts`이다.

기존 process와 gather는 work/catalog.ts에서 시설별 정의를 찾는다. 신규 작업은 work/types.ts의 시작·예약·진행·확정·취소 계약을 확인한다. station.ts에서 추적 중인 작업을 executor.ts로 이중 진행하지 않는다. 전역 registry에 플레이별 데이터를 넣지 않는다. 중단과 철거 시 자원 보존을 검증한다.

저장소 루트에서 `pnpm exec vitest run packages/game-core/src/work tests/production-logistics.test.ts`를 실행한다. 실패하면 먼저 기존 예제와 변경한 정의의 ID 및 단위를 비교한다.

시작 전에 직접 입고와 시설 보관 중 어느 경로인지 정한다. 기존 gather의 durationTicks와 목적지 예약을 확인하고 경로 단절 시 작업 자리와 입고 예약이 함께 풀리는지 시험한다.
