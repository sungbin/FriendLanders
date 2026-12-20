import {
  advance,
  createPlay,
  MVP_STAGE,
  registerPlot,
  setWorkerTarget,
  setLaborEligibility,
  sowCrop,
  stopResowing,
  storedQuantity,
  consumeStored,
  queryTrees,
  queryFacilityLabor,
  totalQuantity,
  type GameState,
  type StageDefinition,
  type WorldDefinition,
} from 'game-core';
function ground(): WorldDefinition {
  return {
    width: 10,
    height: 10,
    cellSize: 1,
    terrain: Array.from({ length: 100 }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function farmStage(): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'orchard-12',
    workplaceEntry: true,
    world: ground(),
    facilityCatalog: [
      { kind: 'farm', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'farm-1', kind: 'farm', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    resourceCatalog: [{ id: 'food', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 1,
        allowedResourceIds: ['food'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'food', quantity: 1 },
    ],
    laborCatalog: [{ facilityKind: 'farm', maxWorkers: 1 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    cropCatalog: [{ cropId: 'grain', resourceId: 'food', growthGameMinutes: 1, yieldQuantity: 1 }],
  };
}

export function villageTwelve(stop = false) {
  const base = farmStage();
  const stage: StageDefinition = {
    ...base,
    gameMinutesPerCell: 1,
    workStartMinute: 480,
    workEndMinute: 1020,
    sleepStartMinute: 1380,
    sleepEndMinute: 480,
    initialMinuteOfDay: 475,
    residents: [
      { id: 'resident-1', x: 1, y: 5 },
      { id: 'guest', x: 5, y: 7 },
      { id: 'guest2', x: 5, y: 8 },
    ],
    resourceCatalog: [
      ...base.resourceCatalog,
      { id: 'berry', unitVolume: 1 },
      { id: 'wood', unitVolume: 1 },
    ],
    foodCatalog: [{ resourceId: 'berry', satietyGameMinutes: 240 }],
    mealQuantity: 1,
    initialFood: ['guest', 'guest2', 'resident-1'].map((residentId, i) => ({
      residentId,
      hungryAt: i === 2 ? 5000 : 495,
      lastMealAt: 475,
    })),
    treeCatalog: [
      {
        speciesId: 'orchard',
        growthGameMinutes: 5,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: 'berry',
        fruitQuantity: 3,
        fruitRegenGameMinutes: 30,
      },
    ],
    cropCatalog: [{ ...base.cropCatalog[0]!, growthGameMinutes: 12 }],
  };
  let s = createPlay(stage, { playId: 'orchard' });
  s = {
    ...s,
    forestry: {
      ...s.forestry,
      trees: [
        {
          id: 'apple',
          speciesId: 'orchard',
          x: 8,
          y: 7,
          plantedAt: 475,
          phase: 'growing',
          fruitReadyAt: 480,
        },
      ],
    },
  };
  s = setWorkerTarget(s, 'farm-1', 1).state;
  s = registerPlot(s, { plotId: 'field', x: 2, y: 2 }).state;
  s = sowCrop(s, { plotId: 'field', cropId: 'grain', repeat: true }).state;
  function snapshot(g: GameState) {
    const p = g.agriculture.plots[0]!;
    return {
      minute: g.time.minuteOfDay,
      visited: g.workplaceVisits?.some(
        (v) => v.id === 'resident-1' && v.facilityId === 'farm-1' && v.ready,
      ),
      worker: g.agriculture.tasks[0]?.residentId,
      people: g.residents.map((r) => r.cell),
      phase: p.phase,
      sown: p.sownAt,
      task: g.agriculture.tasks[0]?.purpose ?? 'idle',
      stock: storedQuantity(g, 'food'),
      carry: g.agriculture.carries.length,
      fruit: queryTrees(g)[0]?.fruitCount ?? 0,
      eaten: g.food.residents.filter((r) => r.lastMealAt > 475).length,
      seeking: g.food.tasks.filter((t) => t.source === 'tree').length,
      converted:
        storedQuantity(g, 'berry') +
        g.forestry.carries.length +
        g.forestry.yields.length +
        g.economy.inboundReservations.filter((r) => r.resourceId === 'berry').length,
    };
  }
  const frames = [snapshot(s)];
  let freed = false;
  for (let step = 0; step < 800 && s.time.minuteOfDay < 630; step++) {
    if (!freed && s.time.minuteOfDay >= 535) {
      if (stop) s = stopResowing(s, 'field').state;
      const res = consumeStored(s, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'food',
        quantity: 1,
      });
      if (!res.ok) throw Error(res.reason);
      s = res.state;
      freed = true;
    }
    const next = advance(s, 20);
    if (!next.ok) throw Error(next.reason);
    s = next.state;
    frames.push(snapshot(s));
  }
  const has = (fn: (f: (typeof frames)[number]) => boolean) => frames.some(fn);
  const checks = [
    [
      '출근 전 대기와 파종',
      frames.every((f) => f.minute >= 480 || f.sown === null) &&
        has((f) => f.phase === 'growing' && f.visited === true) &&
        frames.every((f) => !f.worker || f.worker === 'resident-1'),
    ],
    [
      '만재 대기',
      has((f) => f.minute >= 520 && f.minute < 535 && f.phase === 'mature' && f.stock === 1),
    ],
    ['공간 회복과 운반', has((f) => f.minute >= 535 && f.carry > 0 && f.stock === 0)],
    [
      '입고 후 재파종',
      has((f) => f.stock === 1 && f.sown !== null && f.sown >= 535) &&
        frames.every((f) => f.sown === null || f.sown < 535 || f.stock === 1),
    ],
    [
      '열매 경쟁과 현장 식사',
      has((f) => f.seeking === 2 && f.fruit === 1 && f.eaten === 0) &&
        has((f) => f.eaten === 1 && f.fruit === 0) &&
        frames.every((f) => f.minute >= 510 || f.eaten <= 1) &&
        has((f) => f.eaten === 2),
    ],
    [
      '순차 재생과 상한',
      has((f) => f.fruit === 2) &&
        has((f) => f.fruit === 3) &&
        frames.every((f, i) => f.fruit <= 3 && (i === 0 || f.fruit - frames[i - 1]!.fruit <= 1)),
    ],
    ['열매 재고 전환 금지', frames.every((f) => f.converted === 0)],
  ] as const;
  return { frames, checks };
}

export function villageTwelveLong() {
  const short = villageTwelve();
  const base = farmStage();
  const stage: StageDefinition = {
    ...base,
    gameMinutesPerCell: 1,
    workStartMinute: 480,
    workEndMinute: 1020,
    sleepStartMinute: 1380,
    sleepEndMinute: 480,
    initialMinuteOfDay: 475,
    residents: [
      { id: 'resident-1', x: 1, y: 5 },
      { id: 'resident-2', x: 2, y: 5 },
      { id: 'guest', x: 5, y: 7 },
      { id: 'guest2', x: 5, y: 8 },
    ],
    resourceCatalog: [
      ...base.resourceCatalog,
      { id: 'berry', unitVolume: 1 },
      { id: 'wood', unitVolume: 1 },
    ],
    foodCatalog: [{ resourceId: 'berry', satietyGameMinutes: 240 }],
    mealQuantity: 1,
    initialFood: ['guest', 'guest2', 'resident-1', 'resident-2'].map((residentId, i) => ({
      residentId,
      hungryAt: i < 2 ? 495 : 5000,
      lastMealAt: 475,
    })),
    treeCatalog: [
      {
        speciesId: 'orchard',
        growthGameMinutes: 5,
        woodResourceId: 'wood',
        woodQuantity: 1,
        fruitResourceId: 'berry',
        fruitQuantity: 3,
        fruitRegenGameMinutes: 30,
      },
    ],
    cropCatalog: [{ ...base.cropCatalog[0]!, growthGameMinutes: 12 }],
    laborCatalog: [{ facilityKind: 'farm', maxWorkers: 1 }],
    initialLaborEligibility: [
      { residentId: 'resident-1', eligible: true },
      { residentId: 'resident-2', eligible: true },
    ],
  };
  let s = createPlay(stage, { playId: 'orchard-long' });
  s = {
    ...s,
    forestry: {
      ...s.forestry,
      trees: [
        {
          id: 'apple',
          speciesId: 'orchard',
          x: 8,
          y: 7,
          plantedAt: 475,
          phase: 'growing',
          fruitReadyAt: 480,
        },
      ],
    },
  };
  s = setWorkerTarget(s, 'farm-1', 1).state;
  s = registerPlot(s, { plotId: 'field', x: 2, y: 2 }).state;
  s = sowCrop(s, { plotId: 'field', cropId: 'grain', repeat: true }).state;
  const days = new Set<number>([s.time.day]);
  let harvests = 0;

  const first = queryFacilityLabor(s, 'farm-1')?.generalAssignedIds[0];
  if (!first) throw Error('Missing farmer');
  let successor: string | undefined;
  let deliveredBySuccessor = false;
  let swapped = false;
  const mealDays = new Set<number>(),
    harvestDays = new Set<number>();
  let fullWait = false,
    recovered = false;
  let slept = false;
  let woke = false;
  let meals = 0;
  let maxFruit = 0;
  let conserved = true;
  for (let step = 0; step < 8_000 && s.time.day < 4; step++) {
    if (!swapped && s.time.day >= 2 && s.time.minuteOfDay >= 600) {
      const released = setLaborEligibility(s, first, false);
      if (!released.ok) throw Error(released.reason);
      s = released.state;
      successor = queryFacilityLabor(s, 'farm-1')?.generalAssignedIds[0];
      if (!successor || successor === first) throw Error('Farmer not replaced');
      swapped = true;
    }
    if (s.time.minuteOfDay >= 535 && storedQuantity(s, 'food') === 1) {
      const res = consumeStored(s, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'food',
        quantity: 1,
      });
      if (res.ok) s = res.state;
    }
    if (
      s.time.minuteOfDay < 535 &&
      storedQuantity(s, 'food') === 1 &&
      s.agriculture.plots[0]?.phase === 'mature'
    )
      fullWait = true;
    const carrying = s.agriculture.carries.some((c) => c.residentId === successor);
    const lastStock = storedQuantity(s, 'food');
    const next = advance(s, 40);
    if (!next.ok) throw Error(next.reason);
    s = next.state;
    days.add(s.time.day);
    const stock = storedQuantity(s, 'food');
    if (stock > lastStock) {
      harvests++;
      harvestDays.add(s.time.day);
      if (fullWait) recovered = true;
      if (swapped && carrying) deliveredBySuccessor = true;
    }
    for (const diner of s.food.residents)
      if (diner.residentId.startsWith('guest') && diner.lastMealAt > 475)
        mealDays.add(1 + Math.floor(diner.lastMealAt / s.stage.ticksPerDay));

    if (s.time.minuteOfDay >= 1380) slept = true;
    if (slept && s.time.minuteOfDay >= 480 && s.time.minuteOfDay < 500) woke = true;
    meals = Math.max(
      meals,
      s.food.residents.filter((resident) => resident.lastMealAt > 475).length,
    );
    maxFruit = Math.max(maxFruit, queryTrees(s)[0]?.fruitCount ?? 0);
    const converted =
      storedQuantity(s, 'berry') +
      s.forestry.carries.length +
      s.forestry.yields.length +
      s.economy.inboundReservations.filter((row) => row.resourceId === 'berry').length;
    if (converted !== 0 || totalQuantity(s, 'berry') !== 0) conserved = false;
  }
  const checks = [
    ['여러 날 반복 재배', harvestDays.size >= 3 && days.size >= 3 && harvests >= 2],
    ['창고 만재 유지와 회복', recovered && harvests >= 2],
    [
      '농장 작업자 교체',
      swapped &&
        deliveredBySuccessor &&
        (queryFacilityLabor(s, 'farm-1')?.generalAssignedIds.length ?? 0) === 1,
    ],
    ['수면 통과와 다음 날 재개', slept && woke && s.time.day >= 3],
    ['열매 반복 섭취와 재생', mealDays.size >= 3 && meals >= 2 && maxFruit >= 1 && maxFruit <= 3],
    ['장기 자원 수량 보존', conserved],
  ] as const;
  return {
    short,
    checks,
    day: s.time.day,
    harvests,
    meals,
    first,
    successor,
    deliveredBySuccessor,
  };
}
export function startVillageTwelve() {
  const { frames, checks } = villageTwelve();
  document.title = '12번 마을 · 과수원과 밭';
  const app = document.createElement('main');
  app.id = 'village-twelve';
  document.body.append(app);
  app.innerHTML = `<style>
 #village-twelve{position:fixed;inset:0;z-index:9999;background:#f5f2e9;color:#203d34;padding:4vh 6vw;overflow:auto;font:16px/1.55 system-ui}
 #village-twelve section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:3vw;max-width:1050px;margin:auto}
 #village-twelve h1{margin:5px 0 18px;font-size:clamp(24px,4vw,43px);letter-spacing:-.055em}
 #village-twelve small{font-weight:bold;letter-spacing:2px;color:#79613f}
 #village-twelve aside{background:white;border-radius:20px;padding:24px}
 #village-twelve svg{width:100%;max-height:56vh}
 #village-twelve button{cursor:pointer;background:#205848;color:white;border:none;border-radius:10px;padding:10px 13px;margin:3px;font:inherit}
 #village-twelve input{width:100%;accent-color:#205848}
 #village-twelve .ok{color:#146547} #village-twelve .fail{color:#a42222}
 #village-twelve article{font-size:18px;padding:12px 0;min-height:94px;border-bottom:1px solid #ddd}
 </style><section><div><small>FRIENDLANDERS　/　VILLAGE 12</small><h1>과수원과 밭</h1>
 <svg viewBox="0 0 400 400" aria-label="마을 이동 경로"></svg>
 <input type="range" aria-label="검증 시점" min="0" value="0" max="${frames.length - 1}">
 <button>재생</button><button>처음</button><button>식사</button><button>만재</button><button>재파종</button></div>
 <aside><small>첫째 날　·　기록 재생</small><h2></h2><article></article>
 <p>파랑은 농부, 주황은 식사하러 가는 주민입니다. 08시 55분에 창고 식량 한 개를 사용합니다.</p>
 <b>전체 구간 검증</b>${checks.map(([title, ok]) => '<div class="' + (ok ? 'ok' : 'fail') + '">' + (ok ? '✓ ' : '✕ ') + title + '</div>').join('')}</aside></section>`;
  const slider = app.querySelector('input')!,
    buttons = app.querySelectorAll('button');
  function draw(i: number) {
    const f = frames[i]!;
    slider.value = String(i);
    app.querySelector('h2')!.textContent = [Math.floor(f.minute / 60), f.minute % 60]
      .map((v) => String(v).padStart(2, '0'))
      .join(':');
    app.querySelector('article')!.innerHTML =
      '밭　' +
      { empty: '빈 밭', growing: '성장 중', mature: '성숙' }[f.phase] +
      '　·　창고 ' +
      f.stock +
      '/1　·　운반 ' +
      f.carry +
      '<br>열매 ' +
      f.fruit +
      '/3　·　식사 이동 ' +
      f.seeking +
      '명　·　식사 완료 ' +
      f.eaten +
      '명';
    app.querySelector('svg')!.innerHTML =
      `<defs><pattern id="soil12" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="39" height="39" rx="5" fill="#dbe5c6"/></pattern></defs><rect width="400" height="400" fill="url(#soil12)"/>
 ${[
   [0, 0, '🏡'],
   [2, 2, f.phase === 'empty' ? '🟫' : f.phase === 'growing' ? '🌱' : '🌾'],
   [4, 2, f.stock ? '📦' : '🏚️'],
   [8, 7, '🌳'],
 ]
   .map(
     ([x, y, icon]) =>
       '<text font-size="30" x="' +
       (Number(x) * 40 + 2) +
       '" y="' +
       (Number(y) * 40 + 32) +
       '">' +
       icon +
       '</text>',
   )
   .join('')}
 ${Array.from({ length: f.fruit }, (_, j) => '<circle cx="' + (330 + j * 10) + '" cy="295" r="4" fill="#c93b20"/>').join('')}
 ${f.people.map((p, j) => '<circle stroke="white" stroke-width="2" cx="' + (p.x * 40 + 14 + j * 6) + '" cy="' + (p.y * 40 + 20) + '" r="10" fill="' + (j ? '#e57127' : '#2969af') + '"/>').join('')}`;
  }
  let timer = 0;
  function stop() {
    clearInterval(timer);
    timer = 0;
    buttons[0]!.textContent = '재생';
  }
  slider.oninput = () => {
    stop();
    draw(+slider.value);
  };
  buttons[0]!.onclick = () => {
    if (timer) return stop();
    if (+slider.value === frames.length - 1) draw(0);
    buttons[0]!.textContent = '정지';
    timer = window.setInterval(() => {
      if (+slider.value >= frames.length - 1 || !app.isConnected) return stop();
      draw(+slider.value + 1);
    }, 60);
  };
  const events = [
    0,
    frames.findIndex((f) => f.seeking === 2),
    frames.findIndex((f) => f.minute < 535 && f.phase === 'mature' && f.stock === 1),
    frames.findIndex(
      (f) => f.sown !== null && f.sown >= 535 && f.stock === 1 && f.phase === 'growing',
    ),
  ];
  events.forEach((index, i) => {
    const button = buttons[i + 1]!;
    button.disabled = index < 0;
    button.onclick = () => {
      stop();
      draw(index);
    };
  });
  draw(0);
}
