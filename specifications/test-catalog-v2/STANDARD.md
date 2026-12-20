# FriendLanders 테스트 카탈로그 v2 표준

Phase 19 · 기준 사례 [FG-09](fg-09/README.md) · [JSON Schema](catalog.schema.json) · [공통 실행기](../../tools/specification/catalog-v2/run.mjs) · [자동 검증](../../tools/specification/catalog-v2/run.test.mjs)

## 1. 실행과 기록

프로젝트 루트에서 실행한다. 요구사항 참조를 검증할 때 generated/traceability.json을 읽는다. 요구사항을 바꿨으면 먼저 `node tools/specification/requirements-map.mjs`로 최신 그래프를 만든다.

~~~powershell
node tools/specification/catalog-v2/run.mjs --list
node tools/specification/catalog-v2/run.mjs --all --validate
node tools/specification/catalog-v2/run.mjs fg-09 --case CASE-FG09-D01
node tools/specification/catalog-v2/run.mjs fg-09 --strict
node tools/specification/catalog-v2/run.mjs --all --record
node tools/specification/requirements-map.mjs
~~~

|선택|동작|
|---|---|
|fg-NN|해당 폴더의 최신 READY TC 전체 실행|
|--all|두 자리 번호의 fg-NN 폴더를 이름순으로 실행한다. 폴더 간 ID 충돌도 검사한다. examples는 별도로 실행한다.|
|--case CASE-ID|선택한 한 FG에서 해당 TC의 모든 실행 조건과 관측값을 출력한다. 최신 버전이 READY가 아니면 오류다.|
|--validate|스키마, 버전, 참조, 바인딩 조합 및 그룹별 사전 검사를 수행한다. 엔진이나 Vitest를 실행하지 않는다.|
|--record|새 실행 결과를 추가한다. 옵션이 없으면 results.json을 변경하지 않는다. 실패나 미실행 판정도 기록 대상이다.|
|--strict|READY가 없거나 하나라도 PASS가 아니면 종료 코드 1을 반환한다. 자동 검증 게이트에 적합하다.|
|examples|월드, 독립 장면, UI 샘플을 실행한다. 실제 화면 검수는 수동으로 남는다.|

기본 모드에서는 FAIL, TIMEOUT, BLOCKED, UNOBSERVABLE 또는 실행 오류가 있으면 종료 코드 1이다. 수동 검수가 남은 PARTIAL과 NOT_RUN은 집계에 표시한다. 전체 실행 중 구조 오류가 나면 기록 단계에 들어가지 않는다. 저장 직전 파일 변경을 검사하고 각 그룹의 결과 파일을 임시 파일로 교체한다. 여러 그룹을 한 번에 롤백하지 않으므로 같은 카탈로그에 동시 기록하지 않는다.

기존 `fg09-run.mjs`와 `run-examples.mjs`도 같은 공통 실행기를 호출한다. 후자는 기존 SAMPLE_SCENE과 SAMPLE_WORLD 환경 변수 대조를 유지한다. 요구사항 맵과 변경안 적용은 공통 실행기와 같은 `fg-NN` 폴더 탐색을 사용한다. 폴더가 없는 FG는 미작성이고, 다섯 파일이 빈 배열이면 빈 카탈로그다. 잘못된 참조는 진단으로 남기며 지도 생성 자체는 계속한다. TC 변경은 그 TC가 들어 있는 `cases.json`에만 다음 버전으로 추가된다.

## 2. 데이터 소유와 참조

### FG 간 연결과 집계

TC는 한 카탈로그에서만 버전과 결과를 관리한다. 다른 FG의 요구사항 ID를 참조할 수 있다. FG의 통과율은 소유 TC만 기준으로 삼는다. 외부 FG 연계 목록은 활성 F·UR·SR에 직접 또는 간접으로 연결된 타 그룹 TC를 ID로 한 번씩 센다. 전체 관련 TC는 소유 목록과 외부 목록의 합집합이다. 각 FG의 관련 수를 더해 전체 TC 수를 계산하지 않는다. 상위 Feature에서 하위 UR과 SR 경유로 같은 TC가 보이면 한 번만 표시한다. 외부 여부와 직접·간접 경로는 독립된 분류다. 연결 자체로 검증 완료를 선언하지 않는다.



그룹마다 specifications/test-catalog-v2/fg-NN 아래에 UTF-8 JSON 배열 다섯 개를 둔다. 빈 파일의 내용은 `[]`이다. 아래 링크는 실제 기준 데이터다.

|파일|키와 필수 내용|작성 원칙|
|---|---|---|
|[cases.json](fg-09/cases.json)|id, version, title, state, level, purpose, target, requirements, defectRefs, action, bindings|검증할 행동과 범위를 기록한다. 서로 다른 질문은 같은 환경을 써도 별도 TC로 남긴다.|
|[seeds.json](fg-09/seeds.json)|id, version, name, world. 독립 장면에는 scene도 필수|재현 환경을 정의한다. 각 실행 조건은 독립 상태에서 시작한다.|
|[assertions.json](fg-09/assertions.json)|id, version, rule|공유할 수 있는 판정 기준을 정의한다. 실제 관측값은 실행 이력에 둔다.|
|[defects.json](fg-09/defects.json)|id, title, symptom, source, status. 수정 후 fixRef 필수|동일 원인의 여러 TC가 하나의 결함을 참조한다. 요구사항은 연결된 TC를 통해 추적한다.|
|[results.json](fg-09/results.json)|id, caseId, caseVersion, bindingId, recordedAt, build, outcomes|한 번 실행한 TC의 한 바인딩당 한 건을 추가한다. 재실행도 새 ID를 쓴다.|

~~~mermaid
flowchart LR
  R[Test Result] -->|caseId + caseVersion + bindingId| B[Binding]
  T[TC] -->|bindings| B
  T -->|requirements| Q[F / UR / SR / NFR]
  T -->|defectRefs| D[Defect]
  B -->|seedId + seedVersion| S[Seed]
  B -->|assertionRefs| A[Assertion]
  R -->|outcomes · assertionId| A
~~~

ID는 대문자 영숫자와 하이픈으로 구성한다. CASE-FG14-HUD, SEED-FG14-CITY, SCENE-FG14-SELECT, ASSERT-FG14-COUNT, DEF-FG14-STALE처럼 그룹을 포함하면 충돌을 예방할 수 있다. 카탈로그 간 참조는 지원하지 않는다. 동일 그룹에서는 Seed와 Assertion을 여러 바인딩이 같은 버전으로 참조한다. 여러 그룹에서 동일한 구현을 쓸 때는 공통 모듈이나 테스트 함수를 참조한다.

## 3. TC, 분류와 변경 관리

- level은 L1 개별 규칙, L2 기능 간 상호작용, L3 시스템 흐름, L4 사용자 수용이다. 자동화 여부로 레벨을 결정하지 않는다.
- purpose는 HAPPY, EXCEPTION, BOUNDARY, RECOVERY, INTERRUPTION, CONCURRENCY, INVARIANT, REGRESSION, COMPATIBILITY, PERFORMANCE를 복수 선택한다. REGRESSION이면 실제 결함 ID를 하나 이상 연결한다.
- target은 LOGIC, GRAPHIC, UI, PERSISTENCE, PERFORMANCE를 복수 선택한다. 성능 기준이 목적이면 purpose에도 PERFORMANCE를 쓴다.
- requirements에는 명시적으로 확인할 id, coverage, scope를 쓴다. DIRECT는 해당 요구의 직접 검증, PARTIAL은 명시한 일부 조건, REFERENCE는 배경 참조다. 그래프 상위 연결을 자동으로 직접 검증에 포함하지 않는다. TC 통과율과 요구사항 충족률은 따로 해석한다.

### 연결, 검증 범위, 실행 결과

세 값은 서로 대체하지 않는다.

|구분|기록 위치|의미|
|---|---|---|
|TC 연결|`requirements[].coverage`|그 TC가 그 요구를 어떻게 다루는가. DIRECT, PARTIAL, REFERENCE만 쓴다.|
|검증 범위|요구사항 검토 문서|그 요구 문장 전체가 어느 정도 근거를 가졌는가.|
|실행 결과|`results.json`|저장된 판정. PASS는 그 실행이 기대를 만족했다는 뜻이지 요구 전체의 충족이 아니다.|

검증 범위는 아직 JSON 필드가 아니다. 검토 문서에서만 다음 네 값을 쓴다.

|범위|쓰는 때|
|---|---|
|UNCOVERED|수용된 검증 연결이 없다. 하위 요구에 TC가 있어도 이 항목 자체의 문장을 확인하지 않으면 여기 둔다.|
|PARTIAL|일부 조건만 확인된다. 하위 UR·SR의 PARTIAL 통과를 모아 상위 Feature를 이 값보다 올리지 않는다.|
|FULL|요구 문장 전체를 확인하는 근거가 충분할 때만 사람이 적는다. 통과율, 자식 연결, 직접 연결 개수로 계산하지 않는다.|
|DEFERRED|요구의 우선순위 또는 상태가 이미 장기 범위다. TC가 없다는 이유만으로 UNCOVERED와 섞지 않는다.|

하위 UR·SR로 검증될 수 있는 Feature라도, 그 자식이 PARTIAL이면 Feature는 UNCOVERED 또는 PARTIAL이다. FULL이 아니다. 직접 TC가 없는 Feature는 연결 없음으로 남기고, 자식 경유는 지도의 상속 표시로만 본다.
- TC·Seed·Assertion은 (id, version)으로 식별한다. version은 1 이상의 정수다. 변경 시 이전 항목을 남기고 새 버전을 추가한다. Seed나 Assertion이 바뀌면 사용하는 TC도 새 버전에서 참조를 갱신한다. 실행 시 대상을 고를 때 가장 큰 버전 하나만 선택한다. 해당 버전이 DRAFT 또는 RETIRED이면 구버전으로 돌아가지 않는다.
- READY는 바인딩 하나 이상이 필요하다. bindingId는 TC 안에서 유일한 영문자 시작 키다. seedId와 seedVersion은 함께 쓰거나 둘 다 생략한다. assertionRefs에는 assertionId와 version을 쌍으로 넣는다. 한 바인딩에서 동일 Assertion ID를 두 번 사용하지 않는다.
- 최신 action이 최초 버전과 달라진 자동화는 BLOCKED다. 구현과 관측 시점까지 대조한 다음 [reviewed-actions.json](fg-09/reviewed-actions.json)에 `{"CASE-FG14-HUD": 2}`처럼 검토한 TC 버전을 지정한다. 해당 버전의 action과 비교하므로 이후 제목만 바뀌어도 실행할 수 있다. 이 파일은 코드 리뷰 기록을 대체하지 않는다.
- FG-09의 migration.json은 원본 행과 v1을 대조하는 부가 자료다. impact.json은 마지막 변경 영향이다. 다른 FG에 두 파일을 요구하지 않는다.

## 4. 실행 조건과 판정 선택

|rule.kind|조건 및 필드|검증 경계|
|---|---|---|
|VITEST|seed 생략. file, testName|실제 .test.ts 파일과 개별 테스트 제목이 정확히 한 건 일치해야 한다. fixture는 테스트가 생성한다. 다른 종류와 바인딩을 분리한다.|
|WORLD_CHECK|world.module과 world.export를 가진 Seed, checkId|기본 실행기는 월드 계획을 compileWorld로 컴파일한다. 내보낸 계획의 ID와 버전이 일치해야 한다. 표본 기반 검사는 아래의 sample 함수를 사용한다.|
|WALKABLE_SAMPLES|월드 Seed, residentId|게임 시간 표본에서 주민 위치의 보행 가능 여부를 확인한다.|
|SCENE_BINDING|world가 null인 장면, cutId, propId, actorId, sockets|GLB, 동작 클립, 소켓과 컷 구간의 소유 관계를 검사한다. 화면에서 접합부가 자연스러운지는 별도 검수한다.|
|BROWSER|probe는 hud, order, camera, build, alerts, sleep 중 하나. Seed 없이 바인딩마다 Assertion 하나|Chrome에서 town-browser.mjs의 해당 검사만 실행한다. 수동 외형 판정과 구분한다. CHROME_PATH로 실행 파일을 지정할 수 있다. 실행 환경 오류는 기록하지 않는다.|
|MANUAL|expected와 선택적 cutId|수동 관찰 항목은 NOT_RUN이다. 자동 판정과 같은 장면에 둘 수 있다.|

[월드와 장면 예제](examples/seeds.json)에서 장면은 camera, objects, timeline, transfers로 구성된다. 같은 조건에서 항상 함께 검증할 항목은 한 바인딩에 묶는다. 출발지, 목적지, 초기 수량 또는 실행 방식이 다르면 분리한다. C07은 시설행과 창고행, D01은 명령 단위와 실제 운반을 나눴다.

### 시간 간격을 지정하는 월드와 독립 장면

[실제 시드 모듈](../../apps/web-game/src/dev/harness/seeds/fg09-route.ts)처럼 world.export가 가리키는 객체에 id, version, createStage(), stepMs, steps, sample(state), checks를 둔다. setup(state)는 선택 사항이며 작업 지시를 반영한 상태를 반환한다. sample이 있으면 공통 실행기가 새 게임을 만들고 초기 표본부터 매 단계의 표본까지 steps + 1개를 복사한다. checks[checkId](samples)는 독립적인 표본 사본을 받아 {pass, actual}을 반환한다. pass는 boolean이고 actual은 비어 있지 않은 관측 문자열이다. WORLD_CHECK와 MANUAL을 함께 쓸 수 있다. WALKABLE_SAMPLES는 기존 compileWorld 계획용이다.

독립 장면은 world를 null로 두고 SCENE_BINDING을 사용한다. 첫 전달 전에는 소품의 초기 부착 소켓을 사용한다. 컷 시작부터 종료 직전까지 소유권이 바뀔 때마다 검사하며 이동·경유·시선이 참조하는 모델의 소켓도 확인한다. 이 검사는 렌더링 결과의 육안 판정을 포함하지 않는다.

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-09 --case CASE-FG09-ROUTE --strict
node tools/specification/catalog-v2/run.mjs examples
~~~

### 전용 모듈을 추가하는 경우

표준 Vitest, 월드 계획, 장면 및 수동 판정은 추가 코드 없이 실행할 수 있다. 별도 시뮬레이션 작업이 필요하면 tools/specification/catalog-v2/fg-NN-adapter.mjs를 만든다. [FG-09 구현](../../tools/specification/catalog-v2/fg-09-adapter.mjs)과 [운반 검사](../../tools/specification/catalog-v2/fg09-hauls.mjs)를 참고한다.

1. 선택 함수 audit({d,read})는 그룹별 원본 대조를 한다. d는 다섯 배열, read('migration')은 그룹 내부의 추가 JSON을 읽는다.
2. handles(seed)는 전용 실행이 필요한 시드만 선택한다. Vitest와 수동 전용 바인딩은 공통 실행기가 먼저 처리한다.
3. run({d,cases,build,recordedAt})은 바인딩 하나로 좁힌 TC 목록을 받는다. 동일 TC가 여러 번 들어올 수 있다. 매번 새 상태를 만들고 caseId, caseVersion, bindingId, recordedAt, build, outcomes가 있는 결과를 한 건씩 반환한다. 공통 실행기가 최종 RUN ID를 부여한다.
4. 실행기가 결과를 검증하고 기록한다. 전용 모듈에서 results.json을 쓰지 않는다. FG-09는 정순·역순 재실행과 공통/개별 판정의 의도적 실패 대조를 유지한다.

## 5. 결과와 결함 처리

각 outcome은 assertionId, verdict, actual, evidence 배열을 담는다. PASS와 FAIL에는 비어 있지 않은 증거가 필요하다. recordedAt은 시간대가 있는 ISO 날짜·시간, build는 실행 입력을 구분하는 지문이다. 실행기에서는 코드와 카탈로그, 실행 경로별 추가 입력을 해시한다. 과거 실행 증거를 최신 실행의 누락분에 채워 넣지 않는다.

- 한 바인딩의 실제 outcome 집합은 선언한 Assertion 집합과 같아야 한다. 결과 누락, 중복, 다른 버전의 결과가 있으면 실행을 중단한다.
- 모든 판정이 PASS일 때만 TC가 PASS다. 실패 계열은 FAIL → TIMEOUT → BLOCKED → UNOBSERVABLE 순으로 우선한다. PASS와 NOT_RUN이 함께 있으면 PARTIAL, 전부 미실행이면 NOT_RUN이다. PARTIAL은 TC 집계에만 쓴다.
- 결함은 REPORTED → CONFIRMED → FIXED → VERIFIED로 관리한다. 수정 전 재현 조건을 남기고 FIXED부터 fixRef를 쓴다. 관련 TC 전체의 최신 결과와 증거를 확인한 뒤 VERIFIED로 바꾼다. 실행기가 결함 상태를 자동 승격하지 않는다.

## 6. 새 FG 작성 실습

다음은 FG-14의 실제 HUD 테스트를 사용한 최소 예제다. 비어 있는 신규 그룹에서만 초기화한다. 기존 폴더가 있으면 명령은 중단된다.

~~~powershell
node tools/specification/catalog-v2/run.mjs --init fg-14
~~~

생성된 fg-14 폴더에서 cases.json을 아래처럼 작성한다.

~~~json
[{
  "id": "CASE-FG14-HUD", "version": 1, "state": "READY",
  "title": "자원 HUD의 이름과 수량 유지", "level": "L2",
  "purpose": ["HAPPY"], "target": ["UI"],
  "requirements": [{"id": "SR-14-001", "coverage": "PARTIAL", "scope": "자원 행의 표시 데이터"}],
  "defectRefs": [],
  "action": "목재 24, 석재 16, 식량 8을 HUD 행으로 변환한다.",
  "bindings": [{"bindingId": "main", "assertionRefs": [{"assertionId": "ASSERT-FG14-HUD", "version": 1}]}]
}]
~~~

assertions.json에 아래 판정을 넣는다. seeds.json, defects.json, results.json은 처음에 빈 배열을 유지한다.

~~~json
[{
  "id": "ASSERT-FG14-HUD", "version": 1,
  "rule": {
    "kind": "VITEST",
    "file": "apps/web-game/src/presentation/resource-hud.test.ts",
    "testName": "labels the provisional resources and keeps their quantities"
  }
}]
~~~

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-14 --validate
node tools/specification/catalog-v2/run.mjs fg-14 --case CASE-FG14-HUD --strict
node tools/specification/catalog-v2/run.mjs fg-14 --record --strict
~~~

예상 결과는 TC 1개, 바인딩 1개, 판정 1개 통과다. 이는 데이터 변환만 검증한다. 화면의 실제 배치와 갱신은 별도 TC로 다룬다. 이 예제는 자동 검증 시 임시 폴더에서 실행하며 정식 FG-14 카탈로그를 만들지 않는다.



## Phase 22 생산·물류 정합성

[검증 근거, 미해결 결함과 기획 결정안](PHASE-22.md) · FG-09 회귀 TC 2개 추가, 소유 TC 57개. 시간 표본 기반 월드에서 traceProduction을 true로 지정하면 checks[checkId](samples, events)로 생산 및 반출 전이를 확인할 수 있다. 독립 진단 두 건은 카탈로그 통과율에 포함되지 않는다.
