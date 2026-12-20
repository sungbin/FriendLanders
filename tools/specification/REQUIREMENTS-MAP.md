# Requirements Map — 검증 결과와 진행률

상단 **검증 현황**에서 작업 대상과 보류 포함 전체를 전환한다. FG 행을 누르면 해당 그룹의 직접 PASS 근거가 없는 요구를 볼 수 있다. 필터에서 요구나 TC를 누르면 상세로 이동한다. 최신 READY TC의 직접 PARTIAL·DIRECT만 요구별로 한 번 집계한다. 통과 근거가 있어도 부분 검증일 수 있다. 미구현·기획 필요·충분 검증은 [조사표](../../specifications/test-catalog-v2/CORE-COVERAGE-AUDIT.md) 기준이고 중복 가능하다. FG-13은 보류 표시를 유지하며 UR-13-016과 SR-13-004만 작업 대상에 포함한다. 전체 범위에서는 FG-13의 모든 CORE를 표시한다. 보류 해제는 requirements-map.html 템플릿의 heldGroups에서 해당 ID를 제거한 뒤 다시 생성한다. 생성 후 Chrome 검사는 `node tools/specification/progress-browser.mjs`를 사용한다.

기존 Requirements Map v0.5 프로젝트 루트에 v0.6 업데이트 ZIP을 풀어 포함 파일을 덮어쓴다. 명세와 파서는 변경하지 않는다. Node.js 외 별도 설치는 필요 없다.

```powershell
node tools/specification/requirements-map.mjs
Start-Process .\generated\requirements-map.html
```

이 명령은 기존 파서를 실행하고 `generated/traceability.json`, `generated/traceability.html` (기존 탐색기) 및 `generated/requirements-map.html`을 자동 생성한다. 명세 파일을 수정하면 같은 명령을 다시 실행하고 브라우저를 새로고침한다. npm/pnpm 패키지 설치 또는 서버 실행은 필요 없다. 구조 검증 오류가 있어도 지도는 진단용으로 갱신하며 CLI 종료 코드는 1이다. 중복 ID 또는 유효 FG가 없는 노드 및 관련 엣지는 진단 지도에서 제외되고, 원본 JSON에는 유지된다. 기존 탐색기 HTML은 오류 시 갱신하지 않으며 지도에서 링크를 숨긴다. 파일 읽기 실패나 카탈로그 파싱 실패 등 모델 생성 자체가 불가능한 오류는 CLI에서 확인해야 한다. 이런 경우 이전 지도는 오래된 데이터일 수 있다.

## 검증 결과 탐색 (v0.6)

- 상단 오류/경고 숫자 버튼은 해당 종류의 목록을 연다. 0건도 확인할 수 있다. 하단 검증 결과 버튼은 전체 목록을 연다.
- 목록은 전체/오류/경고 필터, 오류 코드, 메시지, 원본 경로 및 행 번호를 표시한다.
- 원본 경로와 행 번호에 유일하게 대응하는 유효 노드가 있으면 해당 항목을 클릭하여 L4 상세 화면으로 직접 이동한다. 해당 노드가 선택되고 오른쪽 상세 패널을 표시하며, 이전 버튼으로 돌아갈 수 있다.
- 중복 ID, 잘못된 ID, 정의 누락 등 특정 노드로 안전하게 연결할 수 없는 오류는 원본 위치와 메시지만 표시한다.
- 현재 v0.5 기준 경고는 F-15-04 재도전과 F-14-02 통계이다. 기획 보류/누락 검토 후보이며 자동으로 결함을 확정하지 않는다.

## 사용법

- L1 전체 지도: Feature Catalog에서 추출한 CAT와 FG 및 이름, CAT-03 하위 분류를 표시한다.
- L2 CAT 상세: FG별로 Feature를 표시한다. L1에서 CAT을 클릭하여 선택하고 다시 클릭하거나, 해당 노드 위에서 휠을 위로 돌린다.
- L3 FG 상세: Feature와 해당 UR 미리보기를 표시한다. FG를 확대한다.
- L4 관계 상세: 상위 Feature 왼쪽, 하위 UR 오른쪽. refines 관계의 화살표는 UR에서 F로 향한다. F 선택 시 연결된 UR, UR 선택 시 연결된 모든 F와 그 F들의 UR을 표시한다. 선택 노드를 진한 테두리로 강조한다. 중복 노드는 제거한다.
- 상세 정보 패널은 모든 계층에서 오른쪽에 고정된 독립 영역이다. 선택하지 않을 때는 탐색 안내를 표시하고 선택/해제 시 지도 너비와 노드 위치를 유지한다. 좁은 화면에서는 지도 영역을 스크롤한다.
- 첫 클릭은 선택/상세 정보, 같은 항목을 다시 클릭하면 해당 항목으로 진입한다. 휠 위는 마우스 아래 항목 확대(빈 공간에서는 선택 항목), 휠 아래는 상위 수준으로 이동한다. 이는 연속적인 픽셀 배율 변경이 아니라 단계별 semantic zoom이다. L4에서 다른 UR/F로 진입하면 같은 수준의 관계 중심이 변경된다.
- 빈 공간 드래그 또는 Space+드래그로 스크롤 가능한 범위 내 이동. Shift+휠/스크롤바로 스크롤. 미니맵 클릭으로 위치 이동. ⊡는 현재 단계 시작 위치로 복귀. 전체 지도 버튼은 초기 화면 복귀, 이전 버튼은 탐색 이력 복귀, 상단 경로 클릭은 상위 단계로 직접 이동한다.
- FG 필터에는 ID와 이름을 표시한다. 검색은 CAT, FG, F, UR, 철회 UR을 포함한다. 기존 탐색기·Matrix는 우측 상단 링크에서 연다.
- 키보드: / 검색, + 선택 항목 확대, - 축소, Backspace 이전, Home 전체 지도, Esc 선택 해제. 확대·축소·맞춤 버튼은 지도 위가 아니라 탐색 경로 막대에 둔다. 미니맵은 하단 막대에 둔다. 화면 너비가 줄면 막대 안에서 다음 줄로 접히며 카드 클릭을 가로채지 않는다. 아주 좁은 화면에서는 미니맵을 숨긴다.
- 전체 18개 FG가 세부 파싱 대상이다. FG-12와 FG-17은 활성 명세에서 빠지고 FG-20이 포함된다. 미연결 Feature는 검토 후보이며 결함으로 자동 확정하지 않는다. F–F 및 UR–UR의 선택적 의미 관계는 오른쪽 상세 패널에서 탐색한다. 관계 매핑은 분석 결과이며 기획 승인과 구분한다.
- 기존의 단순 SVG 관계 그래프와 계층 카드에 DOM/SVG를 활용한다. Cytoscape.js 등의 신규 의존성은 이 시범 버전에서 추가하지 않는다. 확대는 단계 전환 방식이며 자유로운 연속 배율 캔버스는 포함하지 않는다.

## 검증

```powershell
node --test tools/specification/traceability.test.mjs tools/specification/requirements-map.test.mjs
```

기존 CAT-01 회귀 테스트, 지도 카탈로그 및 전체 명세 검사를 실행한다. Windows 로컬 실행은 사용자 환경에서 확인한다.

## 변경 영향 관계 (Review 05 후속)

- `specifications/traceability/relationships.json`을 파서가 읽어 `generated/traceability.json`의 `semanticRelations`에 등록한다. 기존 `edges`는 F–UR 전용이다.
- F/UR 선택 시 오른쪽 패널에 들어오는 관계와 나가는 관계, 유형, 적용 범위, 근거 UR을 표시한다. 관련 노드나 근거 UR을 클릭하면 해당 상세 화면으로 이동한다. 기존 탐색 이력 및 확대 규칙 유지.
- 관계를 지도 전체의 연결선으로 그리지 않는다. 기존 L4의 계층 그래프와 F–UR 집계를 유지하며 의미 관계는 별도 목록에서 확인한다. 관계 파일의 오류는 오류 목록에 표시하되 파일 경로 및 레코드 ID를 확인한다(행 번호 1은 파일 시작 위치).
- 관계가 없다는 사실만으로 독립성이나 완전성을 보장하지 않는다. 이 기록은 직접 변경 영향을 파악하기 위한 선택적 분석이다.

```powershell
node --test tools/specification/traceability.test.mjs tools/specification/requirements-map.test.mjs tools/specification/relationships.test.mjs
```

## P0.2.5 — SR pilot (FG-01)

실행 방식은 그대로 유지한다.

```powershell
node tools/specification/requirements-map.mjs
Start-Process .\generated\requirements-map.html
node --test tools/specification/traceability.test.mjs tools/specification/relationships.test.mjs tools/specification/requirements-map.test.mjs tools/specification/system-requirements.test.mjs
```

- `03-system-requirements/`의 CAT별 표를 자동 추출한다. 본문 및 관계 원본은 Markdown이며 generated 파일은 수정하지 않는다.
- 기존 F–UR 통계 및 관계를 보존하고 SR 수와 CORE UR→SR 연결 수를 별도 표시한다. SR 연결은 부분 구체화도 포함한다. `DIRECT`는 별도 판단으로 기록한다.
- 기존 L1–L4 탐색을 유지하며 UR 또는 SR을 확대하면 L5 상세로 진입한다. 기본 관계 자동 모드에서 Feature 선택은 F–UR, UR/SR 선택은 F–UR–SR을 표시한다. 관계 보기 메뉴에서 UR–SR, F–UR–SR 및 UR–SR Matrix로 전환할 수 있다. 우선순위 필터는 관계 상세·Matrix·검색에 적용되며, 선택/현재 탐색 항목은 유지한다. 전체 지도와 FG 구조에는 영향을 주지 않는다.
- UR–SR Matrix는 현재 FG 또는 전체 FG의 UR을 행으로 표시한다. 연결된 SR은 열로 표시하며 ✓를 누르면 해당 SR로 이동한다. 기존 탐색기 링크는 F–UR 전용으로 유지한다.
- 우측 상세 패널에서 SR 본문·UR 근거·Priority·상태·출처를 확인할 수 있다. 오류/경고에서 정확한 원본 행과 연결된 노드로 이동한다.
- 현재 FG-01 SR 7개는 Draft이며 DEFERRED UR-01-007은 작성하지 않았다. 자정 SR의 다른 FG 참조는 부분 관계이며 해당 FG의 검토 완료를 뜻하지 않는다.
- 스키마 버전 2에서 SR 추적은 `srEdges`로 분리한다. 기존 `edges`는 F–UR, `semanticRelations`는 기존 F–F/UR–UR 관계로 유지한다. NFR/TC 노드의 실제 파싱 및 UI는 미구현.

## 테스트 카탈로그 v2

요구사항 맵은 `specifications/test-catalog-v2/fg-NN`을 이름순으로 읽는다. 폴더가 없는 FG는 미작성이고, 다섯 JSON이 빈 배열이면 빈 카탈로그다. 잘못된 요구사항·Seed·Assertion·Defect 참조와 중복 ID는 진단으로 표시하며, 그 FG만 건너뛰고 지도 생성은 계속한다. 과거 실행 결과만 있는 TC는 미실행으로 둔다.

FG를 선택하면 해당 카탈로그의 TC 수와 저장된 통과 수를 본다. 이 비율은 실행 결과이며 요구사항 충족률이 아니다. F·UR·SR에서는 직접 연결과 다른 경로의 TC를 나누어 보여 주고, 같은 TC는 한 번만 센다. TC가 없는 요구사항은 연결된 것으로 세지 않는다.

변경안 JSON의 TC는 `source`에 적힌 그 FG의 `cases.json`에만 반영한다. 적용 방법은 [CHANGES.md](catalog-v2/CHANGES.md)를 따른다.
