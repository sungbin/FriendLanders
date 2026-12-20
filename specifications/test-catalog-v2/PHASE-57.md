# Phase 57 · 지정 TC의 중복과 재사용

소유권은 바꾸지 않았다. 아래는 조사와 제안이다. 한 TC는 한 FG가 소유하고, 다른 FG는 REFERENCE만 할 수 있다. 같은 Vitest 제목을 두 TC가 실행하는 것과 TC를 복사하는 것은 다르다.

## FG01-ORDER / FG04-PREVIEW

| TC | 소유 | 최신 바인딩 | 요구 |
| --- | --- | --- | --- |
| CASE-FG01-ORDER | FG-01 | ASSERT-FG01-BUILD → `places a facility while paused without advancing time` | UR-01-008, UR-01-003, SR-01-004 |
| CASE-FG04-PREVIEW | FG-04 | ASSERT-FG04-PREVIEW → 같은 시험 | UR-04-002 |

같은 세션 시험이 정지 중 미리보기·배치·재배치 거부와 시각 유지를 함께 본다. FG-01은 정지 중 명령과 시간 정지를, FG-04는 확정 전 검사와 배치 결과의 일치를 묻는다. 질문이 달라 TC 중복은 아니다. 시험 재사용이다.

제안: 소유는 그대로 둔다. FG-04 PREVIEW는 건설 미리보기 소유로 유지하고, FG-01 ORDER는 시간 정지의 배경으로 같은 시험을 계속 실행한다. 한쪽 TC를 지우거나 다른 카탈로그로 옮기지 않는다.

## FG09-C03 / FG09-C04

| TC | 최신 | 바인딩 | 질문 |
| --- | --- | --- | --- |
| CASE-FG09-C03 | v2 | ASSERT-FG09-HANDOFF → `TC-S03 keeps the haul reservation across pause, worker change, and delivery` | 작업자 변경 뒤 예약 유지 |
| CASE-FG09-C04 | v5 | 같은 HANDOFF | 일시정지 중 자원·예약 보존 |

v1은 각각 MANUAL이었다. 이후 둘 다 S03 한 시험으로 바뀌었다. S03은 정지, 작업자 변경, 재개, 입고를 한 흐름에서 본다. C03과 C04는 그 흐름의 다른 절을 scope로 적었다. TC를 합칠 필요는 없다. 다만 같은 Assertion을 두 TC가 쓰므로 통과 두 번이 서로 다른 실행 근거는 아니다.

제안: 소유는 FG-09에 둔다. C03은 작업자 변경, C04는 일시 중단으로 유지한다. 나중에 절을 더 가르려면 S03을 나누는 시험이 필요하며, 이번 패키지는 FG-09를 수정하지 않는다.

## FG02-WATER / FG09-E02

| TC | 소유 | 바인딩 | 요구 |
| --- | --- | --- | --- |
| CASE-FG02-WATER | FG-02 | ASSERT-FG02-WATER → `walks open ground and restricted terrain, and rejects water or a blocked goal` | UR-02-005, SR-02-003 |
| CASE-FG09-E02 | FG-09 | ASSERT-FG09-ROUTE → 같은 시험 | UR-09-020 COMPATIBILITY |

WATER는 이동 공간의 물·제한 지형·막힌 목표를 본다. E02는 운반 없이 주민 경로가 유지되는지만 본다. FG-09 COVERAGE-REVIEW도 E02를 운반 검증이 아니라고 적었다. 정당한 호환 재사용이다. UR-09-005의 운반 이동 조건으로 세지 않는다.

제안: WATER는 FG-02 소유, E02는 FG-09 호환 TC로 유지한다. E02를 WATER의 복사본으로 지우자는 변경은 하지 않는다.

## 하지 않은 일

카탈로그 소유, 바인딩, 결과 파일은 이 단계에서 바꾸지 않았다.
