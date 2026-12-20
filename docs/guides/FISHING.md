# 물과 낚시

- 맵에는 water 한 종류만 둔다. walkable과 buildable은 false다. 모서리와 수심은 저장하지 않는다. 기본 마을 `mvp-single-city`와 아침 시연 20×12는 application/fishing.ts가 호수·연못을 덧그린다. 캠페인 맵은 packages/game-content/src/maps의 `~` 칸이 물이고, 같은 fishing.ts가 최종 지형에서 어장을 만든다. 신규 플레이에만 지형을 적용한다.
- presentation/pond-surface.ts는 각 칸의 중심·변 중앙·꼭짓점을 주변 물 분포로 평가한다. 삼각형을 색 구간으로 잘라 이어 붙인다. 대각선만 맞닿은 점은 육지로 남긴다. 지형 선택은 원래 그리드가 담당한다. 물가 장식은 pond-details.ts에서 바꾼다.
- 음식건물 메뉴에서 낚시 오두막을 고른다. 2×2 육지 중 한 변 이상이 물과 접해야 한다. 부두는 장식이고 주민은 걸어갈 수 있는 육지에서 작업한다. 상하좌우로 연결된 물만 해당 작업장의 어장으로 사용한다.
- 물고기 잔량은 물 지형과 별개인 물류 자원이다. 시작 시 보행 가능 지형에 인접한 물칸에 24마리씩 배치한다. 재생은 없다. 작업자는 최대 두 명이며 한 번에 한 마리를 오두막에 보관한다. 오두막의 6자리가 재고와 예약으로 차면 낚시꾼이 다음 어획물을 창고로 직접 운반한다. 실제 재고가 6마리일 때는 유휴 주민도 오두막에서 한 마리씩 창고로 옮길 수 있다. 두 곳 모두 여유가 없으면 새 작업을 보류하고 자리가 나면 재개한다. packages/game-content/src/professions.ts의 fishGather.durationTicks가 한 번의 낚시 시간이다. 생선은 식량 합계에 포함된다. 식사가 켜진 스테이지에서만 먹는다.
- pnpm exec vitest run tests/fishing.test.ts 로 모서리, 배치, 작업 위치와 입고를 확인한다. 개발 서버의 /?showcaseVillage=9 에는 완성된 오두막과 지정된 작업자가 있다. 재생 후 밀짚모자, 찌, 입고, 집중 모드의 색을 확인한다.

## 그래픽 확인

presentation/models/fishing.ts에서 오두막, 성별 복장과 밀짚모자를 조정한다. models/catch.ts는 물고기, 낚시 진행률에 따른 팔과 낚싯대, 운반 상자와 창고 적재를 담당한다. 오두막 건조대는 실제 입고량을 한 마리씩 최대 여섯 마리까지 표시한다. 운반자가 가져간 생선은 즉시 사라진다. 창고는 입고된 수량만 상자 하나에 두 마리씩 최대 네 단까지 보여 준다. 실제 수량은 변경하지 않는다. pnpm exec vitest run apps/web-game/src/presentation/models/catch.test.ts 로 재고 증감과 낚시 단계를 검사한다.
