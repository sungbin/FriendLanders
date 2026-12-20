# FriendLanders 테스트 카탈로그 v2

[현행 표준과 새 FG 작성 절차](STANDARD.md) · [공통 실행기](../../tools/specification/catalog-v2/run.mjs)

## Phase 2 초기 설계 기록

[TC](examples/cases.json) · [Seed](examples/seeds.json) · [Assertion](examples/assertions.json) · [Defect](examples/defects.json) · [Test Result](examples/results.json) · [JSON Schema](catalog.schema.json)

검증할 행동은 TC, 재현할 환경은 Seed, 합격 기준은 Assertion, 과거 문제는 Defect, 실제 관찰은 Test Result에 한 번씩 작성한다. 기존 07·09 명세와 게임 실행 코드를 보존한 시범 형식이다. 기존 요구사항 맵은 읽기만 한다.

## 1. 참조 방향

~~~mermaid
flowchart LR
  R[Test Result] -->|caseId + caseVersion| T[TC]
  T -->|requirements| Q[F / UR / SR]
  T -->|defectRefs| D[Defect]
  T -->|bindings 안에 포함| B[실행 조합]
  B -->|seedId + seedVersion| S[Seed]
  B -->|assertionRefs| A[Assertion]
  R -->|bindingId| B
  R -->|outcomes의 assertionId| A
~~~

실행 조합은 TC 내부의 하위 항목이다. 독립된 여섯 번째 데이터로 관리하지 않는다. 같은 시드라도 판정 묶음이 다르면 bindingId를 다르게 지정한다. 하나의 실행 결과는 특정 TC 개정의 조합 하나를 관찰한다. 조합이 여러 개인 경우 각각의 결과를 남긴다.

| 원본 | 직접 작성할 내용 | 역조회하거나 계산할 내용 |
|---|---|---|
| TC | 검증할 행동, 성격, 대상, 요구사항과의 관계, 결함과 실행 조합 | 자동·수동·혼합 여부, 기대 결과 전문, 최신 상태 |
| Seed | 초기 환경 또는 원본 모듈 위치, 안정적인 관찰 지점 | 사용 중인 TC, 전체 판정 목록 |
| Assertion | 관찰 규칙 또는 기존 판정 구현을 찾는 키 | 대상 시드의 지도·모델·시간표, 실행 결과 |
| Defect | 문제 현상, 출처, 처리 상태와 수정 근거 | 재발 방지용 TC와 수행 이력 |
| Test Result | TC 개정, 조합, 실행 시각, 빌드, 판정별 관찰 및 증거 | 시드 버전, 판정 버전, 기대 결과, 종합 판정 |

TC에서 정의한 문장을 나머지 네 파일에 다시 복사하지 않는다. 결과의 assertionId는 실제 관찰을 해당 규칙에 귀속시키는 키다. 승인된 관계만 추후 요구사항 맵 집계에 사용한다. 예제 연결은 검토용이다.

## 2. 필드와 작성 규칙

### TC · cases.json

- id와 version이 한 개정을 식별한다. title은 검증 주제, action은 실행할 행동이다. 초기 배치와 합격 기준은 다른 파일을 참조한다.
- state는 DRAFT, READY, RETIRED다. READY에는 실행 조합이 필요하다. DRAFT에는 실제 실행 결과를 기록하지 않는다.
- level은 L1 단위, L2 통합, L3 시스템, L4 사용자 수용이다. purpose와 target은 [Phase 1 태그](../../docs/testing/phase-1/README.md)를 사용한다. REGRESSION이면 defectRefs에 유효한 결함이 필요하다.
- requirements는 id, coverage, scope를 가진다. DIRECT는 해당 범위 직접 검증, PARTIAL은 일부 조건, REFERENCE는 참고다. 요구사항과 연결할 수 없으면 빈 배열로 두고 미매핑으로 표시한다. F와 UR에 같은 연결을 복사하지 않는다. UR에서 F를 찾을 때는 기존 traceability 관계를 따른다.
- bindings는 조합의 이름 bindingId, seedId·seedVersion, assertionRefs를 갖는다. Phase 1의 seedRefs 제안을 이 구조로 통합했다. 버전은 반드시 명시한다. Core 단위 테스트처럼 시드가 필요 없으면 두 seed 필드를 함께 생략한다.
- 실행 방식은 해당 조합에 MANUAL만 있으면 수동, 일부만 MANUAL이면 혼합, 그 외에는 자동으로 계산한다.

### Seed · seeds.json

| 형태 | 데이터 위치 | 의미 |
|---|---|---|
| 월드 | world.module + world.export | 기존 WorldPlan의 지도, stage, opening을 재사용한다. 원본에 이미 있는 배열을 JSON에 다시 적지 않는다. |
| 독립 장면 | world가 null이고 scene이 존재 | 카메라, 객체, 구간, 소품 귀속 시각을 소유한다. 게임 시계와 재고 시스템은 사용하지 않는다. |

기존 월드 모듈의 id와 version은 호환성 확인용이다. 기존 checks.testCases와 requirements는 v2 관계를 생성하지 않는다. 기존 코드에 선언된 판정은 checkId로만 참조한다. 새 자료에 기존의 TC-A01 연결을 그대로 승계하지 않았다.

독립 장면은 첨부 sample_TC(detail-001).ts의 리터럴을 [변환기](../../tools/specification/catalog-v2/import-scene.mjs)로 읽었다. 구간에는 pickup, carry, drop, return ID를 부여했다. 표시 이름이 바뀌더라도 관찰 구간은 ID로 찾는다. 좌표는 [x, 높이, z], 구간 길이와 소품 이동은 초 단위다. 구간은 시작 포함, 종료 제외다.

### Assertion · assertions.json

| rule.kind | 판정 원본 |
|---|---|
| WORLD_CHECK | 시드의 기존 checkId가 가리키는 구현과 기대 결과. 체크 이름을 바꾸면 참조도 검토한다. |
| WALKABLE_SAMPLES | residentId의 매 게임 1분 관찰 위치가 모두 통행 가능하고 기존 러너가 정상 완료되는지 본다. |
| SCENE_BINDING | cutId의 전체 구간에서 propId가 actorId의 기대 sockets에 연결되는지 확인한다. 실제 배치는 Seed, 기대 연결은 Assertion에 독립적으로 둔다. |
| MANUAL | expected에 눈으로 확인할 합격 조건을 쓴다. 필요 시 cutId를 지정한다. |
| VITEST | file과 testName으로 기존 단위 검사의 expect를 참조한다. 별도 실행 결과 수집은 후속 범위다. |

자동 규칙은 지정된 구현을 한 번만 유지한다. 같은 판정을 여러 조합이 사용하려면 같은 assertionId와 version을 참조한다. 검증할 실제 값과 기대 값을 같은 데이터에서 읽어 무조건 통과하도록 만들지 않는다.

### Defect · defects.json

id는 고정한다. title과 symptom에 고장 현상을 쓰고 source에는 사용자 보고, 이슈나 재현 기록을 둔다. REPORTED → CONFIRMED → FIXED → VERIFIED 순으로 관리한다. FIXED 또는 VERIFIED에는 fixRef가 필요하다. 테스트 실패가 발생했다고 자동으로 결함을 확정하지 않는다.

DEF-0001과 DEF-0002는 사용자가 알려준 과거 수정 사례다. 수정 커밋과 최초 모델이 확인되지 않아 현재 자료의 확인 상태를 REPORTED로 두었다. CASE-000003은 고아 노드 종류가 미확정이라 조합을 비웠다. CASE-000004는 SCENE-001을 정면·측면·후면 검토 후보로 공유하지만 원래 모델인지 확인되기 전까지 DRAFT다. 기존 결함이 현재 재발했다는 의미는 없다.

### Test Result · results.json

id는 실행별 고유 키다. caseId, caseVersion, bindingId로 당시 실행 조합을 찾는다. recordedAt은 UTC이고 build는 Git 커밋과 예시 입력의 지문이다. 전체 작업 트리의 빌드 해시는 아니다. outcomes에는 조합의 판정마다 정확히 한 건씩 assertionId, verdict, actual, evidence를 둔다. PASS와 FAIL에는 근거가 필요하다. 실제 관찰과 판정의 기대값은 분리한다.

종합 판정은 FAIL, TIMEOUT, BLOCKED, UNOBSERVABLE, NOT_RUN, PASS 순으로 우선한다. 모든 판정이 PASS일 때만 전체 PASS가 된다. 결과가 전혀 없는 경우와 실행을 시작했으나 특정 항목을 아직 검사하지 않은 경우는 구별한다. 수동 검수가 끝나면 동일 조합에 대해 새 실행 기록을 추가한다. 과거 기록은 남긴다.

## 3. 두 시드로 따라가기

### A. CASE-000001 · 물길을 우회하는 주민

1. [TC](examples/cases.json)에서 river 조합이 SEED-WORLD-001 v1 및 ASSERT-CROSS v1, ASSERT-WALKABLE v1을 가리킨다.
2. [월드 원본](../../apps/web-game/src/dev/harness/seeds/world-001.ts)은 첨부 sample_scenario(world-001).ts와 주석·공백·쉼표를 제외한 토큰을 대조했다. 별도 registry를 거치지 않고 compileWorld와 기존 러너로 실행한다.
3. 두 판정은 서로 다르다. 한 번이라도 통로를 지난 사실만으로 전체 경로의 통행 가능 여부를 증명할 수 없다.
4. [결과](examples/results.json)에서 주민이 08:45에 (7,6)에 도달했고 시작 상태를 포함해 115회 관찰한 위치 중 통행 불가 칸은 0개다. 두 판정이 통과했다. 기존 러너의 12개 판정은 이 TC의 판정 수에 더하지 않는다.
5. UR-09-005와 SR-09-001에 PARTIAL로 연결했다. 1분 간격 관찰은 모든 중간 프레임과 운반 규칙 전체를 보장하지 않는다.

### B. CASE-000002 · 석재를 양손으로 운반하는 작업자

1. [TC](examples/cases.json)에서 carry 조합이 SCENE-001 v1을 참조한다. carry 구간의 실제 시각은 [Seed](examples/seeds.json)의 timeline에서 계산한다.
2. ASSERT-GRIP은 GLB 파일 4개의 노드와 애니메이션 이름 및 소품 이동 기록을 검사한다. 이번 장면에서 2초 이상 6초 미만에 stone은 worker의 grip-L과 grip-R에 연결된다. 자동 검사는 PASS다.
3. ASSERT-VISUAL은 실제 렌더링에서 손과 돌이 벌어지는지 확인한다. 모델 연결 정보만으로 확인할 수 없어 NOT_RUN이다. 이 조합의 종합 결과도 NOT_RUN이다.
4. 이 예시는 별도 뷰어를 설치하거나 기존 게임에 시드를 등록하지 않는다. 그래픽 요구사항이 확정되기 전까지 requirements를 비워 두었다.

## 4. 변경과 검증

시드의 배치나 시간표를 바꾸면 Seed의 새 버전을 추가한다. 판정 기준이 바뀌면 Assertion의 새 버전을 추가한다. TC에서 참조 버전을 바꾸거나 행동·요구사항을 변경하면 TC의 새 버전을 만든다. 기존 결과가 참조하는 개정은 제거하지 않는다. 외부 TS 모듈과 GLB는 버전 번호만으로 복원되지 않으므로 원본과 함께 Git에 보관한다. 결함 상태 변경은 TC 개정을 요구하지 않는다.

프로젝트 루트에서 아래 명령을 실행한다. 현재 프로젝트에 설치된 TypeScript, Vite와 Ajv를 사용한다.

~~~powershell
node tools/specification/catalog-v2/validate.mjs
node --test tools/specification/catalog-v2/validate.test.mjs
node tools/specification/catalog-v2/run-examples.mjs
~~~

첫 명령은 다섯 배열을 합쳐 JSON Schema Draft 7과 참조 관계를 검사한다. 기존 generated/traceability.json의 요구사항 ID를 사용한다. 두 번째는 오류 차단과 이전 개정 조회를 검사한다. 세 번째는 두 READY 예시를 실행하며 기본적으로 파일을 수정하지 않는다. 새 기록을 추가할 때만 마지막 명령에 --record를 붙인다. 미검수 항목이 남아도 도구 자체는 정상 종료할 수 있으므로 결과별 verdict를 확인한다.

이 실행기는 두 첨부 예시용이다. 임의의 외부 스크립트 실행, 브라우저 렌더링, 범용 Vitest 결과 수집, 기존 전체 TC 이관과 요구사항 맵 HTML 변경은 포함하지 않는다.

