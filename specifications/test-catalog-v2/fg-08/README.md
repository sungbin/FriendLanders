# FG-08 농업 및 임업 카탈로그

> [Phase 81](../PHASE-81.md) · WORK-MEAL의 실제 점유 확인과 12번 마을의 출근·후임 입고 검증을 강화했다. 최신 23개, 바인딩 50개. 아래는 이전 단계 기록이다.

> [Phase 67~80](../PHASE-67-80.md) · 최신 23 TC, 50 바인딩. RESOW-STOP, V12-LONG, WORK-MEAL, FRUIT-PATH를 추가했다. 아래 이전 단계 기록은 당시 기준이다.

> [과수원과 밭](../PHASE-54-66.md) · 최신 19 TC, 41 바인딩. FRUIT v2와 V12에서 현장 섭취와 자동 재파종을 검증한다. 아래 이전 단계 기록은 당시 기준이다.

Phase 51. CASE-FG08-RESOW, FULL-GROW, FRUIT-FELL, TREE-VISUAL을 추가했다. 최신 TC 18, Assertion 40, 바인딩 40, 자동 통과 18. 자동 재파종과 열매 현장 섭취는 보지 않는다. [PHASE-51.md](../PHASE-51.md)

Phase 37. 공통 실행기로 만든 정식 카탈로그다. 농업·임업 전용 어댑터와 월드 Seed는 만들지 않았다. 농지, 성장, 수확, 식재, 벌목, 화분 묘목은 기존 Vitest가 직접 상태를 만든다.

## 수량

Feature 5, UR 12, SR 3은 현재 요구사항과 같다. CORE UR 12, DEFERRED는 없다. `agriculture/`의 `it` 18개, `forestry/`의 `it` 18개, 개발 장면, 작업 단위, 농지 외형 `it`를 TC 개수로 더하지 않았다.

최신 TC 23개, Seed 0개, Assertion 50개, 바인딩 50개, 결함 0개다. 자동 통과 23개다. 통과가 요구 충족은 아니다. FULL은 없다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-08 --validate
node tools/specification/catalog-v2/run.mjs fg-08 --record
node tools/specification/catalog-v2/run.mjs fg-08 --strict
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
