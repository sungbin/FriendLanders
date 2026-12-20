# FG-16 카메라 및 조작 카탈로그

Phase 31. 공통 실행기로 만든 정식 카탈로그다. 카메라 전용 어댑터와 월드 Seed는 만들지 않았다. 시점 계산, 목표 제한, 칸 선택은 기존 Vitest가 직접 값을 만든다.

## 수량

Feature 5, UR 7, SR 2는 현재 요구사항과 같다. CORE UR 4, DEFERRED UR 3이다. `map-camera`, `grid-coordinates`, `world-layout`의 `it`를 TC 개수로 더하지 않았다.

최신 TC 6개, Seed 0개, Assertion 7개, 바인딩 7개, 결함 0개다. 자동 통과 6개다. 통과가 요구 충족은 아니다. FULL은 없다.

CASE-FG16-CAMERA-DOM은 브라우저에서 휠·이동·주민 선택과 해제를 확인한다. [추가 검증 범위](../PHASE-38-48.md)

## 실행

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-16 --validate
node tools/specification/catalog-v2/run.mjs fg-16 --record
node tools/specification/catalog-v2/run.mjs fg-16 --strict
~~~

대응과 검증 범위는 [COVERAGE-REVIEW.md](COVERAGE-REVIEW.md)에 있다.
