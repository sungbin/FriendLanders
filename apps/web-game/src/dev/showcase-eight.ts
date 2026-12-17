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
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { field, quarry, modes, clamp } from './eight-plan';
import { stockStage } from '../presentation/stock/stock-stage';
import './showcase-eight.css';
const assets = import.meta.glob<string>(
  [
    '../../../../assets/exported/production/*.glb',
    '../../../../assets/exported/buildings/quarry/quarry.glb',
    '../../../../assets/exported/buildings/storage/storage.glb',
    '../../../../assets/exported/stacks/stone-stack/stone-stack.glb',
    '../../../../assets/exported/nature/rocks/rock-small/rock-small.glb',
    '../../../../assets/exported/props/pine/pine.glb',
  ],
  { eager: true, query: '?url', import: 'default' },
);
const pi = Math.PI;
export async function startVillageEight() {
  const app = document.createElement('main');
  app.id = 'village-eight';
  document.body.appendChild(app);
  app.innerHTML = `<canvas aria-label="채석장과 묘목 생산 시험"></canvas><header><strong>FriendLanders <small>생산 검증 08</small></strong><nav></nav></header>
<article><b id="eight-title">모델을 불러오는 중…</b><div id="eight-desc"></div><div id="eight-options"></div><div id="eight-beds"></div></article>
<footer><div id="eight-info" role="status"></div><input type="range" aria-label="실제 경과 초" step="0.01" min="0" value="0"><section><button id="eight-play">일시정지</button><button id="eight-reset">처음부터</button><button id="eight-camera">시점 초기화</button><span>드래그 회전 · 휠 확대</span></section></footer>`;
  const el = (s: string) => app.querySelector<HTMLElement>('#eight-' + s)!;
  const slider = app.querySelector('input')!,
    canvas = app.querySelector('canvas')!;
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

  for (const m of mats.values()) {
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString('#9DBC77');
  }
  for (let x = -8; x <= 8; x++)
    for (let z = -4; z <= 3; z++) {
      const tile = box(ground, x, z, 0.998, 0.998, (x + z) % 2 ? '#AAC885' : '#A6C381', -0.014);
      const mat = tile.material as StandardMaterial;
      mat.disableLighting = true;
      mat.emissiveColor = mat.diffuseColor;
    }
  for (let x = -5; x <= 0; x++) box(ground, x, -0.89, 1.01, 0.55, '#C9AB7B', -0.008);
  const sand = mats.get('#C9AB7B')!;
  sand.disableLighting = true;
  sand.emissiveColor = sand.diffuseColor;
  try {
    const models = new Map<string, AssetContainer>();
    await Promise.all(
      Object.entries(assets).map(async ([path, url]) => {
        const c = await SceneLoader.LoadAssetContainerAsync('', url, scene);
        c.animationGroups.forEach((g) => g.stop());
        models.set(path.split('/').pop()!.slice(0, -4), c);
      }),
    );
    const vec = (x: number, z: number, y = 0) => new Vector3(x, y, z);
    function model(name: string, pos = Vector3.Zero(), scale = 1) {
      const c = models.get(name);
      if (!c) throw Error('Missing ' + name);
      const node = new TransformNode(name + '-root', scene);
      node.position.copyFrom(pos);
      node.scaling.setAll(scale);
      node.rotation.y = pi;
      const copy = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
      for (const n of copy.rootNodes) {
        n.parent = node;
        n.setEnabled(true);
      }
      const parts = node.getChildTransformNodes(false);
      function socket(id: string) {
        const part = parts.find((n) => n.name === id);
        if (!part) throw Error(name + ' / ' + id);
        return part;
      }
      return { node, socket, groups: copy.animationGroups, parts };
    }
    const point = (n: TransformNode) => n.computeWorldMatrix(true).getTranslation();
    const mine = model('quarry', vec(-5.3, 1), 1.28);
    const store = model('storage', vec(-2.45, 1), 0.56);
    const office = model('forestry-nursery', vec(0.42, 1));
    const rock = model('rock-small', vec(-5.92, -0.62), 0.6);
    function stack(slot: TransformNode, scale: number) {
      const pile = model('stone-stack', point(slot), scale);
      const tiers = [1, 2, 3, 4].map((i) => pile.socket('tier-0' + i));
      return (amount: number) =>
        tiers.forEach((tier, i) => tier.setEnabled(i < stockStage(amount, 8)));
    }
    const stock = stack(mine.socket('output-stone'), 0.45),
      warehouse = stack(store.socket('stored-stone'), 0.55);
    const pickup = point(mine.socket('pickup-point'));
    pickup.z -= 0.22;
    pickup.y = 0;
    const drop = point(store.socket('stored-stone'));
    drop.z = -0.12;
    drop.y = 0;
    const beds = Array.from({ length: 6 }, (_, i) => {
      const pos = point(office.socket('bed-' + i));
      const plants = ['bed-empty', 'bed-seeded', 'bed-sprout', 'bed-ready'].map(
        (n) => model(n, pos, 0.94).node,
      );
      const tree = vec(2.25 + (i % 3) * 1.98, i < 3 ? 0.45 : -1.72);
      const stages = ['plant-young', 'plant-growing', 'pine'].map((n) => model(n, tree).node);
      return {
        pos,
        plants,
        tree,
        stages,
        hole: model('plant-hole', tree).node,
        ball: model('root-ball', tree).node,
      };
    });
    let mode = 8,
      gender = 0,
      selected = 0,
      time = 0,
      speed = 1,
      playing = true;
    const stone = model('stone-load').node,
      pick = model('pickaxe').node,
      spade = model('spade').node,
      bag = model('seed-bag').node,
      ball = model('root-ball').node;
    const mix = (a: Vector3, b: Vector3, t: number) => Vector3.Lerp(a, b, clamp(t));
    function worker(name: string) {
      const { node, socket, groups } = model(name);
      const left = socket('grip-L'),
        right = socket('grip-R');
      let active: (typeof groups)[number] | undefined;
      return {
        node,
        pose(pos: Vector3, look: Vector3, clip: string, phase: number, prop?: TransformNode) {
          node.position.copyFrom(pos);
          node.rotation.y = Math.atan2(look.x - pos.x, look.z - pos.z);
          const g = groups.find((g) => g.name.split(/[|:/]/).pop() === clip);
          if (!g) throw Error(name + ' / ' + clip);
          if (active !== g) {
            active?.stop();
            g.start(true);
            g.pause();
            active = g;
          }
          g.goToFrame(g.from + (g.to - g.from) * clamp(phase));
          if (prop) {
            prop.setEnabled(true);
            const a = point(left),
              b = point(right);
            prop.position.copyFrom(
              prop === bag ? a : prop === pick || prop === spade ? b : mix(a, b, 0.5),
            );
            prop.rotation.y = node.rotation.y;
            prop.rotation.x =
              prop === pick
                ? -0.65 + 1.55 * Math.cos(phase * 2 * pi)
                : prop === spade
                  ? -0.5 + 0.6 * Math.sin(phase * pi * 2)
                  : 0;
          }
        },
      };
    }
    const miners = ['man', 'woman'].map((g) => worker('quarry-worker-' + g));
    const planters = ['man', 'woman'].map((g) => worker('forester-' + g));
    const labels = ['빈자리', '파종', '성장 중', '이식 가능'];
    const approach = (i: number) => {
      const v = beds[i]!.pos.clone();
      v.x += i < 3 ? 0.39 : -0.39;
      v.y = 0.1;
      return v;
    };
    const target = (i: number) => beds[i]!.tree.add(vec(0, -0.41));
    function path(i: number, t: number) {
      const start = approach(i),
        end = target(i),
        gate = vec(0.3, -0.83),
        corner = vec(end.x, -0.83);
      const a = Vector3.Distance(start, gate),
        b = Vector3.Distance(gate, corner),
        c = Vector3.Distance(corner, end);
      const d = t * (a + b + c);
      return d < a
        ? mix(start, gate, d / a)
        : d < a + b
          ? mix(gate, corner, (d - a) / b)
          : mix(corner, end, (d - a - b) / c);
    }
    function paint() {
      const q = quarry(time, mode);
      const plots = field(time, mode, selected);
      const miner = miners[gender]!,
        planter = planters[gender]!;
      for (const p of [stone, pick, spade, bag, ball]) p.setEnabled(false);
      for (const pool of [miners, planters])
        pool.forEach((w, i) => w.node.setEnabled(gender === i));
      miner.node.setEnabled(mode === 0 || mode === 2 || mode >= 8);
      planter.node.setEnabled(mode >= 4 && mode !== 7);
      stock(q.stock);
      warehouse(q.warehouse);
      const at = vec(-5.92, -1.16),
        p = q.phase;
      const bin = point(mine.socket('output-stone'));
      if (q.active) {
        if (p < 2) miner.pose(pickup, bin, 'pick-up', p / 2, q.held ? stone : undefined);
        else if (p < 6)
          miner.pose(mix(pickup, drop, (p - 2) / 4), drop, 'carry-stone', p % 1, stone);
        else if (p < 8)
          miner.pose(
            drop,
            point(store.socket('stored-stone')),
            'put-down',
            (p - 6) / 2,
            q.held ? stone : undefined,
          );
        else miner.pose(mix(drop, pickup, (p - 8) / 4), pickup, 'walk', p % 1);
      } else if (q.stopped) miner.pose(at, rock.node.position, 'idle', time % 1);
      else if (q.made === 8) miner.pose(mode === 0 ? at : pickup, bin, 'idle', time % 1);
      else miner.pose(at, rock.node.position, 'mine-rock', (time % 2) / 2, pick);
      plots.forEach((s, i) => {
        const bed = beds[i]!;
        bed.plants.forEach((n, k) => n.setEnabled(s.bed === k));
        bed.plants[2]!.scaling.setAll(0.6 + clamp((s.age - 10) / 20) * 1.05);
        bed.stages.forEach((n, k) => n.setEnabled(s.tree === k + 1));
        bed.stages[0]!.scaling.setAll(1 + clamp(s.planted / 15) * 1.5);
        bed.stages[1]!.scaling.setAll(1 + clamp((s.planted - 15) / 45) * 1.25);
        bed.stages[2]!.scaling.setAll(0.75);
        bed.hole.setEnabled(s.hole);
        bed.hole.scaling.setAll(0.38 + clamp((s.work - 5) / 3) * 0.62);
        bed.ball.setEnabled(s.waiting || (s.hole && s.work >= 10));
        bed.ball.position.copyFrom(
          bed.tree.add(s.waiting ? vec(0.38, -0.2, 0.085) : vec(0, 0, 0.065)),
        );
      });
      const sow = time < 18 && mode !== 3;
      const k = sow
        ? Math.floor(time / 3)
        : mode >= 5 && mode <= 7
          ? selected
          : Math.min(5, Math.max(0, Math.floor((time - 33) / 16)));
      const s = plots[k]!,
        bed = beds[k]!,
        w = s.work;
      const start = approach(k),
        end = target(k);
      let action = '생장 대기';
      if (sow) {
        const t = time % 3;
        if (k > 0 && t < 0.7)
          planter.pose(mix(approach(k - 1), start, t / 0.7), start, 'walk', t / 0.7);
        else planter.pose(start, bed.pos, 'sow-sapling', clamp((t - 0.7) / 2.3), bag);
        action = k + 1 + '번 파종';
      } else if (mode === 8 && time < 33) {
        const t = time < 20 ? (time - 18) / 2 : time > 31 ? (time - 31) / 2 : 0;
        const gate = vec(0.22, -0.82);
        if (time < 20) planter.pose(mix(approach(5), gate, t), gate, 'walk', time % 1);
        else if (time > 31) planter.pose(mix(gate, start, t), start, 'walk', time % 1);
        else planter.pose(gate, vec(0.22, -2), 'idle', (time % 2) / 2);
      } else if (mode === 3 || mode === 4 || mode === 9 || w < 0 || w >= 16) {
        planter.pose(vec(0.22, -0.82), vec(0.22, -2), 'idle', (time % 2) / 2);
      } else if (w < 2) {
        planter.pose(start, bed.pos, 'pick-up-sapling', w / 2, s.held ? ball : undefined);
        action = '묘목 수거';
      } else if (w < 5) {
        const t = (w - 2) / 3;
        planter.pose(path(k, t), path(k, t + 0.01), 'carry-sapling', w % 1, ball);
        action = '묘목 운반';
      } else if (w < 8) {
        planter.pose(end, bed.tree, 'dig-hole', (w - 5) % 1, spade);
        action = '구덩이 파기';
      } else if (w < 10) {
        planter.pose(end, bed.tree, 'plant-sapling', (w - 8) / 2, ball);
        const groundPoint = bed.tree.add(vec(0, 0, 0.065));
        const raised = bed.tree.add(vec(0.1, -0.15, 0.37));
        if (w < 8.6)
          ball.position.copyFrom(mix(bed.tree.add(vec(0.38, -0.2, 0.085)), raised, (w - 8) / 0.6));
        else ball.position.copyFrom(mix(raised, groundPoint, (w - 8.6) / 1.4));
        action = '묘목 심기';
      } else if (w < 12) {
        planter.pose(end, bed.tree, 'cover-soil', (w - 10) / 2);
        action = '흙 덮기';
      } else if (k < 5 && mode === 8) {
        const t = 1 - (w - 12) / 4;
        planter.pose(path(k, t), path(k, t - 0.02), 'walk', w % 1);
        action = '복귀';
      } else planter.pose(end, bed.tree, 'idle', w % 1);
      if (w >= 4.7 && w < 5 && s.held)
        ball.position.copyFrom(
          mix(ball.position, bed.tree.add(vec(0.38, -0.2, 0.085)), (w - 4.7) / 0.3),
        );
      if (!miner.node.isEnabled()) {
        stone.setEnabled(false);
        pick.setEnabled(false);
      }
      if (!planter.node.isEnabled()) {
        ball.setEnabled(false);
        bag.setEnabled(false);
        spade.setEnabled(false);
      }
      const status = q.stopped
        ? '작업 중단'
        : q.blocked
          ? q.stock === 8
            ? '만재 · 수거 대기'
            : '창고 포화'
          : q.active
            ? q.held
              ? '운반 중'
              : p < 2
                ? '수거'
                : p < 8
                  ? '하역'
                  : '복귀'
            : q.stock === 8
              ? '적재 완료'
              : q.made === 8
                ? '입고 완료'
                : '채석 중';
      const forest = mode > 2;
      el('desc').textContent =
        mode === 9
          ? '4~8초 채석 중단 · 22초 창고 비움 · 묘목 수거 보류'
          : mode === 3
            ? '여섯 자리의 서로 다른 성장 단계'
            : mode === 7
              ? '식재 후 15초 유묘 · 45초 성장'
              : forest
                ? '파종 후 10초 발아 · 30초 이식 가능'
                : '석재 1개당 2초 · 최대 8개 · 4단 적재';
      el('beds').textContent = forest
        ? plots.map((x, i) => i + 1 + ' ' + labels[x.bed]).join('  ·  ')
        : '';
      const text = [time.toFixed(1) + '초'];
      if (mode < 3 || mode >= 8)
        text.push(
          status,
          '채석장 ' + q.stock + '/8',
          '운반 ' + q.held,
          '창고 ' + q.warehouse + '/8',
        );
      if (forest) {
        if (mode === 7)
          text.push(
            '식재 후 ' + s.planted.toFixed(1) + '초',
            ['식재 전', '어린 묘목', '성장 중', '성목'][s.tree]!,
          );
        else if (mode === 3 || mode === 4 || mode === 9)
          text.push('이식 가능 ' + plots.filter((v) => v.bed === 3).length + '/6');
        else
          text.push(
            mode === 8 ? action : selected + 1 + '번 ' + action,
            '성목 ' + plots.filter((v) => v.tree === 3).length + (mode === 8 ? '/6' : '/1'),
          );
      }
      el('info').textContent = text.join('　');
      slider.value = String(time);
    }
    function resetCamera() {
      const forest = mode >= 3 && mode < 8;
      const close = mode === 6 || mode === 7;
      const center =
        mode < 2
          ? vec(-5.3, 0, 0.41)
          : mode === 2
            ? vec(-3.65, 0, 0.47)
            : mode === 3 || mode === 4
              ? vec(0.36, 0.18, 0.37)
              : close
                ? beds[selected]!.tree.clone()
                : mode === 5
                  ? mix(beds[selected]!.tree, vec(0.3, 0), 0.5)
                  : vec(0, 0, 0.45);
      if (close) center.y = mode === 7 ? 1 : 0.36;
      if (mode < 2) {
        center.z = -0.45;
        center.x = -5.45;
      }
      if (mode === 3 || mode === 4) {
        center.z = 0.17;
        center.x = -0.23;
      }
      if (mode === 5) {
        center.z = -0.6;
      }
      if (mode === 6) center.z -= 0.19;
      if (mode === 7) center.y = 1.22;
      const width = [4.9, 4.8, 7, 4.3, 4.4, 6 + (selected % 3) * 1.8, 3.6, 5.9, 15.6, 15.6][mode]!;
      camera.setTarget(center);
      camera.alpha = -pi / 2 + (mode === 6 ? 1.1 : mode === 0 ? 0.65 : 0.06);
      camera.beta = forest && mode < 6 ? 0.7 : mode === 6 ? 0.88 : 0.97;
      camera.radius = Math.max(
        width * 0.81,
        (width * 1.36 * engine.getRenderHeight()) / engine.getRenderWidth(),
      );
    }
    function button(parent: Element, label: string, run: () => void) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = run;
      parent.appendChild(b);
      return b;
    }
    function options() {
      const parent = el('options');
      parent.replaceChildren();
      ['남성', '여성'].forEach((name, i) =>
        button(parent, name, () => {
          gender = i;
          options();
          paint();
        }).classList.toggle('active', gender === i),
      );
      if (mode >= 5 && mode <= 7)
        beds.forEach((_, i) =>
          button(parent, i + 1 + '번', () => {
            selected = i;
            options();
            resetCamera();
            paint();
          }).classList.toggle('active', selected === i),
        );
      if (mode === 1)
        [0, 2, 4, 6, 8].forEach((n) =>
          button(parent, n * 12.5 + '%', () => {
            time = n * 2;
            pause(true);
            paint();
          }),
        );
    }
    function pause(stop: boolean) {
      playing = !stop;
      el('play').textContent = stop ? '재생' : '일시정지';
    }
    function open(i: number) {
      mode = i;
      const [title, start, end] = modes[i]!;
      time = start;
      slider.min = String(start);
      slider.max = String(end);
      el('title').textContent = i + 1 + '  ' + title;
      nav.forEach((b, k) => b.classList.toggle('active', k === mode));
      options();
      resetCamera();
      pause(false);
      paint();
    }
    const nav = modes.map(([name], i) =>
      button(app.querySelector('nav')!, i + 1 + ' ' + name, () => open(i)),
    );
    const speeds = [1, 2, 5, 10].map((n) =>
      button(app.querySelector('section')!, n + '×', () => {
        speed = n;
        speeds.forEach((b) => b.classList.toggle('active', b.textContent === n + '×'));
      }),
    );
    speeds[0]!.classList.add('active');
    el('play').onclick = () => pause(playing);
    el('reset').onclick = () => open(mode);
    el('camera').onclick = resetCamera;
    slider.oninput = () => {
      pause(true);
      time = Number(slider.value);
      paint();
    };
    window.addEventListener('resize', () => {
      engine.resize();
      resetCamera();
    });
    open(8);
    let last = performance.now();
    engine.runRenderLoop(() => {
      const now = performance.now(),
        dt = (now - last) / 1000;
      last = now;
      if (playing) {
        const [, start, end] = modes[mode]!;
        time = start + ((time - start + dt * speed) % (end - start));
        paint();
      }
      scene.render();
    });
  } catch (error) {
    el('info').textContent = '검증 중단 · ' + String(error);
    console.error(error);
  }
}
