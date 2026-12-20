# 마을 실행 경로
기준 커밋 01c18e1. 기존 설계는 specifications/06-architecture/architecture-overview.md 참조.
마을 설정 → application/town.ts → StageDefinition → createPlay → work/frame.ts → GameSession 조회 → presentation. 역방향 입력은 GameSession 명령을 거친다.
work/frame.ts의 운반, 건설, 생산, 농업, 임업, 복구, 묘목 순서를 유지한다. station.ts의 기록은 중복 배정을 막고 기존 산업별 진행 코드가 시간을 쓴다. executor.ts가 같은 단위를 다시 실행하면 안 된다.
기준 검증은 tests/production-batch.test.ts, tests/village-continuity.test.ts, tests/profession-scale.test.ts를 함께 실행한다. 예약은 실물 재고에 합산하지 않는다.
