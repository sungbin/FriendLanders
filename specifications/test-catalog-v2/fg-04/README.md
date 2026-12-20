# FG-04 건설 카탈로그

> [Phase 81](../PHASE-81.md) · ROAD-DOM으로 완공 도로 해체와 건축가 도착을 연결했다. 최신 31개, 바인딩 39개, 통과 30개, 수동 1개. 아래는 이전 단계 기록이다.

Phase 73·76. CASE-FG04-CANCEL과 ROAD-PREVIEW를 추가했다. 최신 TC 30, 바인딩 38, 자동 통과 29, 수동 미실행 CASE-FG04-UI-ORDER. 상세는 [PHASE-67-80.md](../PHASE-67-80.md).

Phase 63. CASE-FG04-ROAD-STRIP, ROAD-REMOVE, SHORT-CORE가 연속 도로, 도로 제거, 자재 부족의 코어 판정을 본다. 화면 표시는 별도다. 상세는 [PHASE-63.md](../PHASE-63.md).

Phase 16. 공통 실행기로 만든 두 번째 정식 카탈로그다. 물류 어댑터와 FG-09 Seed는 복사하지 않았다. Vitest가 직접 상태를 만들므로 `seeds.json`은 비어 있다.

## 수량

조사 당시 문서 TC 8개, `construction.test.ts`의 `it` 13개, 건설 장면 `it` 1개는 파일과 같다. Feature 6, UR 25, SR 8도 같다.

추가로 같은 요구를 이미 실행하는 테스트가 다른 파일에 있다.

- `packages/game-core/src/world/world.test.ts`의 시설 배치 5개, 초기 건축소 1개, 도로 2개
- `packages/game-core/src/resident/movement.test.ts`의 도로 이동 2개
- `apps/web-game/src/application/game-session.test.ts`의 배치 미리보기 1개

같은 질문의 테스트는 한 TC의 바인딩으로 묶었다. 최신 TC 30개, Assertion 38개, 바인딩 38개다. 이 중 29개는 자동이고 `CASE-FG04-UI-ORDER`는 수동이다. 수동 항목은 NOT_RUN이며 strict 통과 조건에 넣지 않기 위해 빼거나 통과로 기록하지 않는다.

CASE-FG04-LAST-WORKSHOP은 마지막 건축소의 단독·일괄·연속 철거 거부와 정상 철거를 검사한다. CASE-FG04-ORDER-DOM은 창고 카드와 장면 피킹에서 입고 예약 거부까지 확인한다. [추가 검증 범위](../PHASE-38-48.md)

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-04 --validate
node tools/specification/catalog-v2/run.mjs fg-04 --record
node tools/specification/catalog-v2/run.mjs fg-04 --strict
~~~

대응과 검증 범위는 [COVERAGE.md](COVERAGE.md)에 있다.
