# 대상 12개 FG CORE 검증 공백 전수조사

> [Phase 81](PHASE-81.md) · CORE 226개 중 직접 연결 210개, 직접 PASS 근거 209개다. 이전 미연결 18개에서 UR-14-008과 SR-14-004가 추가돼 16개가 남았다. UR-14-010과 SR-14-006은 자동 부분 근거가 추가됐다. UR-02-002는 직접 수동 검수 대기다. FULL은 없다. 아래는 이전 단계 기록이다.

## Phase 67~80 갱신

변경된 요구 위주로 다시 셌다. 226건 전체를 처음부터 다시 쓰지 않았다. FULL은 없다.

| 항목 | 수량 |
| --- | ---: |
| 대상 CORE UR+SR | 226 |
| 직접 DIRECT/PARTIAL 연결 | 208 |
| 직접 연결 없음 | 18 |
| 직접 PASS 근거 | 205 |
| 카탈로그 TC | 270 |
| PASS / FAIL / NOT_RUN | 266 / 0 / 4 |

직접 연결이 없는 요구: UR-05-009, UR-05-011, UR-06-010, UR-06-014, SR-06-006, UR-10-005, UR-10-008, UR-10-009, UR-10-010, UR-10-011, UR-10-012, UR-10-013, SR-10-003, SR-10-006, SR-10-007, SR-10-008, UR-14-008, SR-14-004.

이번에 근거가 늘어난 요구:

- UR-03-003, UR-03-004, SR-03-002: CASE-FG03-CONSERVE
- UR-03-009, SR-03-005: CASE-FG03-CURRENCY 유지
- UR-04-011, UR-04-014, SR-04-007: CASE-FG04-CANCEL. 도로 후보 계산은 CASE-FG04-ROAD-PREVIEW
- UR-05-001, UR-05-008, SR-05-001: CASE-FG05-LIFE. 재충원은 DEATH-RELIEF
- UR-06-007, UR-06-008: CASE-FG06-MEAL이 식사 중 생산 정지와 재개를 본다
- UR-08-004, UR-08-008, UR-08-011, SR-08-001, SR-08-003: WORK-MEAL, FRUIT-PATH, RESOW-STOP, V12-LONG
- UR-14-002, UR-14-003, SR-14-001: CASE-FG14-VILLAGE. 통계 탭 문자열은 Chrome `build` 탐침이 보조한다

아래 Phase 53 표와 행은 당시 기록이다. 열매 현장 섭취와 자동 재파종이 없다고 적은 행은 더 이상 현재 상태가 아니다.

Phase 39 조사 뒤 Phase 53에서 최신 카탈로그와 다시 대조했다. 요구사항 원문과 우선순위는 바꾸지 않았다. 지도는 재생성하지 않았다. 수량은 2026-12-19 저장소의 `generated/traceability.json`과 최신 READY TC를 기준으로 다시 센 것이다.

TC 통과율과 요구사항 충족률은 다르다. 기존 카탈로그에 FULL 판정이 없으므로 이 문서도 FULL을 만들지 않았다. 직접 연결의 DIRECT·PARTIAL·REFERENCE, SR–UR 간접 상속, 미실행을 구분한다.

## 집계

| 항목 | 수량 |
| --- | ---: |
| 대상 FG | 12 |
| 대상 CORE UR | 148 |
| 대상 CORE SR | 78 |
| 대상 CORE UR+SR | 226 |
| 직접 DIRECT/PARTIAL 연결이 있는 요구 | 199 |
| 직접 연결이 없는 요구 | 27 |
| 직접 PASS 근거가 있는 요구 | 196 |
| 카탈로그 TC | 254 |
| PASS / FAIL / NOT_RUN | 250 / 0 / 4 |

등록 TC 통과율은 250/254이다. 미실행 4건은 CASE-FG01-HUD, CASE-FG02-SCENERY, CASE-FG04-UI-ORDER, CASE-FG14-SLEEP이다. 이 통과율은 요구 충족률이 아니다. Phase 39의 185/41/234/230과 Codex 이후 HANDOFF의 188/38/239/235는 당시 기록이다. 최신 값은 위 표다.

분류 기호: A 충분 검증, B 부분 검증, C 구현·직접 검증 없음, D 일부 구현·검증 부족, E 미구현, F 기획 결정 필요, G 재현 결함, H 근거 부족.

A는 요구 문장 전체를 닫을 근거가 있을 때만 쓴다. 이번 조사에서 A로 올린 요구는 없다.

## FG-01

구현 위치: `packages/game-core/src/time/advance.ts, labor/schedule.ts, apps/web-game/src/application/game-session.ts`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-01-001 | 게임 세계의 시간은 사용자가 해당 스테이지를 플레이하고 있고 일시정지 상태가 아닐 때에만 진행되어야 하며, 자동 가속 없이 1배속을 유지하면 게 | CASE-FG01-START PARTIAL, CASE-FG01-RATE PARTIAL, CASE-FG01-SPLIT PARTIAL, CASE-FG01-FRACTION PARTIAL, CASE-FG01-EDGE PARTIAL, CASE-FG01-DELTA PARTIAL, CASE-FG01-HEADLESS PARTIAL, CASE-FG01-HIDDEN PARTIAL, CASE-FG01-NAN PARTIAL, CASE-FG01-LONG PARTIAL | 없음 | 새 플레이의 시작 배속은 1이고 정지 상태가 아니다 / 코어 advance의 1배속 60초가 하루를 진행한다. 세션의 수면 구간 재생은 여기 포함하지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-002 | 사용자는 현재 게임 내 날짜 및 시간을 확인할 수 있어야 한다. | CASE-FG01-START PARTIAL, CASE-FG01-HUD PARTIAL, CASE-FG01-AUTO-LABEL PARTIAL, CASE-FG01-CLOCK-DOM PARTIAL | 없음 | 조회 문자열이 Day 1 00:00이다. 화면 표시는 보지 않는다 / CLOCK-DOM은 Chrome 시계 DOM의 날짜·시분과 세션을 비교한다. 연속 실시간 관찰은 HUD 수동에 남는다 | PASS, NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-003 | 사용자는 게임 시간의 진행을 일시정지할 수 있어야 한다. | CASE-FG01-PAUSE PARTIAL, CASE-FG01-CONTROL PARTIAL, CASE-FG01-ORDER PARTIAL, CASE-FG01-STILL PARTIAL, CASE-FG01-SLEEP-LOCK PARTIAL, CASE-FG04-PACE PARTIAL, CASE-FG07-PACE PARTIAL | CASE-FG08-GROW REFERENCE, CASE-FG08-TREE REFERENCE | 정지 중 실제 60초를 넣어도 조회는 Day 1 00:24로 남고 경계가 없다 / 1초 뒤 정지는 Day 1 01:36을 유지하고, 정지 중 추가 프레임도 그 시 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-004 | 사용자는 정지된 게임 시간의 진행을 재개할 수 있어야 한다. | CASE-FG01-PAUSE PARTIAL, CASE-FG01-CONTROL PARTIAL, CASE-FG01-WALK PARTIAL, CASE-FG01-SLEEP-LOCK PARTIAL | 없음 | 재개 후 실제 1초는 Day 1 00:48이 된다 / 재개 후 1초는 Day 1 03:12가 된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-005 | 사용자는 1·2·4배속을 선택할 수 있다. 수면 중에는 자동 4배속으로 진행하며 일시정지와 재개가 가능하다. 기상 시 이전 배속으로 복원한다.  | CASE-FG01-REJECT PARTIAL, CASE-FG01-SET PARTIAL, CASE-FG01-SWITCH PARTIAL, CASE-FG01-SCALE PARTIAL, CASE-FG01-CONTROL PARTIAL, CASE-FG01-KEEP PARTIAL, CASE-FG01-FLUSH PARTIAL, CASE-FG01-WAKE PARTIAL, CASE-FG01-SLEEP-LOCK PARTIAL, CASE-FG01-RATES PARTIAL, CASE-FG01-AUTO-LABEL PARTIAL, CASE-FG04-PACE PARTIAL, CASE-FG07-PACE PARTIAL | 없음 | 목록에 없는 3과 숫자가 아닌 배속은 거부된다. 허용 목록의 제품 범위는 정하지 않는다 / 그 스테이지 목록의 배속은 받아들여진다. 시험 목록의 3을 제품 배속으 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-006 | 게임 세계는 스테이지별 환경 시간대에 따라 낮과 밤을 구분한다. 주민의 수면과 직업별 근무 시간은 환경 시간대와 독립적으로 적용한다. | CASE-FG01-DAYLIGHT PARTIAL | 없음 | 06시의 낮과 수면, 19시의 밤과 휴식이 독립적이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-01-008 | 사용자는 일시정지 중에도 건설 지시, 노동 배정 등 허용된 경영 명령을 내릴 수 있어야 하며, 시간 기반 시뮬레이션은 정지되어야 한다. | CASE-FG01-ORDER PARTIAL, CASE-FG01-WALK PARTIAL, CASE-FG01-STILL PARTIAL | 없음 | 정지 중 시설 미리보기와 배치가 되고, 같은 자리의 다시 배치는 같은 이유로 거부된다. 건설 완공 규칙은 보지 않는다 / 정지 중 목적지 명령은 받아들여지고 시각 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-001 | 시스템은 현재 플레이 중인 스테이지가 일시정지 상태가 아닐 때에만 해당 스테이지의 게임 시간을 진행해야 하며, 미접속 또는 다른 스테이지 플레이 | CASE-FG01-RATE PARTIAL, CASE-FG01-SPLIT PARTIAL, CASE-FG01-FRACTION PARTIAL, CASE-FG01-DELTA PARTIAL, CASE-FG01-HEADLESS PARTIAL, CASE-FG01-HIDDEN PARTIAL, CASE-FG01-NAN PARTIAL, CASE-FG01-LONG PARTIAL | 없음 | 1배속 60초 입력 후 조회가 Day 2 00:00이다. 실제 1초는 00:24다 / 나눈 진행의 누적 시각이 한 번 진행과 같다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-002 | 시스템은 일시정지와 재개 요청에 따라 시간 진행 상태를 전환하고, 재개 시 정지된 게임 시각부터 시간 진행을 계속해야 한다. | CASE-FG01-PAUSE PARTIAL, CASE-FG01-SLEEP-LOCK PARTIAL | 없음 | 재개는 멈춘 누적 시각에서 이어진다 / 수면 중 배속 변경은 거부하고 일시정지와 재개를 허용한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-003 | 제품에서 기본 배속은 1·2·4 중 선택한다. 스테이지 수면 구간에는 선택값을 보존하고 4배속을 적용하며 배속 변경을 거부한다. 정지와 재개는  | CASE-FG01-STAGE PARTIAL, CASE-FG01-REJECT PARTIAL, CASE-FG01-SET PARTIAL, CASE-FG01-SWITCH PARTIAL, CASE-FG01-SCALE PARTIAL, CASE-FG01-CONTROL PARTIAL, CASE-FG01-KEEP PARTIAL, CASE-FG01-FLUSH PARTIAL, CASE-FG01-WAKE PARTIAL, CASE-FG01-SLEEP-LOCK PARTIAL, CASE-FG01-RATES PARTIAL, CASE-FG01-LONG PARTIAL | 없음 | 1이 빠진 배속 목록은 플레이 생성을 거부한다. 허용 배속 목록 자체는 정하지 않는다 / 거부된 배속은 시각을 건너뛰지 않고 정지 상태를 유지한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-004 | 시스템은 일시정지 중 허용된 경영 명령을 접수하고 각 명령의 적용 규칙에 따라 처리할 수 있어야 하되, 시간 경과가 필요한 이동·생산·건설·성장 | CASE-FG01-ORDER PARTIAL, CASE-FG01-WALK PARTIAL, CASE-FG01-STILL PARTIAL, CASE-FG04-PACE PARTIAL, CASE-FG07-PACE PARTIAL, CASE-FG09-C04 PARTIAL | 없음 | 정지 중 이 명령은 접수되고 시각은 진행하지 않는다 / 정지 중에는 이동이 진행하지 않고, 재개 뒤에 진행한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-005 | 시스템은 현재 플레이 상태의 게임 시각을 기준으로 날짜 및 시간 정보를 제공해야 하며, 일시정지 동안 해당 시각을 유지해야 한다. HUD는 적용 | CASE-FG01-START PARTIAL, CASE-FG01-PAUSE PARTIAL, CASE-FG01-HUD PARTIAL, CASE-FG01-AUTO-LABEL PARTIAL | 없음 | 조회가 날짜, 시각, 정지 여부, 배속을 돌려준다 / 정지 중 조회 문자열과 정지 표시가 유지된다. 화면은 보지 않는다 | PASS, NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-006 | 시스템은 현재 게임 시각과 해당 스테이지의 주야 구분 조건에 따라 낮과 밤의 상태를 결정해야 한다. 환경 시간대, 수면 구간, 근무표는 독립적으 | CASE-FG01-DAYLIGHT PARTIAL, CASE-FG01-SHIFT PARTIAL, CASE-FG01-MILL PARTIAL, CASE-FG07-V11-ROUTE PARTIAL | 없음 | 06시의 낮과 수면, 19시의 밤과 휴식이 독립적이다 / 스테이지 근무를 09~16시로 바꿔도 23시와 자정이 한 번씩 발생한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-01-007 | 시스템은 게임 시간이 매 게임일의 00:00 경계를 통과할 때 자정 자동 저장을 위한 시간 경계 처리를 배속에 관계없이 누락하거나 중복 발생시키 | CASE-FG01-SPLIT PARTIAL, CASE-FG01-QUIET PARTIAL, CASE-FG01-EDGE PARTIAL, CASE-FG01-SPAN PARTIAL, CASE-FG01-SCALE PARTIAL, CASE-FG01-CAP PARTIAL, CASE-FG01-FRAME PARTIAL, CASE-FG01-SHIFT PARTIAL | 없음 | 경계의 종류와 날짜와 순서가 같다. 전체 게임 상태의 일치는 요구하지 않는다 / 0밀리초 진행은 경계가 없다. 08:00에 도착한 뒤 0밀리초는 08:00을 다시 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-02

구현 위치: `packages/game-core/src/world/, resident/movement.ts`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-02-001 | 사용자는 스테이지에 정의된 게임 세계에서 플레이할 수 있어야 한다. | CASE-FG02-STAGE PARTIAL, CASE-FG02-START PARTIAL, CASE-FG04-YARD PARTIAL | 없음 | 각 플레이는 자기 스테이지의 자연 요소만 가진다 / 시작 좌표가 지도 밖이면 플레이를 만들지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-02-002 | 게임 세계는 해당 스테이지에 정의된 지형을 제공해야 하며, 플레이 영역 바깥도 자연스럽게 이어지는 경관으로 관찰할 수 있어야 한다. | CASE-FG02-SCENERY PARTIAL | 없음 | 플레이 영역 바깥이 이어지는 경관으로 보이는지 직접 본다. 지형 플래그 검사로 대체하지 않는다 | NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-02-003 | 게임 세계는 해당 스테이지에 정의된 자연 요소를 제공해야 한다. 채석 가능한 자연 암석은 1×1, 2×1, 3×3 격자 크기의 세 유형으로 제공 | CASE-FG02-NATURE PARTIAL | 없음 | 스테이지에 적은 자연 요소가 월드 조회에 남는다. 1×1, 2×1, 3×3 암석 점유는 이 판정에 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-02-004 | 게임 세계는 건설이 가능한 공간과 불가능한 공간을 구분해야 한다. 채석 가능한 암석의 전체 점유 영역과 시설 배치 영역이 겹치는 건설은 허용하지 | CASE-FG04-BLOCK PARTIAL | 없음 | 물 칸은 건설 불가로 거부되고 겹치는 발자국은 점유로 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-02-005 | 게임 세계는 주민이 이동할 수 있는 공간과 이동할 수 없는 공간을 구분해야 한다. 채석 가능한 암석의 점유 칸은 일반 주민 이동 공간과 구분하고 | CASE-FG02-START PARTIAL, CASE-FG02-WATER PARTIAL, CASE-FG02-FOOT PARTIAL, CASE-FG02-DETOUR PARTIAL, CASE-FG04-OPEN PARTIAL, CASE-FG09-BARRIER PARTIAL | 없음 | 이동할 수 없는 칸을 시작 위치로 받지 않는다 / 제한 지형은 걷고, 물 칸과 경로가 없는 목적지는 이동 명령이 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-02-001 | 시스템은 새로운 스테이지 플레이의 초기 세계에 해당 스테이지의 플레이 영역·경계, 지형 및 자연 요소 정의를 적용하고, 다른 스테이지의 세계 상 | CASE-FG02-STAGE PARTIAL, CASE-FG02-SCENERY PARTIAL | 없음 | 한 플레이의 배치가 다른 스테이지의 주문 목록을 바꾸지 않는다 / 그 경관이 건설, 이동, 자원 생산 칸을 추가하지 않는지 본다 | PASS, NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-02-002 | 시스템은 배치 후보 공간의 현재 지형·자연 요소 및 점유 상태를 건설 가능 조건에 따라 판정할 수 있는 공간 정보를 제공해야 하며, 유효한 건설 | CASE-FG04-BLOCK PARTIAL, CASE-FG04-YARD PARTIAL | 없음 | 지형과 기존 점유가 배치 판정에 반영되고 거부된 요청은 상태를 바꾸지 않는다 / 초기 건축소가 점유한 칸은 이후 도로와 시설 배치가 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-02-003 | 시스템은 현재 공간 상태와 적용되는 이동 조건을 기준으로 주민의 이동 가능 여부를 건설 가능 여부와 구분하여 제공해야 하며, 도로가 없다는 이유 | CASE-FG02-WATER PARTIAL, CASE-FG02-DETOUR PARTIAL, CASE-FG04-OPEN PARTIAL | 없음 | 건설 불가인 제한 지형을 도로 없이 통과하는 경로를 만든다 / 직선이 막혀도 다른 이동 가능 줄로 우회한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-03

구현 위치: `packages/game-core/src/economy/`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-03-001 | 게임 세계는 서로 구별되는 여러 종류의 자원을 제공해야 한다. | CASE-FG03-KINDS PARTIAL, CASE-FG03-VOLUME PARTIAL, CASE-FG03-MIX PARTIAL, CASE-FG03-ALLOW PARTIAL | 없음 | MVP 스테이지 목록은 wood, stone, food를 구별한다. 초기 수량 24, 16, 8은 이 스테이지의 잠정 내용이다 / 단위 부피 2인 자원을 2개와  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-002 | 각 도시는 자신의 자원 재고를 다른 도시와 독립적으로 유지해야 한다. | CASE-FG03-CITY PARTIAL, CASE-FG03-STEADY PARTIAL | 없음 | 두 플레이는 목록과 재고 객체를 공유하지 않는다. 한쪽에 넣은 수량이 다른 쪽 재고를 바꾸지 않는다 / 한쪽 플레이의 시간 진행이 다른 플레이의 목재 수량을 바꾸 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-003 | 자원 획득이 완료되면 해당 자원은 정의된 재고 반영 규칙에 따라 보유량에 반영되어야 한다. | CASE-FG03-ONCE PARTIAL, CASE-FG03-PLACE PARTIAL | 없음 | 한 슬롯에 4개를 넣고 1개를 더하면 보관량과 총량이 5다 / 시설 배치 주문은 저장 목록을 늘리지 않는다. 주문, 건축소, 없는 시설, 없는 슬롯에 넣는 명령은 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-004 | 자원을 소비하면 소비된 수량이 해당 자원 보유량에서 차감되어야 한다. | CASE-FG03-ONCE PARTIAL | 없음 | 2개를 소비하면 보관량과 총량이 3이 된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-005 | 사용 가능한 자원의 수량보다 많은 양의 자원을 소비할 수 없어야 한다. | CASE-FG03-SHORT PARTIAL, CASE-FG03-AVAIL PARTIAL | 없음 | 2개가 있는 슬롯에서 3개 소비와 다른 자원 1개 소비는 insufficient-quantity다 / 1개를 소비해도 확보 기록은 남고 슬롯 수량은 9가 된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-006 | 자원의 보유량은 음수가 될 수 없어야 한다. | CASE-FG03-QTY PARTIAL, CASE-FG03-SHORT PARTIAL | 없음 | 음수 소비는 invalid-quantity로 거부되고 상태가 유지된다 / 거부 뒤 재고는 그대로다. 가진 2개를 모두 소비하면 수량은 0이고 종류가 비워진다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-008 | 식량은 시간의 경과만으로 부패하거나 소멸하지 않아야 한다. | CASE-FG03-STEADY PARTIAL | 없음 | 실제 60초 뒤 시험 자원의 경제 상태와 식량 8이 유지된다. 식량 8은 잠정 초기 수량이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-03-009 | 도시 경영의 자원 생산·소비 및 공급은 화폐를 요구하지 않아야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-03-010 | 도시는 자원의 총보유량과 각 작업에 사용 가능한 자원의 수량을 구분해야 한다. 나무에 달린 미섭취 열매는 도시 보유 재고에 포함하지 않아야 한다 | CASE-FG03-SUM PARTIAL, CASE-FG03-AVAIL PARTIAL | 없음 | 두 시설의 세 슬롯 4, 6, 3의 보관량과 총량이 13이다 / 보관 10과 직접 기록한 확보 4에서 보관량과 총량은 10이고 신규 공급 가능량은 6이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-03-001 | 시스템은 서로 다른 자원 종류를 구별하고, 각 도시의 자원 재고를 다른 도시의 재고와 독립적으로 관리해야 한다. | CASE-FG03-KINDS PARTIAL, CASE-FG03-SLOTS PARTIAL, CASE-FG03-CITY PARTIAL, CASE-FG03-VOLUME PARTIAL, CASE-FG03-ALLOW PARTIAL, CASE-FG03-DEF PARTIAL | 없음 | 완공 저장소만 그 수량을 보관하고 건축소에는 저장 슬롯이 없다. 없는 자원의 총량은 0이다 / 시험 저장소는 두 개의 빈 슬롯으로 시작한다. 슬롯 수 자체는 제품 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-03-002 | 시스템은 자원 획득 및 소비가 발생하면 해당 작업에 정의된 반영 규칙에 따라 자원 수량을 갱신하고, 동일한 자원의 이동이나 상태 변경을 별도의  | CASE-FG03-ONCE PARTIAL, CASE-FG03-MIX PARTIAL, CASE-FG03-QTY PARTIAL, CASE-FG03-SAFE PARTIAL, CASE-FG03-PLACE PARTIAL | 없음 | 슬롯 수량, 보관량, 총량이 서로 다른 값으로 중복되지 않는다. 물리 이동은 보지 않는다 / 거부된 입고는 같은 상태 객체를 돌려준다. 용량을 넘는 입고도 반영되 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-03-003 | 시스템은 도시의 총보유량과 작업별 사용 가능량을 구분해야 한다. 실제 획득한 자원은 공용 창고, 시설 보관, 작업 귀속 임시 산출물, 운반, 회 | CASE-FG03-SUM PARTIAL, CASE-FG03-SHORT PARTIAL, CASE-FG03-AVAIL PARTIAL, CASE-FG09-R02 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 각 슬롯이 총량에 한 번만 들어간다. 운반과 회수 상태는 이 시험에 없다 / 비워진 슬롯에는 다른 자원을 다시 넣을 수 있다. 다른 작업의 확보는 이 시험에 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-03-004 | 시스템은 게임 시간의 경과만을 이유로 식량 보유량을 감소시키지 않아야 한다. | CASE-FG03-STEADY PARTIAL | 없음 | 세션에서 5초 프레임 뒤에도 wood 24, stone 16, food 8 조회가 같다. 명시적 소비는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-03-005 | 시스템은 도시의 자원 생산·소비 및 공급을 수행하기 위한 필수 화폐 잔액이나 화폐 지출을 요구하지 않아야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |

## FG-04

구현 위치: `packages/game-core/src/construction/, apps/web-game construction HUD`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-04-001 | 사용자는 이용 가능한 건설 대상 중 건설할 시설의 종류를 선택할 수 있어야 한다. 건설 대상에는 2×2 크기의 채석장과 2×3 크기의 임업소가  | CASE-FG04-UI-ORDER PARTIAL, CASE-FG04-ORDER-DOM PARTIAL | 없음 | 건설 대상 선택에 저장소가 있는지 본다. ORDER-DOM은 창고 카드와 지형 피킹만 본다. 채석장 2×2와 임업소 2×3의 화면 표시는 이 절차에 없다 | PASS, NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-002 | 사용자는 건설 대상의 배치 가능 여부를 건설 지시 확정 전에 확인할 수 있어야 한다. | CASE-FG04-PREVIEW PARTIAL | 없음 | 일시정지 중 미리보기 성공 여부가 실제 배치와 같고 같은 자리의 재배치는 같은 이유로 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-003 | 사용자는 방향 변경이 허용된 건설 대상의 배치 방향을 변경할 수 있어야 한다. | CASE-FG04-TURN PARTIAL, CASE-FG04-BLOCK PARTIAL | 없음 | 2×3 발자국이 90도마다 고정 기준점 주변에서 회전한다 / 회전이 허용되지 않은 대상의 90도 요청은 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-004 | 건설 조건을 충족하지 않는 위치에는 새로운 건설 지시를 확정할 수 없어야 한다. | CASE-FG04-SPACE PARTIAL, CASE-FG04-CHECK PARTIAL, CASE-FG04-BLOCK PARTIAL | 없음 | 점유된 칸과 물이 있는 칸의 건설 지시는 거부되고 상태는 그대로다 / 없는 종류와 지도 밖 요청은 거부되고 상태가 바뀌지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-005 | 사용자는 건설 자재가 부족하더라도 공간 배치 조건을 충족하는 위치에 건설을 계획할 수 있어야 한다. | CASE-FG04-SPACE PARTIAL | 없음 | 저장 자재가 없어도 주문 1건이 생기고 상태는 short다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-006 | 건설 작업은 건축소에 배정된 주민이 수행해야 한다. | CASE-FG04-CREW PARTIAL, CASE-FG04-STAFF PARTIAL, CASE-FG04-BUSY PARTIAL | 없음 | 건축소에 배정된 두 주민만 자재를 집는다 / 배정이 없으면 건설 작업이 생기지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-007 | 건축소에 배정된 건설 작업자는 필요한 건설 자재를 현장까지 직접 운반해야 한다. | CASE-FG04-HAUL PARTIAL, CASE-FG04-CARRY PARTIAL | 없음 | 배정된 주민이 저장 목재 1을 현장으로 운반한다 / 집기 전 배정 해제 뒤에는 Carry가 없고 총보유량이 유지된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-008 | 건설 작업은 해당 작업에 필요한 종류와 수량의 자재가 공급되는 규칙을 준수해야 한다. | CASE-FG04-SUPPLY PARTIAL | 없음 | 현장 적재와 운반 수량을 합치면 남은 요청량이 0이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-009 | 건설 작업은 해당 건설 조건과 작업량에 따라 진행되어야 한다. | CASE-FG04-HAUL PARTIAL, CASE-FG04-PACE PARTIAL | 없음 | 운반 중 총보유량은 4로 유지되고 완공 후 3이 된다 / 일시정지 10초 동안 남은 작업량이 줄지 않고 배속 2는 절반의 실제 시간과 같다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-010 | 새로 건설하는 시설의 본래 기능은 건설 완료 후 이용할 수 있어야 한다. | CASE-FG04-HAUL PARTIAL, CASE-FG04-STORAGE PARTIAL, CASE-FG04-HOLD PARTIAL | 없음 | 완공 전 주문 칸에 저장할 수 없고 완공 후 시설이 된다 / 저장소 주문의 저장 명령은 완공 전에 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-011 | 사용자는 취소가 허용된 미완성 건설 지시를 취소할 수 있어야 한다. | CASE-FG04-CLEAR PARTIAL | 없음 | 미완성 주문이 제거되고 현장 적재 1만 회수 자원이 된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-012 | 사용자는 철거가 허용된 완성 시설을 제거하도록 지시할 수 있어야 한다. | CASE-FG04-SITE PARTIAL | 없음 | 주입된 시설 철거가 끝나면 시설이 사라지고 그 칸에 목재 회수 자원이 생긴다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-013 | 사용자는 도시 내 도로를 한 칸씩 배치하거나 가로 또는 세로로 연속된 여러 칸을 한 번의 드래그로 배치하도록 지시할 수 있어야 한다. 배치 확정 | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-04-014 | 사용자는 제거가 허용된 도로를 제거하도록 지시할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-04-015 | 주민은 도로를 이용할 때 동일한 조건의 비도로 이동보다 빠르게 이동해야 한다. | CASE-FG04-FAST PARTIAL | 없음 | 더 긴 도로 경로가 선택되고 도로로 들어가는 칸의 이동 시간은 절반이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-016 | 주민은 도로가 없는 공간이라도 해당 공간의 이동 조건을 충족하면 이동할 수 있어야 한다. | CASE-FG04-ROAD PARTIAL, CASE-FG04-OPEN PARTIAL | 없음 | 도로가 아닌 이동 가능 칸도 걸을 수 있다 / MVP의 건설 불가 칸 중 이동 가능 칸은 도로 없이도 걸을 수 있다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-017 | 건설 대상은 격자 기반의 공간 배치 규칙을 준수해야 한다. | CASE-FG04-TURN PARTIAL | 없음 | 회전 뒤에도 점유 칸은 격자 좌표다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-018 | 사용자는 건설 예정 작업의 우선순위 목록에서 자재가 부족한 작업도 확인할 수 있어야 한다. | CASE-FG04-QUEUE PARTIAL | 없음 | 조회 결과에 부족 주문이 지시 순서대로 남는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-019 | 건설 작업을 배정할 때 자재가 부족한 작업은 건너뛰고 자재 조건을 충족하는 다음 우선순위 작업을 대상으로 해야 한다. | CASE-FG04-QUEUE PARTIAL | 없음 | 부족 주문은 short이고 다음 주문은 selected다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-020 | 사용자는 자재 부족으로 건설 작업이 대기하는 경우 부족 상태를 알림으로 확인할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-04-021 | 자재가 부족하여 건설이 보류된 작업은 취소 또는 완료 등 별도의 종료 조건이 충족되기 전까지 건설 예정 목록에 유지되어야 한다. | CASE-FG04-QUEUE PARTIAL | 없음 | 부족 주문이 목록에서 사라지지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-022 | 도로 이동 속도 배율은 현재 스테이지에 정의된 값을 적용해야 한다. | CASE-FG04-ROAD PARTIAL, CASE-FG04-FAST PARTIAL | 없음 | 이 스테이지의 도로 속도 배율은 2다 / 칸당 게임 시간이 두 배인 스테이지는 기본 이동 시간도 두 배다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-023 | 건설 기능을 이용하는 도시의 초기 운영 상태에는 사용 가능한 완성 건축소가 적어도 하나 제공되어야 한다. | CASE-FG04-YARD PARTIAL | 없음 | MVP 시작 상태에 완성 건축소 workshop-1이 있다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-024 | 사용자는 해당 도시의 마지막 완성 건축소를 철거할 수 없어야 한다. | CASE-FG04-LAST-WORKSHOP PARTIAL | 없음 | 마지막 완성 건축소 철거 거절과 두 곳 중 하나의 정상 철거를 검사한다. 초기 도시 제공은 별도다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-04-025 | 건설 작업의 기본 배정 우선순위는 사용자가 건설을 지시한 순서를 따라야 한다. | CASE-FG04-QUEUE PARTIAL | 없음 | 주문 sequence는 지시한 순서 1, 2다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-001 | 시스템은 이용 가능한 건설 대상의 종류와 배치 후보를 처리하고, 사용자가 건설 지시를 확정하기 전에 대상 위치의 공간·점유 조건을 판정해야 한다 | CASE-FG04-SPACE PARTIAL, CASE-FG04-CHECK PARTIAL, CASE-FG04-BLOCK PARTIAL, CASE-FG04-SCENE PARTIAL | 없음 | 공간 거부와 자재 부족이 같은 결과가 아니다 / 통과한 검사의 칸과 회전이 주문에 기록되고 그 즉시 시설이 되지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-002 | 시스템은 건설 대상별로 허용된 방향 변경만 허용하고, 방향이 변경된 건설 대상에도 동일한 격자 기반 배치 및 공간 유효성 규칙을 적용해야 한다. | CASE-FG04-TURN PARTIAL, CASE-FG04-BLOCK PARTIAL | 없음 | 회전한 직사각형이 지도 밖이면 거부되고 안이면 같은 칸 목록을 통과시킨다 / 허용되지 않은 회전의 이유는 rotation-not-allowed다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-003 | 시스템은 건설 기능을 이용하는 도시의 초기 운영 상태에 사용 가능한 완성 건축소를 적어도 하나 제공해야 하며, 해당 도시의 마지막 완성 건축소를 | CASE-FG04-YARD PARTIAL, CASE-FG04-LAST-WORKSHOP PARTIAL | 없음 | 그 건축소의 네 칸에는 도로와 다른 시설을 둘 수 없다 / 마지막 완성 건축소 철거 거절과 두 곳 중 하나의 정상 철거를 검사한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-004 | 시스템은 건설 지시를 사용자가 요청한 순서로 목록에 유지해야 한다. 작업 배정 시 자재 조건을 충족하지 못하는 지시는 대기 상태로 남겨 두고 부 | CASE-FG04-QUEUE PARTIAL | 없음 | 부족 선행을 건너뛰고 수량이 맞는 다음 주문을 활성 주문으로 고른다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-005 | 시스템은 건축소에 배정된 주민을 건설 작업자로 사용하고, 해당 작업자가 필요한 종류와 수량의 자재를 건설 현장까지 실제 운반한 뒤 정의된 건설  | CASE-FG04-SUPPLY PARTIAL, CASE-FG04-HAUL PARTIAL, CASE-FG04-CREW PARTIAL, CASE-FG04-CARRY PARTIAL, CASE-FG04-STAFF PARTIAL | 없음 | 이미 확보한 수량은 신규 공급 가능량에서 다시 빠지지 않는다 / 건축소 작업자가 자재를 현장에 내려놓은 뒤 작업량이 진행된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-006 | 시스템은 건설 중인 시설의 본래 기능을 건설 완료 전에는 이용 가능 상태로 제공하지 않아야 하며, 저장소 등 다른 기능이 결합된 시설도 건설 완 | CASE-FG04-HAUL PARTIAL, CASE-FG04-STORAGE PARTIAL, CASE-FG04-HOLD PARTIAL | 없음 | 일반 건설 대상은 완공 전에 저장 명령을 받지 않는다 / 완공 후 그 주문의 저장 시설이 생기고 기존 저장소는 유지된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-007 | 시스템은 미완성 건설 지시의 취소와 완성 시설의 철거를 서로 다른 작업으로 처리하고, 각각 허용된 대상과 상태에 대해서만 해당 요청을 수행해야  | CASE-FG04-SITE PARTIAL, CASE-FG04-CLEAR PARTIAL | 없음 | 완성 시설 대상의 철거와 현장 회수를 본다. 사용자 철거 지시와 환급 규칙은 보지 않는다 / 주문 대상 제거는 완성 시설 철거와 다른 대상이다. 사용자 취소 명령 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-04-008 | 시스템은 도로 단일 칸 및 가로·세로 직선 연속 배치와 허용된 도로 제거를 처리하고 확정 전 후보 칸별 유효성을 표시해야 한다. 취소하면 도로  | CASE-FG04-ROAD PARTIAL, CASE-FG04-OPEN PARTIAL | 없음 | 한 칸 도로는 범위 밖, 건설 불가, 점유 칸에서 거부되고 빈 칸에는 등록된다 / 그 칸에는 시설과 도로를 두지 못한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-05

구현 위치: `packages/game-core/src/population/, food/progress.ts endResident`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-05-001 | 각 도시는 소속 주민의 인구 상태를 독립적으로 유지해야 한다. | CASE-FG05-COUNT PARTIAL | 없음 | 한 플레이의 인구 수는 그 플레이의 살아 있는 주민 수와 같다. 두 도시의 분리는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-002 | 일반 주민은 게임 시간에 따라 나이가 증가해야 한다. | CASE-FG05-CHILD PARTIAL | 없음 | 성인 연령 500분인 시험에서 1초가 지나면 그 주민이 노동 좌석을 받는다. 분 단위는 이 스테이지 설정이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-003 | 일반 주민은 나이에 따라 정의된 생애 단계로 전환되어야 한다. | CASE-FG05-CHILD PARTIAL, CASE-FG05-ELDER PARTIAL | 없음 | 성인 연령 전에는 배정 목록이 비어 있다 / 성인 연령과 노인 연령이 모두 0이면 그 주민은 노인 단계다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-004 | 출산은 해당 도시의 성인 주민 중 남성과 여성의 성비를 반영한 확률적 방식으로 판정되어야 한다. | CASE-FG05-SEED PARTIAL, CASE-FG05-RATIO PARTIAL, CASE-FG05-ROLL PARTIAL, CASE-FG05-ADULT PARTIAL | 없음 | 같은 시드의 두 플레이는 같은 아이 식별자와 성별을 만든다. 출산 확률 1은 이 시험 설정이다 / 성인 남성만 있거나 성인 여성만 있으면 아이가 생기지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-005 | 새로 태어난 주민은 해당 도시의 인구에 포함되어야 한다. | CASE-FG05-SEED PARTIAL, CASE-FG05-MORNING PARTIAL, CASE-FG05-HOME PARTIAL | 없음 | 07:00에서 3초를 진행하면 그 플레이의 주민 목록에 born-1이 들어간다 / 122.5초 한 번에 08:00 경계를 세 번 지나고 born-1부터 born- | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-006 | 일반 주민의 사망 원인은 노화에 따른 사망과 기아 사망으로 제한되어야 한다. | CASE-FG05-ORDER PARTIAL, CASE-FG05-AGING PARTIAL, CASE-FG05-STARVE PARTIAL | 없음 | 이 아침의 사망 원인은 기아다. 다른 원인을 함께 만들지 않는다 / 이 아침의 사망 원인은 노화다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-007 | 사망한 주민은 살아 있는 인구에서 제외되어야 한다. | CASE-FG05-ORDER PARTIAL, CASE-FG05-AGING PARTIAL, CASE-FG05-STARVE PARTIAL, CASE-FG05-COUNT PARTIAL | 없음 | 사망한 여성은 살아 있는 주민 목록에서 빠지고 남성만 남는다 / 죽은 노인은 살아 있는 주민 목록에 없고 다른 주민만 남는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-008 | 사망한 주민은 노동 활동을 지속할 수 없어야 한다. | CASE-FG05-DEATH-RELIEF PARTIAL | 없음 | 사망한 제재 작업이 멈추고, 충원 뒤에만 예약 회차가 재개된다. 사망 확률과 시각은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-009 | 일반 주민의 사망 규칙은 낮은 행복도에 따른 수명 불이익을 반영해야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-05-010 | 일반 주민은 남성 또는 여성으로 구분되어야 한다. | CASE-FG05-SEED PARTIAL, CASE-FG05-ADULT PARTIAL | 없음 | 태어난 주민의 성별은 시드와 날짜로 정한 남성 또는 여성이다 / 부모와 아이의 성별은 남성 또는 여성으로 구분된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-011 | 다른 출산 조건이 동일할 때 행복도가 높아질수록 출산율이 증가하는 효과가 적용되어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-05-012 | 노인의 노화 사망 확률은 나이에 따른 정의된 규칙을 적용해야 한다. | CASE-FG05-AGING PARTIAL | 없음 | 하루 노화 사망 확률 1은 이 시험 설정이다. 나이별 확률표는 정하지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-05-013 | 일반 주민은 3게임일 이상 연속으로 실제 식량을 전혀 섭취하지 못한 경우 다음 날 08:00 기상 시점에 기아로 사망해야 하며, 야간 수면 중에 | CASE-FG05-STARVE PARTIAL | 없음 | 07:59의 1밀리초는 사망시키지 않는다. 3게임일에 닿은 공복은 08:00 경계에서 기아 사망한다. 그 전에 실제로 먹으면 다음 08:00에 죽지 않고, 같은  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-001 | 시스템은 각 도시의 일반 주민 인구 상태를 다른 도시와 구분하여 유지하고, 출산 및 인구 구성에 필요한 일반 주민의 성별 정보를 관리해야 한다. | CASE-FG05-COUNT PARTIAL | 없음 | 어린이, 성인, 노인의 합이 인구 수와 같다. 성별 집계는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-002 | 시스템은 주민의 나이를 게임 시간에 따라 증가시키고 스테이지에 정의된 연령·생애 단계 조건에 따라 어린이·성인·노인 등 해당 생애 단계로 전환해 | CASE-FG05-CHILD PARTIAL | 없음 | 생애 단계 경계만 본다. 노동 효율은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-003 | 시스템은 출산 판정 시 성인 주민 남성과 성인 주민 여성만 성비 집계에 포함하고, 어린이와 노인은 제외해야 한다. 출산 여부는 해당 성비를 반영 | CASE-FG05-RATIO PARTIAL, CASE-FG05-ROLL PARTIAL, CASE-FG05-ORDER PARTIAL, CASE-FG05-ADULT PARTIAL | 없음 | 성인 연령 전인 주민만 있거나 전원 노인인 경우에도 아이가 생기지 않는다. 행복도는 바꾸지 않는다 / 어린이와 노인은 이 성비에 넣지 않는다. 행복도에 따른 증감 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-004 | 시스템은 출산 판정으로 태어난 일반 주민을 출생이 발생한 도시의 인구 상태에 추가하고 이후 해당 도시의 인구·생애주기 관리 대상으로 처리해야 한 | CASE-FG05-SEED PARTIAL, CASE-FG05-MORNING PARTIAL | 없음 | 08:00에 이미 시작한 플레이는 그 시각과 1밀리초 뒤에 새 주민을 만들지 않는다 / 판정 한 번의 최대 출생 1명은 이 시험 설정이다. 끝난 시각은 3일차 0 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-005 | 시스템은 주민의 노화 사망을 정의된 나이 및 노인 연령별 사망 확률에 따라 판정해야 하며, 낮은 행복도에 따른 수명 불이익을 해당 사망 규칙에  | CASE-FG05-AGING PARTIAL | 없음 | 노인만 노화 판정을 받는다. 행복도에 따른 수명 변화는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-006 | 시스템은 주민이 3게임일 이상 연속으로 실제 식량을 전혀 섭취하지 못한 경우 기아 사망 조건에 도달한 것으로 판정해야 한다. 어떤 양이든 실제  | CASE-FG05-STARVE PARTIAL | 없음 | 야간 전 구간의 별도 생존과 음식별 포만감은 보지 않는다. 연속 시간은 마지막 식사 시각과 3게임일 기준으로 비교한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-05-007 | 시스템은 사망한 일반 주민을 살아 있는 인구 집계에서 제외하고, 사망 이후 노동 활동을 수행하지 못하도록 사망 상태를 노동 관리 기능에 전달해야 | CASE-FG05-DEATH-RELIEF PARTIAL | 없음 | 즉시·지연 충원과 제재소·창고 인근 운반 사망을 본다. 생존 인구 집계 문장 전체는 COUNT가 본다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-06

구현 위치: `packages/game-core/src/labor/, behavior/`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-06-001 | 사용자는 시설별 일반 주민의 작업자 인원수를 지정할 수 있어야 한다. | CASE-FG06-ONE PARTIAL, CASE-FG06-PANEL PARTIAL | CASE-FG08-CREW REFERENCE | 시설마다 목표 인원을 지정하면 그 수만큼 자격 있는 주민이 배정된다 / 세션에서 바꾼 목표가 패널의 목표, 배정, 부족, 대기 순서로 반영된다. 실제 화면 클릭은 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-002 | 사용자는 주민의 노동 시설 배정을 해제할 수 있어야 한다. | CASE-FG06-ONE PARTIAL, CASE-FG06-SURPLUS PARTIAL | 없음 | 목표를 2에서 1로 낮추면 최근 배정 주민이 빠지고 목표는 1이 된다 / 배정된 주민이 없는 목표 2를 1로 낮추면 대기 좌석 1과 목표 1이 남는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-003 | 노동 시설에 배정된 주민 수는 해당 시설의 작업자 수 제한을 초과할 수 없어야 한다. | CASE-FG06-CAP PARTIAL | 없음 | 정원 1인 시설의 목표 2는 capacity-exceeded로 거부되고 같은 상태가 유지된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-004 | 노동 자격을 충족하지 않는 주민은 해당 노동에 배정될 수 없어야 한다. | CASE-FG05-CHILD PARTIAL, CASE-FG06-SHORT PARTIAL, CASE-FG06-FILL PARTIAL | 없음 | 자격 기록이 있어도 어린이는 배정되지 않는다. 성인 연령 뒤 빈 좌석 하나를 채운다 / eligible이 false인 주민은 배정되지 않는다. 어린이 생애 단계는 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-005 | 한 주민은 동시에 서로 양립할 수 없는 작업을 수행할 수 없어야 한다. | CASE-FG06-ONE PARTIAL, CASE-FG06-SECOND PARTIAL | 없음 | 두 시설에 한 명씩 배정하면 같은 주민이 양쪽에 들어가지 않는다. 동시에 두 행동을 하는지는 보지 않는다 / 두 시설의 배정 목록에 같은 주민이 동시에 들어가지  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-006 | 주민은 매일 08:00부터 17:00까지 근무하고, 17:00부터 23:00까지 자율 휴식 시간을 가져야 한다. 휴식 시간에는 산책, 대기, 식 | CASE-FG06-PHASE PARTIAL, CASE-FG06-REST PARTIAL | 없음 | 기본 시간표에서 08:00과 16:59는 근무, 17:00과 22:59는 휴식, 23:00과 00:00과 07:59는 수면이다. 직업별 shift는 이 테스트에  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-007 | 주민은 근무시간 중에도 정의된 욕구 조건에 따라 노동을 중단하고 해당 욕구를 충족할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 없음 | C |
| UR-06-008 | 노동 중단 원인이 해소된 주민은 다른 노동 조건을 충족하면 노동을 재개할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 없음 | C |
| UR-06-010 | 주민의 노동 수행에는 해당 주민에게 적용되는 역량 및 노동 상태의 효과가 반영되어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-06-011 | 일반 주민은 사용자가 지정한 인원수에 따라 가용 노동 자격을 충족하는 주민 중 자동 배정되어야 한다. | CASE-FG06-FILL PARTIAL | 없음 | 자격이 생긴 미배정 주민이 비어 있던 목표 좌석에 배정된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-013 | 노인은 나이 또는 노인 생애 단계만을 이유로 성인보다 낮은 기본 노동 능력을 적용받지 않아야 한다. | CASE-FG05-ELDER PARTIAL | 없음 | 노인 단계만으로 노동 좌석 배정이 거절되지 않는다. 작업량이나 효율 비교는 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-014 | 다른 조건이 동일할 때 낮은 행복도에 따른 노동 효율 불이익이 적용되어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-06-016 | 사용자는 가용 노동력이 부족하더라도 시설 정원 내에서 일반 작업자의 목표 인원을 지정할 수 있어야 하며, 노동 가능한 미배정 주민이 확보되면 부 | CASE-FG06-SHORT PARTIAL, CASE-FG06-FILL PARTIAL, CASE-FG06-SECOND PARTIAL | 없음 | 목표 3은 유지되고 자격 있는 2명만 배정된다. 부족 1은 대기열에 남는다 / 자격을 잃으면 그 주민만 빠지고 목표는 남으며 빈 좌석이 다시 대기열에 들어간다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-017 | 여러 시설에 일반 작업자 배정 대기가 존재하면 먼저 요청된 대기 인원부터 자동 충원해야 한다. | CASE-FG06-FIFO PARTIAL, CASE-FG06-SECOND PARTIAL | 없음 | 먼저 기록된 부족 좌석이 나중 요청보다 앞에 남는다. 같은 목표를 다시 지정해도 대기열은 늘지 않는다 / 프레임이 진행된 뒤 대기 시설의 배정 인원이 늘어난다.  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-018 | 제품 플레이에서 주민의 이동은 업무, 식사, 귀가, 수면 또는 자율 행동으로 결정되어야 하며 사용자가 이동 목적지를 직접 지정하지 않아야 한다. | CASE-FG06-MOVE PARTIAL | 없음 | 배정 명령은 주민 위치와 이동 상태를 바꾸지 않는다. 개발용 이동 명령과 시간 진행 뒤에도 배정과 대기열은 유지된다. 자율 배회 반경과 대기 시간은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-06-019 | 노동 시설에 배정된 주민은 해당 근무 회차의 첫 작업 전에 소속 시설을 실제 방문해야 한다. 근무 종료 시 소속 시설에 복귀한 뒤 근무 상태를  | CASE-FG07-V11-ROUTE PARTIAL | CASE-FG08-NURSERY REFERENCE | 출근·환복 후 가공하며 근무 종료 후 시설 복귀와 반납을 확인 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-06-001 | 시스템은 사용자가 지정한 시설별 일반 주민 목표 인원수를 관리하고, 시설의 작업자 수 제한 및 노동 자격 조건을 초과하거나 충족하지 않는 주민을 | CASE-FG06-EMPTY PARTIAL, CASE-FG06-COPY PARTIAL, CASE-FG06-SHORT PARTIAL, CASE-FG06-ONE PARTIAL, CASE-FG06-CAP PARTIAL, CASE-FG06-FILL PARTIAL, CASE-FG06-SITE PARTIAL, CASE-FG06-PANEL PARTIAL, CASE-FG09-E07 PARTIAL | 없음 | MVP 스테이지의 노동 목록과 시설 배정은 비어 있다. 건축소와 저장소 조회도 비어 있다 / 두 플레이는 자격 목록과 노동 목록 객체를 공유하지 않는다. 원본을  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-06-003 | 시스템은 일반 작업자의 목표 인원수가 현재 가용 노동력보다 많더라도 시설 정원 내에서 목표 인원수를 유지하고, 복수 시설에 충원 대기가 있으면  | CASE-FG06-SHORT PARTIAL, CASE-FG06-FIFO PARTIAL, CASE-FG06-SURPLUS PARTIAL, CASE-FG06-SECOND PARTIAL | 없음 | 가용 인원보다 큰 목표가 유지되고 부족 좌석이 대기열에 기록된다 / 뒤 시설의 대기와 앞 시설의 기존 부족이 목표 감축 뒤에도 순서를 유지한다. 건설 지시 순서는 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-06-004 | 시스템은 매일 08:00~17:00을 주민의 근무 시간으로, 17:00~23:00을 자율 휴식 시간으로 구분해야 한다. 근무 중 주민은 정의된  | CASE-FG06-PHASE PARTIAL, CASE-FG06-REST PARTIAL | 없음 | 구간은 시작을 포함하고 끝을 포함하지 않는다. 근무 중 욕구 중단과 야간 귀가 예외는 보지 않는다 / 휴식 구간의 배정은 새 운반을 시작하지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-06-005 | 시스템은 주민의 노동 배정과 현재 행동을 별도로 관리하고, 깨어 있는 어린이 및 업무가 없는 성인·노인에게 정의된 범위의 도달 가능한 무작위 목 | CASE-FG06-MOVE PARTIAL, CASE-FG06-REST PARTIAL | 없음 | 이동만으로 배정 인원이 줄지 않는다. 식량을 찾지 못한 뒤의 복귀는 보지 않는다 / 일시정지 중에도 배정 인원은 유지된다. 정지 자체의 시간 규칙은 여기서 정하지 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-06-006 | 시스템은 주민의 노동 수행 결과에 해당 주민에게 적용되는 노동 역량 및 상태 효과를 반영해야 하며, 노인이라는 이유만으로 성인보다 낮은 기본 노 | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| SR-06-007 | 시스템은 노동 시설 배정 상태와 별도로 주민의 출근·근무·퇴근 상태를 관리해야 한다. 해당 근무 회차 첫 업무는 유효한 소속 시설에 실제 도착한 | CASE-FG06-SITE PARTIAL, CASE-FG07-V11-ROUTE PARTIAL, CASE-FG07-V11-RELIEF PARTIAL, CASE-FG07-V11-REMOVE PARTIAL | 없음 | 시설 노동 기록을 지우면 그 시설의 목표, 배정, 대기가 사라진다. 출근과 퇴근 이동은 보지 않는다 / 근무 종료 뒤 퇴근 상태를 거쳐 배정을 유지한 채 대기 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-07

구현 위치: `packages/game-core/src/production/, work/job-units`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-07-001 | 생산 시설은 해당 시설에 정의된 자원을 생산할 수 있어야 한다. 채석장에 배정된 작업자는 실제 근무 시작 후 접근 가능한 암석을 채석해 석재를  | CASE-FG07-QUARRY PARTIAL | 없음 | 접근 가능한 암석 잔량 2가 작업 후 1이 되고 마지막 산출 후 암석과 자연물이 사라진다. 석재 합계는 2다. 채석장 건물 종류는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-002 | 원료를 사용하는 생산 작업은 정의된 종류와 수량의 원료를 사용해야 한다. | CASE-FG07-LOST PARTIAL, CASE-FG07-HAUL PARTIAL, CASE-FG07-MAKE PARTIAL, CASE-FG07-DOSE PARTIAL, CASE-FG07-CANCEL PARTIAL, CASE-FG07-LOCAL-SOURCE PARTIAL, CASE-FG07-INPUT-CANCEL PARTIAL | 없음 | 시설이 없어진 원료는 투입 재고가 되지 않고 회수 1건이며 목재 총량은 2다 / 도착 전 목재 총량 2, 저장 1이고 도착 후 투입 재고 1, 총량 2다. 소비는 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-003 | 생산 작업은 정의된 생산 조건이 충족될 때 수행되어야 한다. | CASE-FG07-SHORT PARTIAL, CASE-FG07-STAFF PARTIAL, CASE-FG07-BUSY PARTIAL | 없음 | 저장 원료가 없으면 생산 조건이 충족되지 않는다 / 배정 전에는 생산 작업이 없고, 배정 후 그 주민이 원료를 집는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-004 | 생산 작업은 해당 작업의 생산 시간 또는 작업량에 따라 진행되어야 한다. | CASE-FG01-MILL PARTIAL, CASE-FG07-CYCLE PARTIAL, CASE-FG07-CREW PARTIAL, CASE-FG07-PACE PARTIAL | 없음 | 제재소 근무 설정이 스테이지 기본 시간보다 우선하며 비근무 중 생산 잔량과 예약을 보존한다 / 투입 후 작업 1건이 생기고 그 다음 표본에서 버퍼가 채워진다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-005 | 생산 작업이 완료되면 정의된 종류와 수량의 산출물이 생성되어야 한다. | CASE-FG07-MAKE PARTIAL, CASE-FG07-CYCLE PARTIAL | 없음 | 판재 1이 생기고 직후 출력 버퍼 1, 저장 판재 0이다 / 목재 총량 3에서 2, 판재 1, 저장 판재 0, 출력 버퍼 1 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-006 | 생산에 필요한 조건이 충족되지 않으면 해당 생산 작업은 진행되지 않아야 한다. | CASE-FG07-IDLE PARTIAL, CASE-FG07-SHORT PARTIAL, CASE-FG07-STAFF PARTIAL, CASE-FG07-UNSTAFF PARTIAL, CASE-FG07-BUSY PARTIAL, CASE-FG07-PAUSE-HOLD PARTIAL, CASE-FG07-SHIFT PARTIAL, CASE-FG07-V11-SPACE PARTIAL, CASE-FG07-V11-RELIEF PARTIAL | 없음 | MVP 도시의 생산 목록은 비어 있고 20초 뒤에도 생산 작업이 없으며 목재 총량은 24다 / 20초 동안 생산 작업, 생산 운반, 판재가 생기지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-008 | 보관 가능한 자원을 산출하는 시설은 해당 시설에서 정의된 산출물 종류만 수용하는 유한한 자체 보관 공간을 제공해야 한다. 채석장 자체 산출물 보 | CASE-FG07-CYCLE PARTIAL, CASE-FG07-FULL PARTIAL | 없음 | 버퍼 수량은 1을 넘지 않고 채워진 뒤 연속 표본 동안 1을 유지한다 / 용량 1인 버퍼에 판재 1이 있는 다음 틱의 생산 작업은 비어 있다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-009 | 보관 가능한 산출물은 실제 산출 위치에서 이용 가능한 가장 가까운 적격 저장 시설로 운반할 수 있어야 하며, 소속 시설 자체 보관 공간을 반드시 | CASE-FG07-NEAR-MILL PARTIAL, CASE-FG07-V11-ROUTE PARTIAL, CASE-FG09-PATH-LENGTH PARTIAL, CASE-FG09-EARLY-TRANSFER PARTIAL | 없음 | 가까운 같은 종류의 작업장에 직접 입고한다 / 자체 보관 3개를 유지하면서 네 번째는 가까운 작업장, 다섯 번째는 창고에 입고 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-010 | 해당 회차 산출물을 수용할 수 있는 도달 가능한 적격 저장 시설이 하나라도 있으면 다른 생산 조건에 따라 산출할 수 있어야 한다. 어느 적격 시 | CASE-FG07-FULL PARTIAL, CASE-FG07-WAIT PARTIAL, CASE-FG07-ONE-DEST PARTIAL, CASE-FG07-PARTIAL-ROOM PARTIAL, CASE-FG09-EXTERNAL-BATCH PARTIAL | 없음 | 그 틱의 판재 총량은 1이다. 다음 회차 재개는 이 테스트가 보지 않는다 / 슬롯이 모두 목재이면 판재 총량 1, 저장 0, 버퍼 1, 입고 예약 0, 입고 대기 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-011 | 적격 저장 시설의 수용 공간이 확보되면 다른 생산 조건이 충족되는 경우 산출 작업을 재개할 수 있어야 한다. | CASE-FG07-RESUME PARTIAL, CASE-FG07-STAY PARTIAL, CASE-FG07-ONE-DEST PARTIAL, CASE-FG07-V11-SPACE PARTIAL | 없음 | 제재소 자체 보관 1개를 유지한다. 원료 인출로 창고 슬롯이 비면 다음 생산 시작 시 입고 예약을 확인하고 두 번째 판재를 창고로 직접 운반한다. / 판재를 허용 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-07-012 | 사용자는 자연 열매 채취 전용 시설을 건설하거나 열매 채취 직업에 주민을 배정할 필요 없이 자연 열매를 식량으로 이용할 수 있어야 하며, 별도의 | CASE-FG07-NOFORAGE PARTIAL | 없음 | MVP 시설, 노동, 채집, 생산 목록의 이름에 열매 채집 시설이나 직업이 없다. 나무에서의 섭취와 운반 부재는 이 판정이 아니다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | D+G+F |
| SR-07-001 | 시스템은 생산 시설 및 생산 작업에 정의된 산출 자원 종류를 구분하고, 원료를 사용하는 작업에는 정의된 종류와 수량의 원료를 투입하며, 생산 완 | CASE-FG07-MAKE PARTIAL, CASE-FG07-CYCLE PARTIAL, CASE-FG07-RACE PARTIAL, CASE-FG07-QUARRY PARTIAL, CASE-FG07-DOSE PARTIAL | 없음 | 정의된 원료 1과 산출 1이다. 문서의 원료 2 수량은 이 레시피에 없다 / 원료 1 소비와 산출 1이 실제 시간 진행에서 함께 관측된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-07-002 | 시스템은 각 생산 작업에 정의된 수행 조건이 충족되는 경우에만 생산을 진행하고, 해당 작업에 정의된 생산 시간 또는 작업량에 따라 진행 상태를  | CASE-FG07-IDLE PARTIAL, CASE-FG07-SHORT PARTIAL, CASE-FG07-CYCLE PARTIAL, CASE-FG07-STAFF PARTIAL, CASE-FG07-PAUSE-HOLD PARTIAL, CASE-FG07-CANCEL PARTIAL, CASE-FG07-SHIFT PARTIAL, CASE-FG07-V11-RELIEF PARTIAL, CASE-FG07-V11-REMOVE PARTIAL | 없음 | 생산 정의가 없으면 진행 상태가 생기지 않는다 / 원료가 레시피 수량을 채우지 못하면 진행이 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-07-003 | 시스템은 보관 가능한 산출물을 생산하는 시설마다 허용 산출물 종류와 유한한 보관 용량을 관리해야 한다. 해당 보관 공간과 공용 창고를 적격 목적 | CASE-FG07-FULL PARTIAL | 없음 | 자체 보관 1칸이 찬 상태다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-07-004 | 시스템은 보관 가능한 산출 작업 시작 전에 회차 산출량 전체를 수용할 수 있는 적격 저장 시설의 공간을 확보해야 한다(SR-09-008). 공용 | CASE-FG07-WAIT PARTIAL, CASE-FG07-ONE-DEST PARTIAL, CASE-FG07-PARTIAL-ROOM PARTIAL, CASE-FG07-V11-ROUTE PARTIAL, CASE-FG07-V11-SPACE PARTIAL, CASE-FG09-WORK-HOLD PARTIAL, CASE-FG09-EXTERNAL-BATCH PARTIAL | 없음 | 목재 1을 소비해 슬롯이 열리면 기존 판재 1이 저장되고 총량은 1이다. 새 회차 재개는 보지 않는다 / 한 시설에 회차 전량이 들어갈 때까지 기다린다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-08

구현 위치: `packages/game-core/src/agriculture/, forestry/, nursery/progress.ts`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-08-001 | 사용자는 이용 가능한 작물의 종류 중 재배할 작물을 선택할 수 있어야 한다. | CASE-FG08-EMPTY PARTIAL, CASE-FG08-SOW PARTIAL | 없음 | MVP 도시는 cropCatalog가 비어 있고 농지가 없다. 개발 농업 장면의 작물 정의는 그 도시에 섞이지 않는다 / 카탈로그에 있는 grain을 빈 농지에  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-08-002 | 사용자는 농장 건물을 기준으로 재배 조건을 충족하는 공간을 해당 농장의 관리 농지로 지정하고, 선택한 작물의 재배를 지시할 수 있어야 한다. 하 | CASE-FG08-PLOT PARTIAL, CASE-FG08-SOW PARTIAL | 없음 | 물, 제한 지형, 시설, 주문, 도로, 자연 요소, 이미 있는 농지에는 등록하지 않는다. 농장이 하나면 모든 농지를 그 농장에 주고, 둘이면 더 가까운 농장에 주 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-08-003 | 재배 중인 작물은 해당 작물의 성장 조건과 성장 기간에 따라 성장해야 한다. | CASE-FG08-GROW PARTIAL, CASE-FG08-PATH PARTIAL, CASE-FG08-VISUAL PARTIAL, CASE-FG08-FULL-GROW PARTIAL | 없음 | 시험 작물은 성장 기간이 지나기 전에는 성숙하지 않고, 기간이 지나면 성숙한다. 60분·2일·1분은 이 시험의 성장 기간이다 / 유일한 식량 창고가 가득해도 파종한 작물은 성숙한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-08-004 | 농장에 배정된 주민은 근무를 시작할 때 농장 건물에 실제 방문한 뒤 소속 농지에서 필요한 파종·수확 작업을 자동으로 수행해야 한다. 수확물은 적 | CASE-FG08-CREW PARTIAL, CASE-FG08-HARVEST PARTIAL, CASE-FG08-RESOW PARTIAL | 없음 | 농장에 배정되고 방문이 준비된 주민은 성숙 농지 수확 작업을 받는다. 미배정이면 자동 수확이 없다 / 입고 뒤 다시 파종을 지시하면 같은 주민이 파종한다. 자동 재파종은 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-08-005 | 사용자는 임업소에 작업자를 배정하고 식재 조건을 충족하는 공간에 선택한 수종의 나무를 심도록 임업소 단위로 지시할 수 있어야 한다. 배정된 주민 | CASE-FG08-EMPTY PARTIAL, CASE-FG08-PLANT PARTIAL, CASE-FG08-FOREST-WORKER PARTIAL, CASE-FG08-NURSERY PARTIAL | 없음 | MVP 도시는 treeCatalog가 비어 있고 나무가 없다. 개발 임업 장면의 수종 정의는 그 도시에 섞이지 않는다 / 물, 제한 지형, 시설, 자연 요소, 원 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-08-006 | 식재된 나무는 해당 수종의 성장 조건과 성장 기간에 따라 성장해야 한다. | CASE-FG08-TREE PARTIAL, CASE-FG08-TREE-VISUAL PARTIAL | 없음 | 시험 수종은 성장 기간이 지나기 전에는 성숙하지 않고, 기간이 지나면 성숙한다. 60분·1분은 이 시험의 성장 기간이다 / 성장 진행 0의 짧은 묘목과 성숙 줄기를 부품으로 구분한다. 화면 배치는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-08-007 | 벌목 가능한 나무는 정의된 벌목 규칙에 따라 목재를 제공해야 한다. 열매가 남아 있어도 벌목할 수 있으며, 벌목으로 제거된 나무의 남은 열매는  | CASE-FG08-FELL PARTIAL, CASE-FG08-FRUIT PARTIAL, CASE-FG08-FRUIT-FELL PARTIAL | 없음 | 성숙한 나무를 베면 정의된 목재가 땅에 생긴다. 1과 2는 이 시험의 벌목량이다 / 열매가 준비된 성숙 나무를 베면 나무가 사라지고 남은 열매는 식량 더미·운반·저장이 되지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-08-008 | 열매를 제공하는 모든 나무(야생 및 임업으로 식재된 나무)는 정의된 성장 조건에 따라 열매 수량이 한 개씩 순차 증가하여 최대 수량에 도달해야  | CASE-FG08-FRUIT PARTIAL, CASE-FG08-TREE-VISUAL PARTIAL | 없음 | 성숙 전에는 채취하지 않고, 채취 뒤 재생 간격이 지나야 다시 채취한다. 현재 구현은 열매를 더미로 만들고 저장소로 운반한다 / 조회가 채취 가능하다고 할 때만 열매 부품을 그린다. 한 개씩 순차 증가와 현장 섭취는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | D+G+F |
| UR-08-010 | 작물 수확만으로 기존 농지의 재배 공간 속성이 제거되어서는 안 된다. | CASE-FG08-HARVEST PARTIAL, CASE-FG08-VISUAL PARTIAL | 없음 | 수확 뒤에도 같은 plotId의 농지가 남고 단계는 empty다 / 빈 농지는 고랑을 그리고 수확 뒤에는 산출 토큰만 남긴다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-08-011 | 작물을 수확한 농지에는 재배 조건을 충족하는 경우 해당 농장의 배정 주민이 재배 지시에 따라 다시 파종할 수 있어야 한다. | CASE-FG08-HARVEST PARTIAL, CASE-FG08-RESOW PARTIAL | 없음 | 산출이 남아 있거나 수확이 예약된 동안에는 재파종을 거부하고, 산출이 없어진 빈 농지에는 다시 파종을 예약한다 / 입고 뒤 다시 파종을 지시하면 방문이 준비된 농장 주민이 파종한다. 자동 재파종 지시는 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-08-012 | 벌목한 나무는 별도의 식재 없이 같은 위치에서 다시 자라나지 않아야 한다. | CASE-FG08-FELL PARTIAL | 없음 | 벌목 뒤 성장 기간이 지나도 같은 위치의 나무가 다시 생기지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-08-013 | 사용자는 벌목 이후 식재 조건을 충족하는 공간에 임업소를 통해 새로운 나무를 심도록 지시할 수 있어야 한다. | CASE-FG08-PLANT PARTIAL, CASE-FG08-FELL PARTIAL, CASE-FG08-NURSERY PARTIAL | 없음 | 식재 조건을 충족하는 칸에 식재를 예약할 수 있다. 벌목 이후 재식재는 FELL이 본다 / 벌목과 더미 운반이 끝난 칸에는 새 나무를 심을 수 있다. 임업소 화면 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-08-001 | 시스템은 농장 건물별 노동 배정 및 관리 농지를 구분하고, 유효한 농지 지정과 작물 선택을 처리하며 농지 중복 소속을 방지해야 한다. 작업자는  | CASE-FG08-EMPTY PARTIAL, CASE-FG08-PLOT PARTIAL, CASE-FG08-SOW PARTIAL, CASE-FG08-GROW PARTIAL, CASE-FG08-CREW PARTIAL, CASE-FG08-PATH PARTIAL, CASE-FG08-HARVEST PARTIAL, CASE-FG08-VISUAL PARTIAL, CASE-FG09-B08 PARTIAL | 없음 | 작물 규칙이 없는 스테이지는 20초가 지나도 농지가 없고 농지 등록을 거부한다 / 유효한 농지 지정과 농장 거리 소속을 본다. 작물 선택 화면과 근무 회차 방문은 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| SR-08-002 | 시스템은 임업소별 배정 노동자, 유효한 식재 지시 및 묘목의 재배·식재 가능 상태를 구분하여 관리해야 한다. 작업자는 실제 출근 후 임업소에서  | CASE-FG08-EMPTY PARTIAL, CASE-FG08-PLANT PARTIAL, CASE-FG08-TREE PARTIAL, CASE-FG08-FELL PARTIAL, CASE-FG08-FOREST-WORKER PARTIAL, CASE-FG08-NURSERY PARTIAL, CASE-FG09-B09 PARTIAL | 없음 | 나무 규칙이 없는 스테이지는 20초가 지나도 나무가 없고 식재를 거부한다 / 유효한 식재 지시와 한 칸 중복 예약을 본다. 예약 중 시설이 생기면 나무 없이 작업 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| SR-08-003 | 시스템은 야생 또는 식재 여부와 무관하게 열매를 제공하는 나무의 실제 열매 수량을 관리하고, 정의된 재생 조건 및 간격마다 최대 수량까지 한 개 | CASE-FG08-FRUIT PARTIAL | 없음 | 열매 준비와 재생 간격만 본다. 현장 섭취 차감과 재고 전환 금지는 현재 구현과 다르다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | D+G+F |

## FG-09

구현 위치: `packages/game-core/src/logistics/, work/transport.ts`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-09-001 | 도시 내 자원은 정의된 운반 규칙에 따라 다른 위치로 이동할 수 있어야 한다. | CASE-FG09-ROUTE PARTIAL | 없음 | 판재를 들고 경로를 지나 저장소에 도착한 뒤 입고한다. 다른 운반 방식은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-002 | 사용자는 도시 내 자원을 보관할 수 있는 저장 시설을 이용할 수 있어야 한다. | CASE-FG09-D01 PARTIAL | 없음 | 입고 확정은 저장량을 늘리고 예약을 해제한다. 사용자 저장 화면은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-003 | 저장 시설은 해당 시설에 정의된 보관 가능 자원과 용량 제약을 준수해야 한다. | CASE-FG09-A04 PARTIAL, CASE-FG09-FULL-RESUME PARTIAL, CASE-FG09-HARVEST-WAIT PARTIAL, CASE-FG09-HARVEST-RETRY PARTIAL, CASE-FG09-FELL-REJECT PARTIAL, CASE-FG03-ALLOW PARTIAL, CASE-FG03-MIX PARTIAL | 없음 | 슬롯 용량을 넘는 예약을 거부한다 / 허용하지 않은 자원은 슬롯에 들어가지 않는다. 시설별 제품 허용 목록 전체는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-004 | 저장된 자원은 소비 또는 생산에 필요한 위치로 공급될 수 있어야 한다. 작업에서 사용 가능한 자원은 공용 창고와 해당 자원을 보관할 수 있는 시 | CASE-FG07-LOCAL-SOURCE PARTIAL | 없음 | 다른 작업장의 보관 원료를 직접 공급받는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-005 | 자원 운반은 해당 운반 방식의 이동 가능 조건을 충족해야 한다. | CASE-FG09-ROUTE PARTIAL, CASE-FG09-BARRIER PARTIAL | 없음 | 판재를 들고 경로를 지나 저장소에 도착한 뒤 입고한다 / 통행 불가 지형 너머로 판재를 원격 입고하지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-006 | 자원이 운반되는 동안 동일한 수량의 자원이 출발 위치와 도착 위치에 동시에 사용 가능한 상태로 존재해서는 안 된다. | CASE-FG09-TRANSIT PARTIAL, CASE-FG09-EXCLUSIVE PARTIAL, CASE-FG09-SOURCE-HOLD PARTIAL, CASE-FG09-ONE-PLACE PARTIAL | 없음 | 운반 중인 판재가 출발지와 도착지의 신규 공급에 쓰이지 않는다 / 채집 운반 중 원천 잔량, 운반량, 저장량, 신규 공급 가능량을 대조한다. 모든 운반 종류의 전수는 아니다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-009 | 도시 내부에서 자원을 다른 위치로 이전할 때 주민의 실제 운반이 이루어져야 한다. | CASE-FG09-ROUTE PARTIAL | 없음 | 작업자가 판재를 실제로 들고 저장소 인접 칸에서 입고한다. 원격 재고 이동은 BARRIER가 본다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-010 | 외부 작업 장소에서 보관 가능한 자원을 획득한 주민은 그 자원을 가장 가까운 적격 저장 시설로 실제 운반해야 한다. 산출물을 소속 시설에 먼저  | CASE-FG09-PATH-LENGTH PARTIAL, CASE-FG09-NEAR-STORE PARTIAL | 없음 | 입고 후보는 이동 시간이 아닌 도달 가능한 경로 길이로 정한다 / 두 적격 저장소 중 더 가까운 쪽에 채집 목재 1이 입고된다. 소속 시설 선적재 생략 문장 전체는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-011 | 원료가 필요한 생산 작업을 수행하는 주민은 저장소에서 해당 원료를 생산 시설로 운반하는 책임을 가져야 한다. | CASE-FG07-HAUL PARTIAL | 없음 | 배정된 주민이 저장 목재 1을 실제로 들고 제재소 투입 재고로 전달한다. 소비와 다른 생산 시설은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-012 | 생산 작업을 수행하는 시설의 적격 주민은 자체 보관 산출물에 실제 이전 필요가 있을 경우 다른 적격 저장 시설로 운반할 수 있어야 한다. | CASE-FG09-EARLY-TRANSFER PARTIAL | 없음 | 자체 보관 3회 뒤 외부 입고를 마치고 다음 작업을 시작한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-013 | 사용자는 도시 내에 자원 저장소를 건설하도록 지시할 수 있어야 한다. | CASE-FG04-STORAGE PARTIAL, CASE-FG04-SCENE PARTIAL, CASE-FG04-UI-ORDER PARTIAL | 없음 | 완공 전 저장 거부와 완공 후 저장 시설 생성만 본다. 사용자의 건설 지시 화면은 보지 않는다 / 코어 명령으로 저장소 주문을 등록한다. 화면에서 대상을 고르는  | PASS, NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-014 | 하나의 저장 칸에는 동시에 한 종류의 자원만 보관할 수 있어야 한다. | CASE-FG09-A06 PARTIAL, CASE-FG09-SLOT-REUSE PARTIAL, CASE-FG03-MIX PARTIAL | 없음 | wood가 저장되었거나 예약된 슬롯에 food를 예약하지 않는다 / 점유된 슬롯에 다른 종류의 자원을 넣으면 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-015 | 동일한 종류의 자원은 저장 용량 산정 시 동일한 단위 부피로 취급되어야 한다. | CASE-FG03-VOLUME PARTIAL | 없음 | 한 자원의 단위 부피는 같은 슬롯의 모든 입고에 같이 적용된다. 부피 숫자는 이 시험 시설의 값이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-016 | 각 저장 칸의 적재량은 해당 칸과 자원 종류에 적용되는 용량 한도를 초과할 수 없어야 한다. | CASE-FG09-A04 PARTIAL, CASE-FG09-FULL-RESUME PARTIAL, CASE-FG03-VOLUME PARTIAL, CASE-FG03-MIX PARTIAL | 없음 | 용량 4의 빈 슬롯에 wood 5 예약은 거부되고 상태가 유지된다 / 단위 부피를 반영한 슬롯 용량을 넘는 다음 1개는 거부된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-017 | 일반 주민은 산출 시설의 출력 버퍼에 실제 보관된 소비 가능한 식량을 해당 시설에 직접 방문하여 섭취할 수 있어야 한다. | CASE-FG10-NEAR PARTIAL | 없음 | 출력 버퍼의 식량 1을 방문 섭취하면 그 위치의 수량이 0이 된다. 운반 중 식량 제외는 FG-09 F01이 본다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-018 | 주민의 자원 운반 작업이 일시 중단되면 운반 중인 자원은 소실되지 않고 해당 작업을 재개하거나 인계·반환할 수 있는 상태로 유지되어야 한다. | CASE-FG09-C01 PARTIAL, CASE-FG09-C02 PARTIAL, CASE-FG09-C04 PARTIAL, CASE-FG09-D02 PARTIAL, CASE-FG09-S03 PARTIAL, CASE-FG09-S04 PARTIAL, CASE-FG09-E07 PARTIAL | 없음 | 획득 전 작업 지시 철회 시 원천과 공간 보존 / 획득 후 이동 중에는 예약을 유지한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-019 | 주민의 배정 해제 또는 사망 등으로 자원 운반 작업이 종료되면 운반 중이던 자원은 회수 가능한 상태로 유지되어야 한다. 주민이 사망하는 경우 해 | CASE-FG09-C03 PARTIAL, CASE-FG09-C07 PARTIAL, CASE-FG09-S03 PARTIAL, CASE-FG09-E07 PARTIAL, CASE-FG09-R02 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 작업자를 바꿔도 같은 운반 작업의 예약을 유지한다 / 사망으로 끝난 운반은 사망 위치의 회수 자원이 된다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-020 | 도시 내부에서 보관 가능한 자원을 획득·생성하거나 저장 시설로 반출하기 전에 해당 회차의 수량 전체를 수용할 실제 목적 저장 시설의 공간을 확보 | CASE-FG09-A01 PARTIAL, CASE-FG09-A02 PARTIAL, CASE-FG09-A03 PARTIAL, CASE-FG09-A04 PARTIAL, CASE-FG09-A05 PARTIAL, CASE-FG09-A06 PARTIAL, CASE-FG09-A07 PARTIAL, CASE-FG09-A08 PARTIAL, CASE-FG09-B01 PARTIAL, CASE-FG09-B02 PARTIAL, CASE-FG09-B03 PARTIAL, CASE-FG09-B04 PARTIAL, CASE-FG09-B05 PARTIAL, CASE-FG09-B06 PARTIAL, CASE-FG09-B07 PARTIAL, CASE-FG09-B08 PARTIAL, CASE-FG09-B09 PARTIAL, CASE-FG09-C01 PARTIAL, CASE-FG09-C02 PARTIAL, CASE-FG09-C03 PARTIAL, CASE-FG09-C04 PARTIAL, CASE-FG09-C05 PARTIAL, CASE-FG09-C06 PARTIAL, CASE-FG09-D01 PARTIAL, CASE-FG09-D02 PARTIAL, CASE-FG09-D03 PARTIAL, CASE-FG09-D04 PARTIAL, CASE-FG09-D05 PARTIAL, CASE-FG09-D06 PARTIAL, CASE-FG09-S01 PARTIAL, CASE-FG09-S02 PARTIAL, CASE-FG09-S03 PARTIAL, CASE-FG09-S04 PARTIAL, CASE-FG09-S05 PARTIAL, CASE-FG09-E01 PARTIAL, CASE-FG09-E02 PARTIAL, CASE-FG09-E03 PARTIAL, CASE-FG09-E04 PARTIAL, CASE-FG09-E05 PARTIAL, CASE-FG09-E06 PARTIAL, CASE-FG09-E08 PARTIAL, CASE-FG09-E09 PARTIAL, CASE-FG09-S06 PARTIAL | 없음 | 빈 슬롯의 여유 용량 안에서 예약을 만든다 / 실제 저장량을 뺀 공간만 예약한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-021 | 도시 내부에서 여러 운반 작업이 입고 공간을 기다리는 경우 해당 공간을 이용할 수 있는 적격 작업 중 먼저 대기한 작업이 우선적으로 입고 공간을 | CASE-FG09-S08 PARTIAL | 없음 | 입고 대기가 주민을 놓지 않은 채 식재를 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-022 | 입고 공간 부족으로 운반 작업을 진행할 수 없는 주민은 해당 작업의 대기 상태 및 입고 우선순위를 유지하면서 다른 수행 가능한 작업을 수행할 수 | CASE-FG09-S08 PARTIAL | 없음 | 입고 대기가 주민을 놓지 않은 채 식재를 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-09-023 | 주민은 산출 위치에서 실제 이동 가능한 경로의 거리가 가장 가까우며 해당 자원 종류와 회차 수량을 수용할 수 있는 완성 저장 시설을 선택해야 한 | CASE-FG07-NEAR-MILL PARTIAL, CASE-FG09-B01 PARTIAL, CASE-FG09-B08 PARTIAL, CASE-FG09-B09 PARTIAL, CASE-FG09-C02 PARTIAL, CASE-FG09-E08 PARTIAL, CASE-FG09-PATH-LENGTH PARTIAL | 없음 | 가까운 같은 종류의 작업장에 직접 입고한다 / 자체 버퍼 공간을 확보한 뒤에만 자연 원천을 줄인다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-001 | 시스템은 도시 내부 자원의 위치 간 이동을 주민의 실제 운반으로 처리하고 도달 가능한 경로에서만 진행해야 한다. 외부 산출물은 가장 가까운 적격 | CASE-FG09-ROUTE PARTIAL, CASE-FG09-BARRIER PARTIAL | 없음 | 판재를 들고 경로를 지나 저장소에 도착한 뒤 입고한다 / 통행 불가 지형 너머로 판재를 원격 입고하지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-002 | 시스템은 완성 공용 창고와 생산시설 자체 보관 공간의 허용 자원 및 유한 용량을 관리해야 한다. 자체 보관은 정의된 산출물 종류만 허용한다. 한 | CASE-FG09-A03 PARTIAL, CASE-FG09-A04 PARTIAL, CASE-FG09-A06 PARTIAL, CASE-FG09-B01 PARTIAL, CASE-FG09-B08 PARTIAL, CASE-FG09-B09 PARTIAL, CASE-FG09-C02 PARTIAL, CASE-FG09-C05 PARTIAL, CASE-FG09-S01 PARTIAL, CASE-FG09-E08 PARTIAL | 없음 | 기존 예약량을 뺀 공간만 예약한다 / 슬롯 용량을 넘는 예약을 거부한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-003 | 시스템은 생산 또는 소비에 필요한 자원을 적격 저장 위치에서 작업 위치로 주민이 실제 공급하도록 해야 한다. 해당 시설의 작업자는 원료 수급 및 | CASE-FG07-HAUL PARTIAL, CASE-FG07-LOCAL-SOURCE PARTIAL, CASE-FG09-E08 PARTIAL, CASE-FG09-EARLY-TRANSFER PARTIAL | 없음 | 주민이 저장 목재 1을 실제로 들고 제재소 투입 재고로 전달한다 / 다른 작업장의 보관 원료를 직접 공급받는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-004 | 시스템은 자원이 운반 중일 때 해당 수량이 출발 위치와 도착 위치에서 동시에 신규 작업에 사용 가능한 것으로 취급되지 않도록 해야 하며, 자원의 | CASE-FG07-CANCEL-REST PARTIAL, CASE-FG07-RELIEF PARTIAL, CASE-FG09-TRANSIT PARTIAL | 없음 | 운반 중 회차 취소 시 미발송분만 회수한다 / 운반 인계 뒤 분할 산출물을 중복 없이 입고한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-005 | 시스템은 자원 운반 작업의 일시 중단과 영구 종료를 구분해야 한다. 일시 중단 시 운반 중인 자원은 소실되지 않고 작업 재개·인계·반환이 가능한 | CASE-FG07-CANCEL PARTIAL, CASE-FG07-CANCEL-REST PARTIAL, CASE-FG07-RELIEF PARTIAL, CASE-FG07-DEST-LOSS PARTIAL, CASE-FG07-INPUT-CANCEL PARTIAL, CASE-FG09-C04 PARTIAL, CASE-FG09-S03 PARTIAL | 없음 | 취소한 생산의 미소비 원료를 한 번만 회수한다 / 운반 중 회차 취소 시 미발송분만 회수한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-006 | 시스템은 일반 주민이 산출 시설의 출력 버퍼에 실제 보관된 소비 가능한 식량을 직접 방문해 섭취할 수 있도록 하고, 섭취량은 그 버퍼에서 차감해 | CASE-FG09-F01 PARTIAL | 없음 | 운반 중 식량과 회수 전 식량은 한 틱 동안 섭취되지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-007 | 시스템은 신규 입고 공간의 예약 가능 여부를 판정할 때 실제 저장 부피와 기존 입고 예약 부피를 함께 고려해야 한다. 이미 유효한 입고 예약을  | CASE-FG09-A01 PARTIAL, CASE-FG09-A02 PARTIAL, CASE-FG09-A03 PARTIAL, CASE-FG09-A04 PARTIAL, CASE-FG09-A05 PARTIAL, CASE-FG09-A06 PARTIAL, CASE-FG09-A07 PARTIAL, CASE-FG09-A08 PARTIAL, CASE-FG09-S01 PARTIAL, CASE-FG09-S06 PARTIAL | 없음 | 빈 슬롯의 여유 용량 안에서 예약을 만든다 / 실제 저장량을 뺀 공간만 예약한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-008 | 시스템은 보관 가능한 자원의 산출·획득·반출 또는 회수 전에 회차 전체 수량을 수용하는 목적 저장 공간을 예약해야 한다. 후보는 같은 도시의 도 | CASE-FG07-V11-ROUTE PARTIAL, CASE-FG07-V11-SPACE PARTIAL, CASE-FG09-B01 PARTIAL, CASE-FG09-B02 PARTIAL, CASE-FG09-B03 PARTIAL, CASE-FG09-B04 PARTIAL, CASE-FG09-B05 PARTIAL, CASE-FG09-B06 PARTIAL, CASE-FG09-B07 PARTIAL, CASE-FG09-B08 PARTIAL, CASE-FG09-B09 PARTIAL, CASE-FG09-S01 PARTIAL, CASE-FG09-S02 PARTIAL, CASE-FG09-S05 PARTIAL, CASE-FG09-E08 PARTIAL, CASE-FG09-S08 PARTIAL, CASE-FG09-WORK-HOLD PARTIAL, CASE-FG09-PATH-LENGTH PARTIAL, CASE-FG09-EXTERNAL-BATCH PARTIAL | CASE-FG08-HARVEST REFERENCE, CASE-FG08-FELL REFERENCE | 직송 시 목적지와 예약 작업 ID를 입고까지 대조 / 회차 전량 예약 후 한 번에 한 개씩 운반 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-009 | 시스템은 입고 공간 예약을 해당 운반 작업에 귀속하여 관리해야 한다. 동일 운반 작업의 작업자 변경 및 일시 중단으로 입고 예약의 소유 관계가  | CASE-FG07-V11-RELIEF PARTIAL, CASE-FG09-C01 PARTIAL, CASE-FG09-C02 PARTIAL, CASE-FG09-C03 PARTIAL, CASE-FG09-C04 PARTIAL, CASE-FG09-C05 PARTIAL, CASE-FG09-C06 PARTIAL, CASE-FG09-C07 PARTIAL, CASE-FG09-S02 PARTIAL, CASE-FG09-S03 PARTIAL, CASE-FG09-S04 PARTIAL, CASE-FG09-S05 PARTIAL, CASE-FG09-E07 PARTIAL, CASE-FG09-S07 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 가공 중 두 입고 예약의 운반 작업 ID가 바뀌지 않는다 / 획득 전 작업 지시 철회 시 원천과 공간 보존 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-010 | 시스템은 획득, 반출, 임시 산출물 생성·회수, 운반, 입고, 반환, 인계 및 회수 상태 전환에서 원천 재고·산출물·운반 자원·저장 재고·예약· | CASE-FG07-V11-REMOVE PARTIAL, CASE-FG09-D01 PARTIAL, CASE-FG09-D02 PARTIAL, CASE-FG09-D03 PARTIAL, CASE-FG09-D04 PARTIAL, CASE-FG09-D05 PARTIAL, CASE-FG09-D06 PARTIAL, CASE-FG09-S01 PARTIAL, CASE-FG09-S03 PARTIAL, CASE-FG09-S04 PARTIAL, CASE-FG09-S06 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 취소부터 회수 운반과 철거까지 목재 총 1개를 보존한다 / 입고 확정은 저장량을 늘리고 예약을 해제한다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-011 | 시스템은 입고 공간을 기다리는 운반 작업의 최초 대기 순서를 유지해야 한다. 입고 가능한 공간이 확보되면 해당 공간을 사용할 수 있고 작업 수행 | CASE-FG09-S05 PARTIAL, CASE-FG09-S08 PARTIAL | 없음 | 정지와 노동자 교체 후 취소된 작업을 제외한 FIFO 유지 / 입고 대기가 주민을 놓지 않은 채 식재를 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-012 | 시스템은 모든 활성 입고 예약과 대기 기록이 유효한 운반 작업을 참조하도록 해야 한다. 운반 자원 및 임시 산출물은 유효한 작업 또는 정의된 회 | CASE-FG09-C01 PARTIAL, CASE-FG09-R01 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 획득 전 작업 지시 철회 시 원천과 공간 보존 / 종료된 작업의 예약이 다른 작업을 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-013 | 시스템은 운반 작업의 현재 상태에서 허용되는 전이만 수행하고 각 작업 상태에 필요한 자원·예약·대기·작업자 소유 관계를 만족해야 한다. 입고 완 | CASE-FG09-C01 PARTIAL, CASE-FG09-R01 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 획득 전 작업 지시 철회 시 원천과 공간 보존 / 종료된 작업의 예약이 다른 작업을 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-014 | 시스템은 자원을 획득하기 전 입고 공간 부족으로 대기 상태에 들어간 작업에 대해 현재 작업자의 수행 점유를 해제해야 한다. 작업 자체, 작업 대 | CASE-FG09-S05 PARTIAL, CASE-FG09-S08 PARTIAL | 없음 | 정지와 노동자 교체 후 취소된 작업을 제외한 FIFO 유지 / 입고 대기가 주민을 놓지 않은 채 식재를 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-015 | 시스템은 저장 공간 또는 가용 작업자의 상태가 변경되어 입고 대기 작업의 수행 조건이 충족될 수 있는 경우 해당 작업을 재평가해야 한다. 재개되 | CASE-FG09-S05 PARTIAL, CASE-FG09-S08 PARTIAL | 없음 | 정지와 노동자 교체 후 취소된 작업을 제외한 FIFO 유지 / 입고 대기가 주민을 놓지 않은 채 식재를 막지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-016 | 시스템은 주민이 사망하는 시점에 해당 주민이 운반하던 자원의 종류와 수량을 보존하여 사망 위치의 회수 가능한 자원으로 전환해야 한다. 기존 운반 | CASE-FG09-C07 PARTIAL, CASE-FG09-R02 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 사망으로 끝난 운반은 사망 위치의 회수 자원이 된다 / 회수 자원의 재운반은 새 입고 예약과 FIFO를 따른다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-09-017 | 시스템은 회수 가능한 자원을 다른 적격 주민이 실제로 획득하고 운반할 수 있도록 해야 한다. 회수 자원을 저장소로 운반하는 새로운 작업은 기존  | CASE-FG09-C07 PARTIAL, CASE-FG09-R02 PARTIAL, CASE-FG09-C08 PARTIAL, CASE-FG09-C09 PARTIAL | 없음 | 다른 주민이 사망 위치의 목재를 새 예약으로 회수해 시설에 입고한다 / 회수 자원의 재운반은 새 입고 예약과 FIFO를 따른다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-10

구현 위치: `packages/game-core/src/food/, housing/, life/`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-10-001 | 일반 주민은 해당 주민에게 적용되는 식량 필요량을 가져야 한다. | CASE-FG10-EMPTY PARTIAL | 없음 | MVP 도시는 foodCatalog가 비어 있고 식사 주민 기록이 없다. 개발 식사 장면의 정의는 그 도시에 섞이지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-002 | 일반 주민의 식량 충족 상태는 게임 시간과 실제 식량 섭취에 따라 변화해야 하며, 음식 종류별 포만감 차이에 따라 다시 배고파지는 시점이 달라져 | CASE-FG10-NEAR PARTIAL, CASE-FG10-WALK PARTIAL, CASE-FG10-PAUSE PARTIAL | 없음 | 출력 식량 섭취 뒤 hungryAt은 lastMealAt보다 2분 뒤다. 2분은 이 시험의 포만감이다 / 배급 섭취 뒤 hungryAt은 lastMealAt보다  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-003 | 일반 주민은 이용 가능한 식량 공급원(저장 식량 및 나무에 달린 식용 열매) 중 실제 이동 가능한 경로의 거리가 가장 가까운 곳으로 이동하여 식 | CASE-FG10-NEAR PARTIAL, CASE-FG10-WALK PARTIAL, CASE-FG10-KEEP PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 더 가까운 출력 식량을 먼 창고의 긴 포만감 식량보다 먼저 먹는다. 나무 열매와 시설·저장소 우선순위는 보지 않는다 / 창고만 있는 시험에서 주민은 seeking | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-10-004 | 일반 주민이 식량을 섭취하면 해당 식량의 실제 보유 위치에서 소비량이 차감되어야 한다. | CASE-FG10-NEAR PARTIAL, CASE-FG10-WALK PARTIAL, CASE-FG10-STOCK PARTIAL, CASE-FG10-HARVEST-MEAL PARTIAL, CASE-FG10-HUNGRY-HAUL PARTIAL | 없음 | 출력 버퍼의 식량 1이 0이 되고 돌과 창고 배급은 그대로다 / 저장 수확 식량 1이 0이 된다. 나무 열매 현장 섭취는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-005 | 일반 주민은 정의된 식량 부족 상태에 따라 불이익을 받을 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 없음 | C |
| UR-10-006 | 주민은 생성 순서대로 주거 배정을 받아야 하며, 수용 여유가 있는 주택 중 하나에 무작위로 배정되어야 한다. 새 주거 공간이 확보되면 무주택 주 | CASE-FG10-HOUSE PARTIAL | 없음 | 수용 1인 집에는 먼저 만든 주민만 들어가고 다음 주민은 무주택이다. 여러 집 중 무작위 선택은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-007 | 주거 시설의 거주 인원은 해당 시설의 수용 인원 제한을 초과할 수 없어야 한다. | CASE-FG10-HOUSE PARTIAL | 없음 | 수용 1이면 둘째가 집에 없고, 수용 2이면 두 주민이 같은 집에 들어간다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-008 | 주민은 정의된 활동 조건에 따라 피로 상태가 변화해야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-009 | 주민은 정의된 휴식 조건에 따라 피로를 회복할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-010 | 주민의 행복도는 해당 주민에게 적용되는 식량, 주거, 일일 이동 경로 기반 미관 및 여가·근무 부담을 반영해야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-011 | 낮은 행복도에 따른 피로 관련 불이익은 주민의 피로 상태에 반영되어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-012 | 주민은 정의된 여가 또는 휴식 기회에 따른 행복도 효과를 얻을 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-013 | 주택이 없는 주민은 주거 조건에 따른 행복도 불이익을 받아야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| UR-10-017 | 주택이 없는 주민은 야외에서 수면하여 정의된 휴식 조건에 따라 피로를 회복할 수 있어야 한다. | CASE-FG10-HOME PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 무주택 주민은 자정에 outdoor-sleep이다. 피로 회복 수치는 보지 않는다 / SEED-SLEEP-004는 무주택 주민이 같은 칸에서 야외 수면하는지 본다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-018 | 주택이 있는 주민은 17:00~23:00에 자율적으로 귀가해 주택에 실제 도착한 뒤에만 실내 수면을 시작할 수 있어야 하고, 23:00까지 귀가 | CASE-FG10-NIGHT PARTIAL, CASE-FG10-HOME PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 22:00에 시작한 식사 걷기는 23:00에 작업이 없고 배급은 1이다. 이미 걷던 식사가 끝나는 예외 문구와 이 시험의 현재 결과가 같은지는 이 범위에 적지 않 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-019 | 주민은 자신 또는 다른 주민이 운반 중인 식량을 섭취할 수 없어야 한다. | CASE-FG09-F01 PARTIAL, CASE-FG10-CARRY PARTIAL | 없음 | 운반 중인 식량을 섭취하지 않는다 / 돌을 운반 중인 주민은 식사 작업을 만들지 않고 출력 식량 1이 남는다. 다른 주민의 운반 식량을 먹는지는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-10-020 | 주민이 식량 공급원에 도착했을 때 식량이 없으면 이용 가능한 다른 공급원을 찾아야 한다. 모든 공급원이 이용 불가능하면 배고픈 상태를 유지한 채 | CASE-FG10-STOCK PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 도착 전에 재고가 사라지면 두 번째 주민은 no-supply이고 lastMealAt은 0이다. 다른 공급원 재탐색과 업무 복귀는 보지 않는다 / SEED-AUTO | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-10-001 | 시스템은 주민별 식량 필요량과 음식 종류별 포만감 값을 현재 스테이지의 규칙에 따라 관리하고, 게임 시간 및 실제 섭취 음식의 포만감에 따라 다 | CASE-FG10-EMPTY PARTIAL, CASE-FG10-PAUSE PARTIAL | 없음 | 식사 규칙이 없는 스테이지는 20초가 지나도 식사 기록과 식량 8을 유지한다. 1인당 필요량 수치는 보지 않는다 / 정지 중 게임 시각이 같다. 배속에 따른 같은 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-10-002 | 시스템은 저장 시설과 자체 보관 공간의 미확보 식용 재고 및 나무의 실제 식용 열매를 식량 공급원으로 제공하고, 도달 가능한 경로 거리가 가장  | CASE-FG09-F01 PARTIAL, CASE-FG10-NEAR PARTIAL, CASE-FG10-WALK PARTIAL, CASE-FG10-STOCK PARTIAL, CASE-FG10-CARRY PARTIAL | CASE-FG08-FRUIT REFERENCE, CASE-FG10-KEEP REFERENCE | 운반 중인 식량을 섭취하지 않는다 / 저장소와 출력 버퍼 중 도달 비용이 작은 쪽을 고른다. 열매 공급원은 이 구현에 없다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | D+G+F |
| SR-10-003 | 시스템은 음식별 포만감이 소진된 일반 주민의 식량 부족 상태를 관리하고 해당 상태에 정의된 불이익을 적용해야 한다. 실제 섭취가 발생하면 FG- | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 없음 | C |
| SR-10-004 | 시스템은 주민의 주거 상태를 관리하고 주거 시설별 거주 인원이 수용 인원을 초과하지 않도록 해야 한다. 신규 주민은 생성 순서대로 주거 배정을  | CASE-FG10-HOUSE PARTIAL | 없음 | 같은 시드의 두 플레이는 같은 집 배정을 반복한다. 기아 사망 뒤 남은 주민이 그 집을 받는다. 여러 무주택의 생성 순서 충원은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-10-005 | 시스템은 주택이 없는 주민에게 주거 조건에 따른 행복도 불이익을 반영하고, 무주택 주민도 야외에서 수면하며 정의된 휴식 조건에 따라 회복할 수  | CASE-FG10-HOME PARTIAL | 없음 | 무주택 야외 수면의 자세만 본다. 행복도 불이익은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-10-006 | 시스템은 주민의 활동 조건에 따라 피로 상태를 갱신하고 정의된 휴식 조건에 따라 회복시켜야 하며, 낮은 행복도에 따른 피로 관련 불이익을 반영해 | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| SR-10-007 | 시스템은 주민의 행복도에 식량, 주거, 일일 이동 경로 기반 미관, 여가·근무 부담을 반영해야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| SR-10-008 | 시스템은 정의된 여가 또는 휴식 기회를 주민의 행복도 평가에 반영해야 한다. 여가를 별도의 독립 수치나 특정 시설 유형으로 한정하지 않아야 한다 | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 구현 후 검증 | 필요 | E+F |
| SR-10-009 | 시스템은 17:00~23:00에 유주택 주민이 주택 접근 위치에 실제 도착한 뒤에만 실내 수면을 시작하게 해야 한다. 도착 전에는 숨기거나 수면 | CASE-FG10-NIGHT PARTIAL, CASE-FG10-HOME PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 23:00 이후 자정까지 배급 1이 유지되고 사망자는 없다. 귀가 수면 전체는 HOME이 본다 / 자정에 늦은 유주택 주민은 walk이고 도착 뒤 hidden이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-10-010 | 시스템은 식량 공급원 도착 시 식량이 없거나 접근할 수 없으면 다른 이용 가능한 공급원을 탐색해야 한다. 없으면 섭취 성공 처리 없이 배고픔과  | CASE-FG10-STOCK PARTIAL, CASE-FG10-LIFE PARTIAL | 없음 | 식용 재고가 그대로면 supplyMark가 유지되고 식사 작업이 다시 생기지 않는다. 재탐색 간격은 정하지 않는다 / 공급 없음 뒤 식사만 기다리며 멈추지 않는  | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-14

구현 위치: `apps/web-game/src/presentation/ HUD·조회`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-14-001 | 사용자는 관찰 중인 도시의 자원 보유량을 확인할 수 있어야 한다. | CASE-FG14-HUD PARTIAL | 없음 | 목재 24, 석재 16, 식량 8과 새 자원 행, 수량 0을 HUD 행 데이터로 만든다. 화면 배치와 갱신은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-14-002 | 사용자는 관찰 중인 도시의 전체 생존 인구, 생애 단계별 인구 및 현재 배고픈 주민 수를 상시 확인할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-14-003 | 사용자는 관찰 중인 도시의 노동 및 생산 현황을 확인할 수 있어야 하며, 배정 인원과 미배정 노동 가능 인원을 구분할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-14-004 | 사용자는 선택한 게임 객체의 관련 상태 정보를 확인할 수 있어야 하며, 공용 창고와 작업장 자체 보관 공간에 실제 적재된 자원의 종류별 대략적인 | CASE-FG14-STOCK PARTIAL, CASE-FG14-HOLD PARTIAL | 없음 | 수량 0은 더미가 없고, 수량이 줄면 앞쪽 배치가 남는다. 현재 구현은 저장 1개당 시각 단위 1개다. 선택 시설의 정확한 수량 화면은 보지 않는다 / 목재 24 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-14-005 | 사용자는 도시의 자원 부족 상태, 공용 창고 및 자체 보관 공간의 보관량·용량, 해당 산출 작업의 적격 저장 공간 부족 여부를 구분하여 확인할  | CASE-FG14-HOLD PARTIAL | 없음 | 한 저장 시설의 수량과 예약만 본다. 모든 적격 목적지 수용 불가와 단일 시설 만재의 구분은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-14-008 | 사용자는 도시의 주요 상태 변화와 사건을 알림으로 확인할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| UR-14-009 | 사용자는 주민이 근무 시작을 위해 소속 시설에 도착한 이후 직업에 대응하는 근무 외형을, 근무 종료를 위해 시설에 복귀한 이후 일반 주민 외형을 | CASE-FG14-OUTFIT PARTIAL | 없음 | 시작 때 근무복이 없고, 작업 방문 뒤 건축·벌목 외형과 도구가 생긴다. 아침 장면은 어린이 근무복이 없다. 근무 중 식사 외형과 퇴근 복귀는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-14-010 | 사용자는 귀가 중인 주민과 야외에서 자는 주민을 보고 선택할 수 있어야 한다. 주택에 도착해 실내에서 자는 주민은 보이거나 선택되지 않으며 기상 | CASE-FG14-SLEEP PARTIAL | 없음 | 화면의 표시와 선택을 직접 본다. Core 자세와 LIFE-001 통과만으로 이 항목을 통과 처리하지 않는다 | NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-14-001 | 시스템은 관찰 대상 도시의 현재 자원·인구·노동 및 생산 상태를 각 소관 기능이 관리하는 상태를 기준으로 제공해야 하며, 관찰 대상이나 해당 상 | CASE-FG14-HUD PARTIAL | 없음 | 자원 행의 표시 데이터만 본다. 인구·노동·배고픔 요약과 관찰 대상 변경은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-14-002 | 시스템은 총보유량과 작업별 사용 가능량을 구분하고, 공용 창고 및 생산시설 보관 공간의 실제 보관량·용량·예약량과 해당 산출 작업의 적격 저장  | CASE-FG14-HOLD PARTIAL | 없음 | 선택 시설의 보관량과 예약량을 조회한다. 총보유량과 작업 가능량의 화면 구분은 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-14-003 | 시스템은 현재 유효하게 선택된 객체의 상태를 제공하고 선택 변경·제거 시 이전 정보를 유지하지 않아야 한다. 공용 창고와 시설 자체 보관 공간의 | CASE-FG14-STOCK PARTIAL, CASE-FG14-HOLD PARTIAL | 없음 | 빈 더미 숨김, 25·50·75% 단계, 용량 초과 시 4단계 고정, 시설별 더미 분리를 본다. 예약량을 적재에서 빼는지는 RESERVE가 본다. 화면 메시 검수 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-14-004 | 시스템은 알림 대상으로 정의된 주요 사건의 실제 발생 상태를 사용자에게 전달할 수 있어야 한다. | 없음 | 없음 | 직접 Assertion 없음 | 직접 TC 없음 | 직접 근거 없음 | 직접 TC 연결 또는 신규 시험 | 필요 | F |
| SR-14-005 | 시스템은 실제 근무 시작 및 종료 상태를 기준으로 주민의 직업별 외형과 일반 외형을 전환해야 한다. 시설에 도착하기 전 일반 복장, 첫 근무 방 | CASE-FG14-OUTFIT PARTIAL | 없음 | 방문 전과 작업 중의 외형·도구만 본다. 배정만으로 옷이 바뀌지 않는 전체 문장과 화면 검수는 이 범위 밖이다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-14-006 | 시스템은 귀가 중에는 주민을 계속 표시하고 야외 수면은 현재 위치에 누운 모습으로 표시해야 한다. 실내 수면 중에는 메시와 그림자, 선택과 피킹 | CASE-FG14-SLEEP PARTIAL | 없음 | 메시, 그림자, 피킹, 기상 복원을 본다. sleep 클립이 없으면 미실행이다 | NOT_RUN | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG-16

구현 위치: `apps/web-game/src/presentation/map-camera.ts, grid-coordinates.ts`

| ID | 요약 | 직접 TC | 간접·외부 | Assertion이 본 것 | 실행 | 미검증 | 추가 검증 | 기획 | 분류 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UR-16-001 | 사용자는 게임 세계를 관찰하기 위해 카메라의 위치를 변경할 수 있어야 한다. | CASE-FG16-PAN PARTIAL, CASE-FG16-CLAMP PARTIAL | 없음 | 기본 방향에서 앞은 +z, 오른쪽은 +x로 목표를 옮긴다. 실제 키 입력과 화면 이동은 보지 않는다 / 지도 밖 목표 (-4, 3, 40)은 16칸 지도에서 (0 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-16-002 | 사용자는 게임 세계를 확대하여 관찰할 수 있어야 한다. | CASE-FG16-FRAME PARTIAL, CASE-FG16-CAMERA-DOM PARTIAL | 없음 | 기본 마을 시점의 보기 높이와 배율 1.61을 확인한다 / CAMERA-DOM은 휠 입력으로 관찰 높이가 감소하는 것을 본다. 실제 기기 입력과 제품 확대 한계는 남는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| UR-16-003 | 사용자는 게임 세계를 축소하여 관찰할 수 있어야 한다. | CASE-FG16-FRAME PARTIAL, CASE-FG16-CAMERA-DOM PARTIAL | 없음 | 전체 보기 높이가 마을 보기보다 크다 / CAMERA-DOM은 반대 휠 입력으로 관찰 높이가 증가하는 것을 본다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| UR-16-005 | 사용자는 상호작용 가능한 게임 객체를 선택할 수 있어야 한다. 주민의 선택은 정보 조회 및 간접 관리에 사용하며, 제품 플레이에서 주민에게 직접 | CASE-FG16-SELECT PARTIAL, CASE-FG16-GRID PARTIAL | CASE-FG08-FOREST-WORKER REFERENCE | 작업장 칸은 시설 workshop-1을 고르고 빈 칸은 null이다. 주민 선택, 직접 이동 금지, 제거된 대상의 선택 해제는 보지 않는다 / 16×16 칸의 중 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |
| SR-16-001 | 시스템은 카메라 이동·확대·축소 요청을 현재 관찰 상태와 정의된 관찰 범위 내에서 처리할 수 있어야 하며, 이러한 관찰 동작 자체로 게임 시간이 | CASE-FG16-PAN PARTIAL, CASE-FG16-FRAME PARTIAL, CASE-FG16-CLAMP PARTIAL | 없음 | 이동량 계산만 본다. 이 동작이 게임 시간을 바꾸지 않는지와 관찰 범위 제한은 보지 않는다 / 직교 투영의 세로 보기와 화면비에 따른 가로 폭만 본다. 확대 범위 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 필요 | B+F |
| SR-16-002 | 시스템은 상호작용 가능한 게임 객체에 대한 선택 요청을 현재 객체의 유효 상태에 따라 처리하고, 대상이 제거되어 더 이상 유효하지 않으면 이를  | CASE-FG16-SELECT PARTIAL | CASE-FG16-GRID REFERENCE | 선택은 월드 조회에서 읽고 세계 상태에 선택을 쓰지 않는다. 제품 입력 경로와 개발용 이동 명령의 분리는 보지 않는다 | PASS | 직접 TC의 scope 밖 문장 | 문장 나머지 조건 | 없음 | B |

## FG별 요약

| FG | CORE | 직접 근거 | 직접 없음 | 부분·부족 | 미구현 | 기획 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| FG-01 | 14 | 14 | 0 | 14 | 0 | 0 |
| FG-02 | 8 | 8 | 0 | 8 | 0 | 0 |
| FG-03 | 14 | 12 | 2 | 12 | 0 | 2 |
| FG-04 | 33 | 30 | 3 | 30 | 0 | 3 |
| FG-05 | 20 | 18 | 2 | 18 | 2 | 2 |
| FG-06 | 22 | 17 | 5 | 17 | 3 | 3 |
| FG-07 | 15 | 15 | 0 | 15 | 0 | 1 |
| FG-08 | 15 | 15 | 0 | 15 | 0 | 9 |
| FG-09 | 38 | 38 | 0 | 38 | 0 | 0 |
| FG-10 | 27 | 16 | 11 | 16 | 9 | 11 |
| FG-14 | 14 | 10 | 4 | 10 | 0 | 4 |
| FG-16 | 6 | 6 | 0 | 6 | 0 | 2 |

분류 출현 수(한 요구에 여러 기호가 있으면 각각 센다): A 0, B 195, C 4, D 4, E 14, F 37, G 4, H 0

## 읽는 방법

- 직접 TC가 PASS여도 요구 문장 전체의 충족이 아니다.
- Phase 45에서 FG-09의 직접 연결이 없던 UR 11건을 관찰한 절만 PARTIAL로 연결했다. 화면, 다른 운반 방식, 제품 용량 수치는 남았다.
- UR-10-005와 SR-10-003의 기아 사망은 FG-05 STARVE가 본다. FG-10 직접 연결은 없다.
- SR-05-007과 UR-05-008은 CASE-FG05-DEATH-RELIEF가 본다.
- UR-04-024는 CASE-FG04-LAST-WORKSHOP이 본다. FG-04 카탈로그는 이 단계에서 바꾸지 않았다.
- CASE-FG09-R02는 이번 재실행에서 PASS다. 코어는 수정하지 않았다.
- 행복도·피로·여가 필드는 코어에 없다. 미구현과 산식 미정을 함께 적었다.
- 열매 운반은 DEF-FG07-FRUIT REPORTED다. 현장 섭취 요구와 현재 구현이 다르다.
- 자동 재파종은 관찰되지 않았다. CASE-FG08-RESOW는 수동 재파종 지시만 본다.
