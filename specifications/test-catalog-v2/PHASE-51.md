# Phase 51 · 농업·임업·건설 확정 규칙

확정 규칙 중 기존 TC가 보지 않던 절을 보완했다. 시험 수치 1분, 수확량 1, 창고 용량 1은 제품 밸런스가 아니다. 기대값은 완화하지 않았다.

## 농업

- CASE-FG08-RESOW: 농장 배정과 방문 준비 뒤 수확·입고하고, 빈 농지에 다시 파종을 지시하면 같은 주민이 파종해 growing이 된다. 입고 직후 자동 재파종 작업은 생기지 않았다. 자동 재파종은 남은 공백이다.
- CASE-FG08-FULL-GROW: 유일한 식량 창고가 가득해도 파종한 작물은 성숙하고 저장량 1이 유지된다.

농장에 배정만 하고 방문이 없으면 `holdsLaborPost` 때문에 농작업을 받지 않는다. 재파종 시험은 준비된 방문을 넣었다.

## 임업

- CASE-FG08-FRUIT-FELL: 열매가 준비된 나무를 베면 나무가 사라지고, 남은 열매는 식량 더미·운반·저장이 되지 않는다. 목재는 남는다.
- CASE-FG08-TREE-VISUAL: 성장 부품과 채취 가능 열매 표시. 화면 배치는 없다.

열매 현장 섭취와 한 개씩 순차 증가는 현재 구현과 다르다. DEF-FG07-FRUIT REPORTED를 유지한다.

## 건설

건설은 UI와 분리된 코어 검사만 다뤘다. `tests/cursor-construction-core.test.ts`는 두 건축소 중 하나 철거와 마지막 건축소 거부를 본다.

작업 중 Codex가 `cancelTargets`에 마지막 완성 건축소 거부를 넣었고, CASE-FG04-LAST-WORKSHOP이 cursor 시험 두 건과 `workshop-boundary.test.ts`를 이미 묶었다. FG-04 카탈로그는 수정하지 않았다. 현재 두 cursor 시험은 PASS다. UI `workshopRemovalAllowed`는 코어 거부와 별개다.

연결 제안: 코어 거부는 CASE-FG04-LAST-WORKSHOP이 소유한다. 화면 가드만 보는 town-menu 시험은 UI 소유로 남긴다.
