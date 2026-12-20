# Phase 38·40·42·44·46·48 검증 기록

## 카탈로그

이전 234개 TC와 수동 결과를 보존하고 다음 5건의 실행 결과 10건을 새로 추가했다. 각 검사는 아래 명령의 FG와 ID를 바꾸어 단독으로 실행할 수 있다.

~~~powershell
node tools/specification/catalog-v2/run.mjs fg-16 --case CASE-FG16-CAMERA-DOM --strict
node tools/specification/town-browser.mjs camera
node node_modules/vitest/vitest.mjs run death-relief village-continuity --maxWorkers=1
node tools/specification/regression.mjs
~~~

| 단계 | 소유 TC | 근거와 한계 |
| --- | --- | --- |
| 38 | CASE-FG01-CLOCK-DOM | Chrome DOM 날짜·시각과 세션 조회, 정지 중 시간 고정, ×2 선택 후 수면 자동 ×4 안내와 다음 날 ×2 복원. 시각 설정과 프레임 공급은 자동화한다. |
| 38 | CASE-FG04-ORDER-DOM | 건설·창고 카드 클릭, 유효한 지형 투영과 Babylon 피킹, 주문 1개, 완공 전 입고 not-storage. 포인터 관찰자에 이벤트를 전달한다. |
| 48 | CASE-FG04-LAST-WORKSHOP | 두 곳 중 하나의 정상 철거와 마지막 한 곳 거절, 일괄 및 철거 대기 중 추가 요청을 확인했다. Cursor 건설 검사 두 건과 workshop-boundary.test.ts를 묶었다. |
| 40 | CASE-FG05-DEATH-RELIEF | 기존 death-relief.test.ts의 즉시·지연 충원과 제재소·창고 인근 운반 사망 두 경우를 각각 바인딩했다. SR-05-007과 UR-05-008에 연결했다. 사망 판정의 확률이나 시각은 검사하지 않는다. |
| 42 | CASE-FG16-CAMERA-DOM | Chrome에서 휠 양방향·W키·주민 포인터 선택·Escape를 DOM 이벤트로 전달한다. 관찰 높이와 목표 좌표 변화, 정지 시각 유지, 정보 패널과 이동 상태를 확인한다. 실제 기기 입력, 제품 확대 한계, 객체 제거 후 자동 해제는 남았다. |

공통 실행기는 스키마에 지정한 BROWSER probe만 실행한다. 각 probe는 별도 로컬 Vite 서버와 임시 Chrome 프로필을 쓴다. Chrome 경로가 다르면 CHROME_PATH를 지정한다. 실행기·웹 코드·스타일을 빌드 해시에 반영한다. 브라우저 시작이나 수집 자체가 실패하면 해당 실행을 중단한다. 기존 MANUAL은 그대로 NOT_RUN이다. 전체 검사는 --record 없이 실행한다.

## Phase 44 · 지도

[지도](../../generated/requirements-map.html)의 검증 현황에서 작업 대상 12개와 전체 18개를 전환한다. FG 행으로 범위를 좁힌 뒤 요건이나 TC를 누르면 해당 상세로 이동한다. 빨간 보류 6개는 기본 범위에서 제외한다. 최신 READY 소유 TC와 직접 PARTIAL·DIRECT 연결을 집계하고 상속·REFERENCE는 제외한다. 같은 요구가 여러 TC에 연결돼도 한 번만 센다. 직접 PASS는 부분 검증을 포함한다.

충분 검증·미구현·기획 필요는 [수동 조사표](CORE-COVERAGE-AUDIT.md)의 A·E·F 태그다. 미구현과 기획 필요는 겹칠 수 있다. 조사표에 없는 요구는 미조사다. 지도 생성 시 조사 자료의 날짜와 조사 건수를 함께 표시한다. [Chrome 검사](../../tools/specification/progress-browser.mjs)는 임시 사본에서 집계, 필터, 상세 이동을 검증한다.

## Phase 46 · 장기 검사

[마을 연속 실행 검사](../../tests/village-continuity.test.ts)는 시나리오를 재시작하지 않는다.

- 10번 마을은 이틀간 16개 시점을 진행한다. 첫 정오 두 농지 성숙과 수확 작업, 첫날 판자 6개 출고 요청과 입고, 매 구간 생산량과 총량, 입고 이력과 창고 증감을 비교한다. 둘째 날 추가 출고 요청 없이 생산한 6개 중 4개는 자체 보관하고 2개는 직송한다. 따라서 둘째 날 종료 시 총 12개, 창고 8개다. 두 자정의 잔여 예약과 주민 목록도 확인한다.
- 11번 마을은 기존 3일차 정오 공간 회복 장면에 맞춰 5,850단계 동안 공간을 열지 않는 대조 조건을 추가했다. 세 번의 근무일 방문, 생산 이벤트 부재, 투입 목재와 재고 보존을 확인한다. 고정 간격 코어 검사이며 수면 자동 4배속은 시계 TC가 별도로 다룬다.

## Phase 48 · 전체 재검사

[첫 실행](../../generated/regression-2026-12-19T08-43-34.583Z.json)에서는 병렬 작업 중인 농업 조사 테스트, 마지막 건축소 철거 실패와 Windows 파일 잠금이 있었다. 최종 실행은 당시의 임시 조사 파일이 제거된 작업 트리에서 전체 테스트를 다시 수집했다. Cursor 파일을 수정하거나 제외하지 않았다. 농업에서 검증된 것은 수확물 입고 후 재파종 지시가 가능하다는 점이다. 자동 재파종은 별도 검토한다.

마지막 완성 건축소는 화면에서 보호하고 있었으나 코어 cancelTargets는 철거 요청을 받았다. 기존 요구 UR-04-024와 SR-04-003에 근거해 대기 중인 철거와 현재 일괄 요청을 합쳐 남는 완성 건축소가 없으면 상태 변경 전에 거부한다. 단독 요청은 수정 전 독립 재현했다.

최종 집계와 보고서 경로는 [HANDOFF](HANDOFF.md)의 최신 통합 기준을 따른다. 전체 strict의 수동 미실행과 환경 오류를 구분한다.
