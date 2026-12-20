# Phase 3 · FG-09 입고와 저장

> Phase 45·47·49. 최신 TC 68, Assertion 116, 바인딩 81, 자동 통과 68. 직접 연결이 없던 UR 11건은 관찰한 절만 PARTIAL로 연결했다. EXCLUSIVE는 채집 운반 중 원천·운반·저장·예약을 본다. [PHASE-45.md](../PHASE-45.md) [PHASE-47.md](../PHASE-47.md) [PHASE-49.md](../PHASE-49.md)

> 이 문서는 당시 조사 기록이다. 생산·물류 정책과 최신 검증 범위는 [Phase 22.5](../PHASE-22.5.md)를 따른다.

[원본](../../07-test-cases/fg-09-inbound-storage.md)의 52개 ID를 [이관표](migration.json)에서 새 ID와 1대1로 연결했다. 원문 행 번호, 시나리오, 우선순위와 해석 메모 7개를 여기서 찾을 수 있다. 원본과 기존 테스트는 그대로 유지한다.

Phase 19에서 경로와 운반 중 재고 검증 3건을 추가해 총 55건이다. [검증 범위와 관측 결과](COVERAGE-REVIEW.md)를 참고한다.

## 작성과 조회

- [cases.json](cases.json)에 목적, 대상, 레벨, 명시된 요구사항, 실행 절차와 binding을 둔다. 요구사항별 전체 충족을 판정하지 않았으므로 PARTIAL로 연결했다. 상위 기능은 요구사항 그래프에서 역추적한다.
- [seeds.json](seeds.json)에서 초기 상태를, [assertions.json](assertions.json)에서 판정 기준을 버전으로 참조한다. [슬롯 시드](../../../apps/web-game/src/dev/harness/seeds/fg09.ts)는 LOG-001의 지형과 배치를 사용한다. 빈 슬롯 두 개의 용량은 각각 4다. 작업자는 움직이지 않으며 명령별 입력은 [검증기](../../../tools/specification/catalog-v2/fg09-run.mjs)의 observe에서 적용한다. 브라우저 시나리오 등록은 하지 않았다.
- WORLD_CHECK는 검증기의 checkId와 expected를 대조한다. MANUAL은 expected 문장을 판정한다. 자동화하지 않은 절차에는 임의의 시드를 연결하지 않았다. 기존 코드 후보는 [Phase 1 조사표](../../../docs/testing/phase-1/fg-09.md)를 참고한다.
- [results.json](results.json)은 실행별 관측값과 판정을 보관한다. READY는 절차가 정의됐다는 의미다. 결과가 없는 binding은 미실행이며, 모든 binding의 모든 판정이 통과해야 TC가 통과한다. [defects.json](defects.json)은 확인된 결함 연결이 없어 비워 두었다.

## 공유 검증

| 공유 Assertion | 사용 TC | 판정 |
| --- | --- | --- |
| TYPED | A01, A07 | 첫 예약 뒤 wood 슬롯, 실물 0, 예약 1건 2개 |
| LIMIT | A02, C05 | 저장과 예약의 순서를 바꿔도 2개 초과 요청은 거부하고 마지막 1개는 허용 |
| PAIR | A03, A05 | 서로 다른 두 haul이 wood 2개씩 예약 |
| UNCHANGED | A04, A06, C06, D03, D04, D05, D06, S07 | 거절 결과와 원래 상태를 명령 전 스냅샷과 비교 |
| COMMITTED | D01, D06 | 저장 2와 예약 해제 동시 반영 |
| BLOCKED | B08, B09 | 창고 예약 실패 시 시설 버퍼 유지, 수동 |
| DEATH | C07, C08, C09 | 사망 위치 회수와 점유 정리 및 총량 유지, 수동 |
| MISMATCH | D02, S04 | 수량 불일치 시 저장 증가 없이 Carry와 예약 유지, 수동 |

52개 TC에 binding 59개, 고유 Assertion 51개다. C01·C02·C07·E07·S04는 buffer와 warehouse를 각각 실행한다. B08·B09는 empty와 partial을 별도 초기 상태에서 실행한다. 예전 원천 직송 결과만으로 이 조건들을 충족했다고 볼 수 없다.

## 재현

프로젝트 루트에서 실행한다.

~~~sh
node tools/specification/catalog-v2/fg09-run.mjs
~~~

원본 행과 요구사항을 대조하고 Phase 2 예시와 합쳐 참조를 검증한다. 매번 새 플레이를 만들어 정순과 역순 결과를 비교한다. 이어서 메모리에서 PAIR 기대값을 깨면 A03·A05만, FULL을 깨면 A03만 실패하는지 확인한다. 이 실험은 기록하지 않는다. 정상 실행을 추가 기록할 때만 명령 끝에 --record를 붙인다. 초기 이관용 fg09-import.mjs는 기존 파일 덮어쓰기를 거부한다.

첫 실행에서 20개 TC의 판정 25개 중 24개가 통과했다. D01의 명령 결과는 통과했으나 이미 획득한 Carry 2의 실제 도착 전후 총량 비교가 남아 NOT_RUN이다. 따라서 19개 통과, 1개 부분 실행, 32개 미실행이다. 별도 실행한 기존 Vitest 세 파일(inbound-reservation, inbound-scenarios, logistics-closure)의 30개 통과는 새 TC 통과 수에 합산하지 않았다.


## Phase 22 생산·물류 정합성

[검증 근거, 미해결 결함과 기획 결정안](../PHASE-22.md) · FG-09 회귀 TC 2개 추가, 소유 TC 57개. 시간 표본 기반 월드에서 traceProduction을 true로 지정하면 checks[checkId](samples, events)로 생산 및 반출 전이를 확인할 수 있다. 독립 진단 두 건은 카탈로그 통과율에 포함되지 않는다.
