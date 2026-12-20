> [Phase 38~48 추가 검증](../PHASE-38-48.md) · CASE-FG04-ORDER-DOM은 창고 카드와 장면 피킹에서 입고 예약 거부까지 확인한다. 아래는 최초 이관 시점의 범위다.

# FG-04 이관 검토

FULL은 선언하지 않았다. 연결은 모두 PARTIAL이다. 통과는 그 테스트가 본 문장만 뜻한다.

## 문서 TC와 자동 테스트

| 문서 TC | 대응 | 범위 |
| --- | --- | --- |
| TC-SCN-02-02-01 초기 건축소 | CASE-FG04-YARD | MVP에 완성 건축소가 있고 그 칸을 점유한다. 마지막 건축소 철거 거부는 없다. |
| TC-SCN-02-02-02 순서와 건너뛰기 | CASE-FG04-QUEUE | 부족 주문이 남고 다음 주문이 선택된다. 부족 알림 화면은 없다. |
| TC-SCN-02-02-03 자재 운반과 소비 | CASE-FG04-HAUL, CASE-FG04-SUPPLY | 실제 운반 전후 총량과 한 번 소비. 단계별 공급 규칙 전체는 아니다. |
| TC-SCN-02-02-04 완공 전후 기능 | CASE-FG04-HAUL, CASE-FG04-STORAGE | 완공 전 저장 거부, 완공 후 시설. |
| TC-SCN-02-02-05 선행 주문 재개 | 없음 | B가 끝난 뒤 A가 다시 선택되는 테스트가 없다. |
| TC-SCN-02-03-01 취소와 철거 | CASE-FG04-SITE, CASE-FG04-CLEAR | 시설 대상과 주문 대상이 다르다. 사용자 명령과 환급 규칙은 미정이며 보지 않는다. |
| TC-SCN-02-03-02 마지막 건축소 | CASE-FG04-LAST-WORKSHOP | 마지막 완성 건축소 철거 거부. |
| TC-SCN-02-03-03 도로 제거와 이동 | CASE-FG04-ROAD, CASE-FG04-OPEN, CASE-FG04-FAST, CASE-FG04-ROAD-STRIP, CASE-FG04-ROAD-REMOVE | 한 칸 배치, 연속 세 칸 코어 건설, 도로 제거, 비도로 통행, 도로가 더 빠른 이동. 드래그 확정·취소 화면은 없다. |

건설 코어 13개와 장면 1개는 모두 바인딩했다. 코어의 MVP 시간 진행과 월드의 시간 진행은 CASE-FG04-HOLD 하나다. 발자국 회전 계산과 지도 밖 거부는 CASE-FG04-TURN 하나다. 우회 경로와 칸 진입 시간은 CASE-FG04-FAST 하나다.

## UR-09-013

세 질문을 나누었다.

| 질문 | TC | 실행 |
| --- | --- | --- |
| 건설 주문이 등록되는가 | CASE-FG04-SCENE, CASE-FG04-CHECK, CASE-FG04-SPACE | 자동. 저장소 종류는 SCENE만 본다. |
| 사용자가 저장소를 골라 지시하는가 | CASE-FG04-UI-ORDER | 수동. 현재 HUD는 카탈로그 첫 종류 또는 기본 시설을 놓으며 저장소 선택 목록이 없다. |
| 완공된 저장소만 자원을 받는가 | CASE-FG04-STORAGE | 자동. UR-09-013에는 이 문장만 연결했다. |

이 TC들은 FG-04 소유다. FG-09 카탈로그에 복사하지 않았다.

## 요구별 검증 범위

| ID | 범위 | 근거 |
| --- | --- | --- |
| F-04-01 ~ F-04-06 | PARTIAL | 자식 일부만 확인된다. 자식 통과로 FULL로 올리지 않는다. |
| UR-04-001 | UNCOVERED | 수동 TC가 선택 대상을 묻지만 미실행이다. 채석장 2×2, 임업소 2×3 이름은 자동 테스트에 없다. |
| UR-04-002 | PARTIAL | CASE-FG04-PREVIEW. 화면의 후보 표시는 없다. |
| UR-04-003 | PARTIAL | CASE-FG04-TURN, CASE-FG04-BLOCK. 건물별 허용 각도는 미정이다. |
| UR-04-004 | PARTIAL | CASE-FG04-SPACE, CASE-FG04-CHECK, CASE-FG04-BLOCK. |
| UR-04-005 | PARTIAL | CASE-FG04-SPACE. |
| UR-04-006 | PARTIAL | CASE-FG04-STAFF, CASE-FG04-CREW, CASE-FG04-BUSY. |
| UR-04-007 | PARTIAL | CASE-FG04-HAUL, CASE-FG04-CARRY. |
| UR-04-008 | PARTIAL | CASE-FG04-SUPPLY. 단계별 공급은 미정이다. |
| UR-04-009 | PARTIAL | CASE-FG04-HAUL, CASE-FG04-PACE. |
| UR-04-010 | PARTIAL | CASE-FG04-HAUL, CASE-FG04-STORAGE, CASE-FG04-HOLD. |
| UR-04-011 | PARTIAL | CASE-FG04-CLEAR. 사용자 취소 명령은 없다. |
| UR-04-012 | PARTIAL | CASE-FG04-SITE. 사용자 철거 지시와 회수량은 미정이다. |
| UR-04-013 | PARTIAL | CASE-FG04-ROAD-STRIP. 연속 세 칸의 코어 등록과 완공. 드래그 후보 표시와 확정 전 취소는 없다. |
| UR-04-014 | PARTIAL | CASE-FG04-ROAD-REMOVE. 완성 도로 한 칸의 코어 제거. 화면 지시와 허용 대상 목록은 없다. |
| UR-04-015 | PARTIAL | CASE-FG04-FAST. |
| UR-04-016 | PARTIAL | CASE-FG04-ROAD, CASE-FG04-OPEN. |
| UR-04-017 | PARTIAL | CASE-FG04-TURN. |
| UR-04-018 | PARTIAL | CASE-FG04-QUEUE의 조회 결과. 사용자 목록 화면은 없다. |
| UR-04-019 | PARTIAL | CASE-FG04-QUEUE. |
| UR-04-020 | PARTIAL | CASE-FG04-SHORT-CORE. 시설 주문의 코어 short. 부족 알림 화면은 없다. |
| UR-04-021 | PARTIAL | CASE-FG04-QUEUE. 완료 뒤 재평가까지는 아니다. |
| UR-04-022 | PARTIAL | CASE-FG04-ROAD의 배율 2, CASE-FG04-FAST의 칸 시간. |
| UR-04-023 | PARTIAL | CASE-FG04-YARD. |
| UR-04-024 | PARTIAL | CASE-FG04-LAST-WORKSHOP. 마지막 완성 건축소 철거 거부. |
| UR-04-025 | PARTIAL | CASE-FG04-QUEUE의 sequence. |
| UR-09-013 | PARTIAL | 주문 등록과 완공 전후 저장. 사용자 지시는 미실행. |
| SR-04-001 | PARTIAL | 공간 판정과 주문 기록. 채석장·임업소 크기는 없다. |
| SR-04-002 | PARTIAL | 회전 기하와 금지된 회전. 대상별 허용 각도는 미정이다. |
| SR-04-003 | PARTIAL | 초기 건축소와 CASE-FG04-LAST-WORKSHOP의 마지막 건축소 거부. |
| SR-04-004 | PARTIAL | 건너뛰기와 목록 유지. CASE-FG04-SHORT-CORE의 시설 short. 알림 화면과 완료 후 재개는 없다. |
| SR-04-005 | PARTIAL | 배정, 운반, 소비, 배정 해제 후 도착. |
| SR-04-006 | PARTIAL | 완공 전 기능 거부. |
| SR-04-007 | PARTIAL | 주입된 두 종류의 제거. 허용 대상 명령과 환급은 없다. |
| SR-04-008 | PARTIAL | 한 칸 도로, 연속 세 칸 코어 건설, 도로 제거. 직선 드래그 화면과 확정 취소는 없다. |

## 이번에 자동화하지 않은 것

- 저장소 선택과 건설 지시 화면. CASE-FG04-UI-ORDER.
- 도로 드래그의 후보 표시, 확정, 취소. `road-route.test.ts`는 경로 좌표만 계산한다.
- 방향 이름 표시. `build-hud.test.ts`는 라벨 문자열만 본다.
- 부족 알림 화면, 선행 주문 재개. 도로 제거와 마지막 건축소 거부는 코어만 본다.
- 브라우저를 띄우는 실행, 그래픽 판정, 월드 Seed 실행기. 공통 실행기 구조는 바꾸지 않았다.
