# 캠페인 목표와 해금

맵 크기와 지형은 [맵 추가 가이드](ADD_MAP.md)를 따른다. 이 문서는 클리어 조건, 진행 기록, 조회 진입점을 다룬다.

## 데이터

`packages/game-content/src/maps`의 `CAMPAIGN_MAPS`가 stageId, 표시명, 소개, 선행·다음 ID, 필수·선택 목표를 가진다. `application/campaign.ts`의 `stageFromMap`이 그 목표를 `StageDefinition.campaign`에 복사한다. 맵 생성과 개발 시나리오는 해금 검사를 하지 않는다.

| 스테이지 | 필수 목표                                                | 비고                     |
| -------- | -------------------------------------------------------- | ------------------------ |
| island-1 | 낚시 오두막 1, 모닥불 1, 생선 굽기 10, 클리어까지 아사 0 | 확정 시험 목표           |
| island-2 | 농장 1 완공                                              | 최종 콘텐츠 전 임시 목표 |
| island-3 | 채석장 1 완공                                            | 최종 콘텐츠 전 임시 목표 |

선택 목표는 비어 있으면 패널 오른쪽을 숨긴다. 선택 목표 미완료는 해금에 영향이 없다. 임시 목표는 해당 맵 파일의 `requiredGoals`만 바꾸면 교체된다.

## 판정

`packages/game-core/src/campaign/progress.ts`가 플레이별 누계와 성공·실패를 틱 단위로 판정한다. 건설 예약·취소는 세지 않고, 최초 완공은 해체 후에도 유지한다. 생선 굽기는 `life/campfire.ts`의 `arrive`에서 생선이 실제로 빠진 뒤에만 1 오른다. 아사는 `food/progress.ts`의 starvation만 본다. 같은 틱에 아사와 마지막 조리가 있으면 실패가 이긴다. 클리어 이후의 아사나 해체는 결과를 되돌리지 않는다. 목표가 비어 있으면 클리어하지 않는다.

## 기록과 진입

마을 저장과는 별도로 `friendlanders.campaign.v1`에 `{ version: 1, cleared: stageId[] }`를 둔다. 시험은 `?campaignStore=test`일 때 `friendlanders.campaign.v1.test`를 쓴다. 첫 실행은 island-1만 연다. 잠긴 `?stage=2|3`은 사유와 함께 월드맵으로 돌린다. 현재 마을은 저장되지 않으므로 다음 스테이지·월드맵 이동 전에 알린다.

## 조회

- 세션: `GameSession.queryCampaign()`
- 코어: `queryCampaign(state)`
- 기록: `loadCampaignRecord`, `campaignWorldEntries`, `campaignIslandAccess`

반환 값에는 `status`, `failReason`, 목표별 `current`·`target`·`done`·`state`(`pending`·`holding`·`done`·`failed`)·`progress`, `nextStageId`가 있다.

## 화면

하단 `?` 다음에 `진행도` 버튼이 있다. 트레이가 열리면 `?` → 진행도 → 취소 순서다. 목표 문구와 수치는 버튼을 눌렀을 때만 패널에 나온다. 클리어 뒤에는 구석의 `클리어` 버튼으로 다음 스테이지, 월드맵, 계속 플레이를 다시 연다. 실패하면 재도전 또는 월드맵을 고른다.

## 화면 검증
presentation/campaign-panel.ts와 town.css에서 진행도·결과 창을, world-map.ts와 world-map.css에서 잠금 상태와 항로를 관리한다. 격리된 브라우저 프로필에서 ?campaignStore=test로 진입한다. 잠긴 섬은 회색과 자물쇠, 선택 가능한 섬은 금색, 클리어한 섬은 체크로 표시한다. 진행도는 버튼으로만 열고 좁은 화면과 건설 트레이에서 버튼이 겹치지 않는지 확인한다. 계속 플레이 후 속도를 바꾸고 다시 클리어 창을 열면 일시정지되고 닫으면 직전 속도를 복원한다. 저장 실패 시 재시도 성공 후 다음 스테이지 이동이 가능하다.
