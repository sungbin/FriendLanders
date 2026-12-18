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
import { lifeStage, residentActivity } from 'game-core';
import { objects, key, removeBatch, prioritize, titles, type Item } from '../application/town';
import type { GameSession } from '../application/game-session';
import type { PlacementController } from './placement-controller';
import './town.css';
type Point = { x: number; y: number };
export function mountTown(
  scene: Scene,
  canvas: HTMLCanvasElement,
  get: () => GameSession,
  placement: PlacementController,
  setKind: (kind: string) => void,
) {
  const root = document.createElement('div');
  root.id = 'town';
  document.body.classList.add('town-play');
  document.body.append(root);
  root.innerHTML =
    '<header></header><div class="pins"></div><aside></aside><footer></footer><div class="hint"></div><div class="box"></div>';
  const find = (s: string) => root.querySelector<HTMLElement>(s)!;
  const top = find('header'),
    panel = find('aside'),
    foot = find('footer'),
    pins = find('.pins'),
    hint = find('.hint'),
    box = find('.box');
  let mode = 0,
    tool = '',
    detail = '',
    follow = '',
    notice = '',
    choice = '',
    drag: Point | null = null,
    last = 0;
  let pending = new Set<string>();
  const session = () => get(),
    state = () => get().readState();
  const labels = ['기본', '마을 개발', '감상'];
  const name = (id: string) => titles[id] ?? id;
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
  function roadGhost(end: Point | null, ok = (p: Point) => session().previewRoad(p).ok) {
    clearRoad();
    roadPath(end).forEach((p, i) => {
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
  let category = '생활';
  const groups = ['생활', '생산', '농림', '도로'];
  function group(kind: string) {
    if (kind === 'road') return '도로';
    if (['simple-facility', 'storage'].includes(kind)) return '생활';
    if (['farm', 'forestry-office', 'test-gather', 'lumbercamp'].includes(kind)) return '농림';
    return '생산';
  }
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
    tool = detail = follow = notice = choice = '';
    pending.clear();
    drag = null;
    box.hidden = true;
    placement.setMode('select');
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
    const s = session(),
      v = state();
    if (a.startsWith('category:')) category = a.slice(9);
    else if (a === 'batch') {
      const ids = remaining();
      reset();
      tool = 'erase';
      pending = new Set(ids);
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
    } else if (a === 'tab') {
      mode = (mode + 1) % 3;
      if (mode === 2) reset();
    } else if (a === 'close') reset();
    else if (a === 'pause') timeToggle();
    else if (a.startsWith('speed')) s.setSpeed(performance.now(), Number(a.slice(5)));
    else if (a === 'build' || a === 'erase') {
      reset();
      tool = a;
    } else if (a === 'rotate') {
      if (v.stage.facilityCatalog.find((f) => f.kind === choice)?.rotationAllowed)
        placement.rotate();
    } else if (a.startsWith('new:')) {
      reset();
      choice = a.slice(4);
      placement.buildingKind = choice;
      setKind(choice);
      tool = 'place';
      canvas.dataset['notice'] = '';
      placement.setMode(choice === 'road' ? 'road' : 'facility');
    } else if (a === 'single') {
      const id = detail;
      reset();
      tool = 'erase';
      pending.add(id);
    } else if (a === 'confirm') {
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
          ? '건축가가 해체하러 이동합니다'
          : n + (cancel ? '개 예약 취소 완료' : '개 해체 완료');
      } else notice = '재고·배정 인원·작업을 정리한 후 다시 선택하세요. 해체된 대상 없음';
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
      const list = s
          .queryConstructionOrders()
          .slice()
          .sort((a, b) => a.sequence - b.sequence),
        q = list.find((t) => t.orderId === o.id);
      return q
        ? '#' +
            (list.indexOf(q) + 1) +
            ' · ' +
            Math.round(q.progress * 100) +
            '%' +
            (q.status === 'short'
              ? missing(q.lines.find((x) => x.unmet)?.resourceId ?? 'wood')
              : '')
        : '대기';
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
    const slots = v.economy.storage.find((t) => t.facilityId === o.id)?.slots;
    if (slots?.length)
      return (
        '창고 ' +
        Math.round(
          (100 * slots.reduce((n, x) => n + x.quantity, 0)) /
            slots.reduce((n, x) => n + x.capacityVolume, 0),
        ) +
        '%'
      );
    return name(o.kind);
  }
  function content() {
    const s = session(),
      v = state(),
      pop = s.queryVillage(),
      all = objects(v);
    const link = (id: string) => btn('resident:' + id, person(id) + ' ↗');
    if (detail === 'population')
      return (
        '<h2>마을 주민</h2>성인 ' +
        pop.adults +
        ' · 어린이 ' +
        pop.children +
        ' · 노인 ' +
        pop.elderly +
        '<p>배정 ' +
        pop.assigned +
        ' · 가용 ' +
        pop.unassigned +
        ' · 배고픔 ' +
        pop.hungry +
        '</p>' +
        v.residents
          .map(
            (r) =>
              link(r.id) +
              (s.queryFood(r.id) && s.queryFood(r.id)?.status !== 'satiated' ? ' 🍞' : ''),
          )
          .join('')
      );
    if (detail === 'stock')
      return (
        '<h2>마을 재고</h2>' +
        s
          .queryResources()
          .map((x) => '<p>' + name(x.id) + '　' + x.quantity + '</p>')
          .join('') +
        all
          .filter((o) => o.kind === 'storage')
          .map((o) => btn(key(o), desc(o) + ' ↗'))
          .join('')
      );
    if (detail === 'settings')
      return (
        '<h2>화면 설정</h2>' +
        btn('tab', 'Tab · 화면 전환') +
        '<p>B 건설　 R 회전　 F 따라가기</p>Space 재생 · Esc 닫기'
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
      return '<h2>식재 예약</h2>' + btn('single', '식재 취소') + batchButton();
    let body = '<h2>' + desc(o) + '</h2>';
    if (o.type === 'plot') {
      const p = s.queryAgriculturePlots().find((x) => x.plotId === o.id)!;
      return (
        body +
        (p.reserved
          ? p.phase === 'empty'
            ? '파종 예약됨'
            : '수확 예약됨'
          : p.phase === 'empty'
            ? btn('sow', '곡물 파종')
            : p.phase === 'mature'
              ? btn('harvest', '수확')
              : '🌱 성장 중')
      );
    }
    body += '<p>' + summary(o) + '</p>';
    if (o.type === 'order')
      return body + btn('first', '최우선 건설') + btn('single', '건설 취소') + batchButton();
    const l = s.queryLabor(o.id);
    if (l)
      body +=
        btn('less', '−') +
        ' 목표 ' +
        l.generalTarget +
        '명 ' +
        btn('more', '＋') +
        '<p>' +
        l.assignedIds.map(link).join('') +
        '</p>';
    body += v.residents
      .filter((r) => r.homeFacilityId === o.id)
      .map((r) => link(r.id))
      .join('');
    const prod = s.queryProduction(o.id);
    if (prod)
      body +=
        '<p>' +
        name(prod.inputResourceId) +
        ' ' +
        prod.inputDelivered +
        ' → ' +
        name(prod.outputResourceId) +
        ' ' +
        prod.outputStored +
        '/' +
        prod.outputCapacity +
        '</p>';
    for (const x of s.queryStoredSlots().filter((x) => x.facilityId === o.id && x.resourceId))
      body += '<p>' + name(x.resourceId!) + ' ' + x.quantity + '</p>';
    if (o.kind === 'forestry-office' || o.kind === 'test-gather') {
      const trees = s.queryForestryTrees();
      body +=
        '<p>성장 중 ' +
        trees.filter((x) => x.phase === 'growing').length +
        ' · 성목 ' +
        trees.filter((x) => x.phase === 'mature').length +
        '</p>' +
        (o.kind === 'forestry-office'
          ? '묘목 심기는 건설 → 농림에서 지정하세요'
          : btn('fell', '벌목 구역 지정'));
    }
    if (o.kind === 'quarry') {
      const sources = s.queryGatherSources().filter((x) => x.resourceId === 'stone');
      body +=
        '<p>채석 가능 ' +
        sources.reduce((sum, x) => sum + x.quantity, 0) +
        '개 · 운반 중 ' +
        s.queryCarries().filter((x) => x.resourceId === 'stone').length +
        '개</p>';
    }
    if (o.kind === 'farm')
      body +=
        btn('field', '경작지 지정') +
        all
          .filter((x) => x.type === 'plot')
          .map((x) => btn(key(x), desc(x)))
          .join('');
    if (o.kind === 'builders-workshop')
      body += all
        .filter((x) => x.type === 'order')
        .map((x) => btn(key(x), summary(x) + ' ' + name(x.kind)))
        .join('');
    return body + btn('single', '해체', 'danger');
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
      all = objects(v);
    let working = 0,
      idle = 0,
      adults = 0;
    for (const r of v.residents) {
      const action = residentActivity(v, r);
      const hammer =
        v.constructionProgress.work.some((w) =>
          v.construction.orders
            .find((o) => o.id === w.orderId)
            ?.cells.some((c) => Math.abs(c.x - r.cell.x) + Math.abs(c.y - r.cell.y) === 1),
        ) &&
        v.labor.facilities.some(
          (l) =>
            l.generalAssignedIds.includes(r.id) &&
            v.construction.facilities.some(
              (f) => f.id === l.facilityId && f.kind === 'builders-workshop',
            ),
        );
      if (action === 'working' || hammer) working++;
      else if (action === 'idle' || action === 'wandering') {
        idle++;
        if (lifeStage(v, r) === 'adult') adults++;
      }
    }
    put(
      top,
      '<strong>' +
        t.day +
        '일차 · ' +
        t.label.slice(-5) +
        '</strong>' +
        btn('pause', t.paused ? '▶' : 'Ⅱ') +
        t.speeds.map((x) => btn('speed' + x, x + '×', x === t.speed ? 'on' : '')).join('') +
        '<i></i>' +
        ['wood', 'stone', 'plank', 'food']
          .map((id) =>
            btn(
              'stock',
              name(id) + ' ' + (s.queryResources().find((x) => x.id === id)?.quantity ?? 0),
            ),
          )
          .join('') +
        btn(
          'population',
          '주민 ' +
            v.residents.length +
            ' · 작업 ' +
            working +
            ' · 유휴 ' +
            idle +
            ' (성인 ' +
            adults +
            ')',
        ) +
        btn('tab', labels[mode] + ' · Tab', 'on') +
        btn('settings', '⚙'),
    );
    const selection = all.filter((o) => pending.has(key(o)));
    put(
      foot,
      draft.length
        ? btn('pave', draft.length + '칸 건설', 'on') + btn('close', '취소')
        : tool === 'build'
          ? groups.map((g) => btn('category:' + g, g, category === g ? 'on' : '')).join('') +
            ' │ ' +
            v.stage.facilityCatalog
              .filter((f) => f.kind !== 'road' && group(f.kind) === category)
              .map((f) =>
                btn(
                  'new:' + f.kind,
                  name(f.kind) +
                    ' ' +
                    f.width +
                    '×' +
                    f.depth +
                    ' · 목재 ' +
                    v.stage.constructionCatalog
                      .filter((x) => x.facilityKind === f.kind)
                      .reduce((a, x) => a + x.quantity, 0),
                ),
              )
              .join('') +
            (category === '도로'
              ? btn('new:road', '도로 놓기')
              : category === '농림'
                ? btn('plant', '묘목 심기')
                : '') +
            btn('close', '✕')
          : tool === 'place'
            ? name(choice) +
              (choice === 'road'
                ? ' · 드래그로 연결'
                : v.stage.facilityCatalog.find((f) => f.kind === choice)?.rotationAllowed
                  ? btn('rotate', '↻ 회전 R')
                  : '') +
              btn('close', '배치 종료')
            : tool === 'erase'
              ? (pending.size
                  ? btn(
                      'confirm',
                      pending.size +
                        (reservations(selection) ? '개 예약 취소 확정' : '개 해체 확정'),
                      'danger',
                    ) + btn('cancel', '다시 선택')
                  : '클릭 또는 드래그로 선택') + btn('close', '해체 종료')
              : ['field', 'plant', 'fell'].includes(tool)
                ? (tool === 'field'
                    ? '빈 땅을 클릭하세요'
                    : tool === 'plant'
                      ? '클릭 또는 드래그로 식재 예약'
                      : '성목 클릭 또는 드래그') +
                  btn('close', tool === 'plant' ? '식재 종료' : '취소')
                : btn('build', '⚒  건설　B', 'on') + btn('erase', '해체'),
    );
    const body = detail ? content() : '';
    if (detail && !body) {
      detail = '';
      follow = '';
    }
    panel.classList.toggle('left', ['population', 'stock'].includes(detail));
    put(panel, body ? btn('close', '✕', 'close') + body : '');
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
    for (const o of all) {
      if (pending.has(key(o))) pin(key(o), center(o), 0.35, '✕ ' + name(o.kind), 'danger');
      if (mode === 1 && (o.type === 'order' || o.type === 'facility'))
        pin(
          key(o),
          center(o),
          o.type === 'order' ? 0.8 : 1.55,
          summary(o),
          o.type === 'order' ? 'gold' : '',
        );
    }
    if (mode === 1)
      for (const plot of s.queryAgriculturePlots())
        if (plot.phase === 'mature') pin('plot:' + plot.plotId, plot, 0.42, '수확 가능', 'gold');
    if (!tool)
      for (const r of residents()) {
        if (r.pose === 'hidden') continue;
        const f = s.queryFood(r.id);
        if (f && f.status !== 'satiated' && (mode === 1 || f.status === 'no-supply'))
          pin('resident:' + r.id, { x: r.x + 0.28, y: r.y }, 1.15, '🍞', 'gold');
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
    pending = new Set(
      objects(state())
        .filter((o) =>
          o.cells.some((c) => {
            if (single) return at && at.x === c.x && at.y === c.y;
            const p = project(c);
            return (p.x - a.x) * (p.x - b.x) <= 0 && (p.y - a.y) * (p.y - b.y) <= 0;
          }),
        )
        .map(key),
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
    if (orbit && Math.hypot(e.clientX - orbit.x, e.clientY - orbit.y) > 4) orbit = null;
    if (tool === 'plant' && drag) {
      roadGhost(cell(point(e)), (p) => session().canPlantForestry(p.x, p.y, 'pine'));
      return;
    }
    if (choice === 'road' && !draft.length) {
      roadGhost(cell(point(e)));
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
            pending.add(target);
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
        const cells = roadPath(cell(point(e)));
        drag = null;
        clearRoad();
        box.hidden = true;
        const s = session();
        const before = s.readState();
        let count = 0;
        for (const p of cells) if (s.plantForestry(p.x, p.y, 'pine').ok) count++;
        remember(before);
        notice = count ? count + '칸 식재 예약' : '심을 수 있는 칸이 없습니다';
        render();
        return;
      }
      if (choice === 'road') {
        roadGhost(cell(point(e)));
        draft = roadPath(cell(point(e))).filter((p) => session().previewRoad(p).ok);
        drag = null;
        notice = draft.length ? '노란색 칸만 건설합니다' : '건설 가능한 칸이 없습니다';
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
      } else if (tool === 'field' && c) {
        const result = session().registerAgriculturePlot(c.x, c.y);
        if (result.ok)
          select('plot:' + state().agriculture.plots.find((x) => x.x === c.x && x.y === c.y)!.id);
        else notice = '경작할 수 없는 땅입니다';
      }
      render();
    },
    true,
  );
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!e.repeat) act('tab');
      return;
    }
    if (mode === 2 || e.repeat) return;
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
