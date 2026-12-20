# 플레이 맵 추가·확장 가이드

스테이지 안에서 주민이 이동하는 격자를 다룬다. 선택 화면 그림은 apps/web-game/public/friendlanders-world.png, 표시와 링크는 apps/web-game/src/presentation/world-map.ts에서 관리한다. [캠페인 작업 계획](../CAMPAIGN_PLAN.md)에서 구현 순서와 제안 수치를 확인한다.

## 기존 경로 확인

1. AGENTS.md와 docs/ARCHITECTURE.md를 읽고 apps/web-game/src/main.ts의 boot, openingStage, isTown을 추적한다. 개발 시나리오와 일반 캠페인을 구별한다.
2. packages/game-core/src/time/stage.ts의 MVP_STAGE, world/mvp-world.ts의 16×16 예제, apps/web-game/src/dev/showcase-morning.ts의 20×12 예제를 비교한다. StageDefinition.world에 크기와 셀 배열이 들어간다.
3. 일반 캠페인은 `openingTownStage(stageParam)`이 `?stage=1|2|3`을 `island-1|2|3` 설정으로 연다. 설정은 packages/game-content/src/maps/에 있고, application/campaign.ts가 매번 새 world를 만든 뒤 실제 stageId로 application/town.ts의 밸런스와 application/fishing.ts의 어장을 적용한다. MVP와 개발 예제는 이 목록에 넣지 않는다.

## 설정 파일

| 역할                | 경로                                                                              |
| ------------------- | --------------------------------------------------------------------------------- |
| 섬 목록             | `packages/game-content/src/maps/index.ts`의 `CAMPAIGN_MAPS`                       |
| 1스테이지 32×24     | `packages/game-content/src/maps/island-1.ts`                                      |
| 2스테이지 40×32     | `packages/game-content/src/maps/island-2.ts`                                      |
| 3스테이지 48×36     | `packages/game-content/src/maps/island-3.ts`                                      |
| 지형 문자와 행 검사 | `packages/game-content/src/maps/terrain.ts`                                       |
| 설정 타입           | `packages/game-content/src/maps/types.ts`                                         |
| 목표·선행 스테이지  | 각 맵의 `requiredGoals`, `optionalGoals`, `prerequisiteStageId`, `nextStageId`    |
| 플레이 생성·검사    | `apps/web-game/src/application/campaign.ts`의 `campaignStage`, `openingTownStage` |
| 클리어 기록·해금    | `apps/web-game/src/application/campaign-progress.ts`                              |
| 스테이지 밸런스     | `packages/game-content/src/town-balance.json`의 `stages["island-1"]` 등           |
| 선택 화면 링크      | `apps/web-game/src/presentation/world-map.ts`의 `CAMPAIGN_MAPS`와 `?stage=`       |

지형 행의 첫 줄이 y = 0(남쪽)이고, 각 줄은 서쪽에서 동쪽으로 읽는다. `cellSize`는 1이다. 인덱스는 `y * width + x`다.

| 문자 | kind       | buildable | walkable |
| ---- | ---------- | --------- | -------- |
| `.`  | ground     | true      | true     |
| `~`  | water      | false     | false    |
| `=`  | restricted | false     | true     |

## 새 맵 제작 순서

1. `packages/game-content/src/maps/`에 설정 파일을 추가한다. 고유 `islandId`, `stageId`, 표시명, 소개, 선행·다음 stageId, 필수·선택 목표, 가로·세로, `rows`, 자연물, 초기 시설, 주민, 초기 재고, 채집 정의를 적는다. `CAMPAIGN_MAPS`에 넣고, `town-balance.json`의 `stages`에도 같은 `stageId`를 추가한다. 선택 화면은 `CAMPAIGN_MAPS`를 읽는다. 필수 목표가 비어 있으면 자동으로 클리어되지 않는다.
2. `openingTownStage`가 그 ID로 `campaignStage`를 호출하게 되어 있는지 확인한다. `townStage`는 실제 `stageId`를 받은 뒤에 밸런스를 읽고, 그다음 최종 지형에서 어장을 만든다. 기본 MVP와 개발 예제의 상수는 유지한다. 수치는 [BALANCE](BALANCE.md)를 따른다.
3. `rows` 길이는 height, 각 행 길이는 width와 같아야 한다. 범위 밖 좌표, 물 위의 시설·주민, 막힌 작업소·창고 출입구는 `campaignStage`가 실패로 보고한다.
4. 물은 맵 `rows`에 먼저 적고, 어장은 최종 지형에서 생성한다. [낚시 가이드](FISHING.md)를 참고한다. 물가에 2×2 오두막을 놓을 공간과 출입 경로가 있어야 한다. 물이 없는 맵에는 낚시 오두막 목록이 붙지 않는다.
5. 건물 면적과 회전, 입구, 자원, 주민이 겹치거나 경계를 넘지 않는지 검사한다. 창고 ID는 `storage-1`, 초기 재고 슬롯은 `storage-1:slot-1`처럼 맞춘다. 시작 지점에서 작업소와 창고까지 걸어갈 수 있어야 한다. 맵이 커져도 첫 공급망은 가까이 둔다.
6. `main.ts`는 선택한 캠페인 stageId로 GameSession을 열고, 마을 HUD와 작업소 일꾼 배정을 유지한다. 카메라는 맵 중심에서 시작한다.

### 작성 예시

기존 1스테이지를 줄인 형태다. 남쪽 네 줄이 바다이고, 작업소와 창고는 물가에서 조금 떨어진 육지에 둔다.

```ts
import { timberGather } from '../professions';
import { paintRows } from './terrain';
import type { CampaignMap } from './types';

export const island1Map: CampaignMap = {
  islandId: '1',
  stageId: 'island-1',
  title: '작은 어촌의 저녁',
  width: 32,
  height: 24,
  rows: paintRows(32, 24, ({ fill }) => {
    fill(0, 0, 31, 3, '~');
  }),
  naturalElements: [{ id: 'tree-1', x: 4, y: 20, kind: 'timber' }],
  initialFacilities: [
    { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 8, y: 9 }, rotation: 0 },
    { id: 'storage-1', kind: 'storage', anchor: { x: 13, y: 9 }, rotation: 0 },
  ],
  residents: [{ id: 'resident-1', x: 10, y: 12, sex: 'female' }],
  initialSources: [{ id: 'tree-1', x: 4, y: 20, kind: 'timber', resourceId: 'wood', quantity: 3 }],
  initialStorage: [
    { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 24 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'stone', quantity: 16 },
    { facilityId: 'storage-1', slotId: 'storage-1:slot-3', resourceId: 'food', quantity: 10 },
  ],
  gathering: [timberGather],
};
```

직접 행을 적을 때는 아래처럼 한 줄 길이를 width에 맞춘다.

```ts
rows: [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '................................',
  // y = 5 이상도 width 32자로 채운다
],
```

2스테이지는 운반 띠를 `=`로 두고, 동쪽 들판은 `.`로 비워 둔다. 3스테이지는 서쪽 나무와 동쪽 바위를 `naturalElements`와 `initialSources`에 같은 ID로 적고, 마을 중심은 이후 학교·도서관 부지로 비워 둔다.

스테이지 수치만 바꾸려면 `town-balance.json`에 해당 `stageId` 객체를 둔다. 빈 객체는 `defaults`를 그대로 쓴다.

```json
"stages": {
  "island-1": {},
  "island-2": { "storage": { "sharedCapacityVolume": 240 } }
}
```

## 검증 및 인수

저장소 루트에서 다음을 실행한다.

```sh
pnpm exec vitest run packages/game-core/src/world/world.test.ts packages/game-core/src/world/door.test.ts apps/web-game/src/application/town.test.ts apps/web-game/src/application/campaign.test.ts tests/fishing.test.ts
pnpm exec vitest run apps/web-game/src/presentation/map-camera.test.ts apps/web-game/src/presentation/world-layout.test.ts
pnpm verify
```

`apps/web-game/src/application/campaign.test.ts`는 `openingTownStage`와 `campaignStage`를 호출한다. 32×24, 40×32, 48×36의 크기·지형·밸런스와 연속 생성 시 상태 독립성을 확인한다. 잘못된 지형 길이, 범위 밖 시설, 출입 불가 배치는 실패해야 한다. 1배속과 4배속에서 이동·운반·식사와 진행 시간을 비교한다. 목표 판정은 `campaign-goals.test.ts`와 `packages/game-core/src/campaign/progress.test.ts`가 본다. 개발 서버에서는 첫 실행 기준 `/?stage=1`만 열리고, 잠긴 `/?stage=2`와 `/?stage=3`은 월드맵으로 돌아간다. 맵 생성 함수 자체는 해금과 별개로 테스트할 수 있다. 시험용 기록은 `?campaignStore=test`로 실제 저장 키와 분리한다.
