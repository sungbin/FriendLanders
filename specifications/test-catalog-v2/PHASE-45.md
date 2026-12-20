# Phase 45 · FG-09 직접 연결 없는 UR 대조

기준은 작업 시작 때의 12 FG, TC 234, PASS 230, 미실행 4, 바인딩 317이다. Codex Phase 38~48 이후 최신 저장소는 TC 239, 바인딩 327, PASS 235, 미실행 4였다. 이 단계의 연결과 이후 단계 결과는 최신 저장소를 따른다.

CORE-COVERAGE-AUDIT가 직접 연결 없음으로 적은 FG-09 UR 11건을 실제 Assertion과 대조했다. 관찰한 절만 PARTIAL로 연결했다. FULL은 선언하지 않았다. 기존 TC 버전과 실행 이력은 남겼다.

| UR | 관찰한 Assertion | 연결 | 보지 않은 절 |
| --- | --- | --- | --- |
| UR-09-001 | CASE-FG09-ROUTE. 판재를 들고 경로를 지나 입고 | CASE-FG09-ROUTE v3 PARTIAL | 다른 운반 방식 |
| UR-09-002 | CASE-FG09-D01. 입고 확정이 저장량을 늘림 | CASE-FG09-D01 v3 PARTIAL | 사용자 저장 화면 |
| UR-09-003 | CASE-FG09-A04 용량 초과 예약 거부, CASE-FG03-ALLOW 허용 목록, CASE-FG03-MIX 혼합·용량 | A04 v2, ALLOW v2, MIX v2와 이후 만재 대기 TC | 시설별 제품 허용 목록 |
| UR-09-006 | CASE-FG09-TRANSIT. 운반 중 신규 공급 0 | CASE-FG09-TRANSIT v3 PARTIAL. Phase 49의 EXCLUSIVE가 채집 경로를 추가 | 모든 운반 종류의 전수 |
| UR-09-009 | CASE-FG09-ROUTE. 작업자가 실제로 들고 인접 칸에서 입고 | CASE-FG09-ROUTE v3 PARTIAL | 원격 이동 금지는 BARRIER |
| UR-09-010 | CASE-FG09-PATH-LENGTH. 도달 가능한 경로 길이 | CASE-FG09-PATH-LENGTH v2 PARTIAL. NEAR-STORE가 가까운 창고를 추가 | 소속 시설 선적재 생략 문장 전체 |
| UR-09-011 | CASE-FG07-HAUL. 저장 목재를 제재소로 실제 운반 | CASE-FG07-HAUL v2 PARTIAL | 다른 생산 시설과 소비 |
| UR-09-014 | CASE-FG09-A06 혼합 예약 거부, CASE-FG03-MIX 혼합 입고 거부 | A06 v2, MIX v2 PARTIAL | 모든 시설 종류의 칸 |
| UR-09-015 | CASE-FG03-VOLUME. 같은 단위 부피 | CASE-FG03-VOLUME v2 PARTIAL | 제품 부피 수치 |
| UR-09-016 | CASE-FG09-A04, CASE-FG03-VOLUME, CASE-FG03-MIX | 위 TC PARTIAL | 모든 칸의 제품 용량 |
| UR-09-017 | CASE-FG10-NEAR. 출력 버퍼 식량 1을 먹고 0 | CASE-FG10-NEAR v2 PARTIAL | 운반 중 식량 제외는 FG-09 F01 |

소유 범위 밖 연결은 FG-03, FG-07, FG-10 담당 카탈로그에만 반영했다. FG-04 카탈로그는 바꾸지 않았다.

## 실행

담당 FG validate 종료 0. 변경 TC만 `--case ... --record`, 모두 PASS. 담당 FG strict 종료 0.
