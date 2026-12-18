# FriendLanders — 암석·채석장·임업소 개정 Delta

1. 프로젝트 밖에 압축을 푼다. `specifications/`의 전체 파일은 비교용이며, 최신 주민 생활 개정 및 미커밋 변경을 덮어쓰지 않는다.
2. 프로젝트 루트에서 `git apply --check <압축해제경로>/rock-quarry-forestry.patch` 실행. 성공하면 `git apply <압축해제경로>/rock-quarry-forestry.patch`. 충돌 시 강제 적용/덮어쓰기 금지; requirement_changes.json 및 리뷰를 기준으로 해당 행만 수동 병합한다.
3. `specifications/reviews/plan-1.5-rock-quarry-forestry-revision.md`에서 확정/설계 보완안/미결 및 계획 순서를 검토한다. 기존 계획의 세부 일정·시나리오 매핑은 최신 로컬 명세에서 반영한다.
4. Requirements Map, 명세 파서 및 추적성 검사 후 아키텍처→SCN→TC→Seed→구현 순서. 제품 코드는 이번 ZIP에서 변경하지 않는다. 사용자 검증 전 commit/push 금지.

이전 배포 명세 복원본에서만 patch check 및 실제 적용/파일 비교, 기존 F/UR/SR 정의 ID 및 변경 행의 참조 열 보존을 확인했다. 현재 로컬 저장소와 pnpm verify는 미검증이다.
