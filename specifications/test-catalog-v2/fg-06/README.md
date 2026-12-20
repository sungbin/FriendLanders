# FG-06 노동 카탈로그

Phase 61. CASE-FG06-MEAL과 CASE-FG06-CONFLICT가 식사 중단·재개와 한 주민의 배정 충돌을 본다. 농업·임업·열매·식사 코어는 바꾸지 않았다. 상세는 [PHASE-61.md](../PHASE-61.md).

Phase 26. 공통 실행기로 만든 정식 카탈로그다. 노동 전용 어댑터와 월드 Seed는 만들지 않았다. 배정 명령, 기본 시간표, 패널 조회는 기존 Vitest가 직접 상태를 만든다.

## 수량

Feature 5, UR 17, SR 6은 현재 요구사항과 같다. CORE UR 16, DEFERRED UR 1이다. `labor/`의 `it` 19개와 패널 `it` 4개, 개발 장면 `it` 1개를 TC 개수로 더하지 않았다.

최신 TC 16개, Seed 0개, Assertion 18개, 바인딩 18개, 결함 0개다. 자동 통과 16개다. 통과가 요구 충족은 아니다. FULL은 없다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-06 --validate
node tools/specification/catalog-v2/run.mjs fg-06 --record
node tools/specification/catalog-v2/run.mjs fg-06 --strict
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
