# Phase 28 · 11번 마을과 FG-07 통합 검증

[11번 마을](http://localhost:5173/?showcaseVillage=11)에서 시나리오를 선택하거나 [요구사항 맵](../../generated/requirements-map.html)의 FG-07 관련 TC에서 CASE-FG07-V11 항목을 연다. 실행 조건 아래 **관측 시점별 근거**를 펼쳐 장면 열기를 누르면 해당 조건과 표본으로 이동한다. 서버 주소는 localhost:5173이다. 포트가 다르면 쿼리를 개발 서버 주소 뒤에 붙인다.

저장한 시각·수량·작업 ID는 실행 당시 증거다. 링크는 현재 소스에서 시뮬레이션을 다시 실행하므로 구현을 변경하면 과거와 달라질 수 있다. 재생 속도는 기록을 탐색하는 속도다. 판단은 1배속, 25ms 간격, 07:45~18:15로 고정한다. 같은 게임 시각의 명령 전후도 별도로 보존한다.

## 소유와 실행

[FG-07](fg-07/cases.json)이 시스템 흐름 L3 네 건을 소유한다. 검증 범위는 모두 PARTIAL이다. FG-01 시간, FG-06 노동, FG-09 물류는 실제 확인한 문장만 참조한다. 기존 단위 TC와 버전은 유지했다. 6개 월드 시드마다 흐름과 보존을 따로 기록하여 Assertion 7개, 실행 결과 6건, outcome 12개가 된다. 장면 버튼 29개는 TC 개수에 더하지 않는다.

| CASE-FG07-V11- 접미사 | 바인딩과 확인 시점 | 기존 검증에 추가한 범위 |
| --- | --- | --- |
| ROUTE | [route](http://localhost:5173/?showcaseVillage=11&mode=route&frame=499) | 직업별 09~17시와 출입, 자체 보관 3개, 작업장·창고 순 직송을 한 근무일로 연결한다. NEAR-MILL과 FG01-MILL의 단일 조건을 넘는 흐름이다. |
| SPACE | [space](http://localhost:5173/?showcaseVillage=11&mode=space&frame=426), [blocked](http://localhost:5173/?showcaseVillage=11&mode=blocked&frame=425) | 정오 창고 판자 1개 사용 여부만 다르게 한다. 한 곳에 2칸이 생기면 두 회차를 완주해 창고 4개, 미회복 시 투입 1개와 창고 판자 1개가 남는다. ONE-DEST에 마감까지의 대조를 더했다. |
| RELIEF | [relief](http://localhost:5173/?showcaseVillage=11&mode=relief&frame=307), [vacant](http://localhost:5173/?showcaseVillage=11&mode=vacant&frame=307) | 기존 RELIEF는 운반자 교체다. 여기서는 가공 60%에 A의 자격을 해제한다. B가 오면 11:36에 한 번 완료한다. 미충원 시 마감에도 원료 1개·진행도·예약 두 건이 유지된다. |
| REMOVE | [remove](http://localhost:5173/?showcaseVillage=11&mode=remove&frame=360) | CANCEL의 회수 이후까지 추적한다. 반납 후 철거 요청, 목재 1개의 실제 회수 운반과 재입고, 건설공 C의 제재소 제거를 확인한다. |

지도에는 시설별 재고와 입고 예약 목적지를 표시한다. 점선은 운반자가 실제 지나간 경로를 해당 운반의 시작부터 도착까지 표시한다. 갈색은 목재, 파란색은 판자다. 회수 중인 목재도 물류 운반량에 포함한다. 총량에는 예약을 더하지 않는다.

## 재현과 회귀

[전용 실행기](../../tools/specification/catalog-v2/fg-07-adapter.mjs)는 [11번 마을 시드](../../apps/web-game/src/dev/harness/seeds/fg07-eleven.ts)만 처리한다. 시뮬레이션 도중 명령을 넣기 위해 화면과 동일한 [replay 및 verify](../../apps/web-game/src/dev/eleven-plan.ts)를 호출한다. 매 바인딩은 새 상태로 시작한다. 실시간 웹 화면과 별개로 실행되며 원본 결과 저장은 공통 실행기가 담당한다.

- DEF-FG07-V11-RELIEF는 [Phase 24](PHASE-24.md)에서 수정한 결함이다. 변경 전 재현 시 10:49에 조기 완료됐다. 당시 실패는 문서 근거로 남기고 과거 실행을 새로 만들지 않았다. 후임 유무 양쪽의 PASS 증거를 확인해 VERIFIED로 등록했다.
- 정순·역순 실행 결과 일치, 다른 조건의 Assertion 거부, 잘못된 입고 ID와 총량, 반대 조건을 넣은 실패 대조를 확인했다.
- 기존 GLB의 test-mill에는 Entrance, input-log, output-plank가 있고 storage에는 stored-log, stored-plank가 있다. 같은 기록으로 3D 표시를 구성할 수 있는 후보지만 시설별 축척·접근 칸과 소켓 정렬은 추가 검수가 필요하다. 이번 판정은 2D와 코어에 한정한다.

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-07 --validate
node tools/specification/catalog-v2/run.mjs fg-07 --case CASE-FG07-V11-RELIEF --strict
node node_modules/vitest/vitest.mjs run eleven-plan --maxWorkers=1
node --test tools/specification/catalog-v2/fg-07-adapter.test.mjs
~~~
