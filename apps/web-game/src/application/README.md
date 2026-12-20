# 마을 공통 설정

디자이너가 고치는 원본은 `packages/game-content/src/town-balance.json` 하나다. `schemaVersion`, `defaults`, `stages`를 두고, `stages`는 최종 `stageId`별 부분 재정의다.

해석은 `town-balance.ts`의 `resolveTownBalance`가 플레이 생성 전에 한 번 수행한다. 우선순위는 공통 기본값 → 해당 스테이지 재정의 → 호출자가 넘긴 시험 재정의다. 중첩 객체는 키별로 합치고 배열은 통째로 바꾼다. 진행 중 플레이는 JSON을 다시 읽지 않는다.

JSON을 고친 뒤에는 다시 로드한 새 플레이부터 반영된다. 이미 만든 플레이와 저장 복원은 저장 당시 값을 유지한다. 이전 저장에 `sharedCapacityVolume`이 없으면 `restoreTownPlay`가 빠진 용량만 채우고 재고는 지우지 않는다.

독립 개발 시드와 10번 마을의 `baseTownStage` 경로는 이 JSON을 적용하지 않는다.

`population`은 출산·연령 경계다. 기본 출산 확률은 0이고, `island-1|2|3`만 캠페인 값을 덮어쓴다. `happiness`는 행복도 가중치, 인구 구성 하한, 출산 배율, 건강 변화량이다.

## 키와 단위

| 키                                           | 단위              | 유효 범위                                 | 기본값      |
| -------------------------------------------- | ----------------- | ----------------------------------------- | ----------- |
| `realSecondsPerDay`                          | 현실 초/게임 하루 | `unitsPerTick`이 나누어떨어지는 양의 정수 | 60          |
| `ticksPerDay`                                | 게임 분/하루      | 1440 고정                                 | 1440        |
| `defaultSpeed`                               | 배속              | `speeds`에 포함된 양의 정수               | 1           |
| `speeds`                                     | 배속 목록         | 1을 포함한 서로 다른 양의 정수            | 1, 2, 4     |
| `sleepPlaybackRate`                          | 배속              | 양의 정수. 수동 배속과 곱하지 않음        | 4           |
| `workStart` `workEnd`                        | HH:mm             | 시작 포함, 끝 제외                        | 08:00–17:00 |
| `sleepStart` `sleepEnd`                      | HH:mm             | 자정 통과 가능. 근무와 겹치면 거부        | 23:00–08:00 |
| `daylightStart` `daylightEnd`                | HH:mm             | 환경 낮 구간                              | 06:00–19:00 |
| `gameMinutesPerCell`                         | 게임 분/칸        | 양의 정수                                 | 15          |
| `roadSpeedMultiplier`                        | 배율              | 도로 한 칸 시간이 정수 단위가 되는 양수   | 2           |
| `storage.sharedCapacityVolume`               | 부피              | 양의 정수. 마을 창고에 한 번만 적용       | 240         |
| `storage.slotCount`                          | 칸 수             | 양의 정수                                 | 6           |
| `food.mealQuantity`                          | 개                | 0 이상. 0은 식사 비활성                   | 1           |
| `food.satietyGameMinutes.*`                  | 게임 분           | 양의 정수                                 | 240         |
| `fieldTillGameMinutes` `fieldSowGameMinutes` | 게임 분           | 0 이상                                    | 60          |
| `crops.*.growthGameMinutes`                  | 게임 분           | 양의 정수                                 | 2880        |
| `trees.*.growthGameMinutes`                  | 게임 분           | 양의 정수                                 | 60          |
| `trees.fruit.fruitRegenGameMinutes`          | 게임 분           | 열매가 있으면 양의 정수                   | 1440        |
| `life.earlyReturnPermille`                   | ‰                 | 0–1000                                    | 400         |
| `life.wanderRadius`                          | 칸                | 0 이상                                    | 4           |
| `life.wanderWaitMinutes`                     | 게임 분           | 0 이상                                    | 12          |
| `life.foodResearchMinutes`                   | 게임 분           | 0 이상                                    | 30          |
| `facilities.test-mill.outputCapacity`        | 개                | 1회 산출량 이상                           | 4           |
| `facilities.*.displayReferenceQuantity`      | 개                | 표시 전용. 실제 입고 한도가 아님          | 4           |

자율시간은 근무·수면이 아닌 구간으로 계산하며 따로 적지 않는다. 허용된 0은 누락이 아니다.

## 스테이지 예시

기본 마을 `mvp-single-city`는 `stages["mvp-single-city"]`가 비어 있어 `defaults`를 그대로 쓴다. 캠페인 섬은 `island-1`, `island-2`, `island-3`으로 조회한다.

```json
"stages": {
  "mvp-single-city": {},
  "village-nine": {
    "food": { "mealQuantity": 1 }
  },
  "island-1": {},
  "island-2": {},
  "island-3": {}
}
```

`village-nine`에서 `food.mealQuantity`만 적어도 포만 시간 등 나머지 음식 키는 기본값을 유지한다.

시험용으로 창고만 240에서 301로 바꾸려면 같은 해석 함수에 `{ "storage": { "sharedCapacityVolume": 301 } }`를 넘긴다. 제품 JSON 파일은 그대로 둔다.

### 플레이별 설정 적용

새 플레이는 defaultSpeed로 시작한다. 수면 자동 배속은 별도다. 식량 탐색 실패 후 공급량이 증가하면 즉시, 그대로면 life.foodResearchMinutes 경과 후 다음 식사 가능한 판정에서 다시 탐색한다. 0은 대기 없이 재시도한다. 간격이 없는 독립 시험은 기존 공급량 기준을 유지한다. 작업장 입력 displayReferenceQuantity는 플레이마다 적재 단계 계산에만 쓰며 실제 수용량을 제한하지 않는다.
