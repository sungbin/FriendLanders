# FG-02 검증 범위

Phase 21. 연결의 DIRECT, PARTIAL, REFERENCE와 아래 검증 범위를 구분한다. 실행 PASS는 요구 충족이 아니다. FULL은 선언하지 않았다. 자식이 통과해도 Feature를 FULL로 올리지 않는다.

## 기존 테스트 대응

| 기존 테스트 | TC | 처리 |
| --- | --- | --- |
| 스테이지별 세계와 플레이 독립 | CASE-FG02-STAGE | 재사용 |
| 자연 요소 조회. 미지정 종류는 배치를 막지 않음 | CASE-FG02-NATURE | 재사용. 암석 크기의 근거가 아니다 |
| 지도 밖과 이동 불가 시작 거부 | CASE-FG02-START | 재사용 |
| 열린 땅, 제한 지형, 물, 막힌 목적지 | CASE-FG02-WATER | 재사용 |
| 시설 발자국을 피해 이동 | CASE-FG02-FOOT | 재사용 |
| 게임 시간의 물 우회 | CASE-FG02-DETOUR | 신규 World |
| 초기 건축소 점유 | CASE-FG04-YARD v2 | FG-04 소유. UR-02-001, SR-02-002 추가 |
| 물과 겹침 거부 | CASE-FG04-BLOCK v2 | FG-04 소유. UR-02-004, SR-02-002 추가 |
| 건설 불가 칸의 통행 | CASE-FG04-OPEN v2 | FG-04 소유. UR-02-005, SR-02-003 추가 |
| 운반 중 이동 불가 열 | CASE-FG09-BARRIER v2 | FG-09 소유. UR-02-005 추가 |
| 회전, 도로 속도, 건설 완료 | FG-04 기존 TC | 복제하지 않음 |
| 채석 잔량 | CASE-FG07-QUARRY | 산출과 고갈은 FG-07. 암석 칸의 이동 금지는 보지 않음 |
| 문 위치, 도로 시간, 동점 방향, 카메라 | 없음 | 해당 UR 문장이 아니다 |

## World 시나리오

`SEED-FG02-DETOUR`. 6×3 칸, 주민 `(0,1)`, 목적지 `(5,1)`, 물 `(1,1)`부터 `(4,1)`까지. 배회 반경은 0이다. 50ms씩 120회, 6초, 표본 121개다.

0.65초(표본 13)에 막힌 줄이 아닌 칸으로 올라간다. 주민의 현재 칸과 다음 칸은 물에 들어가지 않는다. 마지막 표본은 `(5,1)`, 정지다. 같은 시드를 두 번 실행하면 표본이 같다. 두 번째 표본의 칸을 물로 바꾸면 판정이 실패한다. 공통 실행기 코드는 바꾸지 않았다.

## 요구별 검증 범위

| 요구사항 | 검증 범위 | 관련 TC | 소유 FG | 실제 검증 내용 | 미검증 내용 |
| --- | --- | --- | --- | --- | --- |
| F-02-01 | PARTIAL | CASE-FG02-STAGE, CASE-FG02-START, CASE-FG04-YARD | FG-02, FG-04 | 스테이지별 초기 세계와 지도 밖 시작 거부, MVP 초기 시설 | 플레이 가능 범위의 제품 경계 전체 |
| F-02-02 | PARTIAL | CASE-FG02-WATER, CASE-FG04-OPEN, CASE-FG02-SCENERY | FG-02, FG-04 | 물과 제한 지형의 건설·이동 플래그 | 바깥 경관의 화면 확인은 미실행 |
| F-02-03 | PARTIAL | CASE-FG02-NATURE | FG-02 | 자연 요소가 조회에 남는다 | 1×1, 2×1, 3×3 암석 점유. 자연 요소는 칸 하나에 좌표만 있다 |
| F-02-04 | PARTIAL | CASE-FG02-FOOT, CASE-FG04-BLOCK, CASE-FG04-YARD | FG-02, FG-04 | 물, 겹침, 초기 시설, 건설 주문 발자국의 이동 | 암석 전체 점유와 완전 제거 후 해제 |
| F-02-05 | DEFERRED | 없음 | — | 없음 | UR-02-006, UR-02-007이 장기 범위다 |
| UR-02-001 | PARTIAL | CASE-FG02-STAGE, CASE-FG02-START, CASE-FG04-YARD | FG-02, FG-04 | 스테이지 정의가 초기 세계와 시작 위치를 제한한다 | 맵 경계의 미정 기획 |
| UR-02-002 | PARTIAL | CASE-FG02-SCENERY | FG-02 | 수동 절차만 있다 | 화면을 보지 않았다. 지형 데이터로 통과 처리하지 않는다 |
| UR-02-003 | PARTIAL | CASE-FG02-NATURE | FG-02 | 자연 요소 1개의 조회 | 세 가지 암석 크기와 배치 수량 |
| UR-02-004 | PARTIAL | CASE-FG04-BLOCK, CASE-FG04-YARD | FG-04 | 물과 점유는 건설이 거부된다 | 암석 점유 칸의 건설 금지와 제거 후 해제 |
| UR-02-005 | PARTIAL | CASE-FG02-START, CASE-FG02-WATER, CASE-FG02-FOOT, CASE-FG02-DETOUR, CASE-FG04-OPEN, CASE-FG09-BARRIER | FG-02, FG-04, FG-09 | 물, 제한 지형, 발자국, 시간 진행 우회, 운반 중 장벽 | 암석 점유 칸의 통행 금지와 인접 채석 위치 |
| UR-02-006 | DEFERRED | 없음 | — | 없음 | 미해금 안개. 장기 범위 |
| UR-02-007 | DEFERRED | 없음 | — | 없음 | 해금 후 안개 제거. 장기 범위 |
| SR-02-001 | PARTIAL | CASE-FG02-STAGE, CASE-FG02-SCENERY | FG-02 | 스테이지 상태가 다른 플레이에 섞이지 않는다 | 바깥 경관이 플레이 공간을 늘리지 않는 화면 확인 |
| SR-02-002 | PARTIAL | CASE-FG04-BLOCK, CASE-FG04-YARD | FG-04 | 지형과 점유 변경이 다음 배치 판정에 반영된다 | 암석 전체 점유와 완전 제거 조건 |
| SR-02-003 | PARTIAL | CASE-FG02-WATER, CASE-FG02-DETOUR, CASE-FG04-OPEN | FG-02, FG-04 | 도로 없이도 이동 가능 칸을 걷고, 물은 우회한다 | 암석 점유 칸과 인접 작업 위치 |

## 구현 차이

자연 요소 타입은 `id`, `x`, `y`, `kind`만 가진다. 점유 폭이 없어 1×1, 2×1, 3×3을 월드 점유로 구분하지 않는다. 채석 테스트의 암석도 한 칸이다. 이 차이를 정상 요구로 고정하는 테스트는 만들지 않았고, 게임 코어는 수정하지 않았다.

플레이 영역 바깥의 장식 경관을 그리는 자동 판정은 없다. `CASE-FG02-SCENERY`는 미실행이다.
