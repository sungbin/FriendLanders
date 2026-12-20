# FG-01 시간 카탈로그

Phase 23. 공통 실행기로 만든 다섯 번째 정식 카탈로그다. 시간 전용 어댑터와 월드 Seed는 만들지 않았다. 시계와 경계는 `advance` 결과를 직접 비교하는 기존 Vitest로 충분하다.

## 수량

Feature 5, UR 8, SR 7은 현재 요구사항과 같다. CORE UR 7, DEFERRED UR 1이다. `time/`의 `it` 21개와 문서 시나리오 6개를 더해 TC로 만들지 않았다. 같은 목적의 판정은 한 TC에 묶고, 정지와 배속과 경계처럼 결과가 갈라지는 판정은 나누었다.

[Phase 23.5](../PHASE-23.5.md) 이후 최신 TC 35개, Seed 0개, Assertion 40개, 바인딩 40개, 검증 완료 결함 2개다. 자동 통과 34개, 수동 미실행 1개다. 통과가 요구 충족은 아니다. FULL은 없다. 수면 중 자동 4배속은 확정된 기능이라 `DEF-FG01-NIGHT`는 목록에서 뺐다.

CASE-FG01-CLOCK-DOM은 실제 마을의 정지와 기상 시계 표시를 자동 대조한다. [추가 검증 범위](../PHASE-38-48.md)

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-01 --validate
node tools/specification/catalog-v2/run.mjs fg-01 --record
node tools/specification/catalog-v2/run.mjs fg-01 --strict
node node_modules/vitest/vitest.mjs run packages/game-core/src/time/time.test.ts packages/game-core/src/time/platform.test.ts apps/web-game/src/application/game-session.test.ts packages/game-core/src/resident/movement.test.ts
~~~

`--strict`는 `CASE-FG01-HUD`가 미실행이라 종료 코드 1이다. 대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
