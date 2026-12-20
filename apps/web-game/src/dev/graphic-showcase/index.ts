import { townCapacity } from '../../application/storage-settings';
import { bayCount, tierCount } from '../../presentation/stock/packing';
import { STACK_GOODS, STACK_QUANTITIES } from './facts';
import {
  ArcRotateCamera,
  Camera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Matrix,
  Scene,
  Vector3,
} from '@babylonjs/core';
import { loadResidentFigures } from '../../presentation/models/resident-assets';
import { loadNurseryModels, loadPropModels } from '../../presentation/models/prop-assets';
import { TABS, tabById, tabDesc, type GroupId, type TabDef } from './catalog';
import { mixedExhibits, createGroup, createKit, type Figure, type Station } from './exhibits';
import { fitTop, placeCells } from './layout';
import shell from './shell.html?raw';
import css from './shell.css?raw';

const figures = { man: '남자', woman: '여자', child: '어린이' };
const speeds = [0.25, 0.5, 1, 2];

export async function startShowcase() {
  const host = document.createElement('div');
  document.body.append(host);
  host.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:100';
  const ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = '<style>' + css + '</style>' + shell;
  const el = (id: string) => ui.getElementById(id)!;
  el('game').onclick = () => location.assign(location.pathname);
  const canvas = el('canvas') as HTMLCanvasElement;
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const cam = new ArcRotateCamera('view', -Math.PI / 2, 0.9, 18, Vector3.Zero(), scene);
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  const sky = new HemisphericLight('sky', new Vector3(0.1, 1, -0.3), scene);
  sky.intensity = 1.18;
  sky.groundColor = Color3.FromHexString('#bab3a8');
  new DirectionalLight('sun', new Vector3(0.4, -1, 0.6), scene).intensity = 1.48;
  el('live').textContent = '모델 로딩 중…';
  const params = new URLSearchParams(location.search);
  let tab: TabDef = tabById(params.get('graphicShowcase'));
  let figure: Figure =
    params.get('r') === 'woman' ? 'woman' : params.get('r') === 'child' ? 'child' : 'man';
  let speed = speeds.find((v) => v === Number(params.get('speed'))) ?? 1,
    playing = params.get('play') !== '0',
    time = 0,
    zoom = 1,
    focus = -1,
    epoch = 0;
  const groups = new Map<GroupId, Station[]>();
  const pending = new Map<GroupId, Promise<Station[]>>();
  let labels: HTMLButtonElement[] = [];
  try {
    await Promise.all([
      loadResidentFigures(scene),
      loadPropModels(scene),
      loadNurseryModels(scene),
    ]);
    for (const mesh of scene.meshes) if (mesh.isEnabled()) mesh.isVisible = false;
    const kit = createKit(scene);
    const buttons = (id: string, names: string[], choose: (i: number) => void) =>
      names.map((label, i) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => choose(i);
        el(id).append(b);
        return b;
      });
    const tabs = TABS.map((item) => {
      const b = document.createElement('button');
      b.className = 'tab';
      b.innerHTML = '<span class="id">' + item.id + '</span>' + item.title;
      b.onclick = () => {
        void show(item.id, true);
      };
      el('tabs').append(b);
      return b;
    });
    const residents = buttons('residents', Object.values(figures), (i) => {
      figure = (Object.keys(figures) as Figure[])[i]!;
      refresh();
    });
    const rates = buttons(
      'speeds',
      speeds.map((s) => s + '×'),
      (i) => {
        speed = speeds[i]!;
        refresh();
      },
    );
    const stockRange = el('stockRange') as HTMLInputElement;
    const warehouse = el('warehouse') as HTMLSelectElement;
    for (const { id, label } of STACK_GOODS) warehouse.add(new Option(label + '만', id));
    const stage = params.get('stock');
    if (stage && /^[0-4]$/.test(stage)) stockRange.value = stage;
    const filter = params.get('goods');
    if (filter && STACK_GOODS.some((g) => g.id === filter)) warehouse.value = filter;
    function updateStock() {
      const level = stockRange.valueAsNumber;
      const quantity = STACK_QUANTITIES[level]!;
      const text = level
        ? level + '단계 · 창고 ' + Math.floor((level * townCapacity) / tierCount) + '개'
        : '비어 있음 · 0개';
      el('stockLevel').textContent = text;
      stockRange.setAttribute('aria-valuetext', text);
      for (const station of items())
        station.setStock?.(
          quantity,
          warehouse.value,
          Math.floor((level * townCapacity) / tierCount),
        );
      params.set('stock', stockRange.value);
      params.set('goods', warehouse.value);
    }
    stockRange.oninput = warehouse.onchange = () => {
      updateStock();
      history.replaceState(null, '', '?' + params);
    };
    let mixed = params.get('mode') === 'mixed';
    let singleList: Station[] | undefined, mixList: Station[] | undefined;
    function switchResourceMode(value: boolean) {
      mixed = value;
      void show('G06', true);
    }
    el('mixed').onclick = () => switchResourceMode(true);
    el('single').onclick = () => switchResourceMode(false);
    function items() {
      return groups.get(tab.id) ?? [];
    }
    function hideAll() {
      for (const list of groups.values())
        for (const station of list) station.root.setEnabled(false);
      for (const label of labels) label.hidden = true;
    }
    function paintLabels() {
      el('scene')
        .querySelectorAll('.caption')
        .forEach((node) => node.remove());
      labels = items().map((station, i) => {
        const b = document.createElement('button');
        b.className = 'caption';
        b.textContent = station.name;
        b.onclick = () => inspect(i);
        el('scene').append(b);
        return b;
      });
    }
    function refresh() {
      const list = items();
      for (const [id, stations] of groups)
        stations.forEach((station, i) =>
          station.root.setEnabled(id === tab.id && (focus < 0 || focus === i)),
        );
      tabs.forEach((b, i) => {
        const on = TABS[i]!.id === tab.id;
        b.classList.toggle('active', on);
        b.setAttribute('aria-current', on ? 'page' : 'false');
      });
      for (const group of [residents, rates])
        group.forEach((b) => {
          const on = b.textContent === (group === rates ? speed + '×' : figures[figure]);
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
      el('resourceMode').hidden = tab.id !== 'G06';
      for (const id of ['single', 'mixed']) {
        const active = (id === 'mixed') === mixed;
        el(id).classList.toggle('active', active);
        el(id).setAttribute('aria-pressed', String(active));
      }
      if (tab.id === 'G06' && mixed) params.set('mode', 'mixed');
      else params.delete('mode');
      el('stockControls').hidden = tab.id !== 'G05';
      if (tab.id === 'G05') updateStock();
      el('selector').style.display = tab.resident ? 'flex' : 'none';
      el('eyebrow').textContent =
        tab.id +
        (tab.layout.kind === 'grid'
          ? ' · 격자형 전시'
          : tab.layout.kind === 'stages'
            ? ' · 단계형 전시'
            : ' · 상황형 전시');
      el('heading').textContent = tab.title;
      el('desc').textContent = tabDesc(tab, figure);
      el('counts').textContent = list.length + '개 전시 항목';
      el('live').textContent = tab.playing ? (playing ? '동시 재생 중' : '일시정지') : '정적 전시';
      el('liveDot').classList.toggle('paused', !tab.playing || !playing);
      el('play').parentElement!.style.display = tab.playing ? 'flex' : 'none';
      el('play').textContent = playing ? 'Ⅱ　일시정지' : '▶　재생';
      el('status').textContent = tab.resident
        ? figures[figure] + ' · ' + (tab.playing ? speed + '×' : tab.status)
        : tab.status;
      params.set('graphicShowcase', tab.id);
      params.set('r', figure);
      params.set('speed', String(speed));
      params.set('play', playing ? '1' : '0');
      history.replaceState(null, '', '?' + params);
    }
    function reset() {
      focus = -1;
      items().forEach((station) => station.root.setEnabled(true));
      zoom = 1;
      cam.target.set(0, 0.07, 0);
      cam.alpha = -Math.PI / 2;
      cam.beta = tab.beta;
    }
    function inspect(i: number) {
      if (focus === i) return reset();
      focus = i;
      items().forEach((station, j) => station.root.setEnabled(j === i));
      zoom = tab.id === 'G05' ? 2.75 : tab.id === 'G06' ? (mixed ? 3.05 : 5) : 2.65;
      cam.target.copyFrom(items()[i]!.root.position);
      if (tab.id === 'G06' && mixed) cam.beta = 1.15;
      cam.target.y = tab.id === 'G06' && mixed ? 0.75 : 0.32;
    }
    async function ensure(id: GroupId) {
      const ready = groups.get(id);
      if (ready) return ready;
      let job = pending.get(id);
      if (!job) {
        job = createGroup(kit, id).then((stations) => {
          groups.set(id, stations);
          pending.delete(id);
          for (const station of stations) station.root.setEnabled(false);
          return stations;
        });
        pending.set(id, job);
      }
      return job;
    }
    async function show(id: GroupId, resetView: boolean) {
      const ticket = ++epoch;
      tab = tabById(id);
      hideAll();
      el('live').textContent =
        tab.heavy && !groups.has(id) ? '모델 로딩 중…' : el('live').textContent;
      try {
        await ensure(id);
      } catch (err) {
        if (ticket === epoch) fail(err);
        return;
      }
      if (ticket !== epoch) return;
      if (id === 'G06') {
        singleList ??= groups.get(id)!;
        if (mixed) {
          mixList ??= mixedExhibits(kit);
          tab = {
            ...tab,
            beta: 0.88,
            desc:
              '총용량 ' +
              townCapacity +
              '을 ' +
              bayCount +
              '칸에 나눕니다. 각 층은 수량이 많은 두 품목을 표시합니다.',
            status: '아래 행 · 출고 전후 비교',
            layout: { kind: 'grid', cols: 3, rows: 3, dx: 6.4, dz: 5.65, tile: 4 },
          };
        }
        groups.set(id, mixed ? mixList! : singleList);
      }
      paintLabels();
      if (resetView) reset();
      else items().forEach((station, i) => station.root.setEnabled(focus < 0 || focus === i));
      refresh();
    }
    el('overview').onclick = el('resetCam').onclick = reset;
    el('play').onclick = () => {
      playing = !playing;
      refresh();
    };
    el('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        el('status').textContent = '탭과 재생 설정 링크를 복사했습니다';
      } catch {
        el('status').textContent = '주소창의 링크를 복사하세요';
      }
      setTimeout(refresh, 2200);
    };
    function scale(n: number) {
      zoom = Math.min(5, Math.max(0.55, zoom * n));
    }
    el('zoomIn').onclick = () => scale(1.2);
    el('zoomOut').onclick = () => scale(1 / 1.2);
    canvas.onwheel = (e) => {
      e.preventDefault();
      scale(Math.exp(-e.deltaY * 0.001));
    };
    let moved = 0;
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      moved = 0;
    };
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      const x = e.movementX,
        y = e.movementY;
      moved += Math.hypot(x, y);
      if (e.shiftKey || e.buttons === 2) {
        const unit = (2 * cam.orthoTop!) / canvas.clientHeight;
        cam.target
          .addInPlace(cam.getDirection(Vector3.Right()).scale(-x * unit))
          .addInPlace(cam.getDirection(Vector3.Up()).scale(y * unit));
      } else {
        cam.alpha -= x * 0.008;
        cam.beta = Math.max(0.18, Math.min(1.48, cam.beta - y * 0.008));
      }
    };
    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onpointerup = (e) => {
      if (moved > 4) return;
      const hit = scene.pick(e.offsetX, e.offsetY)?.pickedMesh;
      if (hit) {
        const i = items().findIndex((station) => hit.isDescendantOf(station.root));
        if (i >= 0) inspect(i);
      }
    };
    new ResizeObserver(() => engine.resize()).observe(canvas);
    await show(tab.id, true);
    engine.runRenderLoop(() => {
      try {
        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        const list = items();
        const keep = tab.id === 'G03' || tab.id === 'G07';
        const top = keep
          ? Math.max(3.04, (5.45 * h) / w) / zoom
          : fitTop(placeCells(list.length, tab.layout), tab.layout, w, h, zoom);
        cam.orthoTop = top;
        cam.orthoBottom = -top;
        cam.orthoRight = (top * w) / h;
        cam.orthoLeft = -cam.orthoRight;
        if (playing && tab.playing) time += (Math.min(engine.getDeltaTime(), 100) * speed) / 1000;
        list.forEach((station) => {
          if (station.root.isEnabled()) station.update?.(figure, time);
        });
        scene.render();
        const viewport = cam.viewport.toGlobal(w, h);
        labels.forEach((b, i) => {
          const station = list[i];
          if (!station) {
            b.hidden = true;
            return;
          }
          const pos = Vector3.Project(
            station.root.position,
            Matrix.IdentityReadOnly,
            scene.getTransformMatrix(),
            viewport,
          );
          b.hidden = focus >= 0 && focus !== i;
          b.style.left = pos.x + 'px';
          const radius =
            tab.id === 'G06' && mixed
              ? 1.62
              : tab.id === 'G05' || tab.id === 'G06'
                ? tab.layout.tile / 2 + 0.07
                : 0.92;
          b.style.top = pos.y + ((radius * Math.cos(cam.beta) + 0.05) * h) / (2 * top) + 'px';
        });
      } catch (err) {
        engine.stopRenderLoop();
        fail(err);
      }
    });
  } catch (err) {
    fail(err);
  }
  function fail(err: unknown) {
    console.error(err);
    el('live').textContent = '전시 오류';
    el('desc').textContent = String(err);
  }
}
