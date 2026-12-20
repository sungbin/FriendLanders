import {
  ArcRotateCamera,
  Color4,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  SceneLoader,
  TransformNode,
  Vector3,
  type AnimationGroup,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { duration, loopTime, sample, validate, type DetailScene } from './plan';

const assets = import.meta.glob<string>(
  [
    '../../../../../assets/exported/production/quarry-worker-man.glb',
    '../../../../../assets/exported/production/stone-load.glb',
    '../../../../../assets/exported/buildings/quarry/quarry.glb',
    '../../../../../assets/exported/buildings/storage/storage.glb',
  ],
  { eager: true, query: '?url', import: 'default' },
);

function along(points: Vector3[], progress: number) {
  const lengths = points.slice(1).map((p, i) => Vector3.Distance(points[i]!, p));
  let distance = progress * lengths.reduce((a, b) => a + b, 0);
  for (const [i, len] of lengths.entries()) {
    if (len && distance <= len) return Vector3.Lerp(points[i]!, points[i + 1]!, distance / len);
    distance -= len;
  }
  return points.at(-1)!;
}

export async function startDetail(name: string, plan: DetailScene) {
  validate(plan);
  const app = document.createElement('main');
  app.style.cssText =
    'position:fixed;inset:0;z-index:100;display:grid;grid-template-rows:1fr auto;background:#193537;color:white;font:16px system-ui';
  app.innerHTML = `<canvas style="width:100%;height:100%;min-height:0;touch-action:none"></canvas>
 <footer style="display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:16px">
 <strong></strong><button>일시정지</button><input type="range" min="0" step="0.01" aria-label="장면 시각" style="flex:1">
 <output></output><select aria-label="반복 구간"><option value="all">전체 반복</option></select>
 <select aria-label="배속"><option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select>
 <a style="color:white" href="?scenario=list">목록</a></footer>`;
  document.body.append(app);
  app.querySelector('strong')!.textContent = name;
  const canvas = app.querySelector('canvas')!,
    slider = app.querySelector('input')!,
    button = app.querySelector('button')!,
    status = app.querySelector('output')!;
  const loop = app.querySelectorAll('select')[0]!,
    speed = app.querySelectorAll('select')[1]!;
  const end = duration(plan);
  slider.max = String(end);
  plan.timeline.forEach((cut, i) => loop.add(new Option(cut.name, String(i))));
  const engine = new Engine(canvas, true);
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString('#c5dfdbff');
  const c = plan.camera;
  const camera = new ArcRotateCamera(
    'view',
    c.alpha,
    c.beta,
    c.radius,
    new Vector3(...c.target),
    scene,
  );
  camera.minZ = 0.02;
  camera.lowerRadiusLimit = 1;
  camera.upperBetaLimit = 1.54;
  camera.attachControl(canvas, true);
  new HemisphericLight('sky', new Vector3(0.2, 1, -0.5), scene).intensity = 1.5;
  MeshBuilder.CreateGround('ground', { width: 16, height: 12 }, scene);
  const models = new Map<
    string,
    { node: TransformNode; groups: AnimationGroup[]; active?: AnimationGroup }
  >();
  function socket(id: string, key: string) {
    const part = models
      .get(id)!
      .node.getChildTransformNodes(false)
      .find((n) => n.name === key);
    if (!part) throw Error(id + ' / ' + key);
    return part.computeWorldMatrix(true).getTranslation();
  }
  function draw(t: number) {
    const { cut, progress, attached } = sample(plan, t);
    for (const [id, m] of Object.entries(cut.motions)) {
      const model = models.get(id)!;
      const pos = along(
        [m.from, ...(m.via ?? []), m.to ?? m.from].map((p) => new Vector3(...p)),
        progress,
      );
      const face = Array.isArray(m.face)
        ? new Vector3(...m.face)
        : socket(m.face.object, m.face.socket);
      model.node.position.copyFrom(pos);
      model.node.rotation.y = Math.atan2(face.x - pos.x, face.z - pos.z);
      const group = model.groups.find((g) => g.name.split(/[|:/]/).pop() === m.clip);
      if (!group) throw Error(id + ' / ' + m.clip);
      if (group !== model.active) {
        model.active?.stop();
        group.start(true);
        group.pause();
        model.active = group;
      }
      group.goToFrame(
        group.from +
          (group.to - group.from) * (progress === 1 ? 1 : (progress * (m.cycles ?? 1)) % 1),
      );
    }
    for (const { id, at } of plan.objects) {
      const binding =
        attached.get(id) ??
        (Array.isArray(at) ? null : { object: at.object, sockets: [at.socket] });
      if (!binding) continue;
      const node = models.get(id)!.node;
      node.position.setAll(0);
      for (const key of binding.sockets) node.position.addInPlace(socket(binding.object, key));
      node.position.scaleInPlace(1 / binding.sockets.length);
      node.rotation.y = models.get(binding.object)!.node.rotation.y;
    }
    status.textContent = cut.name + ' · ' + t.toFixed(2) + ' s';
    slider.value = String(t);
  }
  status.textContent = '모델 로딩 중';
  try {
    for (const obj of plan.objects) {
      const url = assets['../../../../../assets/exported/' + obj.model + '.glb'];
      if (!url) throw Error('Missing model ' + obj.model);
      const result = await SceneLoader.ImportMeshAsync(null, '', url, scene, undefined, '.glb');
      const node = new TransformNode(obj.id, scene);
      for (const mesh of result.meshes) if (!mesh.parent) mesh.parent = node;
      node.rotation.y = Math.PI;
      node.scaling.setAll(obj.scale ?? 1);
      if (Array.isArray(obj.at)) node.position.set(...obj.at);
      result.animationGroups.forEach((g) => g.stop());
      models.set(obj.id, { node, groups: result.animationGroups });
    }
    draw(0);
  } catch (error) {
    status.textContent = String(error);
    engine.dispose();
    throw error;
  }
  let time = 0,
    start = 0,
    stop = end,
    playing = true;
  function play(on: boolean) {
    playing = on;
    button.textContent = on ? '일시정지' : '재생';
  }
  button.onclick = () => play(!playing);
  loop.onchange = () => {
    const index = Number(loop.value);
    start =
      loop.value === 'all' ? 0 : plan.timeline.slice(0, index).reduce((s, x) => s + x.seconds, 0);
    stop = loop.value === 'all' ? end : start + plan.timeline[index]!.seconds;
    time = start;
  };
  slider.oninput = () => {
    play(false);
    time = slider.valueAsNumber;
    if (time < start || time >= stop) {
      loop.value = 'all';
      start = 0;
      stop = end;
    }
  };
  window.addEventListener('resize', () => engine.resize());
  engine.runRenderLoop(() => {
    if (playing)
      time = loopTime(time, (engine.getDeltaTime() * Number(speed.value)) / 1000, start, stop);
    draw(time);
    scene.render();
  });
}
