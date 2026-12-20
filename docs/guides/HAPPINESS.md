# 마을 행복도와 건강

게임 규칙은 `packages/game-core/src/wellbeing`, 수치는 `packages/game-content/src/town-balance.json`의 `happiness`와 `population`, 조회는 `GameSession`이 담당한다. 화면 연결은 이 문서의 조회 진입점만 사용한다.

## 행복도

행복도는 0~100이다. 카테고리 점수와 전체 점수는 반올림한 정수다.

```
전체 = round(거주지×0.35 + 인구구성×0.20 + 포만감×0.45)
```

가중치와 하한은 JSON에서 바꾼다. 가중치 합은 1이어야 한다.

### 거주지

`집이 있는 주민 / 전체 인구 × 100`. 완공된 주택의 `homeFacilityId`만 센다.

### 인구 구성

생산 가능 인구는 어린이가 아닌 주민이다. 노인는 기존처럼 일할 수 있다.

```
생산비율 = 생산 가능 인구 / 전체 인구
점수 = min(100, 100 × 생산비율 / targetProductiveShare)
```

기본 `targetProductiveShare`는 0.5다. 성인 4명에 아이 1명이 생겨도 비율이 0.5 이상이면 100이다. 인구가 `smallVillageMax`(기본 6) 이하이면 점수는 최소 `smallVillageFloor`(기본 80)다.

### 포만감

식사 시스템이 꺼진 스테이지는 전원 포만, 포만감 100이다.

식사가 켜져 있으면 `hungryAt` 이전은 100이다. 그 뒤는 기존 아사 시계(`lastMealAt` + 3일)까지 선형으로 0에 가까워진다. 카테고리 점수는 주민 평균이다.

식사 상태 집계:

- 포만: 기존 `satiated`
- 굶주림: `no-supply`이거나 마지막 식사 후 `starvingAfterDays`(기본 2일) 이상
- 배고픔: 나머지 공복·탐색

아사 사망은 기존처럼 3일 미식사만 본다.

### 주민이 없을 때

전체·카테고리 점수는 `emptyVillageScore`(기본 100)다. 평균 건강은 `defaultHealth`(기본 100)다. 출산과 건강 정산 대상은 없다.

## 출산

기존 `birthProbability`의 성비 보정 뒤에 행복도 배율을 곱하고 0~1로 자른다.

| 행복도 | 배율 |
| ------ | ---- |
| 90~100 | 1.3  |
| 70~89  | 1.1  |
| 40~69  | 1.0  |
| 20~39  | 0.7  |
| 0~19   | 0.3  |

`birthChancePerDay`가 0이면 배율과 관계없이 출산하지 않는다. MVP `mvp-single-city`와 `village-nine` 기본값은 0이다. 캠페인 `island-1|2|3`만 `population.birthChancePerDay` 0.2, 성인 2880분, 노인 11520분을 쓴다. 시작 주민은 성인으로 태어나도록 `bornAtMinute`을 `-adultAtMinute`으로 둔다. 개발 시나리오가 `townStage`를 거치지 않으면 각자 스테이지 값을 유지한다.

## 건강

주민마다 0~100, 기본 100이다. 08:00에 아사 판정 다음, 출산 판정 전에 하루 한 번만 정산한다. 같은 날 다시 호출해도 값이 바뀌지 않는다. 1배속과 4배속은 같은 아침 경계를 지난다.

```
건강 += 행복도 변화 + 개인 식사 변화
```

| 행복도 | 일일 변화 |
| ------ | --------- |
| 90~100 | +2        |
| 70~89  | +1        |
| 40~69  | 0         |
| 20~39  | -1        |
| 0~19   | -2        |

식사 변화 기본값: 포만 0, 배고픔 -1, 굶주림 -3.

건강 0은 사망·질병·병원·의사 규칙을 만들지 않는다. 아사, 노화, 캠페인 클리어 조건은 그대로다. 이전 저장에 `health`가 없으면 100으로 채운다.

## 조회

- `GameSession.queryVillageStats()` → 인구, 연령, 주택, 식사, 평균 포만감·건강, 행복도
- `GameSession.queryHappiness()` → `overall`, `categories`, `birthMultiplier`, `healthDelta`
- `GameSession.queryHealth()` / `queryHealth(residentId)`
- `GameSession.queryStock('all' | 'food' | 'raw' | 'processed')` → `id`, `title`, `category`, `quantity`
- 코어: `queryVillageStats`, `queryHappiness`, `effectiveBirthProbability`

기존 `queryVillage()`와 `queryResources()`는 유지한다. 수량은 `totalQuantity`를 재사용하므로 예약 재고를 다시 더하지 않는다. 새 자원은 `packages/game-content/src/goods.ts`의 `RESOURCE_CATEGORIES`와 `titles`에 분류와 표시명을 적는다. 분류가 없으면 `raw`로 본다.

## 검증

```
pnpm exec vitest run packages/game-core/src/wellbeing/wellbeing.test.ts apps/web-game/src/application/village-stats.test.ts packages/game-core/src/population/population.test.ts apps/web-game/src/application/campaign.test.ts apps/web-game/src/application/campaign-goals.test.ts
```

## 화면 연결
하단 통계와 상단 인구 요약은 presentation/village-panel.ts의 statsPanel을 연다. 행복도 40 미만은 화난 얼굴, 40~69는 무표정, 70 이상은 웃는 얼굴이다. 경고는 미배정 또는 집 없는 주민 수만 말풍선에 보여 준다. 마을 자원은 stockPanel에서 전체·식량·원자재·가공품으로 나누고 입고 정보는 개별 창고에서 확인한다. 재활용은 기존 건물 제거 명령을 사용한다. 진행도 아이콘의 금색 배지는 현재 플레이를 클리어한 뒤 표시한다.

화면 테스트는 pnpm exec vitest run apps/web-game/src/presentation/village-panel.test.ts 로 실행한다.
