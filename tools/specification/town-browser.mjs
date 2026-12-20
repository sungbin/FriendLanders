import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const probe = process.argv[2] ?? 'all';
if (!['all', 'hud', 'order', 'camera', 'orchard', 'build', 'alerts', 'sleep'].includes(probe))
  throw Error('Unknown browser probe');
const root = resolve('apps/web-game');
const { createServer } = await import('node:url').then(
  ({ pathToFileURL }) =>
    import(pathToFileURL(createRequire(join(root, 'package.json')).resolve('vite'))),
);
const profile = await mkdtemp(join(tmpdir(), 'friend-ui-'));
let done;
const report = new Promise((r) => (done = r));
const server = await createServer({
  root,
  server: { host: '127.0.0.1', port: 0, open: false },
  plugins: [
    {
      name: 'town-check',
      enforce: 'pre',
      configureServer(s) {
        s.middlewares.use('/__report', (req, res) => {
          let data = '';
          req.on('data', (b) => (data += b));
          req.on('end', () => {
            res.end();
            done(data);
          });
        });
      },
      transformIndexHtml(html) {
        if (probe !== 'orchard') return html;
        return html.replace(
          '</body>',
          '<script type="module">(' + checkOrchard.toString() + ')()</script></body>',
        );
      },
      transform(code, id) {
        if (probe === 'orchard') return;
        if (!id.replaceAll('\\', '/').endsWith('/src/main.ts')) return;
        return (
          "import { Vector3 as V, Matrix as M, PointerEventTypes as P } from '@babylonjs/core';import {inboundCapacity as capacity,reserveInboundStorage as reserve} from 'game-core';\n" +
          code.replace(
            '    scene.render();',
            `    scene.render();
 if(town && !window.checked){
 window.checked=true;
 engine.stopRenderLoop(); (${check.toString()})({session,town,renderer,scene,canvas,V,M,P,capacity,placement,reserve,rig,probe:${JSON.stringify(probe)}}).catch(e=>fetch('/__report',{method:'POST',body:'FAIL '+e.stack}));
 }`,
          )
        );
      },
    },
  ],
});
let browser, timer;
try {
  await server.listen();
  browser = spawn(
    process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [
      '--headless',
      '--no-first-run',
      '--disable-background-networking',
      '--window-size=1600,1000',
      '--user-data-dir=' + profile,
      server.resolvedUrls.local[0] + (probe === 'orchard' ? '?showcaseVillage=12' : ''),
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  browser.on('error', (e) => done(String(e)));
  browser.on('exit', (c) => done('Browser exit ' + c));
  timer = setTimeout(() => done('Browser timeout'), 90000);
  const result = await report;
  console.log(result);
  if (!result.startsWith('PASS ')) process.exitCode = 1;
} finally {
  clearTimeout(timer);
  browser?.kill();
  await server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 300 });
}
async function check({
  session: s,
  renderer,
  town,
  scene,
  canvas,
  V,
  M,
  P,
  capacity,
  placement,
  reserve,
  rig,
  probe,
}) {
  const assert = (v, msg) => {
    if (!v) throw Error(msg);
  };
  function visible(q) {
    const el = document.querySelector('#town ' + q);
    assert(
      el?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.offsetWidth,
      q + ' missing',
    );
    return el;
  }
  const click = (a) => {
    const trayBtn = document.querySelector('#town .tray [data-a="' + a + '"]');
    if (trayBtn) {
      trayBtn.scrollIntoView({ block: 'nearest' });
      trayBtn.click();
      town();
      return;
    }
    visible('[data-a="' + a + '"]').click();
    town();
  };
  const read = () => {
    town();
    const t = s.query(),
      label = visible('.clock b span').innerText;
    assert(label === t.day + '일차 · ' + t.label.slice(-5), label);
    return label;
  };
  const refresh = () => new Promise((r) => setTimeout(r, 150));
  click('hold');
  const finish = (message) => fetch('/__report', { method: 'POST', body: 'PASS ' + message });
  let hud = '';
  if (probe === 'hud' || probe === 'all') {
    const frozen = read();
    s.onFrame(performance.now() + 1000, true);
    await refresh();
    assert(s.query().paused && read() === frozen, 'pause');
    s.onFrame(performance.now(), false);
    click('play');
    const v0 = s.readState();
    s.replaceState({ ...v0, time: { ...v0.time, minuteOfDay: 720 } });
    await refresh();
    read();
    click('speed2');
    // Drive game time with the session clock, keeping the whole probe in one render turn.
    const now = performance.now();
    const state = s.readState();
    s.replaceState({
      ...state,
      time: { ...state.time, minuteOfDay: 1379, accumulatorUnits: 0n, accumulatorFraction: 0 },
    });
    s.onFrame(now, false);
    s.onFrame(now, true);
    s.onFrame(now + 100, true);
    await refresh();
    read();
    const sleep = visible('.clock small').innerText;
    assert(sleep.includes('수면 자동 ×4 → 기상 ×2'), 'sleep ' + sleep);
    s.onFrame(now + 5900, true);
    await refresh();
    const wake = read();
    assert(
      !s.playback().automatic &&
        s.playback().speed === 2 &&
        visible('.clock small').innerText.endsWith('×2') &&
        s.query().day === state.time.day + 1,
      'wake ' + wake,
    );
    click('hold');
    hud = 'HUD ' + frozen + ' / ' + sleep + ' / ' + wake;
    if (probe === 'hud') return finish(hud);
  }
  if (probe === 'sleep') {
    const { housingScenarioStage } = await import('/src/dev/housing-scenario.ts');
    const stage = housingScenarioStage();
    const guest = s.constructor.newPlay('night', stage);
    const show = () => {
      renderer.updateResidents(guest.queryResidents(), stage.world.cellSize);
      scene.render();
      return renderer.readPresence();
    };
    const advanceTo = (minute, day = 1) => {
      for (let i = 0; i < 1600; i++) {
        const t = guest.readState().time;
        if (t.day === day && t.minuteOfDay >= minute) return show();
        guest.stepOneGameMinute(0);
      }
      throw Error('clock');
    };
    const night = advanceTo(1379);
    const sleep = advanceTo(420, 2);
    const inside = sleep.animations.find((a) => a.clip === 'hidden');
    const outside = sleep.animations.find((a) => a.clip === 'outdoor-sleep');
    assert(
      inside && outside && sleep.pickable === 1 && sleep.rendered === 1,
      JSON.stringify([night, sleep]),
    );
    const hidden = renderer.residents.get('resident:' + inside.id);
    const outdoor = renderer.residents.get('resident:' + outside.id);
    const cast = renderer.shadows.getShadowMap().renderList;
    assert(
      !hidden.isEnabled() &&
        !hidden.isPickable &&
        hidden.getChildMeshes().every((m) => !cast.includes(m)),
      'indoor shadow',
    );
    assert(
      outdoor.isPickable &&
        outdoor.getChildMeshes().some((m) => m.isEnabled() && m.name.includes('sleep')),
      'sleep mesh ' +
        outdoor
          .getChildMeshes()
          .filter((m) => m.isEnabled())
          .map((m) => m.name)
          .slice(0, 6),
    );
    const wake = advanceTo(481, 2);
    assert(
      wake.pickable === 2 && wake.rendered === 2 && hidden.isPickable,
      'wake ' + JSON.stringify(wake),
    );
    return finish('indoor hidden, outdoor sleep, wake 2/2');
  }
  if (probe === 'alerts') {
    const initial = s.readState();
    const storage = initial.economy.storage[0];
    assert(storage?.slots.length, 'no storage');
    const resourceId = initial.stage.resourceCatalog[0].id;
    const full = {
      ...initial,
      stage: {
        ...initial.stage,
        resourceCatalog: initial.stage.resourceCatalog.map((r) =>
          r.id === resourceId ? { ...r, unitVolume: 2 } : r,
        ),
      },
      economy: {
        ...initial.economy,
        storage: initial.economy.storage.map((f) =>
          f !== storage
            ? f
            : {
                ...f,
                // Four units of volume two in each slot must also fill the shared pool.
                capacityVolume: f.slots.length * 4 * 2,
                slots: f.slots.map((slot) => ({
                  ...slot,
                  resourceId,
                  capacityVolume: 8,
                  quantity: 4,
                })),
              },
        ),
      },
    };
    const notify = async () => {
      await refresh();
      town();
      return document.querySelector('#town .town-alerts').textContent;
    };
    const baseline = await notify();
    s.replaceState(full);
    const text = await notify();
    assert(
      text !== baseline &&
        text.includes('저장 공간 부족') &&
        visible('.town-alerts').innerText === text,
      'full ' + text,
    );
    const node = visible('.town-alerts').firstChild;
    await notify();
    assert(visible('.town-alerts').firstChild === node, 'duplicate announcement');
    s.replaceState(initial);
    assert((await notify()) === baseline, 'recovery');
    const workshop = initial.construction.facilities.find((f) => f.kind === 'builders-workshop');
    const labor = initial.labor.facilities.find((f) => f.facilityId === workshop.id);
    s.replaceState({
      ...initial,
      labor: {
        ...initial.labor,
        facilities: initial.labor.facilities.map((f) =>
          f === labor ? { ...f, generalTarget: f.generalAssignedIds.length + 1 } : f,
        ),
      },
    });
    assert((await notify()).includes('일손 부족'), 'labor alert');
    s.replaceState({
      ...initial,
      economy: {
        ...initial.economy,
        storage: initial.economy.storage.map((f) => ({
          ...f,
          slots: f.slots.map((slot) => ({ ...slot, quantity: 0, resourceId: null })),
        })),
      },
    });
    const world = s.queryWorld();
    let ordered = false;
    for (let y = 0; y < world.height && !ordered; y++)
      for (let x = 0; x < world.width && !ordered; x++)
        ordered = s.placeFacility({ kind: 'storage', anchor: { x, y }, rotation: 0 }).ok;
    assert(
      ordered && s.queryVillage().shortOrders > 0 && (await notify()).includes('자재 부족'),
      'materials ' + JSON.stringify(s.queryConstructionOrders()),
    );
    s.replaceState(initial);
    assert((await notify()) === baseline, 'all recovered');
    return finish('volume 4x2/8, labor, materials, stable alert, recovery');
  }
  if (probe === 'build') {
    click('stats');
    click('stats:people');
    const people = document.querySelector('#town .tray')?.innerText ?? '';
    const pop = s.queryVillage();
    assert(people.includes(String(pop.population)), 'population ' + people);
    assert(people.includes('배고픔') && people.includes('배정'), 'labor summary');
    assert(people.includes('생산 중') && people.includes('자재 부족'), 'shortage summary');
    const meshes = scene.meshes.filter((m) => m.name.startsWith('terrain:'));
    const cellPoint = (x, y, open = true) => {
      const mesh = meshes.find((item) => item.name === 'terrain:' + x + ':' + y);
      if (!mesh) return null;
      const p = V.Project(
        new V(mesh.position.x, 0.08, mesh.position.z),
        M.Identity(),
        scene.getTransformMatrix(),
        scene.activeCamera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
      );
      if (p.x < 0 || p.y < 80 || p.x >= canvas.clientWidth || p.y >= canvas.clientHeight - 180)
        return null;
      if (!open) return p;
      scene.pointerX = p.x;
      scene.pointerY = p.y;
      if (scene.pick(p.x, p.y, (m) => m.name.startsWith('terrain:')).pickedMesh !== mesh)
        return null;
      return p;
    };
    const pointer = (type, p) =>
      canvas.dispatchEvent(
        new PointerEvent(type, {
          clientX: p.x,
          clientY: p.y,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          bubbles: true,
        }),
      );
    const dragRoad = (from, to) => {
      pointer('pointerdown', from);
      pointer('pointermove', to);
      pointer('pointerup', to);
      town();
    };
    click('build');
    const tray = () => document.querySelector('#town .tray')?.innerText ?? '';
    assert(tray().includes('도로') || tray().includes('기본건물'), 'build tray ' + tray());
    click('category:road');
    assert(tray().includes('드래그') || tray().includes('도로'), 'road place ' + tray());
    let start = null,
      end = null,
      strip = [];
    const world = s.queryWorld();
    outer: for (let y = 0; y < world.height; y++)
      for (let x = 0; x < world.width - 2; x++) {
        if (
          !s.previewRoad({ x, y }).ok ||
          !s.previewRoad({ x: x + 1, y }).ok ||
          !s.previewRoad({ x: x + 2, y }).ok
        )
          continue;
        const a = cellPoint(x, y),
          b = cellPoint(x + 2, y);
        if (a && b && Math.hypot(b.x - a.x, b.y - a.y) >= 6) {
          start = a;
          end = b;
          strip = [
            { x, y },
            { x: x + 1, y },
            { x: x + 2, y },
          ];
          break outer;
        }
      }
    assert(start && end, 'road drag cells');
    const before = s.readState();
    const roadsBefore = before.construction.roads.length + before.construction.orders.length;
    dragRoad(start, end);
    assert(tray().includes('확인') && tray().includes('취소'), 'road draft ' + tray());
    click('close');
    const cancelled = s.readState();
    assert(
      cancelled.construction.roads.length + cancelled.construction.orders.length === roadsBefore,
      'cancel before confirm',
    );
    click('build');
    click('category:road');
    dragRoad(start, end);
    click('pave');
    const after = s.readState();
    assert(
      after.construction.roads.length + after.construction.orders.length > roadsBefore,
      'road placed',
    );
    const order = after.construction.orders.find((item) => item.kind === 'road');
    if (order) {
      const pin = [...document.querySelectorAll('#town .pins button')].some((el) =>
        (el.innerText ?? '').includes('도로'),
      );
      assert(
        pin || tray().includes('도로') || document.querySelector('#town .hint'),
        'order display',
      );
    }
    const hit = cellPoint(strip[0].x, strip[0].y, false);
    assert(hit, 'road select');
    pointer('pointerdown', hit);
    pointer('pointerup', hit);
    town();
    const selected = document.querySelector('#town aside')?.innerText ?? '';
    assert(
      selected.includes('건설 예약') || selected.includes('도로'),
      'order display ' + selected,
    );
    if (document.querySelector('#town aside [data-a="batch"]')) click('batch');
    else if (document.querySelector('#town aside [data-a="single"]')) click('single');
    else {
      click('erase');
      pointer('pointerdown', hit);
      pointer('pointerup', hit);
      town();
    }
    click('confirm');
    town();
    const removed = s.readState();
    const queued = (removed.constructionProgress.demolitions ?? []).filter(
      (job) => job.targetType === 'order' || job.targetType === 'road',
    );
    assert(
      queued.length >= 1 ||
        removed.construction.roads.length +
          removed.construction.orders.filter((item) => item.kind === 'road').length ===
          before.construction.roads.length +
            before.construction.orders.filter((item) => item.kind === 'road').length,
      'road cancel queued ' + queued.length,
    );
    if (document.querySelector('#town aside h2')) click('close');
    assert(!document.querySelector('#town aside h2'), 'selection cleared');
    click('build');
    click('category:basic');
    const storageCard = tray();
    assert(
      storageCard.includes('창고') &&
        (storageCard.includes('자재 부족') ||
          storageCard.includes('목재') ||
          storageCard.includes('비용')),
      'material card ' + storageCard,
    );
    const builder = s
      .readState()
      .construction.facilities.find((f) => f.kind === 'builders-workshop');
    assert(builder, 'no workshop');
    assert(s.setWorkerTarget(builder.id, 1).ok, 'staff workshop');
    const road = () =>
      s.readState().construction.roads.find((r) => r.x === strip[0].x && r.y === strip[0].y);
    const drive = (done, label) => {
      click('play');
      assert(!s.query().paused, 'resume');
      let now = performance.now();
      for (let i = 0; i < 1600 && !done(); i++) s.stepOneGameMinute(now);
      click('hold');
      const v = s.readState();
      assert(
        done(),
        label +
          ' ' +
          JSON.stringify(
            [
              s.query().label,
              s.queryLabor(builder.id),
              v.construction.roads,
              v.construction.orders.length,
              v.constructionProgress.demolitions,
            ],
            (_, v) => (typeof v === 'bigint' ? String(v) : v),
          ),
      );
    };
    drive(() => s.readState().constructionProgress.demolitions.length === 0, 'cancel orders');
    click('category:road');
    dragRoad(start, end);
    click('pave');
    drive(
      () =>
        strip.every((p) =>
          s.readState().construction.roads.some((r) => r.x === p.x && r.y === p.y),
        ),
      'complete',
    );
    const target = road();
    pointer('pointerdown', hit);
    pointer('pointerup', hit);
    town();
    if (document.querySelector('#town aside [data-a="single"]')) click('single');
    else {
      click('erase');
      pointer('pointerdown', hit);
      pointer('pointerup', hit);
      town();
    }
    click('confirm');
    const job = () =>
      s
        .readState()
        .constructionProgress.demolitions.find(
          (j) => j.targetType === 'road' && j.targetId === target.id,
        );
    assert(
      s.query().paused && road() && job() && !s.previewRoad(strip[0]).ok,
      'pending demolition ' +
        JSON.stringify([target, s.readState().constructionProgress.demolitions]),
    );
    let worker = null;
    drive(() => {
      worker = job()?.residentId ?? worker;
      return !road();
    }, 'demolition');
    const cell = s.readState().residents.find((r) => r.id === worker)?.cell;
    assert(
      worker && cell && Math.abs(cell.x - target.x) + Math.abs(cell.y - target.y) === 1,
      'builder arrival ' + JSON.stringify([worker, cell, target]),
    );
    assert(!job() && s.previewRoad(strip[0]).ok, 'reopen road');
    assert(!document.querySelector('#town aside h2'), 'selection after demolition');
    return finish(
      'build population ' +
        pop.population +
        ' road cancel, completed road, builder ' +
        worker +
        ' arrived, tile reusable',
    );
  }
  if (probe === 'camera') {
    // Use the normal town event listeners with an awake, stationary session.
    const v = s.readState();
    s.replaceState({ ...v, time: { ...v.time, minuteOfDay: 720 } });
    const clock = s.query().label;
    const before = rig.readout();
    const zoom = (deltaY) => {
      const e = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true });
      canvas.dispatchEvent(e);
      assert(e.defaultPrevented, 'wheel ignored');
      for (let i = 0; i < 40; i++) rig.update(16);
      return rig.readout().viewHeight;
    };
    const near = zoom(-100),
      far = zoom(100);
    assert(near < before.viewHeight && far > near, 'zoom direction');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    rig.update(40);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    const after = rig.readout();
    assert(Math.hypot(after.targetX - before.targetX, after.targetZ - before.targetZ) > 0, 'pan');
    scene.render();
    const k = s.queryWorld().cellSize;
    const people = s.queryResidents();
    const hits = people
      .map((r, i) => {
        const x = r.x + ((r.nextX ?? r.x) - r.x) * r.progress,
          y = r.y + ((r.nextY ?? r.y) - r.y) * r.progress;
        const p = V.Project(
          new V((x + 0.5) * k, 0.48, (y + 0.5) * k),
          M.Identity(),
          scene.getTransformMatrix(),
          scene.activeCamera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
        );
        return { p, r, i };
      })
      .filter(
        ({ p, r }) =>
          r.pose !== 'hidden' &&
          p.x > 0 &&
          p.x < canvas.clientWidth &&
          p.y > 60 &&
          p.y < canvas.clientHeight - 80,
      );
    assert(hits.length, 'no visible resident');
    const { p, r, i } = hits[0];
    const path = JSON.stringify(r);
    for (const type of ['pointerdown', 'pointerup'])
      canvas.dispatchEvent(
        new PointerEvent(type, {
          clientX: p.x,
          clientY: p.y,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          bubbles: true,
        }),
      );
    assert(visible('aside h2').innerText === '주민 ' + (i + 1), 'wrong selection');
    visible('aside [data-a="follow"]');
    assert(JSON.stringify(s.queryResidents()[i]) === path, 'selection moved resident');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    assert(!document.querySelector('#town aside [data-a="follow"]'), 'selection not cleared');
    assert(s.query().paused && s.query().label === clock, 'camera advanced clock');
    return finish(
      'camera ' +
        before.viewHeight +
        ' → ' +
        near +
        ' → ' +
        far +
        ' / pan / ' +
        r.id +
        ' selected and dismissed / ' +
        clock,
    );
  }
  const world = s.queryWorld();
  const meshes = scene.meshes.filter((m) => m.name.startsWith('terrain:'));
  if (probe === 'all') {
    assert(
      meshes.length === world.cells.length &&
        meshes.every((m) => {
          const [, x, y] = m.name.split(':').map(Number);
          return x >= 0 && y >= 0 && x < world.width && y < world.height;
        }),
      'terrain bounds',
    );
    const resident = s.readState().residents[0].id;
    for (const anchor of [
      { x: -1, y: 0 },
      { x: world.width, y: 0 },
      { x: 0, y: -1 },
      { x: 0, y: world.height },
    ]) {
      const building = s.previewFacility({ kind: 'storage', anchor, rotation: 0 });
      const move = s.setDestination(resident, anchor);
      assert(
        !building.ok &&
          building.reason === 'out-of-bounds' &&
          !move.ok &&
          move.reason === 'not-walkable',
        'map edge ' + JSON.stringify(anchor) + ' ' + building.reason + ' ' + move.reason,
      );
    }
  }
  click('build');
  click('pick:storage');
  assert(placement.buildingKind === 'storage', 'selection');
  const before = s.readState().construction.orders.length;
  for (const mesh of meshes) {
    const [, x, y] = mesh.name.split(':').map(Number);
    if (!s.previewFacility({ kind: 'storage', anchor: { x, y }, rotation: 0 }).ok) continue;
    const p = V.Project(
      new V(mesh.position.x, 0.08, mesh.position.z),
      M.Identity(),
      scene.getTransformMatrix(),
      scene.activeCamera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
    );
    if (p.x < 0 || p.y < 80 || p.x >= canvas.clientWidth || p.y >= canvas.clientHeight - 180)
      continue;
    scene.pointerX = p.x;
    scene.pointerY = p.y;
    if (scene.pick(p.x, p.y, (m) => m.name.startsWith('terrain:')).pickedMesh !== mesh) continue;
    scene.onPointerObservable.notifyObservers(
      { type: P.POINTERUP, event: { button: 0 } },
      P.POINTERUP,
    );
    break;
  }
  const v = s.readState(),
    o = v.construction.orders.at(-1);
  assert(
    v.construction.orders.length === before + 1 && o.kind === 'storage',
    'order ' + JSON.stringify(o),
  );
  assert(
    !v.economy.storage.some((f) => f.facilityId === o.id) && !capacity(v, o.id, o.id + ':slot-1'),
    'premature storage',
  );
  const reservation = reserve(v, {
    facilityId: o.id,
    slotId: o.id + ':slot-1',
    haulTaskId: 'probe',
    resourceId: 'wood',
    quantity: 1,
  });
  assert(!reservation.ok && reservation.reason === 'not-storage', 'reservation');
  if (probe === 'order') return finish('order ' + o.id + ' / ' + reservation.reason);
  const { startVillageEleven } = await import('/src/dev/showcase-eleven.ts');
  startVillageEleven();
  const village = document.querySelector('#village-eleven');
  village.querySelector('[data-mode="long"]').click();
  const checks = village.querySelectorAll('#checks11 .ok');
  assert(checks.length === 6 && !village.querySelector('.fail'), 'long checks ' + checks.length);
  const range = village.querySelector('input[type=range]');
  range.value = range.max;
  range.dispatchEvent(new Event('input'));
  assert(village.querySelector('.strip b').innerText.includes('3일차 18:15'), 'long seek');
  const { startVillageTwelve } = await import('/src/dev/showcase-twelve.ts');
  startVillageTwelve();
  const orchard = document.querySelector('#village-twelve');
  assert(orchard.querySelectorAll('.ok').length === 7, 'orchard checks');
  orchard.querySelectorAll('button')[3].click();
  assert(orchard.querySelector('article').innerText.includes('성숙'), 'orchard full');
  fetch('/__report', {
    method: 'POST',
    body:
      'PASS ' +
      hud +
      '; order ' +
      o.id +
      '; not-storage; long 6/6; orchard 7/7; four edges rejected; bounded terrain ' +
      meshes.length +
      ' (visual review pending)',
  });
}

async function checkOrchard() {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const report = (body) => fetch('/__report', { method: 'POST', body });
  try {
    for (let i = 0; i < 240 && !document.querySelector('#village-twelve'); i++) await wait(100);
    const root = document.querySelector('#village-twelve');
    if (!root || root.querySelectorAll('.ok').length !== 7) throw Error('Missing checks');
    const slider = root.querySelector('input');
    const buttons = root.querySelectorAll('button');
    buttons[0].click();
    await wait(350);
    buttons[0].click();
    const frozen = slider.value;
    await wait(180);
    if (Number(frozen) === 0 || slider.value !== frozen) throw Error('Playback');
    buttons[3].click();
    if (!root.querySelector('article').innerText.includes('성숙')) throw Error('Waiting');
    buttons[4].click();
    if (
      !root.querySelector('article').innerText.includes('창고 1/1') ||
      !root.querySelector('article').innerText.includes('성장 중')
    )
      throw Error('Restock');
    slider.value = slider.max;
    slider.dispatchEvent(new Event('input'));
    if (!root.querySelector('article').innerText.includes('열매 3/3')) throw Error('Regrowth');
    buttons[1].click();
    if (slider.value !== '0') throw Error('Reset');
    await report('PASS ' + location.search + ' 7/7 play pause full restock regrowth reset');
  } catch (e) {
    await report('FAIL ' + e.stack);
  }
}
