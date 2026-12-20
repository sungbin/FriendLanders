# FG-14 게임 정보 카탈로그

> [Phase 81](../PHASE-81.md) · 최신 TC 8개, 바인딩 23개, 통과 7개, 수동 1개. ALERTS와 SLEEP-MESH를 추가했다. 아래는 이전 단계 기록이다.

Phase 78. CASE-FG14-VILLAGE가 인구·배고픔·노동·부족 조회를 본다. 최신 TC 6, 바인딩 21, 자동 통과 5, 수동 미실행 CASE-FG14-SLEEP. 상세는 [PHASE-67-80.md](../PHASE-67-80.md).

Phase 33. 공통 실행기로 만든 정식 카탈로그다. 정보 전용 어댑터와 월드 Seed는 만들지 않았다. HUD 행, 적재 외형, 근무 외형은 기존 Vitest가 직접 값을 만든다. 수면 표시는 수동이다.

## 수량

Feature 5, 활성 UR 9, SR 6은 현재 요구사항과 같다. CORE UR 8, DEFERRED UR 1, 철회 UR 1이다. HUD와 적재 `it`를 TC 개수로 더하지 않았다.

최신 TC 6개, Seed 0개, Assertion 21개, 바인딩 21개, 결함 0개다. 자동 통과 5개, 수동 미실행 1개다. 통과가 요구 충족은 아니다. FULL은 없다.

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-14 --validate
node tools/specification/catalog-v2/run.mjs fg-14 --record
node tools/specification/catalog-v2/run.mjs fg-14 --strict
~~~

`--strict`는 `CASE-FG14-SLEEP`가 미실행이라 종료 코드 1이다. 대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
