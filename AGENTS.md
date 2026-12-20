# FriendLanders 개발 안내

- 새 직업이나 생산 체계를 추가할 때 [직업 구현 프롬프트](docs/guides/PROFESSION_PROMPT.md)와 [공통 게임 디자인 규칙](docs/GAME_DESIGN_RULES.md)을 먼저 읽는다. 단일 수치나 외형 수정은 해당 가이드로 바로 간다.
- 구조와 책임은 docs/ARCHITECTURE.md에서 확인한다. 작업에 해당하는 docs/guides 문서와 실제 예제부터 읽는다.
- 수치 변경은 BALANCE, 직업은 ADD_PROFESSION, 시설은 ADD_BUILDING, 자원은 ADD_RESOURCE, 생산은 ADD_RECIPE, 새 동작은 ADD_ACTION, 외형은 ADD_ANIMATION을 참고한다.
- 게임 규칙은 packages/game-core, 마을 설정은 packages/game-content, 화면은 apps/web-game/src/presentation에서 관리한다. 새 플레이 조합은 application/town.ts가 담당한다.
- 관련 테스트는 pnpm exec vitest run <파일 경로>로 실행한다. 통합 검사는 pnpm verify다. 기존 실패와 신규 실패를 구분한다.
- 변경한 진입점과 명령은 해당 가이드에도 반영한다. 사양은 specifications, 검증 시나리오는 specifications/test-catalog-v2에서 찾는다.
- 플레이 맵 생성·크기 변경·스테이지별 지형 설정은 [맵 추가 가이드](docs/guides/ADD_MAP.md)를 먼저 읽는다. 목표·클리어·해금은 [캠페인 가이드](docs/guides/CAMPAIGN.md)를 본다. [캠페인 구현 계획](docs/CAMPAIGN_PLAN.md)에서 단계별 작업 범위와 검증 기준을 확인한다.
- 마을 통계, 행복도, 건강, 출산 배율은 [행복도·건강 가이드](docs/guides/HAPPINESS.md)를 본다.
