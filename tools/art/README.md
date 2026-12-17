# FriendLanders 에셋 작업 공간

3D 캐릭터와 시설은 게임 앱 밖에서 만듭니다. 게임은 아직 이 파일을 읽지 않습니다.

제작 프로그램은 Blender이고, 공통 배포 형식은 glTF 2.0 바이너리(`.glb`)입니다.
Blender는 한 번 설치한 것을 그대로 씁니다. 이 작업 공간은 Blender, 별도 Python,
`bpy`, Blender MCP, 외부 모델링 서비스를 설치하지 않습니다.

## 환경 변수

`BLENDER_EXE`는 선택입니다. 설정했다면 `blender.exe`의 전체 경로여야 합니다.
설정하지 않으면 `tools/art/run-blender.ps1`이 PATH의 `blender`를 찾고, 그다음
`Blender Foundation` 설치 폴더를 찾습니다. 설치 경로는 소스에 고정하지 않습니다.

## 명령

저장소 루트에서 실행합니다.

```powershell
pnpm art:check
pnpm art:smoke
pnpm art:open adult-male
pnpm art:preview adult-male
```

`art:check`는 Blender 버전을 출력하고, 포함된 Python이 `bpy`와 glTF 가져오기·내보내기를 사용할 수 있는지 확인합니다.

`art:smoke`는 임시 큐브, 구체, 정면 마커를 만듭니다. `.blend`, `.glb`, 미리보기 PNG 세 장, JSON 보고서를 저장합니다. 다시 실행하면 이 스모크 파일만 다시 만듭니다. 스모크 테스트가 만들지 않은 `.blend`는 덮어쓰지 않습니다.

`art:open`은 `assets/source/characters/base/<id>/<id>.blend`를 Blender GUI에서 엽니다. 인자로 `adult-male`을 넘기거나, 그 `.blend` 경로를 넘겨도 됩니다. 실행 파일은 `art:check`와 같이 `BLENDER_EXE`, PATH, 설치 폴더 순서로 찾습니다.

`art:preview`는 `tools/art/output/<id>`를 Windows 탐색기에서 엽니다. `<id>`는 `adult-female`, `child`처럼 같은 경로로 추가되는 캐릭터에도 그대로 씁니다. 두 명령 모두 모델을 다시 만들지 않습니다.

`pnpm verify`는 이 명령을 실행하지 않으며 Blender를 요구하지 않습니다.

## Blender에서 결과 보기

성인 남자 원본은 `pnpm art:open adult-male`로 엽니다. 파일을 열면 오버레이, 격자, 좌표축, 카메라·조명 보조선이 꺼져 있고, Material Preview의 정면 직교 시점으로 캐릭터가 화면 중앙에 보입니다. 아무것도 선택되어 있지 않습니다. 메시는 `Character` 컬렉션에 있고, 카메라·조명·검토용 바닥은 `Review` 컬렉션에 있습니다. 렌더용 카메라와 조명은 삭제하지 않습니다. 검토용 오브젝트는 게임용 `.glb`에 넣지 않습니다.

미리보기 PNG는 `pnpm art:preview adult-male`로 폴더를 엽니다.

스모크 테스트 결과를 직접 볼 때는 다음을 따릅니다.

1. Blender GUI에서 `tools/art/output/smoke/art-smoke.blend`를 엽니다.
2. Numpad 1이 정면입니다. 빨간 마커가 주황 큐브 앞에 있고, 파란 구체는 오른쪽에 있습니다.
3. Numpad 3은 오른쪽 측면, Numpad 7은 위입니다. 사선은 뷰를 돌리거나 `ObliqueCamera`를 선택한 뒤 Numpad 0을 누릅니다.
4. `tools/art/output/smoke/art-smoke.glb`를 glTF 뷰어에서 확인합니다.
5. 렌더 결과와 비교합니다.
   - `tools/art/output/smoke/art-smoke-front.png`
   - `tools/art/output/smoke/art-smoke-side.png`
   - `tools/art/output/smoke/art-smoke-oblique.png`

이 모델은 주민이 아니고 웹 게임에 연결되어 있지 않습니다.

## 저장 위치

| 경로                         | 역할                                 |
| ---------------------------- | ------------------------------------ |
| `assets/source/characters`   | Blender 원본                         |
| `assets/exported/characters` | 엔진과 무관한 `.glb` 배포본          |
| `assets/references`          | 참고 이미지                          |
| `tools/art/output/smoke`     | 스모크 테스트가 생성한 파일          |
| `apps/web-game`              | 게임 전용. 제작 원본을 두지 않습니다 |

검토가 끝난 `.glb`를 게임에 넣는 일은 다음 단계입니다. `@babylonjs/loaders`는 아직 설치하지 않았습니다. 게임이 `.glb`를 실제로 읽을 때 추가합니다.

## 나중에 캐릭터를 시작할 때

직업별 캐릭터부터 만들지 않습니다. 예정 순서는 성인 남자, 성인 여자, 어린이, 노인, 공통 뼈대와 애니메이션, 직업별 복장과 도구, 게임 연동입니다.

시작할 때는 다음만 합니다.

1. `assets/source/characters/base/<id>/<id>.blend`를 만듭니다.
2. 단위, 축, 원점, 재질은 `tools/art/ART-BIBLE.md`를 따릅니다.
3. `assets/exported/characters/<id>/<id>.glb`로 내보냅니다.
4. 게임 안의 자리표시 캐릭터는 연동 단계까지 바꾸지 않습니다.

색, 신체 비율, 폴리곤 수, 텍스처 크기, 뼈대 개수는 정하지 않았습니다.
