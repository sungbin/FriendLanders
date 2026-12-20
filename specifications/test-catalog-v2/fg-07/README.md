# FG-07 생산 카탈로그

> [과수원과 밭](../PHASE-54-66.md) · DEF-FG07-FRUIT는 현장 섭취와 재고 미전환을 확인해 VERIFIED로 갱신했다. 아래 이전 단계 기록은 당시 기준이다.

> Phase 45. CASE-FG07-HAUL v2가 저장 목재를 제재소로 실제 운반하는 절을 UR-09-011에 PARTIAL로 추가 참조한다. TC 35, 바인딩 37은 그대로다. [PHASE-45.md](../PHASE-45.md)

> 최신 11번 마을 검증과 실행 근거는 [Phase 28](../PHASE-28.md)에 있다. 현재 FG-07은 TC 35개, 바인딩 37개다.

> 이 문서는 당시 조사 기록이다. 생산·물류 정책과 최신 검증 범위는 [Phase 22.5](../PHASE-22.5.md)를 따른다.

Phase 20에 Phase 20.5 보강을 더했다. 생산 전용 어댑터는 만들지 않았다. Vitest가 직접 상태를 만드는 항목에는 Seed가 없다. 게임 시간 표본은 `SEED-FG07-CYCLE`과 `SEED-FG07-STAY`만 쓴다.

## 수량

Feature 5, UR 11, SR 4, 문서 TC 3개는 조사 결과와 같다. `production.test.ts`의 `it` 13개와 생산 장면 `it` 1개도 같다. 프론트 `logic/production.test.ts`의 `it` 5개는 작업자 수와 배율을 곱하는 함수라 생산 시뮬레이션 판정으로 연결하지 않았다.

생산 폴더 밖에서 채석 잔량과 고갈을 보는 `job-units.test.ts`의 암석 테스트 1개를 포함했다. Phase 20.5에서 재개 판정 2개, 원료 수량 2인 테스트 레시피 1개, MVP 목록의 열매 채집 이름 확인 1개를 더했다. 최신 TC 20개, Seed 2개, Assertion 21개, 바인딩 20개, 개별 판정 21개, 보고된 결함 1개다. 20개 모두 자동 통과다.

`CASE-FG07-HAUL`만 FG-09의 `SR-09-003`을 추가 참조한다. 같은 TC를 FG-09에 복사하지 않았다. 출력 버퍼에서 저장소까지의 경로, 장벽, 운반 중 보존은 `CASE-FG09-ROUTE`, `CASE-FG09-BARRIER`, `CASE-FG09-TRANSIT`가 이미 소유한다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-07 --validate
node tools/specification/catalog-v2/run.mjs fg-07 --record
node tools/specification/catalog-v2/run.mjs fg-07 --strict
node node_modules/vitest/vitest.mjs run tests/fg09-route.test.ts tests/fg07-production.test.ts
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
