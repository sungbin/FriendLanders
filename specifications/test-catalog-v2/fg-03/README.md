# FG-03 자원 카탈로그

Phase 71. CASE-FG03-CONSERVE가 창고 목재 투입과 판재 수량 보존을 본다. 최신 TC 17, 바인딩 21, 자동 통과 17. 상세는 [PHASE-67-80.md](../PHASE-67-80.md).

Phase 59. CASE-FG03-CURRENCY가 화폐 키 없이 생산·소비·공급이 진행되는 절을 UR-03-009, SR-03-005에 PARTIAL로 연결한다. 상세는 [PHASE-59.md](../PHASE-59.md).

Phase 45. ALLOW v2, VOLUME v2, MIX v2가 관찰한 절만 UR-09-003, UR-09-014, UR-09-015, UR-09-016을 추가 참조한다. TC 수는 15 그대로다. 상세는 [PHASE-45.md](../PHASE-45.md).

Phase 25. 공통 실행기로 만든 여섯 번째 정식 카탈로그다. 자원 전용 어댑터와 월드 Seed는 만들지 않았다. 재고 명령과 조회는 기존 Vitest가 직접 상태를 만든다.

## 수량

Feature 5, UR 10, SR 5는 현재 요구사항과 같다. CORE UR 9, DEFERRED UR 1이다. `economy/`의 `it` 29개를 TC 29개로 만들지 않았다. 입고 예약 11개는 운반 슬롯의 판정이라 여기 복제하지 않았다.

최신 TC 17개, Seed 0개, Assertion 21개, 바인딩 21개, 결함 0개다. 자동 통과 17개다. 통과가 요구 충족은 아니다. FULL은 없다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-03 --validate
node tools/specification/catalog-v2/run.mjs fg-03 --record
node tools/specification/catalog-v2/run.mjs fg-03 --strict
node node_modules/vitest/vitest.mjs run packages/game-core/src/economy/economy.test.ts packages/game-core/src/economy/mvp-content.test.ts apps/web-game/src/application/game-session.test.ts
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
