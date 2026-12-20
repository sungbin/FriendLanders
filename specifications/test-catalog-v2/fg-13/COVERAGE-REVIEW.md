# 마을 설정 검증 범위

시험 원본은 apps/web-game/src/application/town-balance.*.test.ts다. 같은 질문에 대한 서로 다른 입력과 관찰 지점은 별도 바인딩으로 묶었다. 설정 오류와 저장 복원은 시스템 요구에만 연결했다.

| TC | 관찰 범위 | 시험 파일 구분과 it 제목 |
|---|---|---|
| CASE-FG13-PRODUCT | 제품 JSON의 하루 길이와 창고 용량을 마을 해석 경로로 읽는다 | product · loads the product JSON through the same resolver the town play uses<br>product · records the current product warehouse and day length from the JSON file |
| CASE-FG13-INHERIT | 마을별 식사량과 미지정 항목의 공통 기본값을 함께 적용한다 | product · keeps village-nine meal quantity while inheriting the other food defaults<br>inject · applies a stage override and keeps unspecified defaults |
| CASE-FG13-MVP | 독립 MVP에는 마을 설정을 주입하지 않는다 | product · does not apply town JSON onto the independent MVP fixture |
| CASE-FG13-INVALID | 필수값 누락과 형식·키·시각 오류를 거부한다 | inject · rejects a missing required default without reading a second loader<br>inject · rejects a wrong type, an unknown key, and an out-of-range clock |
| CASE-FG13-CLOCK | 근무와 수면 중첩 및 잘못된 하루 틱 수를 거부한다 | inject · rejects overlapping work and sleep windows and a day that is not 1440 ticks |
| CASE-FG13-BUFFER | 제재 한 회 산출량보다 작은 버퍼를 거부한다 | inject · rejects a mill buffer smaller than one production output |
| CASE-FG13-STAGE | 슬롯 수와 작물·원목 수량 및 재탐색 간격을 스테이지에 전달한다 | inject · applies injected slot count, crop yield, tree wood, and food research onto the play stage |
| CASE-FG13-ZERO | 허용된 0을 유지하고 식사량 0이면 식사를 시작하지 않는다 | inject · treats an allowed zero as a present value rather than a missing key<br>behavior · does not start a meal when meal quantity is injected as zero |
| CASE-FG13-PRIORITY | 시연 초기값에 가리지 않고 호출자 재정의를 최우선 적용한다 | inject · lets a caller override win over defaults and stage values<br>audit · keeps JSON settings when a base stage has stale defaults |
| CASE-FG13-ISOLATE | 한 플레이의 재정의가 다른 플레이에 전파되지 않는다 | inject · keeps two plays independent when only one override changes |
| CASE-FG13-RESTORE | 저장된 용량을 유지하고 누락된 공유 용량만 채운다 | inject · restores a save with its own capacity and fills only a missing shared field |
| CASE-FG13-SPEED | 하루 길이와 초기 배속을 시간 진행에 적용하고 허용 배속을 제한한다 | behavior · advances twice as many game minutes when the day is half as long<br>behavior · accepts only the injected speed list<br>audit · starts the play at the configured manual speed |
| CASE-FG13-SHIFT | 출근·제재 생산 및 휴식과 수면 경계가 시간표를 따른다 | behavior · uses injected work hours for commute, mill production, and the rest boundary<br>behavior · treats injected rest and sleep windows as the complement of work |
| CASE-FG13-SLEEP | 수면 자동 배속과 기상 시 수동 배속 복구를 적용한다 | behavior · runs sleep at the configured automatic rate and restores the manual speed at wake |
| CASE-FG13-WALK | 기본 걸음 시간과 도로 배율을 한 칸 이동에 적용한다 | behavior · walks one open cell in the configured game minutes and halves that on a road |
| CASE-FG13-STORE | 공유 창고 용량을 예약·출고·만재 판정에 적용한다 | behavior · fills, reserves, withdraws, and marks a 301 warehouse full without touching another play<br>graphics · marks a warehouse full only when shared remaining volume is zero |
| CASE-FG13-MILL | 설정한 제재 버퍼가 차면 생산을 멈추고 반출 후 재개한다 | behavior · stops mill production when a capacity-3 buffer is full and resumes after a transfer |
| CASE-FG13-FIELD | 경작·파종과 곡물 성숙에 지정 시간을 적용한다 | behavior · matures grain after the injected crop growth time<br>behavior · finishes till and sow sooner when those field times are shortened |
| CASE-FG13-TREE | 소나무와 과일나무 성장 및 열매 재생에 지정 시간을 적용한다 | behavior · ripens a fruit tree and regenerates fruit on the injected timers<br>behavior · ripens a pine on the injected tree growth time |
| CASE-FG13-MEAL | 밀·당근·사과를 먹으면 음식별 포만 시간이 적용된다 | behavior · keeps wheat satiety for the injected minutes after a meal<br>audit · uses carrot satiety after consuming carrots<br>audit · uses apple satiety after consuming apples |
| CASE-FG13-LIFE | 휴식 중 배회 반경과 조기 귀가 확률을 적용한다 | behavior · keeps wander radius 0 from starting a wander and lets radius 4 wander in rest<br>behavior · sends residents home at rest start when early return is certain |
| CASE-FG13-LIGHT | 낮 시간 설정을 환경 단계에 적용한다 | behavior · uses injected daylight hours for the environment phase |
| CASE-FG13-BAYS | 창고 용량을 여섯 칸 네 단계에 나누고 나머지를 보존한다 | graphics · packs a warehouse into 6 bays and 4 tiers without a seventh bay<br>graphics · keeps the remainder when capacity 301 is packed into 24 layers |
| CASE-FG13-STACK | 제재소 적재 단계는 해당 버퍼와 플레이별 입력 표시 기준을 따른다 | graphics · changes mill display stages from the buffer capacity and ignores warehouse capacity<br>graphics · changes live mill stack stage when the play buffer capacity changes<br>audit · isolates input display scales from physical capacity across two plays |
| CASE-FG13-SHOW | G05·G06 예시 수량은 제품 창고 용량을 따른다 | graphics · reads G05 and G06 example quantities from the product warehouse capacity |
| CASE-FG13-RETRY | 공급이 같으면 지정 간격 후 재탐색하고 증가하면 즉시 재탐색한다 | audit · retries unchanged supply on schedule and immediately after supply grows |
