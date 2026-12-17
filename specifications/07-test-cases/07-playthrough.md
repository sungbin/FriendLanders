# 07. playthrough — 검증 케이스

상태: Draft / Not Run. 숫자·ID는 테스트 전용 논리 데이터이며 제품 밸런스 또는 실행 가능한 스키마가 아니다. 아래 Seed recipe는 같은 SCN의 공통 초기 상태이며 각 Condition별 독립 변형/리셋을 사용한다. 실제 Seed·Vitest는 구현 단계에서 연결한다.

## SCN-07-01 — 단일 도시 전체 플레이

- 시나리오: [원문](../09-test-scenarios/07-playthrough.md)
- 논리 Seed recipe (`FIX-07-01`): 정상 제품 URL, 승인된 단일 도시 스테이지. 시작부터 실제 UI 조작; Seed/디버그 명령으로 우회하지 않는다.
- 검증 수단: 사용자+UI
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: 없음

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-07-01-01 | SR-13-001, SR-14-001, SR-14-002 | 일반 시작→노동 배정→자원 확보→건설→생산·생존·성장→전문가 획득 | 실제 UI로 순차 운영 가능, 자원·인구·노동·생산·부족 정보가 Core 상태와 일치. 각 필수 하위 시나리오 증거 연결. |
| TC-SCN-07-01-02 | SR-13-002, SR-13-003, SR-13-005, SR-14-004 | 미션 진행 및 자정 저장 후 실제 이어하기, 성공 후 운영; 별도 실패 플레이 | 복원 후 운영 가능, 성공/실패 결과와 알림이 실제 상태와 일치. 미완료 기능을 Seed로 우회하지 않는다. |

## SCN-07-02 — 개발 Harness 회귀 및 제품 모드 격리

- 시나리오: [원문](../09-test-scenarios/07-playthrough.md)
- 논리 Seed recipe (`FIX-07-02`): 개발/프로덕션 빌드 및 기존 Seed 4개, Runner 합성 오류 fixture. 실제 통합 후에만 실행.
- 검증 수단: Runner+UI
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: 없음

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-07-02-01 | 도구/품질 (SR 없음) | 개발 목록/유효 ID/알 수 없는 ID 진입, 프로덕션에서 Seed URL 요청 | 개발에서 정상 목록/Seed 또는 오류; 프로덕션에서는 Seed 상태 생성 없음. |
| TC-SCN-07-02-02 | 도구/품질 (SR 없음) | Resume/Pause/Step/Reset/배속 및 JSON 내보내기 실행 | 조작에 맞춰 진행, Reset은 새 Runner와 정지 상태; 내보낸 판정·대상 ID·관찰이 화면과 일치. |
| TC-SCN-07-02-03 | 도구/품질 (SR 없음) | 다른 ID의 성공 증거, 미관찰 전이, 사용자 조작 대기, 실제 실패, 제한 시간 초과를 독립 합성 | 다른 ID/미관찰은 PASS 불가; 조작 전 타이머 시작 없음; 실패/시간초과 구별; 확정 결과는 이후 상태로 덮어쓰지 않음. |

## SCN-07-03 — 직접 플레이 품질 평가

- 시나리오: [원문](../09-test-scenarios/07-playthrough.md)
- 논리 Seed recipe (`FIX-07-03`): 대표 플레이, 데스크톱 Chrome 및 현재 하드웨어; 부하·설정·브라우저 기록.
- 검증 수단: 사용자+측정+정적
- 실행 Seed: 미작성; Core fixture 또는 실제 UI를 우선하고 필요 시 Harness Seed 구현
- 기존 TC 재사용: 없음

| ID | Requirements | Condition (Given/When) | Expected Output (Then) |
| --- | --- | --- | --- |
| TC-SCN-07-03-01 | 도구/품질 (SR 없음) | 직접 플레이하며 건설·배정·정보 확인·저장 복원 수행 | 사용자가 재미·조작성·가독성·체감 성능 및 개선점을 기록. 자동 PASS 대신 사용자 판단(NFR-USE-001/002, COMP-001). |
| TC-SCN-07-03-02 | 도구/품질 (SR 없음) | 대표 부하에서 프레임/시뮬레이션 시간 측정, Core Node 테스트 및 스테이지 설정 변경 확인 | 측정값·환경 기록; Core 독립 및 설정 변경 확인, 기존 검증 명령 결과 기록. FPS 등 임의 목표값 없음(NFR-PERF-001/002, MAINT-001/002, TC-001~006). |

