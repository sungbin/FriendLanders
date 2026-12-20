# FG-05 인구 카탈로그

Phase 75. CASE-FG05-LIFE가 출생·사망 직후 집계와 노동 해제를 본다. 최신 TC 14, 바인딩 20, 자동 통과 14. 상세는 [PHASE-67-80.md](../PHASE-67-80.md).

Phase 27. 공통 실행기로 만든 정식 카탈로그다. 인구 전용 어댑터와 월드 Seed는 만들지 않았다. 출산, 생애 단계, 사망은 기존 Vitest가 직접 상태를 만든다.

## 수량

Feature 5, UR 13, SR 7은 현재 요구사항과 같다. CORE UR 13, DEFERRED는 없다. `population/`의 `it` 10개와 식사 테스트 일부를 TC 개수로 더하지 않았다.

최신 TC 14개, Seed 0개, Assertion 20개, 바인딩 20개, 결함 0개다. 자동 통과 14개다. 통과가 요구 충족은 아니다. FULL은 없다.

CASE-FG05-DEATH-RELIEF는 SR-05-007 사망과 충원을 네 가지 조건에서 검사한다. [추가 검증 범위](../PHASE-38-48.md)

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-05 --validate
node tools/specification/catalog-v2/run.mjs fg-05 --record
node tools/specification/catalog-v2/run.mjs fg-05 --strict
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
