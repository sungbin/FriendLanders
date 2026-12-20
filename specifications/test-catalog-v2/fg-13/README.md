# FG-13 게임 진행 관리 · 설정 예외

UR-13-016과 SR-13-004만 연결한다. 미션 등 다른 FG-13 항목은 보류다. 기존 기능별 판정의 소유권은 유지한다.

캠페인 2차로 island-1 필수 목표, 임시 2·3 목표, 진행도 패널, 순차 해금, `friendlanders.campaign.v1` 기록을 넣었다. 자동 검증은 `packages/game-core/src/campaign/progress.test.ts`, `apps/web-game/src/application/campaign-goals.test.ts`, `campaign-progress.test.ts`를 본다. 이 카탈로그의 기존 PARTIAL 연결은 그대로 둔다.

설정 질문 26개에 Vitest 43건을 연결했다. Seed와 등록 결함은 없다. 모든 연결은 PARTIAL이다. 그래픽은 표시 모델의 값만 확인한다. [근거 목록](COVERAGE-REVIEW.md)과 [검토 결과](../PHASE-94-99.md)를 참고한다.

프로젝트 루트에서 `node tools/specification/catalog-v2/run.mjs fg-13 --strict`로 재검사한다. 실행 이력 추가는 의도한 경우에만 --record를 쓴다.
