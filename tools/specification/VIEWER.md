# Traceability Viewer — 전체 FG v0.5

전체 표준화 명세 및 v0.5 파서와 함께 사용한다.

```powershell
node tools/specification/viewer.mjs
Start-Process .\generated\traceability.html
```

`viewer.mjs`는 기존 파서를 실행하고 `generated/traceability.json` 및
`generated/traceability.html`을 자동으로 생성한다. 외부 라이브러리 설치나 웹 서버가 필요하지 않다.
Markdown 수정 후 위 node 명령을 다시 실행하고 브라우저를 새로고침한다.
검증 오류가 발생하면 HTML을 갱신하지 않는다. 이전 HTML은 오래된 데이터일 수 있다.

- 항목 탐색: UR 또는 Feature 중 하나를 선택한다. 탐색 모드와 선택 노드를 동기화한다.
- Graph: 상위 Feature는 항상 왼쪽, 하위 UR은 항상 오른쪽. 화살표는 UR → F(refines). UR을 선택하면 연결된 Feature들과 각 Feature에 연결된 모든 UR을 표시한다. Feature를 선택하면 해당 Feature와 연결 UR만 표시한다. 검색 필터 밖의 관련 노드도 표시한다. 선택 노드만 진하고 두꺼운 테두리로 강조한다.
- 그래프 또는 상세/매트릭스에서 노드를 선택하면 탐색 모드도 바뀐다. 새 선택 항목을 숨기는 검색/필터는 필요한 경우 해제한다.
- 집계: 연결 Feature, 오류, 경고를 별도 칸에 표시한다.
- Matrix: 필터에 해당하는 F–UR 연결 표, 체크 표시를 누르면 UR 상세 표시. 탐색 대상 UR/F 선택은 왼쪽 목록에만 적용하며 매트릭스 양쪽 축은 유지한다.
- Detail: 원문, 출처 파일/행 번호, Priority, 상태 및 직접 연결.
- 검색, FG 필터, Priority 필터(Feature는 유지), 철회 UR 표시, 검사 경고.

현재 범위는 전체 19개 FG이다. F–F/UR–UR 관계 및 편집 기능은 아직 없다.
매핑은 제안 상태이고 연결 유무만 검사하며, 의미적 완전성은 별도 검토가 필요하다.
원본 Markdown만 수정하며 생성 파일은 Git 관리에서 제외하는 것을 권장한다.
