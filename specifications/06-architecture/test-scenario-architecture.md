# Test Scenario Architecture

- Scope: Development-only visual checks on the single-city MVP
- Source baseline: mvp/single-city (기존 설계 및 실행 기록)
- Main status: 설계 재사용; 통합 후 재검증 필요. 아래 구현/Pass 기록은 MVP의 과거 증거이며 현재 main의 검증 결과가 아니다.
- Historical status (MVP): The harness reads the MVP core. It does not change product rules, TC status, or the time algorithm.
- Code: `apps/web-game/src/dev/harness`
- Catalog: 09-test-scenarios/README.md (기존 MVP 카탈로그; 09 단계에서 이관)

## 1. 범위

개발 빌드에서 `?scenario=`가 있을 때만 하네스가 붙는다. 프로덕션 빌드는 같은 URL을 일반 게임으로 연다. 기존 `?forestryScenario=1` 같은 개발 장면은 그대로이고 하네스를 열지 않는다.

Runner는 Babylon을 쓰지 않는다. Vitest가 같은 판정기를 호출한다. 새 패키지, 새 난수, 이벤트 버스는 없다. `randomSeed`는 주택 시드와 인구 시드로만 복사한다.

## 2. 관찰

샘플은 공개 명령이 반환된 뒤와 `advance()`가 반환된 뒤의 `GameState`다. 직전 샘플은 깊은 복사본이다. 한 샘플과 다음 샘플의 차이는 한 경계의 집합이고, 같은 경계 안의 항목에 순서를 만들지 않는다. 한 `advance()` 안에서 생겼다가 사라진 사건은 기록하지 않는다. 보지 못한 사건은 PASS가 아니다. 판정할 수 없으면 `BLOCKED` 또는 `UNOBSERVABLE`과 이유를 남긴다.

관찰 한계:

- 공통 이벤트 버스가 없다.
- `advance()`는 물류 불변조건이 깨지면 상태를 반환하지 않고 던진다. 라이브 실행의 ALWAYS는 위반 목록이 비어 있는 상태만 본다. 위반 FAIL은 합성 관찰로 검증한다.
- 채집 운반의 `HaulRecord.acquired`는 획득 시 true가 되지 않는다. 적재는 해당 주민의 carry 증가로 본다.
- 기존 MVP에는 주민 수면 플래그가 없다. 과거 Seed는 시계 sleep 단계와 주택 접근 칸 idle로 수면을 관찰했다. 개정 후에는 야간 단계만으로 수면을 판정하지 않고 실제 귀가 중/도착 후 수면을 구분해 관찰한다.
- P1.5 생활 Seed가 아직 Runner에서 읽지 못하는 값: 주민별 행동(배회, 귀가, 실내 수면, 야외 수면, 업무, 식사, 대기), 목적지, 화면 표시 수, Picking 가능 수, 애니메이션(idle/walk/sleep). 시계 phase와 idle/moving만으로 이 값을 통과 처리하지 않는다. Core 검증과 Babylon 표시 검증은 나눈다.
- 기존 MVP의 23:00 역산 귀가에는 마지막 칸 중단 문제가 있었다. P1-06 보고에 따르면 휴식 내 도착 가능 경로는 1게임분 조기 출발로 수정되었다. 늦은 귀가는 P2-01에서 검증한다. SEED-HOU-001은 주민을 접근 칸에서 시작시키므로 실제 귀가를 증명하지 않는다.
- 한 프레임의 `advance()`가 여러 게임분을 포함할 수 있다. 운반 단계는 advance마다 하나다. 프레임 크기가 게임 결과를 바꾸면 그것은 기존 시간 분할의 한계로 기록하고, 시간 알고리즘은 바꾸지 않는다.

## 3. 판정

1. 필수 INITIAL, EVENTUAL, TRANSITION, SEQUENCE를 확인한다.
2. Seed의 `completion.met`를 확인한다.
3. ALWAYS와 NEVER는 감시가 실제로 진행된 뒤에만 PASS다. 진행이 없으면 `UNOBSERVABLE`이다.
4. FINAL은 전체 성공 값을 읽지 않는다.
5. 전체 결과를 확정하고 자동 Pause한다.

FAIL, TIMEOUT, BLOCKED, UNOBSERVABLE은 이후 PASS로 바뀌지 않는다. 확정 뒤의 샘플은 검사기만 갱신한다. Reset은 새 Runner다. 성공 뒤 자유 실행은 기록을 바꾸지 않는다.

사용자 조작이 필요하면 안내 문구를 보여주고, 그 조작이 보이기 전에는 해당 Assertion의 제한 시간을 시작하지 않는다. 대기 중에는 시나리오 제한 시간도 진행하지 않는다. 대기만으로 끝난 시간 초과의 이유는 제품 실패와 구분한다.

Context는 한 대상의 Resident, Task, Haul, Reservation, Resource, Facility 식별자를 기억한다. 다른 대상의 성공을 합쳐 PASS로 만들지 않는다.

Assertion 결과는 충족 여부, 기대, 실제, 이유, 관련 ID, 관찰 시각을 가진다. 패널과 JSON 내보내기가 그 필드를 보여 준다.

## 4. Reset

Reset은 GameState, 스테이지, Context, Assertion 결과, 직전 관찰, 이벤트 로그, 제한 시간, Runner를 새로 만든다. 시나리오 전환은 페이지 이동이다. Reset 후 첫 Resume 전에는 시간이 흐르지 않는다.

## 5. 조작

Resume, Pause, Step, 1x, 2x, 4x, Reset, 시나리오 선택, JSON 내보내기. Step은 배속을 나눈 1게임분 advance 한 번이다. 그 실수 밀리초는 `41.66666666666667`이다.

## 6. main 통합 시 검증

기존 Runner와 관찰 경계, 대상 ID 기반 판정, 개발 전용 gate를 유지한다. 전문가 시나리오는 주민 ID·분야별 누적 시간, 자격, 도시별 인원과 효과 조회를 관찰하도록 필요한 범위에서만 확장한다. 실제 작업 시간은 업무 구간에서 관찰하고 프레임 전후 상태만으로 지나간 사건을 추측하지 않는다. 기능별 Seed·Assertion 작성은 09 단계로 이월한다. 기존 장면 URL, 자동 Pause, Reset, JSON 내보내기 동작은 회귀 확인한다. 제품 모드에 하네스가 열리지 않아야 한다.
