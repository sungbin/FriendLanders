# 구현 누락

> [Phase 81](PHASE-81.md) · 주문 핀 외에 자재·일손·창고 부족 상태 알림을 구현했다. 사건별 우선순위와 표시 기간, 이력은 미정이다. 아래는 이전 단계 기록이다.

## Phase 67~80 갱신

아래 Phase 51·53 표의 일부 행은 당시 기록이다. 현재 상태:

- 열매 현장 섭취는 구현됐다. `pickFruit`는 현장 전용이고 창고 재고로 바꾸지 않는다. CASE-FG08-FRUIT v2, FRUIT-PATH, V12가 본다. DEF-FG07-FRUIT는 VERIFIED다.
- 자동 재파종과 중지는 구현됐다. `repeatCropId`와 `stopResowing`이 있다. CASE-FG08-RESOW-STOP, V12가 본다.
- 도로 드래그 후보와 확정 전 취소는 마을 UI에 있다. Chrome `build` 탐침이 대표 흐름을 확인했다. CASE-FG04-UI-ORDER는 수동으로 남긴다.
- 완성 도로 제거는 코어와 CASE-FG04-ROAD-REMOVE가 본다. 브라우저에서는 예약 취소와 선택 해제를 확인했다.
- UR-14-002, UR-14-003은 `queryVillage`와 통계 인구 탭이 인구, 배고픔, 배정, 생산, 부족을 보여 준다.
- UR-14-008, SR-14-004 알림 정책은 여전히 기획이 필요하다. 주문 핀의 재료 부족 표시만 있다.
- 화폐 없는 자원 처리는 CASE-FG03-CURRENCY와 CONSERVE가 본다.

## Phase 51·53 갱신

Phase 43 표는 당시 기록이다. 최신 확인:

- UR-04-024 마지막 건축소: `cancelTargets`가 마지막 완성 건축소 철거를 거부한다. CASE-FG04-LAST-WORKSHOP PASS. DEF-FG04-LAST-WORKSHOP VERIFIED. 아래 미구현 행의 "거부 규칙 확인 필요"는 더 이상 현재 상태가 아니다.
- UR-05-008, SR-05-007: CASE-FG05-DEATH-RELIEF가 연결됐다. 카탈로그 연결 없음은 해소됐다.
- UR-08-011: 입고 뒤 수동 재파종과 농장 주민 수행은 CASE-FG08-RESOW가 본다. 자동 재파종은 여전히 없다. `agriculture/progress.ts`는 `queueHarvests`만 있고 자동 파종 대기열은 없다.
- UR-08-007: 남은 열매가 있는 나무의 벌목은 CASE-FG08-FRUIT-FELL이 본다. 남은 열매는 식량 재고가 되지 않는다.
- 열매 현장 섭취, 행복도·피로, 화폐 부재 직접 시험은 그대로 남는다.

Phase 43. 구현이 요구 문장에 못 미치는 항목만 적는다. 기획이 정해지지 않은 내용은 [PLANNING-DECISIONS.md](PLANNING-DECISIONS.md)로 보낸다. 제품 코드와 요구사항 원문은 바꾸지 않았다.

기존 승인 정책은 유지한다. 수면 중 자동 4배속은 정상 기능이다. 생산·물류 1A·2A·3A도 유지한다.

## 미구현

| 요구 | 현재 구현 | 확인한 코드 | 확정 요구 | 남은 구현 | 영향 FG | 결정 전 가능한 작업 |
| --- | --- | --- | --- | --- | --- | --- |
| UR-10-008, UR-10-009, UR-10-011, SR-10-006 | 피로 필드와 갱신 없음 | `packages/game-core/src`에 happiness/fatigue/leisure 검색 결과 없음 | 활동에 따라 피로가 변하고 휴식으로 회복 | 피로 상태 자체 | FG-06, FG-10 | 없음. 산식 결정 후 구현 |
| UR-10-010, UR-10-012, UR-10-013, SR-10-007, SR-10-008 | 행복도 필드 없음 | 위와 같음 | 식량·주거·미관·여가·근무 부담을 행복도에 반영 | 행복도 계산 | FG-05, FG-11, FG-14 | 주거 배정과 식사 여부는 기존 테스트로 유지 |
| UR-05-009 | 노화 사망은 확률만 사용 | `population/judge.ts` agingDeathChancePerDay | 낮은 행복도의 수명 불이익 | 행복도 입력 | FG-10 | 확률 1 시험은 현재 노화 경로만 유지 |
| UR-05-011 | 출산 확률에 행복도 없음 | `population/life.ts` birthProbability | 행복도가 높을수록 출산율 증가 | 행복도 입력 | FG-10 | 성인 남녀 조건 시험은 유지 |
| UR-06-010, UR-06-014, SR-06-006 | 노동 효율에 역량·행복도 없음 | `labor/`, `production/progress.ts` | 역량·상태·낮은 행복도 불이익, 노인 기본 능력은 성인과 같음 | 효율 산식 | FG-07, FG-10, FG-20 | 노인 좌석 거절 없음은 CASE-FG05-ELDER가 봄 |
| UR-08-008 현장 섭취, SR-08-003, SR-10-002 열매 절 | 열매를 채취·운반·입고 | `forestry/commands.ts` pickFruit, `forestry/progress.ts` completePick, `food/sources.ts` edibleSupply, `food/types.ts` FoodSourceKind | 나무 방문 섭취, 운반·저장·재고 전환 금지, 한 개씩 재생 | 현장 섭취와 순차 수량 | FG-09, FG-10 | 재생 간격과 동시 벌목 거부는 현재 시험으로 유지 |
| UR-08-002 농지 해제 | 등록만 있고 해제 명령 없음 | `agriculture/commands.ts` registerPlot | 관리 농지 지정. 해제·변경은 Plan 1.5에서 미정으로 남음 | 해제 API | FG-04 | 등록 거부와 거리 소속은 유지 |
| UR-04-013 도로 드래그 | 한 칸 배치 시험만 확인 | FG-04 COVERAGE, `construction/` | 여러 칸 드래그, 후보 확인, 취소 | 드래그 확정·취소 | FG-16 | 한 칸 도로 TC는 유지 |
| UR-04-014 도로 제거 | 제거 시험 없음 | FG-04 COVERAGE | 허용된 도로 제거 | 제거 명령·화면 | FG-02 | 도로 통행 TC는 유지 |
| UR-04-020 부족 알림 | 알림 시험 없음 | FG-04 COVERAGE | 자재 부족 대기 알림 | 알림 전달 | FG-14 | 대기 주문 유지는 CASE-FG04-QUEUE |
| UR-04-024 마지막 건축소 | Phase 43 당시 철거 거부 시험 없음. 현재는 코어가 거부하고 CASE-FG04-LAST-WORKSHOP이 PASS | `construction/cancel.ts`, CASE-FG04-LAST-WORKSHOP | 마지막 완성 건축소 철거 불가 | 화면 가드와 코어 거부는 별개. UI 문장 전체는 남음 | FG-04 | 초기 건축소 점유 TC는 유지 |
| UR-14-002, UR-14-003 | 상시 인구·노동 요약 화면 시험 없음 | FG-14 COVERAGE | 생존 인구, 생애 단계, 배고픈 수, 배정·미배정 | HUD 표시 | FG-05, FG-06, FG-10 | queryVillage 인구 합은 FG-05 COUNT |
| UR-14-008, SR-14-004 | 사건 알림 시험 없음 | FG-14 COVERAGE | 주요 상태 변화 알림 | 알림 정책 구현 | FG-04, FG-09 | 없음 |
| UR-16-002, UR-16-003 실제 입력 | 계산 함수만 시험 | `map-camera.test.ts` | 사용자가 확대·축소 | 입력 경로 검증. 구현 여부는 브라우저에서 확인 | FG-16 | 기본 시점 TC는 유지 |
| SR-16-002 선택 해제 | 제거된 대상 해제 시험 없음 | FG-16 COVERAGE | 유효하지 않은 대상 선택 해제 | 선택 상태 규칙 | FG-14 | 칸 선택 조회는 유지 |

## 일부 구현

| 요구 | 현재 구현 | 확인한 코드 | 된 것 | 안 된 것 |
| --- | --- | --- | --- | --- |
| UR-08-001 | `sowCrop`이 카탈로그 작물을 받음 | `agriculture/commands.ts` | 코어 작물 지정 | 사용자 작물 선택 화면 |
| UR-08-004 | 농장 배정·방문 뒤 자동 수확 | `agriculture/progress.ts` queueHarvests, workerReady | 방문 준비와 성숙 수확. 입고 뒤 수동 재파종은 RESOW | 수확물 운반은 FG-09. 자동 재파종 지시는 없음 |
| UR-08-005, UR-08-013 | 직접 `plantTree`와 화분 `plantSeedling` | `forestry/commands.ts`, `nursery/progress.ts`, `game-session.ts` plantCommand | 묘목 재배·운반·식재 코어 | 임업소 단위 화면 지시. 화분 없는 경로는 직접 식재 |
| UR-08-011 | 산출이 없어진 뒤 수동 재파종 | CASE-FG08-RESOW, `agriculture.test.ts` replant | 재파종 지시와 농장 주민 수행 | 자동 재파종 |
| UR-05-008, SR-05-007 | 사망 시 노동 해제와 재충원 | `labor/commands.ts` removeDeceasedWorker, CASE-FG05-DEATH-RELIEF | 코어, 통합 시험, 카탈로그 연결 | 사망 확률·시각은 이 TC가 보지 않음 |
| UR-10-005, SR-10-003 | 기아 사망과 식사 후 초기화 | `food/progress.ts`, FG-05 STARVE | 3일 미섭취 후 08:00 판정 | 배고픔 단계별 노동 불이익 |
| UR-03-009, SR-03-005 | 화폐 필드 없음 | FG-03 COVERAGE | 화폐 없이 생산·소비 | 화폐 부재를 직접 보는 TC 없음 |
| UR-02-003, UR-02-004 | 자연 요소는 칸 좌표만 | `world` 자연 요소 타입 | 한 칸 점유 | 1×1, 2×1, 3×3 암석 크기 |
| F-07-04 | 활성 UR 없음 | 요구사항 맵 경고 | — | 노동 효율 Feature. 경고 유지 |

## 기존 결함의 현재 상태

| ID | 상태 | 이번 확인 |
| --- | --- | --- |
| DEF-FG07-FRUIT | REPORTED | 열매 채취 후 운반이 그대로다. 현장 섭취는 없다. FG-07 결함 파일은 수정하지 않았다 |
| DEF-FG07-V11-RELIEF | VERIFIED | 유지 |
| DEF-FG01-WAKE, DEF-FG01-LONG | VERIFIED | 유지 |
| DEF-FG09-BUFFER, HANDOFF, CAPACITY 등 | VERIFIED | 유지 |
| CASE-FG09-R02 | 현재 실행 PASS | Phase 34 수정 이후 상태를 다시 확인했다. 코어는 수정하지 않았다 |
| DEF-FG01-NIGHT | 결함 아님 | 수면 자동 4배속은 정상 기능 |

## 구현 누락으로 보지 않은 것

- 시험 fixture의 성장 60분, 수확량 1, 출산 확률 1, 초기 재고 24·16·8
- 개발 장면의 경작·파종 15분
- MVP에 농지·나무가 없는 것. 작물·수종 정의가 없는 도시의 정상 상태다
- 행복도 산식이 없다는 이유만으로 기존 식사·주거 구현을 결함으로 바꾸지 않음
