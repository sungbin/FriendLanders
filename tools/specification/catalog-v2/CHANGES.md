# 요구사항 맵 변경안 적용

[요구사항 맵](../../../generated/requirements-map.html)에서 기능, UR 또는 SR을 선택하고 관련 TC 버튼을 누른다. 왼쪽은 요구사항, 오른쪽은 TC 제목과 절차다. TC가 어느 FG 카탈로그에 있는지는 각 항목의 원본 경로로 구분한다. 여러 항목을 수정하면 ‘변경안 영향’에 전체 변경안의 TC가 중복 없이 표시된다. 직접 연결과 다른 경로를 모두 포함하는 검토 후보이며 실패 판정은 아니다.

변경안 저장을 눌러 `catalog-changes.json`을 내려받는다. 새로고침하면 브라우저에 남은 수정 내용이 사라진다. 저장 위치에 맞게 아래 경로를 바꾼다. 프로젝트 루트의 PowerShell에서 먼저 미리본다.

~~~powershell
$changes = Join-Path $HOME 'Downloads/catalog-changes.json'
node tools/specification/catalog-v2/apply-changes.mjs $changes
~~~

목록을 확인하고 반영할 때만 다음 명령을 실행한다.

~~~powershell
node tools/specification/catalog-v2/apply-changes.mjs $changes --apply
~~~

- Markdown 표의 기능 설명과 UR·SR 본문은 한 줄로 작성한다. 셀 안의 | 문자는 자동 이스케이프한다. 앞뒤 공백과 빈 값은 거부한다.
- 원본 경로, 행 번호, 수정 전 값, TC 버전을 검사한다. 충돌 시 최신 맵에서 변경안을 다시 작성한다. 반영 중에는 다른 편집기의 동시 저장을 피한다.
- TC는 그 TC가 속한 `fg-NN/cases.json`에 다음 버전으로 추가된다. 다른 FG의 케이스와 실행 결과는 바꾸지 않는다. 기존 버전은 유지된다. 제목만 바뀌면 기존 자동화로 재실행할 수 있다. 절차가 바뀌면 공통 실행기가 해당 TC를 차단하므로 새 절차에 맞춰 자동화를 검토한다.
- 적용하면 생성물 3개도 갱신된다. 맵을 새로 열고 ‘최근 반영 영향만’을 선택한다. 영향을 받은 FG의 `impact.json`만 마지막 적용 건을 담는다. 이번 적용과 무관한 FG에 남아 있던 impact.json은 지운다. 요구사항만 바뀌면 기존 TC 버전의 실행 기록은 남고 영향 검토 표시가 붙는다.
- 기존 07-test-cases Markdown은 이관 당시의 대조 자료로 유지한다. 새 TC 생성, 요구사항 연결 편집, Seed와 Assertion 변경은 이 명령의 범위 밖이다.
