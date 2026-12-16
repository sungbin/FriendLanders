# System Requirements — P0.2.9 (MVP Baseline 동기화)

Status: Draft / CAT-01~03 MVP 및 CORE 초안. UR 및 F 정의는 원본 문서에 유지한다.

| 범위                                                                | 작성 현황                                |  SR |
| ------------------------------------------------------------------- | ---------------------------------------- | --: |
| [CAT-02 — 인게임 기반 기능](cat-02-system-requirements.md)          | FG-01, 02, 14, 16 CORE 초안 작성         |  16 |
| [CAT-03 — 핵심 도시 운영](cat-03-operations-system-requirements.md) | FG-03, 04, 06, 07, 08, 09 CORE 초안 작성 |  45 |
| [CAT-03 — 주민 시뮬레이션](cat-03-residents-system-requirements.md) | FG-05, 10, 11 CORE 초안 작성             |  22 |
| [CAT-03 — 정책 및 포고](cat-03-governance-system-requirements.md)   | FG-12 CORE 초안 작성                     |  10 |
| [CAT-03 — 영웅](cat-03-heroes-system-requirements.md)               | FG-17 CORE 초안 작성                     |  11 |
| [CAT-01 — 게임 진행 및 상태](cat-01-system-requirements.md)         | FG-13, 15 MVP 초안 작성                  |  13 |
| FG-18, 19                                                           | MVP 제외                                 |   0 |

- P0.2.6에서 FG-05/10/11의 CORE UR을 대상으로 주민 시뮬레이션 SR 초안을 추가했다. P0.2.7에서는 FG-12/17의 CORE UR을 대상으로 정책·영웅 SR 초안을 추가하고, 기존 FG-05/06의 영웅 연계 문구를 정합성 갱신했다. DEFERRED UR은 해당 기능을 구체화할 때 다룬다.
- P0.2.7 당시 전체 활성 SR은 92개이며 UR–SR 연결은 247개였다. P0.2.7 신규분은 SR 20개와 연결 31개이며, 기존 SR에 추가한 교차 FG 연결 4개를 포함해 총 35개 연결을 추가했다. FG-12/17의 CORE UR 46개는 기존 SR과 신규 SR을 통해 모두 연결했다.
- SR 연결률은 참조 관계 유무만 측정하며 의미적 충족이나 구현 완료를 뜻하지 않는다. 다른 FG의 UR 연결은 부분 구체화일 수 있다.
- 개별 요구사항의 직접 사용(DIRECT) 판단은 근거와 함께 기록한다. 단순히 연결률을 높이기 위해 SR을 추가하지 않는다.
- FG별 검토 상태는 draft 유지한다. 문구와 의미 관계는 선택적 품질 검토에서 확인한다.

- P0.2.9 동기화 후 활성 SR은 106개, UR–SR 연결은 285개, CORE UR 연결은 229/232개이다. 미연결 CORE 3개는 MVP-OUT인 UR-13-001/014/015다. 영웅 플레이 중 획득·도시 소속 고정과 주민·식량·주거 규칙을 원본 UR/SR에 반영했다. [MVP 기준선](../reviews/p0.2.9-mvp-baseline.md)은 활성 UR 275개를 MVP-IN 223, MVP-OUT 49, MVP-REVIEW 3으로 분류한다.
- 입고 일관성 결정 반영 후 활성 SR은 117개다. 핵심 도시 운영 파일은 SR-09-011~017을 포함해 45개다. 이 수치는 구현 검증 완료를 뜻하지 않는다. 최신 연결 수는 generated/traceability.json을 따른다.
