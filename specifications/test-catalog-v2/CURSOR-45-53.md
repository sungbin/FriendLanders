# Cursor AI 작업 요청 · Phase 45·47·49·51·53

C:\Projects\FriendLanders에서 한국어로 작업해. 이미 진행한 단계는 최신 파일과 검증 근거를 확인하고 미완료 부분만 이어서 진행해. 중간 승인 없이 패키지를 마무리해.

specifications/test-catalog-v2의 HANDOFF.md, STANDARD.md, PHASE-38-48.md, CORE-COVERAGE-AUDIT.md, TEST-GAP-BACKLOG.md, IMPLEMENTATION-GAPS.md, PLANNING-DECISIONS.md와 실제 소스부터 대조해. Codex 회귀 시점에는 12 FG, 239 TC, 바인딩 327, PASS 235, 미실행 4건이었어. 더 최신인 저장소 상태가 우선이야.

1. Phase 45에서 FG-09의 직접 연결 없는 UR 11건을 재검토하고 Assertion이 실제 관찰한 절만 연결해.
2. Phase 47에서 미연결 테스트 제목 272개를 재집계하고 중복·보조·재사용·신규 필요로 분류해. 담당 FG에 재사용할 수 있는 검사를 연결해.
3. Phase 49에서 운반 자원의 이중 사용 금지를 실제 원천·목적지·운반·예약 변화로 검증해.
4. Phase 51에서 농업·임업·건설 확정 규칙의 공백을 보완해. 자동 재파종과 사용자가 다시 지시한 파종을 구분해. Codex가 마지막 완성 건축소 철거 결함을 수정하고 tests/cursor-construction-core.test.ts의 두 검사를 CASE-FG04-LAST-WORKSHOP에 연결했어. 제목과 파일을 보존하고 중복 등록하지 마.
5. Phase 53에서 대상 12개 FG를 재집계하고 충분 검증 후보, 반례와 남은 공백을 정리해. 직접·간접·실행을 구분해. 조사표는 지도에서 읽으니 기존 ID 열과 마지막 분류 열을 보존하고 조사 날짜를 갱신해.

수정 범위는 fg-03, fg-07, fg-08, fg-09, fg-10 카탈로그, tests/cursor-*.test.ts, FG-INVENTORY.md와 기존 조사 문서, 해당 단계 문서야. 범위 밖의 연결은 제안으로 남겨. FG-11·13·15·18·19·20은 사용자 지정 보류야. 다른 에이전트 변경, 코어, 웹, 실행기, 지도, generated, HANDOFF와 기존 버전·실행 이력을 보존해.

담당 FG만 --validate, 신규·변경 TC만 --case ID --record, 담당 FG --strict와 기록 없는 --all --strict를 실행해. Windows EBUSY는 순차 재시도해. 기대값 완화나 수동 미실행의 자동 통과 처리 금지. 수면 자동 4배속과 생산·물류 확정 정책은 유지해. 기획 미정은 근거와 추천안을 남겨. 끝나면 변경 파일, 신규·변경 TC, 실행 결과와 미해결 항목을 보고해.
