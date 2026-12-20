# 마을 공통 설정 테스트 검토

> 후속 [Phase 94~99](PHASE-94-99.md)에서 아래 37건을 대조했다. 추가 6건과 함께 [설정 TC](fg-13/COVERAGE-REVIEW.md)에 연결했다. 아래는 변경 전 검토 기록이다.

이 문서는 `town-balance.json` 로딩과 설정 변경 동작을 검증한 Vitest를 후속 요구사항 연결용으로 정리한다. 기존 카탈로그 JSON, 실행 이력, 요구사항 맵은 수정하지 않았다.

실행 명령:

```powershell
pnpm exec vitest run apps/web-game/src/application/town-balance.product.test.ts apps/web-game/src/application/town-balance.inject.test.ts apps/web-game/src/application/town-balance.behavior.test.ts apps/web-game/src/application/town-balance.graphics.test.ts --pool=forks --maxWorkers=1
```

최종 실행 결과: 4파일, 37테스트, 통과 37, 실패 0.

제품 JSON을 읽는 테스트와 변경값을 주입하는 테스트를 파일로 나눴다. 제품 JSON 파일은 테스트 중 수정하지 않았다. 해석은 `loadTownBalanceDocument` → `resolveTownBalance` → `townStage` → `createPlay` 경로를 사용한다.

현재 제품 기본값 확인은 `records the current product warehouse and day length from the JSON file`에만 두었다. 동작 테스트는 주입값과 상대 규칙을 본다.

관련 요구사항 ID 후보: UR-13-016, Q-13-05, SR-13-004, UR-01-001, SR-01-001, SR-06-004, SR-04-008, UR-04-022, UR-07-008, NFR-MAINT-002.

---

## 제품 JSON

### loads the product JSON through the same resolver the town play uses

- 설정 키: `schemaVersion`, `realSecondsPerDay`, `ticksPerDay`, `workStart`, `workEnd`, `sleepStart`, `sleepEnd`, `storage.sharedCapacityVolume`, `storage.slotCount`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.product.test.ts`
- Vitest의 정확한 실행 제목: `product town-balance.json > loads the product JSON through the same resolver the town play uses`
- 검증 목적: 제품 JSON이 마을 플레이와 같은 해석 경로로 읽히는지 확인한다.
- 사전 조건: `apps/web-game/src/application/town-balance.json`이 존재한다.
- 변경한 설정값: 없음
- 기대 결과: 해석값·스테이지·창고 용량이 JSON과 같고, 근무 시작 분은 `work`이며, 로드 전후 JSON 내용이 같다.
- 실제 관찰 결과: 통과. 플레이 `storage-1` 용량이 JSON 창고 용량과 같았다.
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 브라우저에서 JSON을 다시 불러오는 재시작 흐름

### keeps village-nine meal quantity while inheriting the other food defaults

- 설정 키: `stages.village-nine.food.mealQuantity`, `food.satietyGameMinutes.wheat`, `storage.sharedCapacityVolume`, `realSecondsPerDay`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.product.test.ts`
- Vitest의 정확한 실행 제목: `product town-balance.json > keeps village-nine meal quantity while inheriting the other food defaults`
- 검증 목적: 스테이지 부분 재정의가 나머지 기본값을 유지하는지 확인한다.
- 사전 조건: 제품 JSON의 `village-nine` 재정의가 있다.
- 변경한 설정값: 없음
- 기대 결과: 식사량은 스테이지 값, 포만·창고·하루 길이는 defaults를 따른다.
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: `village-nine` 외 다른 스테이지 파일

### does not apply town JSON onto the independent MVP fixture

- 설정 키: `storage.sharedCapacityVolume`, `storage.slotCount`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.product.test.ts`
- Vitest의 정확한 실행 제목: `product town-balance.json > does not apply town JSON onto the independent MVP fixture`
- 검증 목적: 독립 MVP fixture가 마을 JSON을 적용하지 않는지 확인한다.
- 사전 조건: `MVP_STAGE`를 `townStage` 없이 생성한다.
- 변경한 설정값: 없음
- 기대 결과: 공유 용량 없음, 슬롯 3, 용량 120
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 10번 마을 `baseTownStage` 전체 경로

### records the current product warehouse and day length from the JSON file

- 설정 키: `realSecondsPerDay`, `storage.sharedCapacityVolume`, `workStart`, `workEnd`, `sleepStart`, `sleepEnd`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.product.test.ts`
- Vitest의 정확한 실행 제목: `product town-balance.json > records the current product warehouse and day length from the JSON file`
- 검증 목적: 현재 제품 기본 밸런스 값을 동작 규칙과 분리해 기록한다.
- 사전 조건: 제품 JSON을 읽는다.
- 변경한 설정값: 없음
- 기대 결과: 하루 60초, 창고 240, 근무 08:00–17:00, 수면 23:00–08:00
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-01-001, SR-01-001, SR-06-004
- 검증하지 못한 범위: 디자이너가 JSON을 바꾼 뒤의 새 기본값. 이 테스트는 현재 값 스냅샷이다.

---

## 주입 설정

### rejects a missing required default without reading a second loader

- 설정 키: `realSecondsPerDay`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > rejects a missing required default without reading a second loader`
- 검증 목적: 필수 키 누락을 같은 해석 함수가 거부하는지 확인한다.
- 사전 조건: 제품 JSON을 메모리에서 복제한다.
- 변경한 설정값: `defaults.realSecondsPerDay` 삭제
- 기대 결과: `TownBalanceError`, 경로에 `realSecondsPerDay` 포함
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: 다른 필수 키 각각의 누락 메시지 전문

### rejects a wrong type, an unknown key, and an out-of-range clock

- 설정 키: `gameMinutesPerCell`, 미등록 키, `workStart`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > rejects a wrong type, an unknown key, and an out-of-range clock`
- 검증 목적: 자료형, 미등록 키, HH:mm 형식을 거부한다.
- 사전 조건: 제품 JSON 복제본
- 변경한 설정값: `gameMinutesPerCell: '15'`, `happiness: 1`, `workStart: '8:00'`
- 기대 결과: 각 경로를 포함한 오류
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: 모든 키의 개별 범위 표

### rejects overlapping work and sleep windows and a day that is not 1440 ticks

- 설정 키: `workEnd`, `sleepStart`, `ticksPerDay`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > rejects overlapping work and sleep windows and a day that is not 1440 ticks`
- 검증 목적: 근무·수면 겹침과 하루 분 고정을 검사한다.
- 사전 조건: 제품 JSON 복제본
- 변경한 설정값: `workEnd: '23:30'`, `ticksPerDay: 1000`
- 기대 결과: 해석 거부
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-06-004, SR-01-001
- 검증하지 못한 범위: 자정을 넘는 근무 구간의 모든 조합

### rejects a mill buffer smaller than one production output

- 설정 키: `facilities.test-mill.outputCapacity`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > rejects a mill buffer smaller than one production output`
- 검증 목적: 1회 산출보다 작은 버퍼를 거부한다.
- 사전 조건: 제품 문서에 호출자 재정의
- 변경한 설정값: `outputCapacity: 0`
- 기대 결과: `outputCapacity` 오류
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: `facilityCatalog.outputStore`와 레시피 불일치의 모든 시설

### applies injected slot count, crop yield, tree wood, and food research onto the play stage

- 설정 키: `storage.slotCount`, `crops.grain.yieldQuantity`, `trees.pine.woodQuantity`, `life.foodResearchMinutes`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > applies injected slot count, crop yield, tree wood, and food research onto the play stage`
- 검증 목적: 주입값이 플레이 스테이지에 고정되는지 확인한다.
- 사전 조건: `townStage(MVP_STAGE, false, override)`
- 변경한 설정값: slotCount 7, grain yield 2, pine wood 3, foodResearchMinutes 7
- 기대 결과: 플레이 스테이지에 같은 값이 들어간다.
- 실제 관찰 결과: 통과. 슬롯 7, 수확 2, 목재 3, 재탐색 7
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: `foodResearchMinutes`의 실제 재탐색 대기. 현재 식사 재시도는 `supplyMark` 기준이다.

### treats an allowed zero as a present value rather than a missing key

- 설정 키: `life.wanderRadius`, `fieldTillGameMinutes`, `life.wanderWaitMinutes`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > treats an allowed zero as a present value rather than a missing key`
- 검증 목적: 허용된 0을 누락으로 보지 않고, 나머지 기본값을 유지한다.
- 사전 조건: 제품 문서 + 호출자 재정의
- 변경한 설정값: wanderRadius 0, fieldTillGameMinutes 0
- 기대 결과: 0이 유지되고 wanderWaitMinutes는 기본값
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: 다른 0 허용 키 전부

### applies a stage override and keeps unspecified defaults

- 설정 키: `stages.*.storage.sharedCapacityVolume`, `storage.slotCount`, `realSecondsPerDay`, `food.satietyGameMinutes.apple`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > applies a stage override and keeps unspecified defaults`
- 검증 목적: 스테이지 부분 재정의와 기본값 유지를 확인한다.
- 사전 조건: 복제 JSON의 stages를 교체
- 변경한 설정값: mvp-single-city 창고 301, village-nine mealQuantity 1
- 기대 결과: 301 마을만 용량이 바뀌고 슬롯·하루 길이·사과 포만은 기본값
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 배열 통째 교체 사례

### lets a caller override win over defaults and stage values

- 설정 키: `realSecondsPerDay`, `storage.sharedCapacityVolume`, `gameMinutesPerCell`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > lets a caller override win over defaults and stage values`
- 검증 목적: 호출자 재정의가 최종 우선인지 확인한다.
- 사전 조건: `townStage`에 override 전달
- 변경한 설정값: realSecondsPerDay 30, sharedCapacityVolume 480
- 기대 결과: 하루 30초, 창고 480, 이동 분은 기본값 유지
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 호출자가 `sharedCapacityVolume`을 스테이지에 직접 박은 경우의 우선권 전부

### keeps two plays independent when only one override changes

- 설정 키: `storage.sharedCapacityVolume`, `realSecondsPerDay`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > keeps two plays independent when only one override changes`
- 검증 목적: 한 플레이의 용량 변경이 다른 플레이를 오염시키지 않는지 확인한다.
- 사전 조건: 같은 실행에서 플레이 두 개
- 변경한 설정값: 두 번째 플레이만 창고 301
- 기대 결과: 첫 플레이는 제품 용량, 둘째는 301, 하루 길이는 둘 다 기본값
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 두 플레이를 번갈아 장시간 진행하는 전역 오염

### restores a save with its own capacity and fills only a missing shared field

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.inject.test.ts`
- Vitest의 정확한 실행 제목: `injected town balance values > restores a save with its own capacity and fills only a missing shared field`
- 검증 목적: 저장 당시 용량을 유지하고, 빠진 공유 용량만 채운다.
- 사전 조건: 용량 301로 만든 플레이
- 변경한 설정값: 저장 스테이지·경제에서 sharedCapacityVolume/capacityVolume 제거
- 기대 결과: 원래 저장은 301 유지, 누락 저장은 제품 용량으로 채우고 목재 24 유지
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: 용량 축소 저장에서 재고를 지우지 않는 전체 시나리오, 실제 파일 저장 포맷

---

## 동작

### advances twice as many game minutes when the day is half as long

- 설정 키: `realSecondsPerDay`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > advances twice as many game minutes when the day is half as long`
- 검증 목적: 하루 길이 변경이 실제 시간 진행량을 바꾸는지 확인한다.
- 사전 조건: 마을 플레이, 1배속, 1000ms 진행
- 변경한 설정값: 60초와 30초
- 기대 결과: 24분과 48분
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-01-001, SR-01-001
- 검증하지 못한 범위: 지원하지 않는 하루 길이의 생성 거부 전부

### uses injected work hours for commute, mill production, and the rest boundary

- 설정 키: `workStart`, `workEnd`, `sleepStart`, `sleepEnd`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > uses injected work hours for commute, mill production, and the rest boundary`
- 검증 목적: 근무시간 변경이 수면·생산·휴식 판정과 실제 제재 생산을 바꾸는지 확인한다.
- 사전 조건: 아침 마을, 제재공만 출근 가능
- 변경한 설정값: 근무 09:00–16:00, 수면 23:00–09:00
- 기대 결과: 08:30 생산 없음, 09:00 생산 발생, 16:00 생산 없음
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-06-004, UR-13-016
- 검증하지 못한 범위: 직업별 `laborCatalog.shift`가 있는 경우

### treats injected rest and sleep windows as the complement of work

- 설정 키: `workStart`, `workEnd`, `sleepStart`, `sleepEnd`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > treats injected rest and sleep windows as the complement of work`
- 검증 목적: 자율시간이 근무·수면의 여집합인지 확인한다.
- 사전 조건: 주입 시간표 스테이지
- 변경한 설정값: 근무 09:00–16:00, 수면 22:00–09:00
- 기대 결과: 08:59 sleep, 09:00 work, 16:00 rest, 22:00 sleep
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-06-004
- 검증하지 못한 범위: UI 문구에 박힌 시간

### runs sleep at the configured automatic rate and restores the manual speed at wake

- 설정 키: `sleepPlaybackRate`, `sleepEnd`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > runs sleep at the configured automatic rate and restores the manual speed at wake`
- 검증 목적: 수면 자동 배속과 기상 후 수동 배속 복귀를 확인한다.
- 사전 조건: 수동 배속 1
- 변경한 설정값: sleepPlaybackRate 2
- 기대 결과: 수면 중 배속 2, 1000ms에 `ticksPerDay * 2 / realSecondsPerDay`분 진행, 기상 후 배속 1
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-01-001, SR-01-001
- 검증하지 못한 범위: 일시정지 중 자동 배속, 수동 4배와 자동 배속의 비곱셈 전부

### walks one open cell in the configured game minutes and halves that on a road

- 설정 키: `gameMinutesPerCell`, `roadSpeedMultiplier`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > walks one open cell in the configured game minutes and halves that on a road`
- 검증 목적: 이동 속도와 도로 배율이 실제 도착 시간을 바꾸는지 확인한다.
- 사전 조건: 주민-1이 (4,4), 목적지 (5,4), 배회 반경 0
- 변경한 설정값: 칸당 30분, 도로 배율 2
- 기대 결과: 평지 30분, 도로 15분
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-04-008, UR-04-022
- 검증하지 못한 범위: 보행 보간 화면, 연출용 시연 속도

### fills, reserves, withdraws, and marks a 301 warehouse full without touching another play

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > fills, reserves, withdraws, and marks a 301 warehouse full without touching another play`
- 검증 목적: 창고 총용량이 입고·출고·예약·만재에 쓰이는지 확인한다.
- 사전 조건: 창고를 비운 용량 301 플레이와 기본 플레이
- 변경한 설정값: sharedCapacityVolume 301
- 기대 결과: 301 입고 성공, 추가 1 실패, 1 출고 후 1 예약 시 잔여 0, 다른 플레이 용량 불변
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016, SR-13-004
- 검증하지 못한 범위: 용량 480, 품목 부피가 1이 아닌 경우

### stops mill production when a capacity-3 buffer is full and resumes after a transfer

- 설정 키: `facilities.test-mill.outputCapacity`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > stops mill production when a capacity-3 buffer is full and resumes after a transfer`
- 검증 목적: 작업장 임시 버퍼가 생산 중단·재개를 바꾸는지 확인한다.
- 사전 조건: 제재소 출근, 창고를 채워 자동 반출을 막음
- 변경한 설정값: mill outputCapacity 3
- 기대 결과: 출력 3에서 멈춤, 반출 후 다시 증가
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-13-004
- 검증하지 못한 범위: 버퍼 8·12의 모든 경계

### matures grain after the injected crop growth time

- 설정 키: `crops.grain.growthGameMinutes`, `crops.grain.yieldQuantity`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > matures grain after the injected crop growth time`
- 검증 목적: 작물 성장 시간이 실제 성숙 시점을 바꾸는지 확인한다.
- 사전 조건: 농장 출근 후 (3,3) 파종
- 변경한 설정값: growth 60분, yield 2
- 기대 결과: 파종 후 59분 growing, 60분 mature, 예상 수확 2
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 당근 성장, 기본 2880분 완주

### finishes till and sow sooner when those field times are shortened

- 설정 키: `fieldTillGameMinutes`, `fieldSowGameMinutes`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > finishes till and sow sooner when those field times are shortened`
- 검증 목적: 경작·파종 시간이 실제 파종 완료 시각을 바꾸는지 확인한다.
- 사전 조건: 같은 농장 출근 절차
- 변경한 설정값: 60/60과 10/10
- 기대 결과: 짧은 설정의 `sownAt`이 더 이르다
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 0분일 때 도착 즉시 완료

### ripens a fruit tree and regenerates fruit on the injected timers

- 설정 키: `trees.fruit.growthGameMinutes`, `trees.fruit.fruitRegenGameMinutes`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > ripens a fruit tree and regenerates fruit on the injected timers`
- 검증 목적: 나무 성장과 열매 재생이 주입 시간을 따르는지 확인한다.
- 사전 조건: 임업소 출근 후 식재
- 변경한 설정값: 성장 30분, 재생 40분
- 기대 결과: 29분 growing, 30분 mature·열매 가능, 섭취 후 재생 시각에 다시 가능
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 기본 재생 1440분 완주

### keeps wheat satiety for the injected minutes after a meal

- 설정 키: `food.satietyGameMinutes.wheat`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > keeps wheat satiety for the injected minutes after a meal`
- 검증 목적: 음식별 포만 지속시간이 실제 식사 후 허기 시각을 바꾸는지 확인한다.
- 사전 조건: village-nine 아침 마을, 창고에 밀, 08:00 허기
- 변경한 설정값: wheat 포만 30분
- 기대 결과: `hungryAt - lastMealAt === 30`, 상태 satiated
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 당근·사과 포만 시간을 각각 식사로 확인

### does not start a meal when meal quantity is injected as zero

- 설정 키: `food.mealQuantity`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > does not start a meal when meal quantity is injected as zero`
- 검증 목적: 식사량 0이 실제 식사를 막는지 확인한다.
- 사전 조건: 밀이 있는 허기 주민
- 변경한 설정값: mealQuantity 0
- 기대 결과: lastMealAt 0 유지, 밀 수량 불변
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: mealQuantity 2 이상

### keeps wander radius 0 from starting a wander and lets radius 4 wander in rest

- 설정 키: `life.wanderRadius`, `life.wanderWaitMinutes`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > keeps wander radius 0 from starting a wander and lets radius 4 wander in rest`
- 검증 목적: 배회 반경이 자율시간 실제 배회를 바꾸는지 확인한다.
- 사전 조건: 아침 마을, 18:00, 조기 귀가 0
- 변경한 설정값: 반경 0과 4, 대기 0
- 기대 결과: 반경 0은 wandering 없음, 반경 4는 wandering 발생
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 대기 12분의 정확한 재출발 시각

### sends residents home at rest start when early return is certain

- 설정 키: `life.earlyReturnPermille`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > sends residents home at rest start when early return is certain`
- 검증 목적: 조기 귀가 비율이 휴식 시작 귀가를 바꾸는지 확인한다.
- 사전 조건: 아침 마을, 17:00, 주택 있음
- 변경한 설정값: 0과 1000
- 기대 결과: 0은 returning 없음, 1000은 returning 또는 indoor-sleep
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: SR-06-004
- 검증하지 못한 범위: 400‰의 개별 주민 추첨 결과

### ripens a pine on the injected tree growth time

- 설정 키: `trees.pine.growthGameMinutes`, `trees.pine.woodQuantity`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > ripens a pine on the injected tree growth time`
- 검증 목적: 소나무 성장 시간과 목재량이 실제 나무 상태에 반영되는지 확인한다.
- 사전 조건: 임업소 출근 후 식재
- 변경한 설정값: 성장 20분, 목재 3
- 기대 결과: expectedWood 3, 19분 growing, 20분 mature
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 자작나무 개별 성장

### uses injected daylight hours for the environment phase

- 설정 키: `daylightStart`, `daylightEnd`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > uses injected daylight hours for the environment phase`
- 검증 목적: 낮 구간 설정이 환경 낮/밤 판정을 바꾸는지 확인한다.
- 사전 조건: 주입 스테이지
- 변경한 설정값: 08:00–18:00
- 기대 결과: 07:59 night, 08:00 day, 18:00 night
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-01-001
- 검증하지 못한 범위: 화면 조명 전환

### accepts only the injected speed list

- 설정 키: `speeds`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.behavior.test.ts`
- Vitest의 정확한 실행 제목: `town balance behavior > accepts only the injected speed list`
- 검증 목적: 지원 배속 목록이 실제 배속 명령을 제한하는지 확인한다.
- 사전 조건: 마을 플레이
- 변경한 설정값: speeds `[1, 2, 4, 8]`
- 기대 결과: 8배 허용, 기본 목록에서는 8배 거부
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-01-001
- 검증하지 못한 범위: `defaultSpeed`의 시작 배속 적용. `createPlay`는 현재 1로 시작한다.

---

## 그래픽

### packs a warehouse into 6 bays and 4 tiers without a seventh bay

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > packs a warehouse into 6 bays and 4 tiers without a seventh bay`
- 검증 목적: 창고 용량이 6칸·4층·24층 배치로 나뉘는지 확인한다.
- 사전 조건: 제품 창고 용량으로 `pack` 호출
- 변경한 설정값: 없음
- 기대 결과: 베이 6, 층 4, 층 수 24, 수량 합이 용량과 같음
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 3D 모델 간격·재질

### keeps the remainder when capacity 301 is packed into 24 layers

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > keeps the remainder when capacity 301 is packed into 24 layers`
- 검증 목적: 24로 나누어떨어지지 않는 용량의 나머지를 보존하는지 확인한다.
- 사전 조건: 용량 301, 목재 301
- 변경한 설정값: pack 용량 301
- 기대 결과: 층 수 24 이하, 수량 합 301, 7번째 칸 없음
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 혼합 품목 301 배치의 시각 압축

### changes mill display stages from the buffer capacity and ignores warehouse capacity

- 설정 키: `facilities.test-mill.outputCapacity`, `facilities.builders-workshop.displayReferenceQuantity.plank`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > changes mill display stages from the buffer capacity and ignores warehouse capacity`
- 검증 목적: 작업장 단계가 버퍼 한도로 계산되고 창고 용량과 분리되는지 확인한다.
- 사전 조건: `stockStage`와 제품 표시 용량
- 변경한 설정값: 한도 12·3, 수량 10·3
- 기대 결과: 0은 0단계, 12 중 10은 4단계, 3 중 3은 4단계, 12 중 3은 1단계
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 한도 4 미만에서 단계가 건너뛰는 화면

### changes live mill stack stage when the play buffer capacity changes

- 설정 키: `facilities.test-mill.outputCapacity`, `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > changes live mill stack stage when the play buffer capacity changes`
- 검증 목적: 플레이 버퍼 용량 변경이 `buildingStock` 단계를 바꾸고, 창고 용량과 독립인지 확인한다.
- 사전 조건: 제재소 출력 3
- 변경한 설정값: 버퍼 3과 12, 창고 301
- 기대 결과: 버퍼 3이면 4단계, 버퍼 12이면 1단계, 창고 용량 301
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 입력 표시 기준을 플레이 재정의로 바꾸는 경로. 입력 표시는 제품 `townDisplayCapacity`를 읽는다.

### marks a warehouse full only when shared remaining volume is zero

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > marks a warehouse full only when shared remaining volume is zero`
- 검증 목적: 4단계 표시와 실제 만재 판정을 구분한다.
- 사전 조건: 용량 12, 초기 재고 없음
- 변경한 설정값: 창고 용량 12, 목재 10 후 2 추가
- 기대 결과: 10개일 때 4단계이지만 full이 아님, 12개일 때 full
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: 선택 패널 문구

### reads G05 and G06 example quantities from the product warehouse capacity

- 설정 키: `storage.sharedCapacityVolume`
- 테스트 파일 경로: `apps/web-game/src/application/town-balance.graphics.test.ts`
- Vitest의 정확한 실행 제목: `town balance graphics > reads G05 and G06 example quantities from the product warehouse capacity`
- 검증 목적: G05·G06 예시 수량이 제품 창고 용량에서 계산되는지 확인한다.
- 사전 조건: 제품 JSON 용량
- 변경한 설정값: 없음
- 기대 결과: 칸 용량 `ceil(용량/6)`, 스택 수량 `[0..4]`의 `floor(tier * 칸용량 / 4)`, 당근 5·밀 5가 한 층
- 실제 관찰 결과: 통과
- 관련 요구사항 ID 후보: UR-13-016
- 검증하지 못한 범위: G05·G06 화면 품질, 슬라이더 조작

---

## Cursor 검토 당시 검증하지 못한 설정과 남은 문제

- `defaultSpeed`: 해석·검증은 되지만 `createPlay` 시작 배속은 1이다.
- `life.foodResearchMinutes`: 스테이지에는 들어가지만 식사 재탐색 타이머로는 쓰이지 않는다.
- `food.satietyGameMinutes.carrot` / `apple`: 카탈로그 반영은 확인했으나 해당 음식 식사 지속시간은 따로 먹지 않았다.
- `townStage(..., override === undefined)`는 호출자 작물·나무·생활·음식 카탈로그를 되돌린다. 아침 시연을 재정의 없이 열면 JSON 작물·생활 값이 가려질 수 있다.
- 작업장 입력 `displayReferenceQuantity`는 제품 해석값을 읽는다. 플레이별 입력 표시 재정의는 확인하지 않았다.
- Chrome에서 일반 마을과 G05·G06을 기본값·변경값으로 보는 시각 검수는 수동 영역으로 남겼다.
- 수면이 비어 있는 기존 시험 fixture(`sleepStartMinute === sleepEndMinute`)는 식사·기아·출산 판정을 이전 08:00/23:00으로 유지한다. 제품 마을처럼 수면 구간이 있으면 기상·취침 시각을 따른다.
