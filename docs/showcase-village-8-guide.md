# FriendLanders 시나리오 만들기 | showcaseVillage=8

8번은 **시간을 직접 움직여 볼 수 있는 개발용 3D 무대**다. TypeScript 함수가 현재 시각의 상태를 계산하고 Babylon.js가 모델과 동작을 보여 준다. JSON이나 저장 파일을 편집할 필요가 없다. 예를 들어 45초로 이동하면 그 앞의 45초를 재생하지 않아도 첫 나무가 심어진다.

이 방식은 모델 크기, 운반 동작, 재고 표시, 성장 전환을 반복 비교할 때 유용하다. 실제 게임의 일꾼 AI가 같은 결정을 내리는지 확인하려면 별도로 게임 시뮬레이션을 테스트해야 한다. 8번은 `startGame()`을 거치지 않는다.

## 1. 먼저 화면과 코드를 연결해 보기

프로젝트 루트에서 PowerShell로 실행한다.

```powershell
Set-Location C:\Projects\FriendLanders
pnpm dev
```

터미널에 나온 Local 주소 끝에 `?showcaseVillage=8`을 붙인다. 기본 포트라면 [8번 열기](http://localhost:5173/?showcaseVillage=8). 개발 서버에서만 동작한다.

1. 처음 열린 **9 전체 순환**에서 슬라이더를 34초로 옮긴다. 재생이 멈추고 첫 묘상이 비며 작업자가 묘목을 든다.
2. 45초로 옮기면 첫 식재가 끝난다. 60초와 105초에는 같은 자리의 나무가 한 단계씩 자란다.
3. 34초로 되돌려 같은 상태가 복원되는지 본다. 동작을 천천히 볼 때는 1×, 전체 흐름은 2×·5×·10×를 쓴다.

**주소의 8, 코드의 `mode = 8`, 화면의 9는 구분하자.** 주소는 어떤 프로그램을 열지 정한다. 그 안에서 `open(8)`은 배열의 아홉 번째 항목을 연다. 버튼에는 `i + 1`이 표시된다.

## 2. 무엇을 고치려면 어디로 가나

| 파일 | 찾아볼 이름 | 담당하는 일 |
|---|---|---|
| [main.ts](../apps/web-game/src/main.ts) | `boot`, `startVillageEight` | 개발 환경에서 URL을 읽고 전용 화면을 불러온 뒤 반환 |
| [eight-plan.ts](../apps/web-game/src/dev/eight-plan.ts) | `modes`, `field`, `quarry` | 메뉴별 시간 범위, 나무 성장, 운반, 수량 계산 |
| [showcase-eight.ts](../apps/web-game/src/dev/showcase-eight.ts) | `model`, `beds`, `paint`, `resetCamera`, `open` | GLB 로딩, 배치, 작업자 자세, 카메라, 버튼, 재생 |
| [showcase-eight.css](../apps/web-game/src/dev/showcase-eight.css) | `#village-eight` | 화면 배치, 버튼, 정보창과 슬라이더 스타일 |
| [eight-plan.test.ts](../apps/web-game/src/dev/eight-plan.test.ts) | `expect` | 특정 초의 상태와 수량 규칙을 Vitest로 검증 |
| [stock-stage.ts](../apps/web-game/src/presentation/stock/stock-stage.ts) | `stockStage` | 재고 수량을 표시할 더미 단계로 변환 |
| [내보낸 모델](../assets/exported/) | `production`, `props`, `buildings`, `stacks` | 화면에서 직접 읽는 GLB |

처음에는 `eight-plan.ts`와 `showcase-eight.ts`를 나란히 열고 `field`의 반환값 `tree`가 `paint()`에서 어떤 모델을 켜는지 따라가면 된다.

## 3. 설계 파일 읽는 법

`modes`의 한 줄은 `[버튼 이름, 시작 초, 종료 초]`다. 자동 재생은 종료 시각에 도달하면 시작으로 돌아간다. 시간이 0부터 시작하지 않는 메뉴도 있다.

| 내부 번호 | 화면 메뉴 | 초 | 관찰 대상 |
|---:|---|---:|---|
| 0 | 1 채석 | 0–18 | 채석 동작 |
| 1 | 2 적재 | 0–17 | 재고 더미의 높이 |
| 2 | 3 석재 운반 | 16–28 | 집기부터 입고까지 |
| 3 | 4 묘상 비교 | 0–20 | 여섯 묘상의 나이를 고정해 비교 |
| 4 | 5 파종과 발아 | 0–49 | 수거 없이 발아 관찰 |
| 5 | 6 묘목 운반 | 33–39 | 선택한 묘목 들기와 이동 |
| 6 | 7 식재 | 38–46 | 구덩이와 식재 |
| 7 | 8 숲 성장 | 45–106 | 선택한 나무 한 그루 성장 |
| 8 | 9 전체 순환 | 0–187 | 채석과 여섯 묘상의 전체 흐름 |
| 9 | 10 예외 복구 | 0–52 | 4초부터 8초 전까지 작업 중단, 22초에 창고 비움, 묘목 수거 보류 |

### 묘상 한 칸의 시간표

`field(t, mode, selected)`는 여섯 칸의 상태 배열을 돌려준다. `t`는 초, `selected`는 0부터 5까지의 칸 번호다. 파종 시각 `seeds`는 3·6·9·12·15·18초다. 작업 시작 기준 `harvest(i)`는 `33 + 16 * i`다. 내부 모드 5–7에서는 선택 번호에 16초를 곱해 시각을 보정한다. 그래서 어느 칸을 선택해도 같은 슬라이더 구간에서 해당 동작을 본다.

| 전체 순환의 첫 칸 | 코드에서 보는 상태 |
|---|---|
| 3 / 13 / 33초 | `bed`가 1 파종 → 2 새싹 → 3 준비 완료 |
| 34초 | `bed = 0`, `held = true` |
| 38초 | `waiting = true`, `hole = true` |
| 41초 | 다시 `held = true` |
| 43초 | 손에서 놓고 구덩이는 유지 |
| 45 / 60 / 105초 | `tree`가 1 어린나무 → 2 성장 중 → 3 성목 |
| 185초 | 마지막 칸도 성목. 186초에서 여섯 그루를 함께 확인 |

`age`는 파종 후, `work`는 작업 시작 후, `planted`는 식재 후 경과 초다. `tree = 0`은 나무가 없는 상태다. 화면은 `s.tree === k + 1`인 모델만 켠다. 묘상은 빈 묘상 모델도 있어서 `s.bed === k`를 사용한다.

### 채석과 운반

`quarry(t, mode)`는 생산량 `made`, 채석장 재고 `stock`, 운반 중 `held`, 누적 입고 `delivered`, 창고 현재량 `warehouse`를 계산한다. 전체 순환에서는 2초마다 하나씩 최대 8개를 생산한다. 16초부터 12초마다 한 차례 운반하며 첫 운반은 17초에 들고 23초에 입고한다.

핵심 검증식은 `stock + held + delivered === made`다. 예외 복구의 창고에는 기존 물량이 있으므로 `warehouse`와 `delivered`를 구분한다.

## 4. 실습 | 8번을 보존하고 11번 만들기

현재 코드에서 9번과 10번은 이미 사용 중이다. 아래는 11번을 예로 든다. 작업 전 `main.ts`에서 그 번호가 여전히 비어 있는지 확인한다.

### A. 네 파일 복사

프로젝트 루트에서 실행한다. 대상 파일이 있으면 복사 전에 멈춘다.

```powershell
$dir = 'apps/web-game/src/dev'
$files = 'eight-plan.ts','eight-plan.test.ts','showcase-eight.ts','showcase-eight.css'
foreach ($name in $files) {
  $dest = Join-Path $dir ($name.Replace('eight','eleven'))
  if (Test-Path -LiteralPath $dest) { throw "이미 존재함 $dest" }
}
foreach ($name in $files) {
  Copy-Item -LiteralPath (Join-Path $dir $name) -Destination (Join-Path $dir ($name.Replace('eight','eleven')))
}
```

**복사본 안에서만** 아래 문자열을 바꾼다. 대소문자를 구분하고 `eight` 전체를 일괄 치환하지 않는다. `height`와 `getRenderHeight` 같은 이름도 손상될 수 있다.

| 파일 | 기존 → 변경 |
|---|---|
| `showcase-eleven.ts` | `startVillageEight` → `startVillageEleven`, `./eight-plan` → `./eleven-plan`, `./showcase-eight.css` → `./showcase-eleven.css` |
| 같은 TS와 새 CSS | `village-eight` → `village-eleven`, `eight-` → `eleven-`. HTML의 id와 `el()`의 선택자를 함께 확인 |
| 같은 TS의 헤더 | `생산 검증 08` → `수종 비교 11` |
| `eleven-plan.test.ts` | `./eight-plan` → `./eleven-plan` |
| `eleven-plan.ts` | 첫 실행은 그대로 둔다 |

숫자 8을 11로 일괄 치환하지 않는다. `open(8)`과 창고 용량 8은 주소와 무관하다.

### B. 주소 연결

`main.ts`의 `boot()` 안에서 개발 환경 검사 직후, 기존 8번 조건 바로 위에 넣는다.

```ts
if (new URLSearchParams(location.search).get('showcaseVillage') === '11') {
  const { startVillageEleven } = await import('./dev/showcase-eleven');
  await startVillageEleven();
  return;
}
```

[11번 열기](http://localhost:5173/?showcaseVillage=11). 헤더가 바뀌고 기존 장면이 재생되면 연결 성공이다. 다른 시나리오용 `resolveScenario`나 일반 게임의 스테이지 선택부를 수정할 필요가 없다.

### C. 성목을 체리·소나무·자작나무로 비교하기

`showcase-eleven.ts` 위쪽 `import.meta.glob` 배열에서 기존 `pine.glb` 줄을 유지하고 아래 두 줄을 추가한다. 이 화면은 전용 목록을 사용하므로 일반 게임의 모델 등록만으로는 로드되지 않는다.

```ts
'../../../../assets/exported/props/fruit-ripe/fruit-ripe.glb',
'../../../../assets/exported/props/birch/birch.glb',
```

`const beds = Array.from` 안의 `const stages = ...` 한 줄을 다음 두 줄로 교체한다.

```ts
const mature = ['fruit-ripe', 'pine', 'birch'][i % 3]!;
const stages = ['plant-young', 'plant-growing', mature].map((n) => model(n, tree).node);
```

**9 전체 순환 → 186초**에서 두 줄에 세 종류가 반복되면 성공이다. 이 실습은 성목 외형만 비교한다. 초기 두 성장 단계는 공통이고 체리 수확 기능은 추가하지 않는다. 기존 `0.75` 배율은 모델별 실제 높이를 같게 맞추지 않으므로 크기도 함께 살핀다.

## 5. 다음 시나리오를 설계할 때

먼저 종이에 ‘몇 초에 무엇이 어디에 있어야 하는가’를 적는다. 예를 들어 2초에 집고 6초에 내려놓는 실험은 아래 정도면 된다. 다음 코드는 새 설계 파일에 넣을 수 있는 독립 예시다.

```ts
export function delivery(t: number) {
  return {
    atSource: t < 2,
    held: t >= 2 && t < 6,
    atDestination: t >= 6,
    progress: Math.max(0, Math.min(1, (t - 2) / 4)),
  };
}
```

`paint()`에서 `delivery(time)`을 호출해 세 위치의 모델을 각각 `setEnabled`로 켜고, 이동은 `mix(출발점, 도착점, progress)`로 계산한다. 이전 프레임에 수량을 더하는 방식은 슬라이더를 뒤로 옮길 때 복구하기 어렵다. 테스트에서는 1.99초, 2초, 5.99초, 6초에 세 위치 중 하나만 참인지 확인한다.

### 화면 수정 시 자주 놓치는 연결

- **메뉴 추가** · `modes` 순서가 동작과 연결돼 있다. 중간에 끼워 넣으면 번호가 밀린다. 끝에 추가해도 `resetCamera()`의 `width` 배열, `mode >= 8` 같은 조건, `options()`, `paint()`의 설명과 인원 표시를 함께 검토한다. 종료 초는 시작 초보다 커야 한다.
- **시간 변경** · 작업 간격 16초가 `harvest`, `field`의 보정, 화면의 작업자 선택과 이동에 각각 들어 있다. 성장 시간 15·60초를 바꿀 때도 `treeStage`와 `paint`의 크기 보간을 함께 맞춘다.
- **배치 변경** · `vec(x, z, y = 0)`의 두 번째 인수는 바닥의 깊이, 세 번째는 높이다. `model`은 확장자를 뺀 파일명으로 찾는다. 서로 다른 폴더의 같은 파일명은 충돌할 수 있다.
- **검증 중단** · `Missing birch`라면 GLB 경로와 이름을 확인한다. `forestry-nursery / bed-0`이라면 모델 내부의 위치 기준 노드가 없는 것이다. 묘상은 `bed-0`부터 `bed-5`, 채석장은 `output-stone`과 `pickup-point`, 창고는 `stored-stone`을 쓴다.

## 6. 완료 확인

```powershell
# 기존 8번
pnpm exec vitest run apps/web-game/src/dev/eight-plan.test.ts
# 11번 복사 후
pnpm exec vitest run apps/web-game/src/dev/eleven-plan.test.ts
pnpm --filter web-game exec tsc --noEmit
```

기존 테스트 네 개는 성장 경계, 묘목 이동, 석재 보존과 용량, 중단 후 복구를 확인한다. GLB와 카메라는 브라우저에서 따로 확인한다. 8번과 11번을 각각 열고 일시정지, 역방향 탐색, 처음부터, 시점 초기화, 반복 재생을 점검한다.

