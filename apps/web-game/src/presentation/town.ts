import { toggleFire, fireHours, fireLit } from 'game-core';
import { connectedTerrainCells } from 'game-core';
import { addLandscape } from './landscape';
import { glyph, hut } from './town-icons';
import { createFocus } from './town-focus';
import {
  MeshBuilder,
  StandardMaterial,
  Color3,
  Vector3,
  Matrix,
  type Node,
  type ArcRotateCamera,
  type Scene,
} from '@babylonjs/core';
import {
  availableForNewSupply,
  farmsManagingPlot,
  lifeStage,
  residentActivity,
  sharedAvailableVolume,
  sharedCapacityVolume,
  storageCapacityVolume,
} from 'game-core';
import {
  objects,
  key,
  removeBatch,
  prioritize,
  titles,
  foodQuantity,
  type Item,
} from '../application/town';
import type { GameSession } from '../application/game-session';
import type { PlacementController } from './placement-controller';
import {
  campaignClearDialogHtml,
  campaignFailDialogHtml,
  campaignFooterToolsHtml,
  campaignProgressHtml,
} from './campaign-panel';
import { roadRoute } from './road-route';
import { BUILD_CATEGORIES, categoryOf, cropOffers, workshopRemovalAllowed } from './town-menu';
import type { BuildCategoryId } from './town-menu';
import { skyDial, dialPosition } from './sky-dial';
import './town.css';
import { villageHeader, villageWarnings, statsPanel, stockPanel } from './village-panel';
import './village-panel.css';
type Point = { x: number; y: number };
export type TownCampaignHost = {
  onCleared: () => { ok: boolean; reason?: string };
  onFailed: () => void;
  onReopen: () => void;
  retrySave: () => { ok: boolean; reason?: string };
  continuePlay: () => void;
  nextStage: () => void;
  worldMap: () => void;
  retryAttempt: () => void;
};
export function mountTown(
  scene: Scene,
  canvas: HTMLCanvasElement,
  get: () => GameSession,
  placement: PlacementController,
  setKind: (kind: string) => void,
  showPlanned: (orderId: string | null) => void,
  campaignHost?: TownCampaignHost,
) {
  const root = document.createElement('div');
  root.id = 'town';
  document.body.classList.add('town-play');
  document.body.append(root);
  root.innerHTML =
    '<header class="hud"><div class="clock"><b><span></span></b><button data-a="hold" aria-label="일시정지"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M4 3h4v14H4zm8 0h4v14h-4z"/></svg></button><button data-a="play" aria-label="재생"><svg viewBox="0 0 20 20" fill="currentColor"><path d="M5 2 18 10 5 18z"/></svg></button><span class="speeds"></span></div><button data-a="resources" class="resources"></button><div class="pop" role="group" aria-label="마을 현황"></div></header><div class="signals"></div><section class="village-sheet" hidden></section><div class="pins"></div><aside></aside><footer><nav class="rail"></nav><div class="tray"></div></footer><div class="hint"></div><div class="box"></div><div class="campaign-progress" hidden></div><div class="campaign-layer" hidden></div><button class="campaign-clear" data-a="campaign-reopen" hidden>클리어</button>';
  const alerts = document.createElement('div');
  alerts.className = 'town-alerts';
  alerts.setAttribute('role', 'status');
  alerts.setAttribute('aria-atomic', 'true');
  root.append(alerts);
  const find = (s: string) => root.querySelector<HTMLElement>(s)!;
  const panel = find('aside'),
    rail = find('.rail'),
    tray = find('.tray'),
    pins = find('.pins'),
    hint = find('.hint'),
    box = find('.box'),
    progressPanel = find('.campaign-progress'),
    campaignLayer = find('.campaign-layer'),
    clearButton = find('.campaign-clear');
  let mode = 0,
    tool = '',
    detail = '',
    follow = '',
    notice = '',
    choice = '',
    picked = '',
    sheet: '' | 'resources' | 'stats' = '',
    farmTab = 'ops',
    statsTab = 'housing',
    stockTab = 'all',
    warning = '',
    warningUntil = 0,
    hover = '',
    drag: Point | null = null,
    last = 0,
    progressOpen = false,
    clearMenuOpen = false,
    failMenuOpen = false,
    firstClearHandled = false,
    firstFailHandled = false,
    saveError: string | null = null,
    seenPlayId = '';
  let pending = new Set<string>();
  const session = () => get(),
    state = () => get().readState();
  const labels = ['기본', '집중', '감상'];
  const name = (id: string) => titles[id] ?? id;
  function warehouse(v: ReturnType<typeof state>, id: string) {
    const store = v.economy.storage.find((t) => t.facilityId === id);
    if (!store) return null;
    const total = sharedCapacityVolume(v, id) ?? storageCapacityVolume(v, id);
    if (!total) return null;
    const totals = new Map<string, number>();
    let used = 0;
    for (const slot of store.slots) {
      if (!slot.resourceId || !slot.quantity) continue;
      totals.set(slot.resourceId, (totals.get(slot.resourceId) ?? 0) + slot.quantity);
      used +=
        slot.quantity *
        (v.stage.resourceCatalog.find((r) => r.id === slot.resourceId)?.unitVolume ?? 1);
    }
    const free = sharedAvailableVolume(v, id);
    const percent = Math.min(100, used === total ? 100 : Math.floor((100 * used) / total));
    const html =
      '<p>전체 ' +
      used +
      ' / ' +
      total +
      (free === null ? '' : ' · 입고 여유 ' + free) +
      '</p><div class="meter"><i style="width:' +
      percent +
      '%"></i></div>' +
      Array.from(totals, ([key, q]) => '<p>' + name(key) + ' ' + q + '</p>').join('');
    return { percent, html };
  }
  const person = (id: string) => '주민 ' + (state().residents.findIndex((r) => r.id === id) + 1);
  const desc = (o: Item) =>
    name(o.kind) +
    ' ' +
    (objects(state())
      .filter((t) => t.kind === o.kind)
      .findIndex((t) => key(t) === key(o)) +
      1);
  const btn = (a: string, t: string, cls = '') =>
    '<button class="' + cls + '" data-a="' + a + '">' + t + '</button>';
  function demolish(kind: string) {
    const workshops = state().construction.facilities.filter(
      (facility) => facility.kind === 'builders-workshop',
    );
    if (kind === 'builders-workshop' && !workshopRemovalAllowed(workshops.length, 1)) {
      return '<button class="danger" disabled title="마을에 건축소가 하나 이상 남아야 합니다">재활용</button>';
    }
    return btn('single', '재활용', 'danger');
  }
  function keepWorkshop(keys: Set<string>) {
    const ids = state()
      .construction.facilities.filter((facility) => facility.kind === 'builders-workshop')
      .map((facility) => 'facility:' + facility.id);
    const removing = ids.filter((id) => keys.has(id));
    if (workshopRemovalAllowed(ids.length, removing.length)) {
      if (notice === '건축소는 마을에 하나 이상 남아야 합니다') notice = '';
      return keys;
    }
    const next = new Set(keys);
    for (const id of ids) next.delete(id);
    if (removing.length) notice = '건축소는 마을에 하나 이상 남아야 합니다';
    return next;
  }
  const focus = createFocus(scene);
  addLandscape(scene, session().queryWorld(), () => mode === 1, session);
  find('.clock').insertAdjacentHTML('afterbegin', skyDial);
  const sky = find('.sky-dial');
  const orb = find('.sky-dial .orb');
  const signals = find('.signals');
  const villageSheet = find('.village-sheet');
  document.addEventListener('pointerdown', (event) => {
    if (warning && !event.composedPath().includes(signals)) {
      warning = '';
      render();
    }
  });
  const clockLabel = find('.clock b span');
  const holdButton = find('[data-a="hold"]');
  const playButton = find('[data-a="play"]');
  const speedButtons = session()
    .query()
    .speeds.map((speed) => {
      const button = document.createElement('button');
      button.dataset['a'] = 'speed' + speed;
      button.textContent = speed + 'x';
      button.title = speed + '배속 (' + speed + ')';
      button.setAttribute('aria-keyshortcuts', String(speed));
      find('.speeds').append(button);
      return button;
    });
  const resourceCount = new Map<string, HTMLElement>();
  for (const id of ['wood', 'stone', 'plank', 'food'] as const) {
    const item = document.createElement('span');
    item.className = 'res';
    item.innerHTML = '<span class="supply-icon ' + id + '">' + glyph[id] + '</span><b>0</b>';
    item.title = name(id);
    item.setAttribute('aria-label', name(id));
    resourceCount.set(id, item.querySelector('b')!);
    find('.resources').append(item);
  }
  const population = find('.pop');
  const center = (o: Item) => ({
    x: Array.from<Point>(o.cells).reduce((n, c) => n + c.x, 0) / o.cells.length,
    y: Array.from<Point>(o.cells).reduce((n, c) => n + c.y, 0) / o.cells.length,
  });
  function world(p: Point, h = 0) {
    const k = state().world.cellSize;
    return new Vector3((p.x + 0.5) * k, h, (p.y + 0.5) * k);
  }
  function project(p: Point, h = 0) {
    return Vector3.Project(
      world(p, h),
      Matrix.Identity(),
      scene.getTransformMatrix(),
      scene.activeCamera!.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
    );
  }
  const residents = () =>
    session()
      .queryResidents()
      .map((r) => ({
        ...r,
        x: r.x + ((r.nextX ?? r.x) - r.x) * r.progress,
        y: r.y + ((r.nextY ?? r.y) - r.y) * r.progress,
      }));
  function target(id: string) {
    const item = objects(state()).find((o) => key(o) === id);
    return item ? center(item) : residents().find((r) => 'resident:' + r.id === id);
  }
  function go(id: string) {
    const p = target(id);
    if (p) (scene.activeCamera as ArcRotateCamera).target.copyFrom(world(p));
  }
  const ghosts: ReturnType<typeof MeshBuilder.CreateBox>[] = [];
  const paints = ['#ffdc86', '#f25741'].map((color) => {
    const m = new StandardMaterial(color, scene);
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(color);
    m.alpha = 0.61;
    return m;
  });
  function clearRoad() {
    for (const g of ghosts) g.setEnabled(false);
  }
  function roadPath(end: Point | null) {
    const start = drag ? cell(drag) : end;
    if (!start || !end) return [];
    const list = [start];
    let x = start.x,
      y = start.y;
    const horizontal = Math.abs(x - end.x) >= Math.abs(y - end.y);
    while (x !== end.x || y !== end.y) {
      if ((horizontal && x !== end.x) || y === end.y) x += Math.sign(end.x - x);
      else y += Math.sign(end.y - y);
      list.push({ x, y });
    }
    return list;
  }
  function routeFrom(end: Point | null) {
    const start = drag ? cell(drag) : end;
    if (!start || !end) return [];
    const plots = new Set(
      session()
        .readState()
        .agriculture.plots.map((plot) => plot.x + ',' + plot.y),
    );
    return roadRoute(start, end, (p) => session().previewRoad(p).ok && !plots.has(p.x + ',' + p.y));
  }
  function fieldRect(end: Point | null) {
    const start = drag ? cell(drag) : end;
    if (!start || !end) return [];
    const list: Point[] = [];
    for (let y = Math.min(start.y, end.y); y <= Math.max(start.y, end.y); y++)
      for (let x = Math.min(start.x, end.x); x <= Math.max(start.x, end.x); x++)
        list.push({ x, y });
    return list;
  }
  function roadGhost(
    end: Point | null,
    ok = (p: Point) => session().previewRoad(p).ok,
    cells = roadPath(end),
  ) {
    clearRoad();
    cells.forEach((p, i) => {
      const g = (ghosts[i] ??= MeshBuilder.CreateBox('road-preview', { size: 1 }, scene));
      g.isPickable = false;
      g.setEnabled(true);
      g.position.copyFrom(world(p, 0.114));
      g.scaling.set(0.9 * state().world.cellSize, 0.035, 0.9 * state().world.cellSize);
      g.material = paints[ok(p) ? 0 : 1]!;
    });
  }
  let orbit: Point | null = null;
  let draft: Point[] = [];
  let category: BuildCategoryId = 'basic';
  const batches = new Map<string, string[]>();
  function remember(before: ReturnType<typeof state>) {
    const old = new Set(objects(before).map(key));
    const ids = objects(state())
      .map(key)
      .filter((id) => !old.has(id));
    for (const id of batches.keys()) if (!old.has(id)) batches.delete(id);
    if (ids.length > 1) for (const id of ids) batches.set(id, ids);
  }
  function remaining() {
    const ids = batches.get(detail) ?? [];
    return objects(state())
      .map(key)
      .filter((k) => ids.includes(k));
  }
  function batchButton() {
    const n = remaining().length;
    return n > 1 ? btn('batch', '같이 예약한 ' + n + '칸 취소', 'danger') : '';
  }

  placement.onFacilityPlaced = (ok) => {
    reset();
    if (!ok) notice = '배치할 수 없는 위치입니다';
    render();
  };
  function reset() {
    draft = [];
    clearRoad();
    tool = detail = follow = notice = choice = picked = hover = '';
    sheet = '';
    pending.clear();
    drag = null;
    box.hidden = true;
    placement.setMode('select');
  }
  function treeIds() {
    return new Set(state().stage.treeCatalog.map((tree) => tree.speciesId));
  }
  function plantedSpecies() {
    const ids = [...treeIds()];
    return ids.includes(choice) ? choice : (ids[0] ?? 'pine');
  }
  function beginPlace(kind: string) {
    draft = [];
    clearRoad();
    pending.clear();
    drag = null;
    box.hidden = true;
    notice = '';
    detail = follow = '';
    sheet = '';
    choice = picked = kind;
    if (kind === 'grain' || kind === 'carrot' || kind === 'plant' || treeIds().has(kind)) {
      tool = kind === 'grain' || kind === 'carrot' ? 'field' : 'plant';
      if (tool === 'plant' && !treeIds().has(kind)) choice = plantedSpecies();
      placement.setMode('select');
      return;
    }
    tool = 'place';
    placement.buildingKind = kind;
    setKind(kind);
    canvas.dataset['notice'] = '';
    placement.setMode(kind === 'road' ? 'road' : 'facility');
    if (kind !== 'road') placement.resetFacing();
  }
  function select(id: string) {
    reset();
    detail = id;
  }
  const timeToggle = () =>
    session().query().paused
      ? session().resume(performance.now())
      : session().pause(performance.now());
  function reservations(items: Item[]) {
    return items.length > 0 && items.every((o) => o.type === 'order' || o.type === 'plant');
  }
  function act(a: string) {
    if ((clearMenuOpen || failMenuOpen) && !a.startsWith('campaign-')) return;
    if (!a.startsWith('warn:')) warning = '';
    if (a === 'resources' || a === 'stats' || a === 'build' || a === 'erase') progressOpen = false;
    const s = session(),
      v = state();
    if (a === 'fire-on' || a === 'fire-grill') {
      s.replaceState(toggleFire(v, detail.slice(9), a === 'fire-on' ? 'on' : 'grill'));
      return;
    }
    if (a.startsWith('category:')) {
      const next = a.slice(9);
      if (BUILD_CATEGORIES.some((item) => item.id === next)) category = next as BuildCategoryId;
      if (next === 'road') beginPlace('road');
      else {
        picked = '';
        if (tool === 'place' || tool === 'field' || tool === 'plant') {
          choice = '';
          tool = 'build';
          clearRoad();
          draft = [];
          placement.setMode('select');
        }
      }
    } else if (a.startsWith('farm:')) farmTab = a.slice(5);
    else if (a.startsWith('stats:')) statsTab = a.slice(6);
    else if (a.startsWith('stock:')) stockTab = a.slice(6);
    else if (a.startsWith('warn:')) {
      warning = warning === a ? '' : a;
      warningUntil = performance.now() + 3600;
    } else if (a.startsWith('pick:')) {
      const id = a.slice(5);
      if (
        id === 'grain' ||
        id === 'carrot' ||
        id === 'plant' ||
        treeIds().has(id) ||
        v.stage.facilityCatalog.some((facility) => facility.kind === id)
      )
        beginPlace(id);
      else {
        picked = id;
        if (tool === 'place' || tool === 'field' || tool === 'plant') {
          choice = '';
          tool = 'build';
          clearRoad();
          draft = [];
          placement.setMode('select');
        } else if (!tool) tool = 'build';
      }
    } else if (a === 'commit') {
      if (picked) beginPlace(picked);
    } else if (a === 'hold') s.pause(performance.now());
    else if (a === 'play') s.resume(performance.now());
    else if (a === 'batch') {
      const ids = remaining();
      reset();
      tool = 'erase';
      pending = keepWorkshop(new Set(ids));
    } else if (a === 'pave') {
      if (!draft.length) return;
      const before = s.readState();
      if (!draft.every((p) => s.placeRoad(p).ok)) {
        s.replaceState(before);
        reset();
        notice = '위치가 변경됐습니다. 도로를 다시 선택하세요';
      } else {
        remember(before);
        const count = draft.length;
        reset();
        notice = '도로 ' + count + '칸 건설 예약';
      }
    } else if (a === 'till') {
      if (!draft.length) return;
      const cells = [...draft];
      const crop = choice;
      const before = s.readState();
      let count = 0;
      let unsown = 0;
      for (const p of cells) {
        if (!s.queryAgricultureAt(p.x, p.y).cultivable) continue;
        if (!s.registerAgriculturePlot(p.x, p.y).ok) continue;
        count++;
        const plot = s
          .readState()
          .agriculture.plots.find((item) => item.x === p.x && item.y === p.y);
        if (plot && (crop === 'grain' || crop === 'carrot') && !s.sowAgriculture(plot.id, crop).ok)
          unsown++;
      }
      if (!count) {
        s.replaceState(before);
        reset();
        notice = '경작할 수 없는 땅입니다';
      } else {
        remember(before);
        reset();
        notice = count + '칸 경작 예약' + (unsown ? '. 일부는 파종되지 않았습니다' : '');
      }
    } else if (a === 'seed') {
      if (!draft.length) return;
      const cells = [...draft];
      const before = s.readState();
      let count = 0;
      for (const p of cells) if (s.plantForestry(p.x, p.y, plantedSpecies()).ok) count++;
      if (!count) {
        s.replaceState(before);
        reset();
        notice = '심을 수 있는 칸이 없습니다';
      } else {
        remember(before);
        reset();
        notice = count + '칸 식재 예약';
      }
    } else if (a === 'tab') {
      mode = (mode + 1) % 3;
      focus(mode === 1, state());
      if (mode === 2) reset();
    } else if (a === 'close') {
      if (clearMenuOpen || failMenuOpen) return;
      if (progressOpen) progressOpen = false;
      else reset();
    } else if (a === 'progress') {
      if (detail === 'settings') detail = '';
      sheet = '';
      progressOpen = !progressOpen;
    } else if (a === 'progress-close') {
      progressOpen = false;
    } else if (a === 'campaign-continue') {
      clearMenuOpen = false;
      campaignHost?.continuePlay();
    } else if (a === 'campaign-next') {
      campaignHost?.nextStage();
    } else if (a === 'campaign-world') {
      campaignHost?.worldMap();
    } else if (a === 'campaign-retry') {
      failMenuOpen = false;
      firstFailHandled = false;
      reset();
      campaignHost?.retryAttempt();
    } else if (a === 'campaign-reopen') {
      if (session().queryCampaign().status === 'cleared') {
        campaignHost?.onReopen();
        clearMenuOpen = true;
      }
    } else if (a === 'campaign-save-retry') {
      const saved = campaignHost?.retrySave();
      saveError = saved?.ok ? null : (saved?.reason ?? '캠페인 기록 저장에 실패했습니다.');
    } else if (a === 'pause') timeToggle();
    else if (a.startsWith('speed')) {
      s.setSpeed(performance.now(), Number(a.slice(5)));
      if (s.query().paused) s.resume(performance.now());
    } else if (a === 'build' || a === 'erase') {
      const open =
        a === 'erase' ? tool === 'erase' : ['build', 'place', 'field', 'plant'].includes(tool);
      reset();
      if (!open) tool = a;
    } else if (a === 'resources' || a === 'stats') {
      const next = a === 'stats' ? 'stats' : 'resources';
      const open = sheet === next && !tool;
      reset();
      if (!open) sheet = next;
    } else if (a === 'settings') {
      const open = detail === 'settings';
      progressOpen = false;
      reset();
      if (!open) detail = 'settings';
    } else if (a === 'rotate') {
      if (v.stage.facilityCatalog.find((f) => f.kind === choice)?.rotationAllowed)
        placement.rotate();
    } else if (a.startsWith('new:')) beginPlace(a.slice(4));
    else if (a === 'single') {
      const id = detail;
      const next = keepWorkshop(new Set([id]));
      if (next.has(id)) {
        reset();
        tool = 'erase';
        pending.add(id);
      }
    } else if (a === 'confirm') {
      pending = keepWorkshop(pending);
      if (!pending.size) {
        render();
        return;
      }
      const cancel = reservations(objects(v).filter((o) => pending.has(key(o))));
      const next = removeBatch(v, pending);
      if (next) {
        const n = pending.size;
        const queued =
          next.constructionProgress.demolitions.length -
          (v.constructionProgress.demolitions?.length ?? 0);
        s.replaceState(next);
        reset();
        if (!cancel) tool = 'erase';
        notice = queued
          ? '건축가가 재활용하러 이동합니다'
          : n + (cancel ? '개 예약 취소 완료' : '개 재활용 완료');
      } else notice = '재고·배정 인원·작업을 정리한 후 다시 선택하세요. 재활용된 대상 없음';
    } else if (a === 'cancel') {
      pending.clear();
      notice = '';
    } else if (['field', 'plant', 'fell'].includes(a)) {
      reset();
      tool = a;
    } else if (a === 'follow') {
      follow = follow ? '' : detail;
    } else if (a === 'first') {
      s.replaceState(prioritize(v, detail.slice(6)));
      notice = '건설 우선순위 변경 완료';
    } else if (a === 'less' || a === 'more') {
      const id = detail.slice(9),
        l = s.queryLabor(id);
      if (l)
        notice = s.setWorkerTarget(id, l.generalTarget + (a === 'more' ? 1 : -1)).ok
          ? ''
          : '배정 범위를 확인하세요';
    } else if (a === 'stop-resowing') {
      notice = s.stopResowing(detail.slice(5)) ? '이번 작물까지만 재배합니다' : '농지를 확인하세요';
    } else if (a === 'sow' || a === 'harvest') {
      const id = detail.slice(5);
      notice = (a === 'sow' ? s.sowAgriculture(id) : s.harvestAgriculture(id)).ok
        ? ''
        : '현재 작업할 수 없습니다';
    } else {
      select(a);
      go(a);
    }
    render();
  }
  root.onclick = (e) => {
    const a = (e.target as HTMLElement).closest('button')?.dataset['a'];
    if (a) act(a);
  };
  function summary(o: Item) {
    const s = session(),
      v = state();
    const dots = (a: number, b: number) =>
      '<span class="seats" title="사용 ' +
      a +
      ' / ' +
      b +
      '">' +
      '●'.repeat(Math.min(a, b)) +
      '○'.repeat(Math.max(0, b - a)) +
      '</span>';
    const missing = (id: string) =>
      '<span class="missing" title="' +
      name(id) +
      ' 부족">' +
      (id === 'stone' ? '🪨' : id === 'food' ? '🍞' : id === 'plank' ? '🟫' : '🪵') +
      '<b>?</b></span>';
    if (o.type === 'order') {
      if (o.kind === 'road') return '';
      const q = s.queryConstructionOrders().find((t) => t.orderId === o.id);
      return q?.status === 'short'
        ? missing(q.lines.find((x) => x.unmet)?.resourceId ?? 'wood')
        : '';
    }
    const l = s.queryLabor(o.id),
      max = v.stage.laborCatalog.find((t) => t.facilityKind === o.kind)?.maxWorkers;
    if (
      o.kind === 'quarry' &&
      l &&
      !s.queryGatherSources().some((x) => x.resourceId === 'stone' && x.quantity > 0)
    )
      return dots(l.assignedIds.length, max ?? 0) + missing('stone');
    if (l && max) {
      const prod = s.queryProduction(o.id);
      return (
        dots(l.assignedIds.length, max) +
        (prod?.inputUnmet ? missing(prod.inputResourceId) : l.shortage ? ' !' : '')
      );
    }
    const cap = v.stage.housingCatalog.find((t) => t.facilityKind === o.kind);
    if (cap)
      return dots(
        v.residents.filter((r) => r.homeFacilityId === o.id).length,
        cap.residentCapacity,
      );
    const store = warehouse(v, o.id);
    if (store) return '창고 ' + store.percent + '%';
    return name(o.kind);
  }
  function content() {
    const s = session(),
      v = state(),
      all = objects(v);
    const link = (id: string) => btn('resident:' + id, person(id) + ' ↗');
    const cropName = (id: string | null) => (id === 'grain' ? '벼' : id ? name(id) : '작물 없음');
    const reservedCrop = (plotId: string, cropId: string | null) =>
      cropId ?? v.agriculture.tasks.find((task) => task.plotId === plotId)?.cropId ?? null;
    const phaseName = { empty: '비어 있음', growing: '성장 중', mature: '익음' };
    if (detail === 'settings')
      return (
        '<h2>조작법</h2><dl class="controls">' +
        [
          ['Tab', '모드 설정 (일반 / 집중 / 감상)'],
          ['B', '건설'],
          ['R', '회전'],
          ['F', '따라가기'],
          ['Space', '재생/일시정지'],
          ['숫자 1', '1배속'],
          ['숫자 2', '2배속'],
          ['숫자 4', '4배속'],
          ['Esc', '닫기'],
        ]
          .map(([key, label]) => '<div><dt>' + key + '</dt><dd>' + label + '</dd></div>')
          .join('') +
        '</dl>'
      );
    const r = v.residents.find((x) => 'resident:' + x.id === detail);
    if (r) {
      const job = v.labor.facilities.find((f) => f.generalAssignedIds.includes(r.id)),
        food = s.queryFood(r.id),
        carry = s.queryCarries().find((c) => c.residentId === r.id);
      const action = residentActivity(v, r);
      const activity = {
        'indoor-sleep': '취침',
        'outdoor-sleep': '야외 취침',
        working: '작업 중',
        eating: '식사 중',
        returning: '귀가 중',
        wandering: '산책 중',
        idle: '휴식',
      };
      return (
        '<h2>' +
        person(r.id) +
        '</h2>' +
        { adult: '성인', elderly: '노인', child: '어린이' }[lifeStage(v, r)] +
        ' ' +
        (r.sex === 'female' ? '여성' : '남성') +
        ' · ' +
        (v.uniformReturns?.some((x) => x.id === r.id)
          ? '작업복 반납 중'
          : v.workplaceVisits?.some((x) => x.id === r.id && !x.ready)
            ? '작업복 갈아입는 중'
            : activity[action]) +
        (carry ? '<p>' + name(carry.resourceId) + ' 운반 ' + carry.quantity + '</p>' : '') +
        (food ? '<p>' + (food.status === 'satiated' ? '포만' : '🍞 배고픔') + '</p>' : '') +
        '<p>' +
        [job?.facilityId, r.homeFacilityId]
          .map((id, i) => {
            const f = all.find((x) => x.id === id);
            return f ? btn(key(f), desc(f) + ' ↗') : i ? '거주지 없음' : '미배정';
          })
          .join(' ') +
        '</p>' +
        btn('follow', follow ? '따라가기 해제' : '주민 따라가기')
      );
    }
    const o = all.find((x) => key(x) === detail);
    if (!o) return '';
    if (o.type === 'plant')
      return (
        '<h2>식재 예약</h2><p class="status">아직 심기 전입니다</p>' +
        btn('single', '식재 취소') +
        batchButton()
      );
    const spec = v.stage.facilityCatalog.find((f) => f.kind === o.kind);
    const size = spec ? spec.width + '×' + spec.depth : '1×1';
    if (o.type === 'plot') {
      const p = s.queryAgriculturePlots().find((x) => x.plotId === o.id)!;
      return (
        '<h2>' +
        cropName(reservedCrop(p.plotId, p.cropId)) +
        ' 경작지</h2><p class="status">' +
        (p.reserved
          ? p.phase === 'empty'
            ? cropName(reservedCrop(p.plotId, p.cropId)) + ' 파종 예약'
            : '수확 예약됨'
          : phaseName[p.phase]) +
        '</p><p>' +
        size +
        '</p>' +
        (p.reserved
          ? ''
          : p.phase === 'empty'
            ? s.canSowAgriculture(p.plotId)
              ? btn('sow', '벼 반복 파종')
              : ''
            : p.phase === 'mature'
              ? btn('harvest', '수확')
              : '') +
        (p.repeatCropId ? btn('stop-resowing', '자동 재파종 중지') : '') +
        btn('single', '경작지 제거', 'danger')
      );
    }
    const labor = s.queryLabor(o.id);
    const prod = s.queryProduction(o.id);
    const status = labor?.shortage
      ? '일손 부족'
      : prod?.inputUnmet
        ? '재료 부족'
        : labor
          ? '정상 운영 중'
          : o.type === 'order'
            ? '건설 예약'
            : '운영 중';
    let body =
      (o.type === 'facility'
        ? '<div class="cabin">' + hut(o.kind === 'storage' ? '#526884' : '#487341') + '</div>'
        : '') +
      '<h2>' +
      desc(o) +
      '</h2><p class="status">' +
      status +
      '</p>';
    if (o.type === 'order')
      return body + btn('first', '최우선 건설') + btn('single', '건설 취소') + batchButton();
    if (o.kind === 'farm') {
      body +=
        '<div class="tabs">' +
        btn('farm:ops', '운영', farmTab === 'ops' ? 'on' : '') +
        btn('farm:plots', '경작지', farmTab === 'plots' ? 'on' : '') +
        btn('farm:info', '정보', farmTab === 'info' ? 'on' : '') +
        '</div>';
      if (farmTab === 'plots') {
        const farms = v.construction.facilities.filter((facility) => facility.kind === 'farm');
        const plots = s
          .queryAgriculturePlots()
          .filter((plot) => farmsManagingPlot(farms, plot).includes(o.id));
        return (
          body +
          '<p>맡은 경작지 ' +
          plots.length +
          '칸. ' +
          (farms.length <= 1
            ? '농장이 하나라 마을 경작지 전부를 맡습니다.'
            : '가장 가까운 농장이 맡고, 거리가 같으면 함께 맡습니다.') +
          '</p>' +
          plots
            .map((p) =>
              btn(
                'plot:' + p.plotId,
                cropName(reservedCrop(p.plotId, p.cropId)) +
                  ' · ' +
                  (p.reserved && p.phase === 'empty' ? '파종 예약' : phaseName[p.phase]),
              ),
            )
            .join('') +
          demolish(o.kind)
        );
      }
      if (farmTab === 'info')
        return (
          body +
          '<p>크기 ' +
          size +
          '</p><p>경작은 건설 메뉴의 작물에서 지정합니다. 이 농장은 가장 가까운 경작지를 맡습니다.</p>' +
          demolish(o.kind)
        );
    }
    if (labor) {
      const max = v.stage.laborCatalog.find((t) => t.facilityKind === o.kind)?.maxWorkers;
      body +=
        '<div class="crew"><span>작업자</span><b>' +
        labor.assignedIds.length +
        (max ? ' / ' + max : '') +
        '</b>' +
        btn('less', '−') +
        btn('more', '＋') +
        '</div><p>목표 ' +
        labor.generalTarget +
        ' · 부족 ' +
        labor.shortage +
        ' · 가용 ' +
        labor.availableCount +
        '</p><p>' +
        (labor.assignedIds.map(link).join('') || '배정된 주민 없음') +
        '</p>';
    }
    body += v.residents
      .filter((r) => r.homeFacilityId === o.id)
      .map((r) => link(r.id))
      .join('');
    const homeCap = v.stage.housingCatalog.find((t) => t.facilityKind === o.kind);
    if (homeCap) body += '<p>수용 ' + homeCap.residentCapacity + '명</p>';
    if (prod) {
      const prodText = {
        'needs-input': '재료 대기',
        'hauling-input': '재료 운반 중',
        producing: '생산 중',
        'output-full': '출력 공간 가득',
        'hauling-output': '생산물 운반 중',
        'awaiting-storage': '창고 대기',
      }[prod.status];
      body +=
        '<p>' +
        prodText +
        ' · ' +
        name(prod.inputResourceId) +
        ' ' +
        prod.inputDelivered +
        '/' +
        prod.inputRequired +
        ' → ' +
        name(prod.outputResourceId) +
        ' ' +
        prod.outputStored +
        '/' +
        prod.outputCapacity +
        '</p><div class="meter"><i style="width:' +
        Math.round(prod.progress * 100) +
        '%"></i></div>';
    }
    const store = warehouse(v, o.id);
    if (store) {
      body += store.html;
      const inbound = v.economy.inboundReservations.filter((r) => r.destinationFacilityId === o.id);
      body += inbound.length
        ? inbound
            .map((r) => '<p>입고 예정 ' + name(r.resourceId) + ' ' + r.quantity + '</p>')
            .join('')
        : '<p>입고 예정 없음</p>';
    }
    if (o.kind === 'forestry-office' || o.kind === 'test-gather') {
      const trees = s.queryForestryTrees();
      body +=
        '<p>성장 중 ' +
        trees.filter((x) => x.phase === 'growing').length +
        ' · 성목 ' +
        trees.filter((x) => x.phase === 'mature').length +
        ' · 현장 식사용 열매 ' +
        trees.reduce((n, t) => n + t.fruitCount, 0) +
        '개' +
        '</p>' +
        (o.kind === 'forestry-office'
          ? '<p>묘목은 건설 메뉴의 나무에서 지정합니다.</p>'
          : btn('fell', '벌목 구역 지정'));
    }
    if (o.kind === 'campfire') {
      const fire = v.campfires?.find((x) => x.id === o.id);
      const lit = fire && fireLit(v, fire);
      const count =
        fire?.seats.filter((a) =>
          v.residents.some(
            (r) =>
              r.id === a.id &&
              r.status === 'idle' &&
              r.cell.x === a.cell.x &&
              r.cell.y === a.cell.y,
          ),
        ).length ?? 0;
      const status = !fire?.on
        ? '꺼짐'
        : !fireHours(v)
          ? '밤 대기'
          : lit
            ? '불멍 중'
            : fire.seats.length
              ? '이동 중'
              : '주민 또는 목재 대기';
      body +=
        '<p>' +
        status +
        ' · ' +
        (fireHours(v) ? count : 0) +
        '/2명</p>' +
        btn('fire-on', '불멍 · ' + (fire?.on ? 'ON' : 'OFF'), fire?.on ? 'on' : '') +
        btn('fire-grill', '생선 굽기 · ' + (fire?.grill ? 'ON' : 'OFF'), fire?.grill ? 'on' : '') +
        '<p>19시부터 취침 전 · 하루 목재 1개</p>' +
        (fire?.mealDay === v.time.day
          ? '<p>' +
            (fire.diner && v.residents.some((r) => r.id === fire.diner)
              ? person(fire.diner) + ' · '
              : '') +
            '구운 생선 1인분 섭취 완료</p>'
          : fire?.grill
            ? '<p>불멍 중 생선 1개로 1인분</p>'
            : '');
    }
    if (o.kind === 'fishing-hut') {
      const pond = connectedTerrainCells(v, o.id, 'water');
      const remaining = v.logistics.sources
        .filter((item) => item.kind === 'shoal' && pond.has(item.y * v.world.width + item.x))
        .reduce((sum, item) => sum + item.quantity, 0);
      const amount =
        v.production.outputBuffer.find((b) => b.facilityId === o.id && b.resourceId === 'fish')
          ?.quantity ?? 0;
      const capacity = v.stage.facilityCatalog.find((f) => f.kind === o.kind)?.outputStore
        ?.capacity;
      body +=
        '<p>연못의 생선 ' +
        remaining +
        (capacity ? ' · 보관 ' + amount + ' / ' + capacity : '') +
        '</p>';
    }
    if (o.kind === 'quarry') {
      const sources = s.queryGatherSources().filter((x) => x.resourceId === 'stone');
      body +=
        '<p>채석 가능 ' +
        sources.reduce((sum, x) => sum + x.quantity, 0) +
        ' · 운반 중 ' +
        s.queryCarries().filter((x) => x.resourceId === 'stone').length +
        '</p>';
    }
    if (o.kind === 'builders-workshop')
      body += all
        .filter((x) => x.type === 'order')
        .map((x) => {
          const mark = summary(x);
          return btn(key(x), name(x.kind) + (mark ? ' ' + mark : ''));
        })
        .join('');
    if (o.kind !== 'farm') body += '<p>크기 ' + size + '</p>';
    return body + demolish(o.kind);
  }

  function put(n: HTMLElement, html: string) {
    if (n.dataset['html'] !== html) {
      n.innerHTML = html;
      n.dataset['html'] = html;
    }
    n.hidden = !html;
  }
  function render() {
    root.hidden = mode === 2;
    if (mode === 2) return;
    const s = session(),
      t = s.query(),
      v = state(),
      all = objects(v),
      campaignView = s.queryCampaign();
    if (v.playId !== seenPlayId) {
      seenPlayId = v.playId;
      progressOpen = false;
      firstClearHandled = false;
      firstFailHandled = false;
      clearMenuOpen = false;
      failMenuOpen = false;
      saveError = null;
    }
    if (campaignView.active && campaignView.status === 'cleared' && !firstClearHandled) {
      firstClearHandled = true;
      const saved = campaignHost?.onCleared();
      saveError = saved && !saved.ok ? (saved.reason ?? '캠페인 기록 저장에 실패했습니다.') : null;
      clearMenuOpen = true;
    }
    if (campaignView.active && campaignView.status === 'failed' && !firstFailHandled) {
      firstFailHandled = true;
      failMenuOpen = true;
      campaignHost?.onFailed();
    }
    if (mode === 1) focus(true, v);
    const metrics = s.queryVillage();
    const understaffed = v.labor.facilities.filter(
      (f) => (s.queryLabor(f.facilityId)?.shortage ?? 0) > 0,
    ).length;
    const message = [
      metrics.shortOrders ? '자재 부족 ' + metrics.shortOrders + '건' : '',
      metrics.storageFull ? '저장 공간 부족 ' + metrics.storageFull + '곳' : '',
      understaffed ? '일손 부족 ' + understaffed + '곳' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (alerts.textContent !== message) alerts.textContent = message;
    const selectedOrder = all.find((o) => key(o) === detail && o.type === 'order');
    showPlanned(
      selectedOrder !== undefined && selectedOrder.kind !== 'road' ? selectedOrder.id : null,
    );
    clockLabel.textContent = t.day + '일차 · ' + t.label.slice(-5);
    holdButton.setAttribute('aria-pressed', String(t.paused));
    playButton.setAttribute('aria-pressed', String(!t.paused));
    holdButton.classList.toggle('on', t.paused);
    playButton.classList.toggle('on', !t.paused);
    const rate = s.playback();
    const nightPlay = rate.automatic;
    const dial = dialPosition(v.time.minuteOfDay, v.stage.daylight, rate.environment === 'day');
    sky.dataset['phase'] = dial.phase;
    orb.setAttribute('transform', `translate(${dial.x} ${dial.y})`);
    for (const button of speedButtons) {
      button.disabled = nightPlay || t.paused;
      button.classList.toggle('on', !t.paused && button.dataset['a'] === 'speed' + rate.speed);
    }
    const stock = s.queryStock();
    for (const id of ['wood', 'stone', 'plank'] as const)
      resourceCount.get(id)!.textContent = String(stock.find((x) => x.id === id)?.quantity ?? 0);
    resourceCount.get('food')!.textContent = String(foodQuantity(stock));
    const stats = s.queryVillageStats();
    put(population, villageHeader(stats));
    if (
      performance.now() >= warningUntil ||
      (warning === 'warn:home' ? !stats.homeless : !stats.unassigned)
    )
      warning = '';
    put(signals, villageWarnings(stats, warning));
    root.classList.toggle('stage-cleared', campaignView.status === 'cleared');
    const progressIcon = glyph.progress;
    const selection = all.filter((o) => pending.has(key(o)));
    const buildOpen = ['build', 'place', 'field', 'plant'].includes(tool);

    const iconButton = (a: string, label: string, image: string, on = false) =>
      '<button class="rail-btn' +
      (on ? ' on' : '') +
      '" data-a="' +
      a +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      '">' +
      image +
      '</button>';
    put(
      rail,
      iconButton('tab', labels[mode] + ' · 보기 전환', glyph.eye, mode === 1) +
        iconButton('resources', '자원', glyph.box, sheet === 'resources') +
        iconButton('stats', '통계', glyph.stats, sheet === 'stats') +
        iconButton('build', '건설', glyph.hammer, buildOpen) +
        iconButton('erase', '재활용', glyph.erase, tool === 'erase') +
        iconButton('settings', '조작 안내', glyph.help, detail === 'settings') +
        (campaignView.active ? iconButton('progress', '진행도', progressIcon, progressOpen) : ''),
    );
    const trayBody = trayHtml();
    put(tray, campaignTray(trayBody, campaignView.active));
    rail.hidden = !tray.hidden;
    tray.classList.toggle('placement', tool === 'place' && !draft.length);
    panel.classList.toggle('facility', detail.startsWith('facility:'));
    panel.classList.toggle(
      'logging',
      all.some((o) => key(o) === detail && o.kind === 'lumbercamp'),
    );
    function price(kind: string) {
      const lines = v.stage.constructionCatalog.filter((x) => x.facilityKind === kind);
      if (!lines.length) return '비용 없음';
      return lines.map((x) => name(x.resourceId) + ' ' + x.quantity).join(' · ');
    }
    function affordable(kind: string) {
      const need = new Map<string, number>();
      for (const line of v.stage.constructionCatalog)
        if (line.facilityKind === kind)
          need.set(line.resourceId, (need.get(line.resourceId) ?? 0) + line.quantity);
      for (const [id, quantity] of need) if (availableForNewSupply(v, id) < quantity) return false;
      return true;
    }
    function campaignTray(body: string, active: boolean) {
      if (!body) return '';
      if (!active) {
        return body.includes('data-a="close"')
          ? body
          : body + iconButton('close', '닫기', glyph.close);
      }
      const stripped = body
        .replace(/<button class="rail-btn[^"]*" data-a="close"[\s\S]*?<\/button>/, '')
        .replace(/<button class="[^"]*" data-a="close">[\s\S]*?<\/button>/, '');
      return (
        stripped +
        campaignFooterToolsHtml({
          settingsOn: detail === 'settings',
          progressOn: progressOpen,
          includeSettings: true,
          includeClose: true,
          helpIcon: glyph.help,
          progressIcon,
          closeIcon: glyph.close,
        })
      );
    }
    function trayHtml() {
      if (draft.length)
        return (
          btn(
            tool === 'field' ? 'till' : tool === 'plant' ? 'seed' : 'pave',
            draft.length + '칸 확인',
            'go',
          ) + btn('close', '취소')
        );
      if (tool === 'place' || tool === 'field' || tool === 'plant' || tool === 'fell') {
        const placing =
          choice === 'grain'
            ? '벼 경작지'
            : choice === 'carrot'
              ? '당근 경작지'
              : tool === 'plant'
                ? name(plantedSpecies()) + ' 묘목'
                : name(choice || tool);

        if (tool === 'place') {
          const costs = v.stage.constructionCatalog
            .filter((x) => x.facilityKind === choice)
            .map(
              (x) =>
                '<span title="' +
                name(x.resourceId) +
                '">' +
                (x.resourceId === 'wood' || x.resourceId === 'stone' || x.resourceId === 'plank'
                  ? glyph[x.resourceId]
                  : name(x.resourceId)) +
                x.quantity +
                '</span>',
            )
            .join('');
          return (
            (choice === 'road' ? '' : hut(choice === 'storage' ? '#526884' : '#446850')) +
            '<strong>' +
            placing +
            '</strong>' +
            (choice === 'fishing-hut' ? '<span>물가에 배치</span>' : '') +
            costs +
            (v.stage.facilityCatalog.find((f) => f.kind === choice)?.rotationAllowed
              ? iconButton('rotate', '회전', glyph.rotate)
              : '') +
            iconButton('close', '취소', glyph.close)
          );
        }
        return (
          '<p>' +
          placing +
          (tool === 'fell' ? ' · 성목 선택' : ' · 드래그로 구역 지정') +
          '</p>' +
          btn('close', '취소')
        );
      }
      if (tool === 'erase') {
        const kinds = [...new Set(selection.map((o) => name(o.kind)))];
        return (
          '<p>' +
          (pending.size
            ? kinds
                .map((n) => n + ' ' + selection.filter((o) => name(o.kind) === n).length)
                .join(' · ') + (reservations(selection) ? ' · 예약 취소' : ' · 완성된 대상 재활용')
            : '완성된 건물은 재활용, 건설·식재 예약은 취소, 도로와 경작지는 제거입니다. 클릭하거나 드래그하세요.') +
          '</p>' +
          (pending.size
            ? btn(
                'confirm',
                pending.size + (reservations(selection) ? '개 예약 취소' : '개 재활용 확정'),
                'danger',
              ) + btn('cancel', '다시 선택')
            : '') +
          btn('close', '재활용 종료')
        );
      }

      if (tool !== 'build') return '';
      const kinds = [
        ...new Map(
          v.stage.facilityCatalog
            .filter((f) => f.kind !== 'road' && categoryOf(f.kind) === category)
            .map((f) => [f.kind, f]),
        ).values(),
      ];
      let cards = '';
      if (category === 'crop') {
        for (const crop of cropOffers(v.stage.cropCatalog.map((c) => c.cropId)))
          cards +=
            '<button data-a="pick:' +
            crop.cropId +
            '" class="card' +
            (picked === crop.cropId ? ' on' : '') +
            '"' +
            (crop.enabled ? '' : ' disabled') +
            '><b>' +
            crop.label +
            '</b><small>1×1</small><small>' +
            crop.note +
            '</small></button>';
      } else if (category === 'tree') {
        const species = v.stage.treeCatalog;
        cards += species.length
          ? species
              .map(
                (tree) =>
                  '<button data-a="pick:' +
                  tree.speciesId +
                  '" class="card' +
                  (picked === tree.speciesId ? ' on' : '') +
                  '"><b>' +
                  name(tree.speciesId) +
                  ' 묘목</b><small>1×1</small><small>비용 없음</small></button>',
              )
              .join('')
          : '<p class="empty">이 마을에는 심을 수 있는 나무가 없습니다.</p>';
      } else if (category === 'road') {
        cards +=
          '<button data-a="pick:road" class="card' +
          (picked === 'road' ? ' on' : '') +
          '"><b>도로</b><small>1×1</small><small>' +
          price('road') +
          '</small></button>';
      } else if (!kinds.length) cards = '<p class="empty">배치할 수 있는 항목이 없습니다.</p>';
      else
        for (const facility of kinds) {
          const ok = affordable(facility.kind);
          cards +=
            '<button data-a="pick:' +
            facility.kind +
            '" class="card' +
            (picked === facility.kind ? ' on' : '') +
            '"><b>' +
            name(facility.kind) +
            '</b><small>' +
            facility.width +
            '×' +
            facility.depth +
            '</small><small>' +
            price(facility.kind) +
            (ok ? '' : ' · 자재 부족') +
            '</small></button>';
        }
      const pickedKind = picked;
      const cropReady = ['grain', 'carrot'].includes(pickedKind)
        ? cropOffers(v.stage.cropCatalog.map((c) => c.cropId)).some(
            (crop) => crop.cropId === pickedKind && crop.enabled,
          )
        : false;
      const showPick =
        !!pickedKind &&
        (!['grain', 'carrot'].includes(pickedKind) || cropReady) &&
        (!treeIds().has(pickedKind) || session().hasTrees()) &&
        (pickedKind !== 'plant' || session().hasTrees());
      const detailCard = showPick
        ? '<div class="pick"><h3>' +
          (['grain', 'carrot'].includes(pickedKind)
            ? (pickedKind === 'carrot' ? '당근' : '벼') + ' 경작지'
            : treeIds().has(pickedKind)
              ? name(pickedKind) + ' 묘목'
              : pickedKind === 'plant'
                ? '묘목 심기'
                : name(pickedKind)) +
          '</h3><p>' +
          (['grain', 'carrot', 'plant'].includes(pickedKind) || treeIds().has(pickedKind)
            ? '1×1 · 비용 없음'
            : price(pickedKind)) +
          '</p>' +
          (!['grain', 'carrot', 'plant', 'road'].includes(pickedKind) &&
          !treeIds().has(pickedKind) &&
          !affordable(pickedKind)
            ? '<p>지금 자재는 부족하지만 예약은 할 수 있습니다.</p>'
            : '') +
          btn('commit', '배치하기', 'go') +
          '</div>'
        : '';
      return (
        '<div class="cats">' +
        BUILD_CATEGORIES.map((item) =>
          btn('category:' + item.id, item.label, category === item.id ? 'on' : ''),
        ).join('') +
        '</div><div class="cards">' +
        cards +
        detailCard +
        '</div>'
      );
    }
    if (clearMenuOpen || failMenuOpen) {
      sheet = '';
      warning = '';
    }
    put(
      villageSheet,
      sheet === 'stats'
        ? statsPanel(stats, statsTab)
        : sheet === 'resources'
          ? stockPanel(stock, stockTab)
          : '',
    );
    const body = detail ? content() : '';
    if (detail && !body) {
      detail = '';
      follow = '';
    }
    put(panel, body ? btn('close', '✕', 'close') + body : '');
    if (clearMenuOpen || failMenuOpen) progressOpen = false;
    const progressHtml =
      progressOpen && campaignView.active ? campaignProgressHtml(campaignView) : '';
    if (progressPanel.dataset['html'] !== progressHtml) {
      progressPanel.innerHTML = progressHtml;
      progressPanel.dataset['html'] = progressHtml;
    }
    progressPanel.hidden = !progressHtml;
    const dialogHtml = clearMenuOpen
      ? campaignClearDialogHtml({
          title: campaignView.title,
          nextStageId: campaignView.nextStageId,
          saveError,
        })
      : failMenuOpen
        ? campaignFailDialogHtml(campaignView.failReason ?? '이번 도전에 실패했습니다.')
        : '';
    if (campaignLayer.dataset['html'] !== dialogHtml) {
      campaignLayer.innerHTML = dialogHtml;
      campaignLayer.dataset['html'] = dialogHtml;
    }
    campaignLayer.hidden = !dialogHtml;
    if (dialogHtml && !campaignLayer.contains(document.activeElement)) {
      campaignLayer.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    }
    clearButton.hidden = campaignView.status !== 'cleared' || clearMenuOpen || failMenuOpen;
    const msg = canvas.dataset['notice'];
    put(
      hint,
      (tool === 'place' && msg && msg !== 'None'
        ? msg.startsWith('Placed')
          ? '배치 완료'
          : '배치할 수 없는 위치입니다'
        : '') ||
        notice ||
        [...new Set(selection.map((o) => name(o.kind)))]
          .map((n) => n + ' ' + selection.filter((o) => name(o.kind) === n).length)
          .join(' · '),
    );
    let html = '';
    function pin(id: string, p: Point, h: number, label: string, cls = '') {
      const pt = project(p, h);
      if (pt.z < 0 || pt.z > 1) return;
      html +=
        '<div style="left:' +
        Math.round(pt.x) +
        'px;top:' +
        Math.round(pt.y) +
        'px">' +
        btn(id, label, cls) +
        '</div>';
    }
    function alertText(o: Item): string {
      if (o.type === 'order') {
        const order = s.queryConstructionOrders().find((item) => item.orderId === o.id);
        return order?.status === 'short' ? '재료 부족' : '';
      }
      if (o.type !== 'facility') return '';
      const crew = s.queryLabor(o.id);
      if (crew && crew.shortage > 0) return '일손 부족';
      if (s.queryProduction(o.id)?.inputUnmet) return '재료 부족';
      if (
        o.kind === 'quarry' &&
        crew &&
        !s.queryGatherSources().some((item) => item.resourceId === 'stone' && item.quantity > 0)
      )
        return '채석 없음';
      if (o.kind === 'storage') {
        const slots = v.economy.storage.find((item) => item.facilityId === o.id)?.slots ?? [];
        if (
          slots.length > 0 &&
          (sharedAvailableVolume(v, o.id) === 0 ||
            (sharedCapacityVolume(v, o.id) === null &&
              slots.every(
                (slot) =>
                  slot.quantity *
                    (v.stage.resourceCatalog.find((r) => r.id === slot.resourceId)?.unitVolume ??
                      1) >=
                  slot.capacityVolume,
              )))
        )
          return '공간 부족';
      }
      return '';
    }
    for (const o of all) {
      if (pending.has(key(o))) pin(key(o), center(o), 0.35, '✕ ' + name(o.kind), 'danger');
      const alert = alertText(o);
      const label =
        alert ||
        (mode === 1 && (o.type === 'facility' || o.type === 'order') ? summary(o) : '') ||
        (key(o) === detail || key(o) === hover ? name(o.kind) : '');
      if (label) pin(key(o), center(o), o.type === 'order' ? 0.8 : 1.2, label, alert ? 'gold' : '');
    }
    if (!tool)
      for (const r of residents()) {
        if (r.pose === 'hidden') continue;
        const food = s.queryFood(r.id);
        if (!food || food.status === 'satiated') continue;
        if (mode === 1 || food.status === 'no-supply')
          pin(
            'resident:' + r.id,
            { x: r.x + 0.28, y: r.y },
            1.15,
            food.status === 'no-supply' ? '공급 없음' : '배고픔',
            'gold',
          );
      }
    pins.classList.toggle('pass', !!tool);
    put(pins, html);
  }
  const point = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
  function cell(p: Point) {
    const hit = scene.pick(p.x, p.y, (m) => m.name.startsWith('terrain:')).pickedPoint,
      k = state().world.cellSize;
    return hit ? { x: Math.floor(hit.x / k), y: Math.floor(hit.z / k) } : null;
  }
  function choose(a: Point, b: Point) {
    const at = cell(b),
      single = Math.hypot(a.x - b.x, a.y - b.y) < 6;
    pending = keepWorkshop(
      new Set(
        objects(state())
          .filter((o) =>
            o.cells.some((c) => {
              if (single) return at && at.x === c.x && at.y === c.y;
              const p = project(c);
              return (p.x - a.x) * (p.x - b.x) <= 0 && (p.y - a.y) * (p.y - b.y) <= 0;
            }),
          )
          .map(key),
      ),
    );
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button === 2) {
        orbit = point(e);
        return;
      }
      if (e.button !== 0 || mode === 2) return;

      drag = point(e);
      canvas.setPointerCapture(e.pointerId);
    },
    true,
  );
  canvas.addEventListener('pointerleave', () => {
    if (!draft.length) clearRoad();
    placement.leave();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!tool) {
      const at = cell(point(e));
      const hit = at
        ? objects(state()).find((o) => o.cells.some((c) => c.x === at.x && c.y === at.y))
        : undefined;
      hover = hit ? key(hit) : '';
    } else hover = '';
    if (orbit && Math.hypot(e.clientX - orbit.x, e.clientY - orbit.y) > 4) orbit = null;
    if (tool === 'plant' && drag) {
      const end = cell(point(e));
      roadGhost(end, (p) => session().canPlantForestry(p.x, p.y, plantedSpecies()), fieldRect(end));
      return;
    }
    if (tool === 'field' && drag) {
      const end = cell(point(e));
      roadGhost(end, (p) => session().queryAgricultureAt(p.x, p.y).cultivable, fieldRect(end));
      return;
    }
    if (choice === 'road' && !draft.length) {
      const end = cell(point(e));
      roadGhost(end, () => true, routeFrom(end));
      return;
    }
    if (!drag || !['erase', 'fell'].includes(tool)) return;
    const p = point(e);
    box.hidden = false;
    box.style.cssText =
      'left:' +
      Math.min(p.x, drag.x) +
      'px;top:' +
      Math.min(p.y, drag.y) +
      'px;width:' +
      Math.abs(p.x - drag.x) +
      'px;height:' +
      Math.abs(p.y - drag.y) +
      'px';
    box.style.borderColor = tool === 'erase' ? '#be4435' : '#247454';
    box.style.background = tool === 'erase' ? '#ff603422' : '#55bf5522';
    if (tool === 'erase') choose(drag, p);
    render();
  });
  canvas.addEventListener('pointercancel', () => {
    if (drag) {
      drag = null;
      pending.clear();
      box.hidden = true;
      if (!draft.length) clearRoad();
    }
  });
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (e.button === 2 && orbit) {
        orbit = null;
        act('close');
        return;
      }
      if (e.button !== 0 || !drag) return;
      const end = point(e);
      if (Math.hypot(end.x - drag.x, end.y - drag.y) < 6) {
        const p = end,
          c = cell(p);
        const r = residents().find((x) => {
          const pt = project(x, 0.48);
          return x.pose !== 'hidden' && Math.hypot(p.x - pt.x, p.y - pt.y) < 23;
        });
        const list = objects(state());
        function ancestor(n: Node | null): Node | null {
          while (n && !/^(facility|order):/.test(n.name)) n = n.parent;
          return n;
        }
        const mesh = scene.pick(
          p.x,
          p.y,
          (m) => m.isEnabled() && m.isVisible && !!ancestor(m),
        ).pickedMesh;
        const hit = ancestor(mesh);
        const o =
          list.find((x) => key(x) === hit?.name) ??
          list.find((x) => x.cells.some((t) => t.x === c?.x && t.y === c?.y));

        if (!tool) {
          select(r ? 'resident:' + r.id : o ? key(o) : '');
          render();
          return;
        }
        const target = r
          ? 'resident:' + r.id
          : o && ['facility', 'order', 'plant'].includes(o.type)
            ? key(o)
            : '';
        if (target) {
          const erase = tool === 'erase' && !pending.size && !r;
          select(target);
          if (erase) {
            tool = 'erase';
            pending = keepWorkshop(new Set([target]));
          }
          render();
          return;
        }
      }
      if (draft.length || (pending.size && tool !== 'erase')) {
        drag = null;
        box.hidden = true;
        return;
      }

      if (tool === 'plant') {
        const end = cell(point(e));
        const cells = fieldRect(end).filter((p) =>
          session().canPlantForestry(p.x, p.y, plantedSpecies()),
        );
        drag = null;
        box.hidden = true;
        draft = cells;
        roadGhost(end, () => true, cells);
        notice = cells.length ? '확인하면 이 칸에 묘목을 심습니다' : '심을 수 있는 칸이 없습니다';
        render();
        return;
      }
      if (tool === 'field') {
        const end = cell(point(e));
        const cells = fieldRect(end).filter(
          (p) => session().queryAgricultureAt(p.x, p.y).cultivable,
        );
        drag = null;
        box.hidden = true;
        draft = cells;
        roadGhost(end, () => true, cells);
        notice = cells.length
          ? '확인하면 황색으로 예약되고, 농부가 경작하면 밭이 됩니다'
          : '경작할 수 없는 땅입니다';
        render();
        return;
      }
      if (choice === 'road') {
        const end = cell(point(e));
        draft = routeFrom(end);
        drag = null;
        roadGhost(end, () => true, draft);
        notice = draft.length ? '확인하면 이 경로로 건설합니다' : '건설 가능한 칸이 없습니다';
        render();
        return;
      }
      const a = drag,
        p = point(e),
        c = cell(p);
      drag = null;
      box.hidden = true;
      if (tool === 'erase') {
        notice = '';
        choose(a, p);
      } else if (tool === 'fell') {
        const at = cell(a);
        if (!at || !c) return;
        let count = 0;
        const s = session(),
          trees = s.queryForestryTrees();
        for (let y = Math.min(at.y, c.y); y <= Math.max(at.y, c.y); y++)
          for (let x = Math.min(at.x, c.x); x <= Math.max(at.x, c.x); x++) {
            const tree = trees.find((t) => t.x === x && t.y === y);
            if (tree && s.fellForestry(tree.treeId).ok) count++;
          }
        notice = count ? count + '칸 작업 예약' : '작업 가능한 대상 없음';
      }
      render();
    },
    true,
  );
  window.addEventListener('keydown', (e) => {
    if (clearMenuOpen || failMenuOpen) {
      if (e.key === 'Tab') {
        e.preventDefault();
        const controls = Array.from(
          campaignLayer.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
        );
        const index = controls.findIndex((button) => button === document.activeElement);
        controls[(index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
      }
      return;
    }
    if (progressOpen && e.key === 'Escape') {
      e.preventDefault();
      act('progress-close');
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
    if (
      e.code === 'Space' &&
      !session().query().paused &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible')
    )
      return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!e.repeat) act('tab');
      return;
    }
    if (mode === 2 || e.repeat) return;
    const speed =
      (
        {
          Digit1: 1,
          Digit2: 2,
          Digit4: 4,
          Numpad1: 1,
          Numpad2: 2,
          Numpad4: 4,
        } as Record<string, number>
      )[e.code] ?? (e.key === '1' || e.key === '2' || e.key === '4' ? Number(e.key) : 0);
    if (speed && session().query().speeds.includes(speed)) {
      e.preventDefault();
      if (session().playback().automatic) {
        if (session().query().paused) act('play');
      } else act('speed' + speed);
      return;
    }
    const action = (
      {
        Escape: 'close',
        KeyB: 'build',
        KeyR: tool === 'place' ? 'rotate' : '',
        KeyF: detail.startsWith('resident:') ? 'follow' : '',
        Space: 'pause',
      } as Record<string, string>
    )[e.code];
    if (action) {
      e.preventDefault();
      act(action);
    }
  });
  box.hidden = true;
  render();
  return () => {
    if (follow) go(follow);
    if (performance.now() - last > 120) {
      last = performance.now();
      render();
    }
  };
}
