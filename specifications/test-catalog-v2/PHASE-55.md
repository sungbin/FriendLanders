# Phase 55 · 미연결 테스트 재집계

원문 제목과 실행 확장 제목을 나눠 다시 셌다. 카탈로그 Assertion은 최신 버전만 본다. 이전 Phase 47의 미연결 247은 원문 제목 집계이며, 이번 최신 저장소 값을 우선한다.

작업 시작 카탈로그는 TC 254, 바인딩 345, PASS 250, 미실행 4였다. 집계 중 Codex가 FG-08 TC 1건을 추가해 연결 작업 전 최신 값은 TC 255, 바인딩 346, PASS 251, 미실행 4다.

## 집계 방법

- 원문: `packages/game-core/src`, `apps/web-game/src`, `tests/`의 `it`/`test` 호출 문자열. `it.each`는 템플릿 1건.
- 실행 확장: `it.each` 표와 `'B08 harvest with initial load ' + n` 같은 결합 제목을 Vitest가 실제로 돌리는 이름으로 펼친 값.
- `vitest list`는 템플릿을 펼치지 않는다. 카탈로그는 확장 제목을 쓰므로 list 제목만으로 연결 여부를 세면 안 된다.

이번 신규 cursor 시험 7건을 넣기 전:

| 기준 | 제목 | 연결 | 미연결 |
| --- | ---: | ---: | ---: |
| 원문 제목 | 540 | 282 | 258 |
| 실행 확장 제목 | 564 | 296 | 268 |
| vitest list 줄 | 543 | — | — |

원문과 확장의 차이 24는 `it.each` 10개 호출이 펼쳐진 결과와, 반복문으로 만든 B08/B09·phase10 제목이다.

## 원문과 확장이 갈리는 예

| 원문 | 실행 확장 |
| --- | --- |
| `nearest %s` | mill, storage 두 제목. CASE-FG05-DEATH-RELIEF가 확장 제목을 묶는다 |
| `near mill: %s` | true, false |
| `creates isolated haul worlds %#` | 0~3 |
| `frame size (%i ms)` | 6000, 12000, 20000 |
| `B08 harvest with initial load ` | 0, 1. 원문 정규식은 끝 공백만 잡는다 |

원문 미연결 258과 확장 미연결 268을 같은 숫자로 합치지 않는다.

## 분류

미연결 시험은 모두 신규 TC가 아니다. 중복, 보조, 다른 소유, 보류 FG는 Phase 47 분류를 유지한다. 이번에 새로 묶은 제목은 Phase 59·61·63의 cursor 시험이다.

연결 뒤 원문 미연결은 258, 실행 확장 미연결은 268이다. 신규 cursor 시험 7건은 모두 묶였다.
