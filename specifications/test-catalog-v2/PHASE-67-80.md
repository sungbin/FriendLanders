# Phase 67~80 · 연결, 수량 보존, 통합 검증, 정보 표시

Codex가 병렬로 참여하지 않은 구간이다. 코어, 웹, 테스트, 카탈로그, 요구사항 맵, HANDOFF를 함께 고쳤다. 과거 Phase 기록과 실행 이력은 보존했다. FULL은 선언하지 않았다.

## 수량

작업 시작 기준은 TC 261, 바인딩 353, PASS 257, NOT_RUN 4였다. 이번 변경 뒤:

| FG | 소유 TC | 바인딩 | PASS | NOT_RUN |
| --- | ---: | ---: | ---: | --- |
| 01 | 35 | 40 | 34 | CASE-FG01-HUD |
| 02 | 7 | 7 | 6 | CASE-FG02-SCENERY |
| 03 | 17 | 21 | 17 | — |
| 04 | 30 | 38 | 29 | CASE-FG04-UI-ORDER |
| 05 | 14 | 20 | 14 | — |
| 06 | 16 | 18 | 16 | — |
| 07 | 35 | 37 | 35 | — |
| 08 | 23 | 50 | 23 | — |
| 09 | 68 | 81 | 68 | — |
| 10 | 13 | 30 | 13 | — |
| 14 | 6 | 21 | 5 | CASE-FG14-SLEEP |
| 16 | 6 | 7 | 6 | — |
| 합계 | 270 | 370 | 266 | 4 |

대상 CORE 226건 중 직접 DIRECT/PARTIAL 연결 208건, 직접 PASS 근거 205건, 직접 연결 없음 18건이다.

## Phase 67

원문 제목과 실행 확장 제목을 구분했다. 시작 시점 재집계는 실행 571, 연결 303, 미연결 268이었다. Codex의 302/269와 1건 차이가 났다. 최신 READY TC와 최신 Assertion만 봤다. 작업 뒤 실행 585, 연결 319, 미연결 266이다. 원문 제목은 561, 연결 305, 미연결 256이다.

미연결 시험은 기존 TC 연결, 신규 TC, 중복·보조, 내부 구현, 보류 FG로 나눴다. 269건을 모두 TC로 만들지 않았다. 이번에 연결한 고가치 시험은 아래 신규 TC다.

## Phase 68

`tools/specification/catalog-v2/test-map.test.mjs`가 FG-03·04·06 등의 이전 TC 수를 고정하고 있었다. `currentCases`와 `caseStatus`로 최신 소유 TC·PASS·NOT_RUN을 계산해 비교하도록 바꿨다. 누락, 중복, 소유권, 외부 참조 검사는 유지했다. 맵 편집, 진행률, 필터, 상세 보기, 보류 표시는 그대로다.

## Phase 69

`tests/cursor-labor-interrupt.test.ts`의 제재소 식사 시험이 식사 중 `remainingUnits`가 멈추는지, 판재가 생기지 않는지, 투입 목재가 1로 유지되는지, 재개 뒤 판재가 한 번만 생기는지를 본다. CASE-FG06-MEAL 제목은 유지하고 다시 기록했다.

## Phase 70

`tests/cursor-work-meal.test.ts`를 추가했다. 파종 뒤 식사, 식량 없는 농부, 임업 식재·벌목 뒤 식사를 본다. 작업 단위를 들고 있는 동안의 식사 제한과 운반 중 수량 규칙은 바꾸지 않았다. 수확 식량과 목재는 한 번만 저장된다. 복잡한 작업 중 식사 우선순위는 미결정으로 남겼다.

## Phase 71

`tests/cursor-resource-conserve.test.ts`가 창고 목재를 제재소로 옮겨 한 번 소비하고 판재 수량을 보존하는지 본다. `tests/cursor-currency-free.test.ts`의 창고 목재 차감 준비는 유지했다. FG-07·09 소유 TC는 복제하지 않았다.

## Phase 72

`tests/cursor-fruit-path.test.ts`가 가까운 열매, 도달 불가 나무, 도착 전 소실, 최대 수량을 본다. 기존 CASE-FG08-FRUIT v2와 CASE-FG08-V12는 재사용했다. 동률 우선순위는 바꾸지 않았다.

## Phase 73

`tests/cursor-construction-cancel.test.ts`가 자재 전 취소, 운반 중 취소, 도로 제거 뒤 재점유를 본다. 기존 CLEAR, CARRY, LAST-WORKSHOP, ROAD-REMOVE는 중복 작성하지 않았다. 환급 비율은 정하지 않았다.

## Phase 74

12번 마을 단기 7개 판정은 유지했다. `villageTwelveLong()`이 3일 반복 재배, 작업자 교체, 수면 통과, 열매 섭취·재생, 열매 수량 보존을 본다. 자동 재파종 중지는 CASE-FG08-RESOW-STOP으로 연결했다. 수확·입고 결과를 테스트가 만들어 내지 않는다.

## Phase 75

`tests/cursor-population-status.test.ts`가 출생 직후 인구와 어린이 노동 제외, 기아 사망 직후 생존 집계와 배정 해제를 본다. CASE-FG05-DEATH-RELIEF는 재사용했다. 행복도, 출산율, 노화 확률표는 구현하지 않았다.

## Phase 76

`tools/specification/town-browser.mjs build`가 통계 인구 탭, 도로 드래그 후보, 확정 전 취소, 주문 표시, 예약 취소, 선택 해제, 창고 카드 자재 표시를 Chrome에서 확인했다. CASE-FG04-UI-ORDER는 수동 NOT_RUN으로 유지했다. 완공 도로 제거의 건축가 이동은 코어 CASE-FG04-ROAD-REMOVE가 본다.

## Phase 77

변경된 요구 위주로 근거를 갱신했다. 문장 전체를 닫은 FULL 후보는 없다. 부분 근거가 늘어난 항목은 화폐 없는 자원, 식사 중단·재개, 건설 취소·도로, 자재 부족, 열매 현장 섭취, 자동 재파종, 사망 후 노동 해제다.

## Phase 78

`queryVillage`가 생존 인구, 생애 단계, 배고픔, 배정·미배정, 생산 중, 자재 부족, 저장 공간 부족을 기존 조회로 채운다. 마을 통계 인구 탭이 같은 값을 보여 준다. 알림 종류·시간·우선순위는 추천만 남겼다. CASE-FG14-VILLAGE를 추가했다.

## 신규 TC

- CASE-FG03-CONSERVE
- CASE-FG04-CANCEL
- CASE-FG04-ROAD-PREVIEW
- CASE-FG05-LIFE
- CASE-FG08-RESOW-STOP
- CASE-FG08-V12-LONG
- CASE-FG08-WORK-MEAL
- CASE-FG08-FRUIT-PATH
- CASE-FG14-VILLAGE

CASE-FG06-MEAL은 같은 버전으로 시험만 보강했다.

## 최종 실행

코어·웹 타입 검사 통과. 전체 Vitest 101개 파일 585건 통과. 맵·카탈로그 50건, 시스템 요구사항 18건, 생산 감사 통과. 카탈로그 validate 통과. `--all --strict`는 PASS 266, FAIL 0, NOT_RUN 4로 종료 코드 1이다. 미실행 4건은 기존 수동 항목이다. Chrome `hud`·`order`·`orchard`·`build`와 기본 `all` 탐침이 통과했다. 맵은 266/270, 직접 연결 208/226, 직접 PASS 205/226을 표시한다.

## 유지한 정책

보류 FG-11·13·15·18·19·20, 수면 자동 4배속과 기상 후 선택 배속 복원, 생산·물류 1A·2A·3A, 열매 현장 섭취 전용, 자동 재파종과 중지, 8·10·11·12번 마을 장면을 유지했다.
