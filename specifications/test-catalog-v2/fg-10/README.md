# FG-10 주민 욕구 카탈로그

> [과수원과 밭](../PHASE-54-66.md) · HUNGRY-HAUL v2는 준비된 운반 짐과 저장 식량을 사용한다. 현장 섭취 검증은 FG-08의 FRUIT v2와 V12가 소유한다. 아래 이전 단계 기록은 당시 기준이다.

Phase 45·47. NEAR v2가 출력 버퍼 방문 섭취를 UR-09-017에 PARTIAL로 추가 참조한다. HARVEST-MEAL과 HUNGRY-HAUL을 추가했다. 최신 TC 13, Assertion 30, 바인딩 30, 자동 통과 13. 열매 현장 섭취는 보지 않는다.

Phase 29. 공통 실행기로 만든 정식 카탈로그다. 욕구 전용 어댑터와 월드 Seed는 만들지 않았다. 식사, 주거, 생활 시드는 기존 Vitest가 직접 상태를 만든다.

## 수량

Feature 5, UR 18, SR 10은 현재 요구사항과 같다. CORE UR 17, DEFERRED UR 1이다. `food/`의 `it` 17개와 `housing/`의 `it` 10개, 생활 시드 16개를 TC 개수로 더하지 않았다.

최신 TC 13개, Seed 0개, Assertion 30개, 바인딩 30개, 결함 0개다. 자동 통과 13개다. 통과가 요구 충족은 아니다. FULL은 없다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-10 --validate
node tools/specification/catalog-v2/run.mjs fg-10 --record
node tools/specification/catalog-v2/run.mjs fg-10 --strict
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
