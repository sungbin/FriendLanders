# FG-02 월드 카탈로그

Phase 21. 공통 실행기로 만든 네 번째 정식 카탈로그다. 월드 전용 어댑터는 만들지 않았다. Vitest가 직접 상태를 만드는 항목에는 Seed가 없다. 게임 시간으로 우회를 보는 항목만 `SEED-FG02-DETOUR`를 쓴다.

## 수량

Feature 5, UR 7, SR 3은 조사 결과와 같다. CORE UR 5, DEFERRED UR 2다. `world/`의 `it` 13개와 `resident/movement.test.ts`의 `it` 11개를 더해 TC로 만들지 않았다. 배치, 회전, 도로, 초기 건축소 점유는 FG-04가 이미 소유한다. 운반 중 장벽은 FG-09가 소유한다.

최신 TC 7개, Seed 1개, Assertion 7개, 바인딩 7개, 결함 0개다. 자동 통과 6개, 수동 미실행 1개다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-02 --validate
node tools/specification/catalog-v2/run.mjs fg-02 --record
node tools/specification/catalog-v2/run.mjs fg-02 --strict
node node_modules/vitest/vitest.mjs run tests/fg02-detour.test.ts tests/fg09-route.test.ts tests/fg07-production.test.ts
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
