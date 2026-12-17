import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  Vector3,
  type AssetContainer,
  type InstantiatedEntries,
} from '@babylonjs/core';
import {
  loadResidentFigures,
  sampleAppearance,
  disposeResidentFigure,
  type Appearance,
} from '../presentation/models/resident-assets';
import { stockStage, tierVisible } from '../presentation/stock/stock-stage';
import { jobs, worker, logistics, lots, footprint } from './six-plan';
import './showcase-six.css';

const paths = import.meta.glob<string>(
  [
    '../../../../assets/exported/nature/rocks/*/*.glb',
    '../../../../assets/exported/buildings/*/*.glb',
    '../../../../assets/exported/stacks/*/*.glb',
    '../../../../assets/exported/characters/doors/*.glb',
    '../../../../assets/exported/props/*/*.glb',
  ],
  { eager: true, query: '?url', import: 'default' },
);
const urls = new Map(
  Object.entries(paths).map(([p, url]) => [p.split('/').pop()!.slice(0, -4), url]),
);
const modes = [
  '직업과 복장',
  '작업과 도구',
  '운반과 재고',
  '배치와 회전',
  '주택 출입',
  '식사와 수면',
  '적재 단계',
];
const hints = [
  '기본복 → 작업복 → 도구 사용 → 기본복',
  '직업을 선택해 남녀 작업 동작을 비교하세요',
  '벌목소에서 제재소로 원목 2개를 운반합니다',
  '색이 있는 타일이 실제 점유 칸입니다',
  '입장과 퇴장에 맞춰 손잡이와 문이 함께 움직입니다',
  '주민이 식사를 마치면 야외에서 잠이 듭니다',
  '수량과 표시 단계를 비교하세요. 각 품목의 시험 용량은 8개입니다.',
];
const figures = ['man', 'woman', 'child'] as const;
const labels = ['남성', '여성', '아동'];
const pi = Math.PI;
export async function startVillageSix() {
  const app = document.createElement('main');
  app.id = 'village-six';
  document.body.appendChild(app);
  app.innerHTML = `<canvas aria-label="입체 마을 검증 화면"></canvas>
 <header><strong>FriendLanders <small>검증 마을 06</small></strong><nav></nav></header>
 <article><b id="six-title">마을을 준비하고 있습니다</b><div id="six-desc" role="status">모델과 동작을 불러오는 중…</div><div id="six-options"></div></article>
 <footer><div id="six-info"></div><input type="range" aria-label="진행 위치" min="0" max="1000" value="0"><section><button id="six-play">일시정지</button><button id="six-restart">처음부터</button><button id="six-auto">자동 순회 켜짐</button><button id="six-camera">시점 초기화</button><span>드래그 회전 · 휠 확대</span></section></footer>`;
  const el = (id: string) => app.querySelector<HTMLElement>('#six-' + id)!;
  const canvas = app.querySelector('canvas')!,
    slider = app.querySelector('input')!;
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#c5dfdbff');
  const camera = new ArcRotateCamera('view', -pi / 2, 1, 7, Vector3.Zero(), scene);
  camera.attachControl(canvas, true);
  camera.lowerRadiusLimit = 1.65;
  camera.upperRadiusLimit = 32;
  camera.lowerBetaLimit = 0.15;
  camera.upperBetaLimit = 1.49;
  camera.wheelPrecision = 36;
  camera.minZ = 0.025;
  camera.panningSensibility = 0;
  const hemi = new HemisphericLight('sky', new Vector3(0.1, 1, -0.3), scene);
  hemi.intensity = 1.35;
  hemi.groundColor = Color3.FromHexString('#BAB3A8');
  const sun = new DirectionalLight('sun', new Vector3(0.4, -1, 0.6), scene);
  sun.intensity = 1.85;
  const mats = new Map<string, StandardMaterial>();
  function box(
    parent: TransformNode,
    x: number,
    z: number,
    w: number,
    d: number,
    c: string,
    y = 0,
    h = 0.04,
  ) {
    const m = MeshBuilder.CreateBox('tile', { width: w, depth: d, height: h }, scene);
    m.parent = parent;
    m.position.set(x, y - h / 2, z);
    m.isPickable = false;
    if (!mats.has(c)) {
      const mat = new StandardMaterial(c, scene);
      mat.diffuseColor = Color3.FromHexString(c);
      mat.specularColor = Color3.Black();
      mats.set(c, mat);
    }
    m.material = mats.get(c)!;
    return m;
  }
  const ground = new TransformNode('meadow', scene);
  box(ground, 0, 0, 140, 140, '#9cbf7c', -0.051);
  const templates = new Map<string, Promise<AssetContainer>>();
  const actors: TransformNode[] = [];
  const entries: InstantiatedEntries[] = [];
  let stage = new TransformNode('stage', scene),
    mode = 0,
    selection = 0,
    turns = 0,
    position = 0,
    playing = true,
    auto = true,
    ready = false,
    epoch = 0;
  let draw: (t: number) => string = () => '';
  let width = 7,
    focus = 0.6,
    duration = 12;
  function resetCamera() {
    camera.alpha = -pi / 2 + 0.13;
    camera.beta = mode === 3 ? 0.68 : mode === 4 ? 1.24 : 1.12;
    camera.target = new Vector3(0, focus, 0);
    camera.radius = Math.max(
      width * 0.64,
      (width * 1.32 * engine.getRenderHeight()) / engine.getRenderWidth(),
    );
  }
  function actor(x: number, z = 0) {
    const root = new TransformNode('resident-' + actors.length, scene);
    root.parent = stage;
    root.position.set(x, 0, z);
    root.rotation.y = pi;
    actors.push(root);
    return root;
  }
  function stamp(root: TransformNode, a: Appearance, t: number) {
    sampleAppearance(root, a, Math.min(1, Math.max(0, t)));
  }
  function load(n: string) {
    const url = urls.get(n);
    if (!url) throw Error(n + ' 파일 경로 누락');
    if (!templates.has(n))
      templates.set(
        n,
        SceneLoader.LoadAssetContainerAsync('', url, scene).then((c) => {
          for (const g of c.animationGroups) g.stop();
          return c;
        }),
      );
    return templates.get(n)!;
  }
  function place(c: AssetContainer, x: number, z: number, scale = 1, angle = pi) {
    const group = new TransformNode('model', scene);
    group.parent = stage;
    group.position.set(x, 0, z);
    group.scaling.setAll(scale);
    group.rotation.y = angle;
    const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
    entries.push(inst);
    for (const node of inst.rootNodes) {
      node.parent = group;
      node.setEnabled(true);
    }
    for (const g of inst.animationGroups) {
      g.start(true);
      g.pause();
    }
    return { group, inst };
  }
  function options(names: string[], index: number, select: (i: number) => void) {
    el('options').replaceChildren();
    names.forEach((n, i) => {
      const btn = document.createElement('button');
      btn.textContent = n;
      btn.classList.toggle('active', i === index);
      btn.onclick = () => {
        auto = false;
        select(i);
        controls();
      };
      el('options').append(btn);
    });
  }
  function clear() {
    for (const a of actors) disposeResidentFigure(a);
    for (const entry of entries) entry.dispose();
    actors.length = entries.length = 0;
    stage.dispose();
    stage = new TransformNode('stage', scene);
  }
  async function open(next: number, index = 0) {
    const ticket = ++epoch;
    ready = false;
    mode = next;
    selection = index;
    position = 0;
    slider.value = '0';
    clear();
    app.querySelectorAll('nav button').forEach((b, i) => b.classList.toggle('active', i === mode));
    el('title').textContent = modes[mode]!;
    el('desc').textContent = hints[mode]!;
    el('info').textContent = '불러오는 중…';
    el('options').replaceChildren();
    duration = [16, 10, 10, 12, 8, 12, 10][mode]!;
    focus = 0.6;
    const names =
      mode === 6
        ? [
            'log-stack',
            'plank-stack',
            'stone-stack',
            'wheat-stack',
            'carrot-crate',
            'apple-crate',
            'storage',
          ]
        : mode === 2
          ? ['log-stack', 'test-gather', 'test-mill']
          : mode === 3
            ? lots.map((l) => l[0])
            : mode === 4
              ? ['enter-building-', 'exit-building-'].map((p) => p + figures[index])
              : mode === 1
                ? ['simple-facility-construction', 'pine', 'plank', 'field-tilled', 'rock-small']
                : [];
    const models = await Promise.all(names.map(load));
    if (epoch !== ticket) return;
    if (mode === 0) {
      width = 6.4;
      const people = jobs.map((_, i) => actor((i - 2) * 1.24));
      options(
        jobs.map((j) => j[1]),
        -1,
        (i) => go(1, i),
      );
      draw = (t) => {
        people.forEach((a, i) => stamp(a, worker(i, t), (t * 8) % 1));
        return (
          (t < 0.5 ? '남성' : '여성') +
          '  ·  ' +
          (t < 0.1 || t >= 0.94 ? '기본복' : t < 0.2 || t >= 0.9 ? '작업복' : '작업 중') +
          '   /   ' +
          jobs.map((j) => j[1]).join(' · ')
        );
      };
    } else if (mode === 1) {
      width = 3.7;
      options(
        jobs.map((j) => j[1]),
        index,
        (i) => go(1, i),
      );
      const people = [actor(-0.82), actor(0.82)];
      for (const x of [-0.82, 0.82])
        place(models[index]!, x, -0.64, [0.27, 0.17, 0.42, 0.29, 0.46][index]!);
      draw = (t) => {
        people.forEach((a, i) => {
          const state = worker(index, index === 3 && t >= 0.5 ? 0.72 : 0.3);
          state.figure = i === 0 ? 'man' : 'woman';
          stamp(a, state, (t * 5) % 1);
        });
        return (
          jobs[index]![1] +
          '  ·  남성 / 여성  ·  ' +
          (index === 3 ? (t < 0.5 ? '파종' : '수확') : jobs[index]![2])
        );
      };
    } else if (mode === 2) {
      width = 8.4;
      focus = 0.67;
      place(models[1]!, -2.85, 1.04, 0.51);
      place(models[2]!, 2.85, 1.04, 0.51);
      const stacks = [-2.35, 2.35].map((x) =>
        place(models[0]!, x, -0.76, 0.87).group.getDescendants(),
      );
      const a = actor(-1.69, -0.67);
      a.rotation.y = pi / 2;
      draw = (t) => {
        const p = logistics(t);
        const turn = Math.min(1, Math.max(0, (t - 0.08) / 0.085));
        a.rotation.y = pi * (1.5 - turn * turn * (3 - 2 * turn));
        a.position.x = -1.69 + 3.38 * p.progress;
        stamp(
          a,
          {
            figure: index ? 'man' : 'woman',
            outfit: index ? 'builder' : 'lumberjack',
            animation: p.animation,
            heldProp: p.held ? 'log' : null,
          },
          p.frame,
        );
        stacks.forEach((nodes, i) => {
          const level = stockStage(i ? p.target : p.source, 8);
          for (const node of nodes) {
            const m = /^tier-0([1-4])$/.exec(node.name);
            if (m) node.setEnabled(tierVisible(Number(m[1]) as 1 | 2 | 3 | 4, level));
          }
        });
        return (
          '벌목소 ' +
          p.source +
          '/8   →   운반 ' +
          p.held +
          '   →   제재소 ' +
          p.target +
          '/8   ·   ' +
          p.animation +
          '   ·   합계 ' +
          (p.source + p.held + p.target)
        );
      };
      options(['여성 벌목꾼', '남성 건축가'], index, (i) => go(2, i));
    } else if (mode === 6) {
      width = 8.3;
      focus = 0.62;
      const warehouse = place(models[6]!, 0, 1.86, 0.57);
      const stacks = models
        .slice(0, 6)
        .map((c, i) => place(c, (i - 2.5) * 1.18, -0.96).group.getDescendants());
      const labels = ['원목', '판자', '석재', '밀', '당근', '사과'];
      const slots = warehouse.group.getDescendants();
      const tiers = nodesForWarehouse();
      function nodesForWarehouse() {
        return ['log', 'plank', 'stone', 'wheat', 'carrot', 'apple'].map((resource, i) => {
          const slot = slots.find((n) => n.name === 'stored-' + resource);
          if (!slot) throw Error('창고 적재 위치 누락 ' + resource);
          const item = place(models[i]!, 0, 0, 1, 0);
          item.group.parent = slot;
          return item.group.getDescendants();
        });
      }
      options(['비움', '25%', '50%', '75%', '가득 참'], -1, (i) => {
        position = i * 0.25;
        playing = false;
        paint();
        controls();
      });
      let old = -1;
      draw = (t) => {
        const qty = Math.round(t * 8);
        const level = stockStage(qty, 8);
        if (qty !== old) {
          for (const nodes of [...tiers, ...stacks])
            for (const node of nodes) {
              const m = /^tier-0([1-4])$/.exec(node.name);
              if (m) node.setEnabled(tierVisible(Number(m[1]) as 1 | 2 | 3 | 4, level));
            }
          old = qty;
        }
        return labels.join(' · ') + '   /   각 ' + qty + ' / 8   ·   ' + level + '단계';
      };
    } else if (mode === 3) {
      width = 13.5;
      focus = 0.4;
      const pieces = models.map((m, i) => place(m, [-5, -3, 0, 3.2, 6][i]!, 0));
      const grid = new TransformNode('footprints', scene);
      grid.parent = stage;
      let previous = -1;
      let text = '';
      const rotate = (n: number) => {
        turns = n;
        playing = false;
        position = n / 4;
        controls();
        paint();
      };
      options(['0°', '90°', '180°', '270°'], turns, rotate);
      draw = (t) => {
        const q = Math.min(3, Math.floor(t * 4));
        if (q !== previous) {
          turns = q;
          previous = q;
          for (const item of grid.getChildren()) item.dispose();
          const sizes = lots.map(([id, label], i) => {
            const [w, d] = footprint(i, q);
            const pivot = pieces[i]!.group;
            pivot.rotation.y = pi + (q * pi) / 2;
            pivot.position.x = [-5.65, -3.58, -0.68, 2.13, 5.05][i]!;
            for (let x = 0; x < w; x++)
              for (let z = 0; z < d; z++)
                box(
                  grid,
                  pivot.position.x + x - (w - 1) / 2,
                  z - (d - 1) / 2,
                  0.968,
                  0.968,
                  id.startsWith('rock') ? '#eed29a' : '#a4d9c5',
                );
            return label + ' ' + w + '×' + d;
          });
          el('options')
            .querySelectorAll('button')
            .forEach((b, i) => b.classList.toggle('active', i === q));
          text = q * 90 + '°   ·   ' + sizes.join('   /   ');
        }
        return text;
      };
    } else if (mode === 4) {
      width = 4.9;
      focus = 0.98;
      const clips = models.map((m) => place(m, 0, 0.65));
      options(labels, index, (i) => go(4, i));
      draw = (t) => {
        const side = t >= 0.5 ? 1 : 0;
        const u = Math.min(1, (2 * t - side) * 1.2);
        clips.forEach(({ group, inst }, i) => {
          group.setEnabled(i === side);
          if (i === side)
            for (const g of inst.animationGroups) g.goToFrame(g.from + (g.to - g.from) * u);
        });
        return (
          labels[index] +
          '  ·  ' +
          (side ? '퇴장' : '입장') +
          '  ·  ' +
          (1 + Math.round(u * 79)) +
          ' / 80 프레임'
        );
      };
    } else {
      width = 5.1;
      focus = 0.39;
      const people = figures.map((_, i) => actor((i - 1) * 1.56));
      draw = (t) => {
        people.forEach((a, i) => {
          const eating = t < 1 / 3 && i !== 2;
          a.rotation.y = eating ? pi : pi * 0.73;
          stamp(
            a,
            {
              figure: figures[i]!,
              outfit: eating ? 'farmer' : null,
              heldProp: eating ? 'berries' : null,
              animation: eating ? 'eat-berry' : t < 1 / 3 ? 'idle' : 'outdoor-sleep',
            },
            (t * 3) % 1,
          );
        });
        return t < 1 / 3 ? '성인 식사 · 아동 대기' : '남성 · 여성 · 아동   /   야외 수면과 호흡';
      };
    }
    for (let i = -8; i <= 8; i++)
      for (let j = -3; j <= 3; j++)
        box(stage, i, j, 0.998, 0.998, (i + j) % 2 ? '#a2c582' : '#a8c989', -0.012);
    resetCamera();
    ready = true;
    paint();
  }
  function paint() {
    if (!ready) return;
    el('info').textContent = draw(position);
    slider.value = String(Math.round(position * 1000));
  }
  function failure(e: unknown) {
    ready = false;
    console.error(e);
    el('info').textContent = '검증 중단 · ' + String(e);
  }
  function go(i: number, j = 0) {
    open(i, j).catch(failure);
  }
  function controls() {
    el('play').textContent = playing ? '일시정지' : '재생';
    el('auto').textContent = '자동 순회 ' + (auto ? '켜짐' : '꺼짐');
  }
  modes.forEach((name, i) => {
    const b = document.createElement('button');
    b.textContent = i + 1 + ' ' + name;
    b.onclick = () => {
      auto = false;
      playing = true;
      controls();
      go(i);
    };
    app.querySelector('nav')!.append(b);
  });
  el('play').onclick = () => {
    playing = !playing;
    controls();
  };
  el('auto').onclick = () => {
    auto = !auto;
    playing = true;
    controls();
  };
  el('camera').onclick = resetCamera;
  el('restart').onclick = () => {
    position = 0;
    paint();
  };
  slider.oninput = () => {
    playing = false;
    position = Number(slider.value) / 1000;
    paint();
    controls();
  };
  window.addEventListener('resize', () => {
    engine.resize();
    resetCamera();
  });
  try {
    await loadResidentFigures(scene);
    await open(0);
    engine.runRenderLoop(() => {
      if (ready && playing) {
        position += Math.min(engine.getDeltaTime(), 100) / 1000 / duration;
        if (position >= 1) {
          position = 0;
          if (auto) {
            if ((mode === 1 && selection < 4) || (mode === 4 && selection < 2))
              go(mode, selection + 1);
            else go((mode + 1) % modes.length);
          }
        }
        try {
          paint();
        } catch (e) {
          failure(e);
        }
      }
      scene.render();
    });
  } catch (e) {
    failure(e);
  }
}
