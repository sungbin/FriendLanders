# FriendLanders 인수인계

## Phase 94~99 최신 기준

기존 12개 FG와 FG-13 설정 예외를 합쳐 READY TC 299개, 바인딩 416개, PASS 295개, FAIL 0개, 수동 미실행 4개다. [설정 검토와 회귀](PHASE-94-99.md) 및 [설정 근거](fg-13/COVERAGE-REVIEW.md)를 우선한다. 아래 Phase 81까지의 수치는 당시 이력이다.

- FG-13은 UR-13-016과 SR-13-004만 예외다. 그 외 FG-13과 FG-11·15·18·19·20은 보류를 유지한다.
- 작업 대상 CORE 228건 중 직접 연결 212건, 직접 PASS 근거 211건이다. PARTIAL을 포함하며 충족률이 아니다.
- 제품 설정은 apps/web-game/src/application/town-balance.json에서 관리한다. 수면 자동 4배속 유지. 검증 시 fg-13 --strict와 전체 --all --strict를 사용한다. 기존 실행은 재기록하지 않는다.
- 다음 검수는 일반 마을과 G05·G06의 적재 외형, 수동 HUD·SCENERY·UI-ORDER·SLEEP이다.

**이전 기준 시점**은 Cursor Phase 67~80 검토와 [Phase 81 후속 검증](PHASE-81.md) 이후다. 이전 기준은 Cursor Phase 45·47·49·51·53, Codex [과수원과 밭](PHASE-54-66.md), Cursor 55~65다. 병렬 작업의 실제 반영 여부는 최신 저장소에서 확인한다. 새 대화에는 [시작 프롬프트](NEW-CHAT.md)를 붙여 넣는다.

## 1. 먼저 확인할 것

- 실제 프로젝트 루트는 `C:\Projects\FriendLanders`다. 대화의 기본 작업 폴더가 OneDrive 디자인 폴더일 수 있다. 아래 경로와 명령은 프로젝트 루트 기준이다.
- [카탈로그 표준](STANDARD.md) → [FG 조사표](FG-INVENTORY.md) → [생산·물류 정책](PHASE-22.5.md) → [시간 정책](PHASE-23.5.md) → [요구사항 맵 사용법](../../tools/specification/REQUIREMENTS-MAP.md) 순으로 필요한 부분을 읽는다. 과거 조사 문서의 수치와 판정은 당시 기록이다.
- 기존 TC와 버전, 실행 이력은 보존한다. Git 사용 가능 여부와 작업 중인 파일을 우선 확인한다. 다른 작업자가 변경한 파일을 일괄 복원하거나 덮어쓰지 않는다. 특히 공유 테스트, 생성 HTML, 카탈로그 결과 파일에 주의한다.

## 2. 목표와 완료한 작업

목표는 [요구사항 맵](../../generated/requirements-map.html)에서 요구사항과 검증 근거, 실행 결과를 함께 보고 편집하는 것이다. 실제 계층은 CAT → FG → F → UR이며 SR도 연결한다. 별도 FR 계층은 없다.

| 구간 | 완료한 일 |
| --- | --- |
| Phase 1~13 | TC·Seed·Assertion·Defect·Test Result 표준화, FG-09 최초 52건 이관, 결함 수정과 실행기 일반화 |
| 14~19 | 여러 FG 자동 탐색, 소유·외부 연결 구분, 맵 집계·편집 경로 개선, FG-04 이관 및 World 실행 기반 구축 |
| 20~21 | FG-07 생산, FG-02 월드 이관. 생산 재개·대조 시드와 우회 이동 검증 |
| 22~22.5 | 생산·물류 요구 대조, 코어 수정, 회귀 TC 13개 추가. FG-07 31건, FG-09 59건 |
| 23~23.5 | 시간 이관, 수면 배속·환경·직업별 근무표 반영. 신규 8건, 시간 오차 결함 2건 수정 |
| 25 | Cursor가 FG-03 자원 관리 15건 이관 완료. 병렬 작업으로 Phase 24보다 먼저 끝남 |
| 23.6 | 개발 하네스와 독립 장면 복구, 10번 마을과 정수 시간 경계 수정, 누락된 생활 표시 명세와 야간 제한 연결 복구 |
| 26 | Cursor가 [FG-06 노동](fg-06/COVERAGE-REVIEW.md) 14건 이관 완료 |
| 24 | [11번 마을](PHASE-24.md)에서 생산·물류·시간 통합 검증 완료. 출근 방문을 쓰는 제재소에서 교체 중 생산이 완료되던 결함 수정 |
| 27 | Cursor가 [FG-05 인구 관리](fg-05/COVERAGE-REVIEW.md) 12건 이관 완료 |
| 28 | [11번 마을 통합 TC](PHASE-28.md) 4건과 6개 실행 조건을 FG-07에 등록하고 맵의 실행 근거를 장면 시점에 연결 |
| 29·31·33·35 | Cursor의 [주민 욕구](fg-10/COVERAGE-REVIEW.md), [카메라 및 조작](fg-16/COVERAGE-REVIEW.md), [게임 정보](fg-14/COVERAGE-REVIEW.md) 이관 및 중복 검토 |
| 30·32·34·36 | [브라우저 검사, 장기 회귀, 사망 후 재충원 수정, 일괄 검사](PHASE-30-36.md) |
| 37·39·41·43 | Cursor의 [농업·임업 이관](fg-08/COVERAGE-REVIEW.md), [CORE 조사](CORE-COVERAGE-AUDIT.md), [검증 공백](TEST-GAP-BACKLOG.md), [구현 공백](IMPLEMENTATION-GAPS.md) 및 [기획 목록](PLANNING-DECISIONS.md) |
| 38·40·42·44·46·48 | [Chrome TC, 사망 후 충원, 진행률 지도, 장기 검사 및 마지막 건축소 보호](PHASE-38-48.md) |
| 45·47·49·51·53 | Cursor의 물류 직접 연결, 통합 검증 공백 재집계, 농림·건설 규칙 시험 |
| 54~66 Codex 담당 | [12번 마을](http://localhost:5173/?showcaseVillage=12) · 열매 현장 섭취, 자동 재파종과 중지, 지도 검사 및 전체 회귀 |
| 55·57·59·61·63·65 | Cursor의 화폐·식사 중단·도로·충분 검증 후보. 당시 TC 261, PASS 257 |
| 67~80 | [연결, 수량 보존, 12번 마을 장기, 정보 표시](PHASE-67-80.md) |
| 81 | [완공 도로 철거, 작업자 교체, 부족 알림, 수면 메시](PHASE-81.md) |

### 최신 통합 기준

Phase 67~80의 270건에 브라우저 TC 3건을 더했다. [최종 전체 회귀](../../generated/regression-2026-12-19T11-56-12.770Z.json)는 기록 없이 실행했고 12개 FG의 results.json 해시가 실행 전후 동일하다. 맵 시험의 FG-04 고정 수량 1건은 카탈로그 증가에 맞게 고친 뒤 50/50 통과했다.

| FG | 소유 TC | 바인딩 | PASS | NOT_RUN |
| --- | ---: | ---: | ---: | --- |
| 01 시간 | 35 | 40 | 34 | CASE-FG01-HUD |
| 02 월드 | 7 | 7 | 6 | CASE-FG02-SCENERY |
| 03 자원 | 17 | 21 | 17 | — |
| 04 건설 | 31 | 39 | 30 | CASE-FG04-UI-ORDER |
| 05 인구 | 14 | 20 | 14 | — |
| 06 노동 | 16 | 18 | 16 | — |
| 07 생산 | 35 | 37 | 35 | — |
| 08 농업·임업 | 23 | 50 | 23 | — |
| 09 물류 | 68 | 81 | 68 | — |
| 10 주민 욕구 | 13 | 30 | 13 | — |
| 14 게임 정보 | 8 | 23 | 7 | CASE-FG14-SLEEP |
| 16 카메라 및 조작 | 6 | 7 | 6 | — |
| 합계 | 273 | 373 | 269 | 4 |

- 작업 대상 FG 12/12 이관. 사용자 지정 보류 FG-11·13·15·18·19·20은 지도에 붉은 배경과 (보류)로 표시한다. 등록 TC 통과율 98.5%는 요구사항 충족률이 아니다.
- 대상 CORE 226건(UR 148, SR 78) 중 직접 연결 210건, 직접 PASS 근거 209건(92.5%)이다. 직접 연결 없음 16건, 직접 PASS 없음 17건이다. 지도 상단의 검증 현황에서 대상과 전체 범위를 전환한다. 수동 조사 분류와 최신 실행을 구분한다.
- 전체 strict는 PASS 269, FAIL 0, PARTIAL 0, NOT_RUN 4로 종료 코드 1이다. 별도 브라우저 검사를 수동 판정으로 기록하지 않았다.
- 코어·웹 타입 검사 통과. 전체 Vitest 101개 파일 585건, 맵·카탈로그 50건, 시스템 요구사항 18건, 생산 감사 통과.
- 맵 재생성 결과 3 CAT, 18 FG, 카탈로그 12개, 오류 0. 활성 UR 236개, F–UR 248개, 활성 SR 112개, SR–UR 323개. CORE UR 200개 중 197개가 SR과 연결된다. F-14-02와 F-07-04의 활성 UR 부재 경고 2건은 유지했다.
- 실제 실행 파일과 확장 제목을 최신 READY 바인딩으로 대조하면 585건 중 318건 연결, 267건 미연결이다. 과거 255/251 표는 당시 기록이다.

### Phase 81 확인 사항

- [검증 범위와 재현 방법](PHASE-81.md). Chrome build, alerts, sleep 탐침이 각각 ROAD-DOM, ALERTS, SLEEP-MESH로 연결됐다. 알림은 현재 상태를 표시하고 회복 시 해제한다. 추가 정책은 미정이다.
- 12번 마을에 일반 마을의 출근 방문 설정을 적용했다. 세 게임일 동안 매일 수확과 현장 식사가 일어나며, 이틀째 다른 주민이 농장에 배정돼 입고까지 수행한다. 식사 시험은 작업 단위를 보유한 상태에서 식사를 미루는 현재 규칙을 검증한다.
- 자동 검증은 모두 부분 근거다. 남은 수동 4건은 실제 화면에서 시간 HUD, 외곽 경관, 창고 주문, 귀가 및 수면 외형·선택을 확인한다. FG-05·06·10의 직접 미연결 16건과 보류 6개 FG는 별도다.

### 12번 마을과 현재 판정

- [검증 장면](http://localhost:5173/?showcaseVillage=12) · SCENE-012 · [구현과 시험 조건](PHASE-54-66.md). Chrome 직접 접속은 `node tools/specification/town-browser.mjs orchard`로 재현한다. 판정 7건과 재생·정지·시점 이동·초기화 통과. 장기 3일 판정은 CASE-FG08-V12-LONG이 본다.
- DEF-FG07-FRUIT는 VERIFIED다. 나무까지 실제 이동해 도착 시 먹고 창고로 운반하지 않는다. 열매 상한과 재생 간격은 수종 설정을 따른다. 동률은 기존 ID 순서이며 정책 확정이 남았다.
- 웹에서 파종 시 반복 지시를 기본으로 둔다. 입고 후 재파종하며 경작지 상세에서 중지할 수 있다. 이전 단발 명령은 그대로다. 과거 조사표의 미구현 표기는 당시 상태다.
- 수동 4건과 보류 6개 FG 유지. 후속 과제는 식사 동률 정책, 장기 복합 중단 검증, 기존 수동 외형 확인이다.

## 3. 사용자 확정 정책

### 생산·물류 1A, 2A, 3A

1. 자체 보관 공간이 부족하면 회차 전량을 수용할 수 있는 접근 가능한 창고 또는 호환 작업장 중 가장 가까운 한 곳에 미리 예약한다. 여러 목적지의 공간을 합치지 않는다. 자체 보관을 거치지 않고 운반해 마지막 입고 후 다음 회차를 시작한다. 공간이 없으면 대기하고 회복 시 재평가한다.
2. 자체 보관을 우선한다. 자체 용량 3, 회차 산출 1이면 처음 3개는 남기고 4·5번째는 각각 외부로 직송한다. 기존 재고는 실제 건설·생산 수요나 명시적 이송 요청에 따라 출고한다.
3. 원료는 회차 완료 시 소비한다. 정지·비근무·작업자 교체 중에는 투입 원료, 진행도, 예약을 유지한다. 영구 취소 시 미소비 원료와 미발송 산출물을 회수하고 예약을 해제한다.

구현상 주민은 한 번에 한 단위씩 운반한다. 취소 시 이미 운반 중인 산출물은 목적지가 유효하면 입고를 마치고 소실되면 회수한다. 명시적 이송은 코어 API `requestOutputTransfer`다. 기본 목재 1과 시험 레시피 목재 2는 서로 다른 설정이다.

관련 코드는 `packages/game-core/src/production/{batch,progress}.ts`, `logistics/supply.ts`, `tests/production-batch.test.ts`다. FG-07 CYCLE과 STAY는 공간 회복과 미회복을 대조한다. World 표본 사이에서 끝나는 순간 전이는 별도 추적 근거가 필요하다.

### 시간 1A~5A

1. 사용자가 직접 설계한 수면 중 자동 4배속을 유지한다. 선택 배속은 보존하고 기상 시 복원한다. 정지·재개는 허용하고 수면 중 배속 변경은 잠근다. 과거 DEF-FG01-NIGHT는 정상 기능으로 정리돼 현재 결함 목록에 없다.
2. HUD는 적용 배속, 자동 가속, 기상 후 복원 배속, 정지 여부를 표시한다. 실제 Chrome에서 정지 중 시계와 수면·기상 배속 표시를 자동 확인했다.
3. 환경 주야와 주민 생활 스케줄을 독립 관리한다. 환경의 낮 06~19시는 초기 설정이다. MVP 수면 구간은 23~08시다.
4. 제품 선택 배속은 1·2·4다. 시험용 목록의 3배속을 제품 요구로 올리지 않는다.
5. MVP 기본 근무는 08~17시다. 시설 종류별 `laborCatalog[].shift`가 스테이지 기본보다 우선한다. start/end는 자정부터의 분이며 시작 포함, 끝 제외다. 직업별 근무가 세션 자동 가속 시각을 바꾸지 않는다.

기본 `advance`의 1배속 하루는 60초다. 실제 세션은 `advancePlayback`을 사용해 수면 9시간을 가속하면 1배속 선택 기준 하루 43.125초다. 22:50에 2배속으로 시작해 실제 1초 뒤 다음 날 00:16, 6초 뒤 08:08이다. 221초 단일·분할 실행은 모두 6일차 08:09다. DEF-FG01-WAKE와 LONG은 VERIFIED다.

관련 코드는 `packages/game-core/src/time/advance.ts`, `packages/game-core/src/labor/schedule.ts`, `apps/web-game/src/application/{game-session,time-policy.test}.ts`, `apps/web-game/src/presentation/{town,clock-status}.ts`다.

## 4. 카탈로그와 실행 규칙

- `specifications/test-catalog-v2/fg-NN/` 아래 cases.json, seeds.json, assertions.json, defects.json, results.json을 관리한다. 실행 조합은 TC 내부 bindings에 둔다. 독립 Vitest fixture는 Seed 0개일 수 있다. World와 독립 장면은 [표준](STANDARD.md)의 예시를 참조한다.
- 같은 검증 목적은 하나의 TC로 묶고 다른 조건은 바인딩으로 구분한다. 성격과 대상은 purpose, target으로 구분한다. 기존 함수 개수를 TC 개수로 환산하지 않는다.
- 한 TC는 한 FG만 소유한다. 외부 FG는 요구사항 참조로 연결한다. 직접 연결, 하위·간접 연결, 실제 검증 범위, 실행 상태를 구분한다. 지나가는 SR 인용만으로 FULL을 선언하지 않는다.
- 변경한 TC와 Assertion은 기존 버전을 남기고 새 버전으로 추가한다. 최신 버전에 기록이 없으면 미실행이다. 맵은 저장된 결과를 읽는다. 변경한 소유 FG만 기록하고 전체 회귀는 기록 없이 실행한다.
- 맵의 제목·절차·F/UR/SR 본문 편집은 변경안 JSON을 미리 본 후 적용한다. 신규 TC, 연결, Seed, Assertion 등은 원본과 [변경 규칙](../../tools/specification/catalog-v2/CHANGES.md)을 확인한다. 생성 HTML 직접 수정은 피한다.

### 재현 명령 예시 (PowerShell)

~~~powershell
Set-Location C:\Projects\FriendLanders
node tools/specification/regression.mjs
node tools/specification/catalog-v2/run.mjs --list
node tools/specification/catalog-v2/run.mjs fg-01 --validate
node tools/specification/catalog-v2/run.mjs fg-01 --strict
node tools/specification/catalog-v2/run.mjs --all --strict
node tools/specification/catalog-v2/production-audit.mjs
node node_modules/typescript/bin/tsc -p packages/game-core
node node_modules/typescript/bin/tsc -p apps/web-game
node node_modules/vitest/vitest.mjs run packages/game-core/src tests apps/web-game/src/application/game-session.test.ts apps/web-game/src/application/time-policy.test.ts --maxWorkers=2
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-isolate
node --test --test-concurrency=1 tools/specification/requirements-map.test.mjs tools/specification/catalog-v2/*.test.mjs
node --test tools/specification/system-requirements.test.mjs
node tools/specification/requirements-map.mjs
~~~

필요한 경우에만 `node tools/specification/catalog-v2/run.mjs fg-01 --case CASE-FG01-WAKE --record` 형식으로 기록한다. Windows의 EBUSY로 Vitest 수집 결과가 누락된 적이 있어 공통 실행기는 Windows에서 직렬로 실행한다. 제목 불일치가 나오면 수집 오류도 확인한다.

## 5. 다음 작업과 역할 분담

| 순서 | 담당 | 목표와 완료 기준 |
| --- | --- | --- |
| 완료 | Cursor AI | [67~80](PHASE-67-80.md). 수량 보존, 식사 중단, 건설 취소, 12번 마을 장기, 인구, 정보 표시 |
| 후속 후보 | Codex | 수동 4건 검수, 부족 알림 외 사건 정책 및 작업 중 식사 정책 확정 후 추가 반례 검증 |
| 후속 후보 | 공동 | 식사 동률, 건설 환급, 행복도·피로·효율 산식, GLB 외형 판정 |

### Phase 38·40·42·44·46·48 완료

- [새 TC와 검사 범위](PHASE-38-48.md). Chrome 경로가 다르면 CHROME_PATH를 지정한다. 브라우저는 실제 DOM·Babylon을 사용하되 입력과 시뮬레이션 시각은 테스트가 제어한다. 기존 수동 4건은 유지한다.
- 마지막 완성 건축소 철거 금지 UR-04-024를 코어에도 적용했다. Cursor의 건설 테스트 2개를 수정 없이 연결했고 일괄·대기 중 철거까지 검사한다. 동일 질문의 TC를 추가로 만들지 않는다.
- 이 시점에 남은 자동 재파종과 열매 현장 섭취는 이후 12번 마을에서 검증했다. 보류 FG를 임의로 재개하지 않는다.
- 카탈로그 실행은 검증 중 파일 잠금이 발생하면 해당 Vitest 수집을 최대 두 번 재시도한다. 과거 회귀의 수량은 당시 기준이다.

### Phase 30·32·34·36 완료 당시 기록

- [실행 절차와 판단 근거](PHASE-30-36.md)와 [최종 회귀 기록](../../generated/regression-2026-12-19T04-16-05.458Z.json)을 확인한다. Windows 파일 잠금만 최대 두 번 재시도한다.
- [11번 마을 3일차 공간 회복](http://localhost:5173/?showcaseVillage=11&mode=long)은 기존 6개 조건과 별개로 6개 판정을 추가했다. 정오 해제와 마지막 장면 이동을 Chrome에서 확인했다.
- 사망 후 충원 대기열 누락을 해결했다. 가공 중 사망, 즉시·지연 충원, 운반 중 사망 후 가까운 제재소·창고 입고와 재충원을 검증했다. 공석을 대기열 끝에 두고 아직 등록되지 않은 회수 더미가 있으면 충원을 다음 회수 배정 기회까지 보류하는 방식은 잠정 정책이다.
- 지도 편집 검사의 FG-14 임시 자료를 실카탈로그와 분리했다. Cursor의 원본 카탈로그와 조사표는 수정하지 않았다.

### Phase 28 완료 당시 기록

- [11번 마을](http://localhost:5173/?showcaseVillage=11) · [회귀와 연결 근거](PHASE-28.md). FG-07의 CASE-FG07-V11-ROUTE·SPACE·RELIEF·REMOVE가 소유하며 FG-01·06·09를 부분 참조한다. 6개 조건, 장면 판정 29개, 카탈로그 outcome 12개다.
- 미회복·미충원 대조, 시설별 재고, 운반 경로, 예약 ID, 철거 후 회수 목재 이동을 보강했다. 요구사항 맵에서 실행 근거를 펼치면 개발 서버 5173의 해당 표본으로 이동한다. 과거 증거와 현재 재실행을 구분한다.
- DEF-FG07-V11-RELIEF는 60% 교체 후 충원·미충원 둘 다 검증해 VERIFIED로 기록했다. 기존 DEF-FG07-FRUIT는 그대로다. 실제 브라우저에서 6개 조건을 확인했으며 기존 수동 TC를 대체하지 않는다.
- FG-05의 행복도 영향, 제품 생애 단계 기준, 도시별 인구 분리 등은 [Cursor 검토 기록](fg-05/COVERAGE-REVIEW.md)을 참조한다.

### Phase 24 완료 당시 기록

- [11번 마을 실행](http://localhost:5173/?showcaseVillage=11) · [실행 방법과 검증 근거](PHASE-24.md). 개발 장면 목록에서는 SCENE-011이다. 시나리오를 고른 후 판정 항목이나 이전·다음 사건으로 이동한다.
- 출퇴근과 직송 6개, 공간 고갈과 회복 5개, 작업자 교체 5개, 제재소 철거 4개로 20개 판정 모두 통과했다. 브라우저에서 네 사례의 상태 표시와 사건 탐색을 확인했다. 2D 재생 장면이며 GLB 검사는 남아 있다.
- 10:48의 60% 교체를 재현했다. 퇴근 중인 이전 소유자로 생산이 진행되지 않도록 출근 방문을 사용하는 시설에서 현재 배정과 방문 준비를 재확인한다. 방문을 사용하지 않는 AC-11의 기존 작업 단위 인계는 유지한다.
- eleven-plan.test.ts에 회귀 6건을 추가했다. facilityPhase·residentPhase를 직접 비교한다. 별도 Vitest와 장면 내 판정은 카탈로그 TC로 중복 계상하지 않았다. FG-06 원본과 실행 이력을 유지했다.
- Windows에서 Babylon.js 모듈을 수집할 때 EBUSY가 발생했다. 전체 Vitest는 단일 워커와 --no-isolate로 통과했고 카탈로그 --all --strict도 재실행해 7개 FG를 모두 확인했다. 실행 전후 results.json 해시가 동일하다.

### Phase 23.6 검증 근거

수면 자동 4배속과 생산물 자체 보관 우선 규칙을 유지한다. 실제 브라우저 외형·피킹은 별도 검증한다.

1. 웹 타입 오류 14건의 원인은 삭제된 registry.ts와 Git에 없던 detail-001.ts, plan.ts, viewer.ts였다. 기존 Git 시드에 riverPlan을 추가하고 [예시 데이터](examples/seeds.json)에서 SCENE-001을 복원했다. 개발 모드에서 ?scenario=list, SCENE-001·006·008을 사용한다. 석재 장면의 원본 대조, 12초 타임라인·역탐색·구간 반복 테스트와 Vite 장면 빌드(GLB 4개)를 확인했다. 화면 품질은 미판정이다.
2. [10번 마을 시나리오](../09-test-scenarios/phase-8-village-10.md)는 정오 2칸과 21시 창고 판자 6개를 명시한다. 공통 경작·파종 각 60분을 물려받아 한 농부가 11:42·13:48에 파종을 마쳤다. 성장에 60분이 더 필요했다. 장면에서만 각 15분, 농부 허기 11시로 두어 최종 1배속 단일 실행 기준 10:13·10:48 파종 후 식사 중 두 칸이 성숙하고 이후 자동 수확한다. 공통 밸런스로 확대하지 않는다. 자체 보관 4개·창고 3개였던 판자는 10시 6단위 명시 이송 요청으로 정상 운반한다.
3. realMillisecondsUntil의 반 단위 보정이 프레임 분할 후 7.5초 표본을 10:59로 만들었다. 정확한 정수 밀리초는 보정 없이 반환한다. 11시와 1·4배속 자정 회귀를 추가했다.
4. 시스템 요구사항 5건은 파서나 고정값 오류가 아니었다. [기존 생활 TC](../07-test-cases/p15-resident-life.md), SR-10-009와 장면 연결표를 근거로 UR-14-010과 SR-14-006을 재구성했다. 선택·표시 범위는 F-14-03 및 UR-14-004에 연결했다. SR-06-004·005 본문에 있던 UR-10-018 야간 제한을 참조 열에도 반영했다. 간접 연결만으로 노동 TC의 검증 범위를 넓히지 않는다. 집계 기대값을 유지하고 관계별 회귀를 추가했다.

### 아직 확정하지 않은 사항

- FG-03 초기 재고 24·16·8은 잠정값이다. 화폐 미도입 전용 테스트 보류와 입고 예약의 FG-09 소유는 추천안이다.
- DEF-FG07-FRUIT는 당시 REPORTED였고 이후 VERIFIED로 전환했다. FG-10 식사 장소 우선순위도 미정이다.
- FG-02 맵 경계, 암석 크기·점유·제거와 경관 확인이 남았다. FG-04는 브라우저 카드 선택, 장면 피킹, 주문, 완공 전 입고 거절을 확인했다. 실제 포인터 입력 경로는 남아 있다.
- 자동화가 충분하지 않은 화면·그래픽 판정은 관찰 근거를 남기고, 실행하지 않은 수동 TC는 NOT_RUN으로 유지한다.

새 단계 종료 때 이 문서의 기준 시점, 실제 실행 결과, 열린 문제, 다음 작업과 병렬 작업 상태를 갱신한다.
