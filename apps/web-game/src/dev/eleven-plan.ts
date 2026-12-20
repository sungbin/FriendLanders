import {
  advanceWithProductionTrace,
  cancelProduction,
  cancelTargets,
  checkLogisticsInvariants,
  consumeStored,
  createPlay,
  facilityPhase,
  queryProductionSite,
  residentPhase,
  setLaborEligibility,
  setWorkerTarget,
  storedQuantity,
  totalQuantity,
  type GameState,
  type StageDefinition,
} from 'game-core';
import { cycle } from './harness/seeds/fg07-production';
import { flatWorld } from './harness/seeds/world';

export const cases = {
  route: ['출퇴근과 직송', '자체 보관 3개 이후 가까운 작업장, 창고 순으로 직송'],
  space: ['공간 고갈과 회복', '두 곳에 한 칸씩 남은 상태에서 대기 후 창고 판자 1개 사용'],
  relief: ['작업자 교체', '가공 중 A의 배정을 해제하고 B가 출근해 남은 작업 인계'],
  blocked: ['공간 미회복', '정오에도 창고를 비우지 않아 한 곳에 판자 2개를 보낼 수 없는 조건'],
  vacant: ['작업자 미충원', '교체 시 B도 배정할 수 없어 18:15까지 가공이 중단되는 조건'],
  remove: ['제재소 철거', '생산 취소와 원료 회수 후 작업복 반납, 건설공 철거'],
};
export type Scenario = keyof typeof cases;
function ok(r: { ok: boolean; state: GameState; reason?: string }) {
  if (!r.ok) throw Error(r.reason);
  return r.state;
}
export function opening(mode: Scenario) {
  const base = cycle.createStage(),
    route = mode === 'route',
    blocked = mode === 'space' || mode === 'blocked';
  const residents = [
    { id: 'A', x: 1, y: 6 },
    ...(mode === 'relief' || mode === 'vacant'
      ? [{ id: 'B', x: 2, y: 6 }]
      : mode === 'remove'
        ? [{ id: 'C', x: 8, y: 6 }]
        : []),
  ];
  const stage: StageDefinition = {
    ...base,
    stageId: 'mill-' + mode,
    world: flatWorld(12, 8, []),
    initialMinuteOfDay: 465,
    workStartMinute: 480,
    workEndMinute: 1020,
    sleepStartMinute: 1380,
    sleepEndMinute: 480,
    workplaceEntry: true,
    gameMinutesPerCell: 4,
    lifeSeed: 24,
    residents,
    initialLaborEligibility: residents.map((r) => ({ residentId: r.id, eligible: true })),
    facilityCatalog: ['test-mill', 'storage', 'builders-workshop'].map((kind) => ({
      kind,
      width: 1,
      depth: 1,
      rotationAllowed: false,
    })),
    initialFacilities: [
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 4, y: 3 }, rotation: 0 },
      { id: 'mill-2', kind: 'test-mill', anchor: { x: 5, y: 1 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 9, y: 3 }, rotation: 0 },
      ...(mode === 'remove'
        ? [
            {
              id: 'builders',
              kind: 'builders-workshop',
              anchor: { x: 9, y: 6 },
              rotation: 0 as const,
            },
          ]
        : []),
    ],
    laborCatalog: [
      { facilityKind: 'test-mill', maxWorkers: 1, shift: { start: 540, end: 1020 } },
      { facilityKind: 'builders-workshop', maxWorkers: 1 },
    ],
    storageCatalog: base.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: route ? 6 : 2 })),
    initialStorage: [
      {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-1',
        resourceId: 'wood',
        quantity: route ? 5 : blocked ? 2 : 1,
      },
      ...(blocked
        ? [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-2',
              resourceId: 'plank',
              quantity: 1,
            },
          ]
        : []),
    ],
    initialOutputBuffer: route ? [{ facilityId: 'mill-2', resourceId: 'plank', quantity: 2 }] : [],
    productionCatalog: [
      {
        ...base.productionCatalog[0]!,
        facilityKind: 'test-mill',
        outputCapacity: route ? 3 : 1,
        outputs: [{ resourceId: 'plank', quantity: route ? 1 : 2 }],
      },
    ],
  };
  let s = ok(setWorkerTarget(createPlay(stage, { playId: 'phase24' }), 'mill-1', 1));
  if (mode === 'remove') s = ok(setWorkerTarget(s, 'builders', 1));
  return s;
}

type Events = ReturnType<typeof advanceWithProductionTrace>['events'];
const site = 'mill-1';
export const names: Record<string, string> = {
  'mill-1': '제재소',
  'mill-2': '보조 작업장',
  'storage-1': '창고',
  builders: '건설소',
};
function snapshot(s: GameState, events: Events, action: string, used: number, commits: number) {
  const p = s.production;
  const worker = s.labor.facilities.find((f) => f.facilityId === site)?.generalAssignedIds[0];
  const holds = s.economy.inboundReservations;
  const buffer = (id: string) => p.outputBuffer.find((b) => b.facilityId === id)?.quantity ?? 0;
  const work = p.work[0];
  const loads = [...p.carries, ...s.logistics.carries];
  const people = s.residents.map((r) => {
    const fraction =
      r.nextCell && r.stepDurationUnits
        ? 1 - Number(r.remainingUnits) / Number(r.stepDurationUnits)
        : 0;
    const visit = s.workplaceVisits?.find((v) => v.id === r.id);
    const phase = s.uniformReturns?.some((v) => v.id === r.id)
      ? '퇴근 중'
      : visit?.ready
        ? '근무'
        : visit
          ? '환복 중'
          : s.commutes?.some((t) => t.id === r.id)
            ? '출근 중'
            : '대기';
    const load = loads.find((c) => c.residentId === r.id);
    return {
      id: r.id,
      phase,
      load: load?.resourceId,
      quantity: load?.quantity ?? 0,
      shift: residentPhase(s, r.id),
      x: r.cell.x + ((r.nextCell?.x ?? r.cell.x) - r.cell.x) * fraction,
      y: r.cell.y + ((r.nextCell?.y ?? r.cell.y) - r.cell.y) * fraction,
    };
  });
  const store = s.economy.storage[0]!;
  const free =
    store.slots.reduce(
      (sum, x) =>
        sum + (!x.quantity || x.resourceId === 'plank' ? x.capacityVolume - x.quantity : 0),
      0,
    ) - holds.filter((h) => h.destinationFacilityId === 'storage-1').length;
  return {
    progress: work ? Math.round((queryProductionSite(s, site)?.progress ?? 0) * 100) : 0,
    capacity: s.stage.productionCatalog[0]!.outputCapacity,
    day: s.time.day,
    minute: s.time.minuteOfDay,
    action,
    events,
    people,
    worker,
    shift: facilityPhase(s, site),
    commits,
    used,
    buildings: s.construction.facilities,
    demolition: s.constructionProgress.demolitions[0]?.residentId,
    local: buffer(site),
    spare: buffer('mill-2'),
    stored: storedQuantity(s, 'plank'),
    wood: storedQuantity(s, 'wood'),
    input: p.inputStock[0]?.quantity ?? 0,
    plankTotal: totalQuantity(s, 'plank'),
    woodTotal: totalQuantity(s, 'wood'),
    free,
    remaining: work ? String(work.remainingUnits) + '/' + work.remainingFraction : null,
    held: holds.map((h) => h.haulTaskId),
    destination: holds[0]?.destinationFacilityId,
    reserved: holds.reduce((n, h) => n + h.quantity, 0),
    carry: loads.reduce((n, c) => n + c.quantity, 0),
    pending: p.tasks.filter((t) => t.direct && t.phase === 'to-facility').length,
    recovered: s.economy.recoveries
      .filter((r) => r.resourceId === 'wood')
      .reduce((n, r) => n + r.quantity, 0),
    sound:
      checkLogisticsInvariants(s).length === 0 &&
      holds.every((h) => h.destinationFacilityId === holds[0]?.destinationFacilityId),
  };
}
export type Frame = ReturnType<typeof snapshot>;
export function verify(mode: Scenario, frames: Frame[]) {
  const first = frames[0]!,
    end = frames.at(-1)!,
    batch = mode === 'route' ? 1 : 2;
  const has = (f: Frame, kind: Events[number]['kind']) => f.events.some((e) => e.kind === kind);
  const deposits = frames.filter((f) => has(f, 'deposit'));
  const checks: { label: string; pass: boolean; index: number }[] = [];
  function check(label: string, pass: boolean, f?: Frame) {
    checks.push({ label, pass, index: f ? frames.indexOf(f) : frames.length - 1 });
  }
  const start = frames.find((f) => has(f, 'start'));
  const visit = frames.find((f) => f.people[0]?.phase === '근무');
  const commute = frames.find((f) => f.people[0]?.phase === '출근 중');
  check(
    mode === 'blocked' ? '09시 이후 출근 → 환복 → 대기' : '09시 이후 출근 → 환복 → 생산',
    !!commute &&
      !!visit &&
      (mode === 'blocked' ? !start : !!start) &&
      commute.minute >= 540 &&
      commute.minute < visit.minute &&
      visit.minute < (start?.minute ?? end.minute) &&
      frames.some(
        (f) =>
          f.people[0]?.phase === '환복 중' && f.minute >= commute.minute && f.minute < visit.minute,
      ) &&
      frames.every((f) => !f.worker || f.people.find((p) => p.id === f.worker)?.shift === f.shift),
    visit,
  );
  if (mode === 'route') {
    check(
      '시설·배정 주민 09~17시 근무',
      frames.every(
        (f) =>
          f.shift ===
            (f.minute >= 540 && f.minute < 1020 ? 'work' : f.minute < 480 ? 'sleep' : 'rest') &&
          f.people[0]?.shift === f.shift,
      ),
      frames.find((f) => f.minute === 540),
    );
    const made = frames.filter((f) => has(f, 'commit'));
    check(
      '첫 3회 자체 보관',
      made.length === 5 &&
        made.slice(0, 3).every((f, i) => f.local === i + 1 && !f.reserved) &&
        made.slice(3).every((f) => f.local === 3 && f.reserved === 1),
      made[2],
    );
    check(
      '작업장 우선 → 창고 직송',
      deposits.length === 2 &&
        deposits[0]?.spare === 3 &&
        deposits[0]?.stored === 0 &&
        end.stored === 1 &&
        end.spare === 3 &&
        end.local === 3 &&
        end.woodTotal === 0,
      deposits[1],
    );
    const back = frames.find((f) => f.people[0]?.phase === '퇴근 중');
    check(
      '17시 퇴근 → 작업복 반납',
      back?.minute === 1020 && end.people[0]?.phase === '대기' && end.worker === 'A',
      back,
    );
  } else if (mode === 'blocked') {
    const wait = frames.find((f) => f.input === 1);
    check(
      '정오 이후에도 한 곳에 두 칸이 없어 대기',
      !!wait &&
        wait.minute < 720 &&
        frames
          .slice(frames.indexOf(wait))
          .every(
            (f) => f.input === 1 && f.free === 1 && !f.used && f.stored === 1 && f.spare === 0,
          ),
      frames.find((f) => f.minute === 720),
    );
    check(
      '마감까지 예약·가공·출고 없음',
      end.minute === 1095 &&
        frames.every(
          (f) =>
            !f.events.length &&
            !f.reserved &&
            !f.remaining &&
            !f.commits &&
            f.woodTotal === 2 &&
            !f.pending,
        ),
      end,
    );
  } else if (mode === 'vacant') {
    const before = frames.find((f) => f.action === '교체 직전');
    const gap = frames.find((f) => f.action === '미충원');
    check(
      '배정 공백 동안 60%와 예약 2건 유지',
      !!gap &&
        !!before &&
        before.progress === 60 &&
        before.worker === 'A' &&
        before.reserved === 2 &&
        frames
          .slice(frames.indexOf(gap))
          .every(
            (f) =>
              !f.worker &&
              f.input === 1 &&
              f.remaining === before.remaining &&
              f.held.join() === before.held.join() &&
              f.reserved === 2,
          ),
      gap,
    );
    check(
      '마감까지 원료 소비·생산 없음',
      end.minute === 1095 &&
        frames.every((f) => !f.commits && !f.plankTotal && f.woodTotal === 1) &&
        !end.carry,
      end,
    );
  } else if (mode === 'space') {
    const wait = frames.filter((f) => !f.used && f.input === 1);
    if (end.day > first.day) {
      const release = frames.findIndex((f) => !!f.used);
      const loaded = frames.indexOf(wait[0]!);
      check(
        '두 밤 동안 투입 유지 · 3일차 정오 해제',
        end.day === first.day + 2 &&
          end.minute === 1095 &&
          loaded >= 0 &&
          release > loaded &&
          frames[release]?.day === end.day &&
          frames[release]?.minute === 720 &&
          frames
            .slice(loaded, release)
            .every(
              (f) => f.input === 1 && f.worker === 'A' && !f.commits && !f.reserved && !f.remaining,
            ) &&
          [first.day + 1, end.day].every(
            (day) =>
              frames.some((f) => f.day === day && f.minute === 0 && f.shift === 'sleep') &&
              frames.some((f) => f.day === day && f.people[0]?.phase === '출근 중'),
          ),
        frames[release],
      );
    }
    check(
      '한 곳에 2칸이 없어 대기',
      wait.length > 1 &&
        (wait.at(-1)!.day - wait[0]!.day) * 1440 + wait.at(-1)!.minute - wait[0]!.minute >= 30 &&
        wait.every((f) => f.free === 1 && !f.reserved && !f.remaining && f.commits === 0),
      wait[0],
    );
    check(
      '창고 회복 후 전량 예약',
      !!start &&
        start.minute >= 720 &&
        start.used === 1 &&
        start.destination === 'storage-1' &&
        start.reserved === 2 &&
        end.stored === 4 &&
        end.commits === 2,
      start,
    );
  } else if (mode === 'relief') {
    const before = frames.find((f) => f.action === '교체 직전');
    const hand = frames.find((f) => f.action === '교체');
    const idle = frames.filter(
      (f) => f.worker === 'B' && f.people[1]?.phase !== '근무' && f.commits === 0,
    );
    check(
      '교체 중 원료·진행도·예약 유지',
      !!hand &&
        !!start &&
        !!before &&
        before.worker === 'A' &&
        before.progress === 60 &&
        hand.worker === 'B' &&
        idle.length > 1 &&
        idle.every(
          (f) =>
            f.input === 1 &&
            f.remaining === before.remaining &&
            f.held.join() === start.held.join() &&
            f.reserved === 2,
        ),
      hand,
    );
    check(
      'B 출근 후 1회 완료',
      end.commits === 1 &&
        end.stored === 2 &&
        frames.some((f) => has(f, 'commit') && f.people[1]?.phase === '근무'),
      frames.find((f) => has(f, 'commit')),
    );
  } else {
    const request = frames.find((f) => f.action === '철거 요청');
    const cancel = frames.find((f) => f.action === '취소');
    check(
      '취소 시 원료 회수·예약 해제',
      start?.reserved === 2 &&
        frames.some((f) => f.action === '취소 직전' && f.progress === 60 && f.reserved === 2) &&
        cancel?.recovered === 1 &&
        !cancel.remaining &&
        !cancel.reserved &&
        !cancel.input,
      cancel,
    );
    check(
      '건설공 C 철거 완료',
      !!request &&
        !!cancel &&
        request.minute > cancel.minute &&
        request.people[0]?.phase === '대기' &&
        request.buildings.some((b) => b.id === site) &&
        frames.some((f) => f.demolition === 'C') &&
        end.wood === 1 &&
        !end.recovered &&
        !end.reserved &&
        !end.buildings.some((b) => b.id === site) &&
        end.woodTotal === 1 &&
        !end.plankTotal,
      frames.find((f) => !f.buildings.some((b) => b.id === site)),
    );
  }
  if (mode !== 'remove' && mode !== 'vacant' && mode !== 'blocked') {
    const starts = frames.filter((f) => has(f, 'reserved'));
    const trips = frames.filter((f) => has(f, 'pickup'));
    check(
      '한 번에 1개 운반·입고',
      starts.length * batch === trips.length &&
        starts.every((f) => has(f, 'start') && f.reserved === batch && f.input === 1) &&
        trips.length === (mode === 'space' ? 4 : 2) &&
        trips.length === deposits.length &&
        trips.every(
          (f, i) =>
            f.carry === 1 &&
            f.reserved > 0 &&
            f.events.some(
              (e) =>
                e.kind === 'pickup' &&
                e.haulTaskId &&
                f.held.includes(e.haulTaskId) &&
                e.destination === f.destination &&
                deposits[i]!.events.some(
                  (d) =>
                    d.kind === 'deposit' &&
                    d.haulTaskId === e.haulTaskId &&
                    d.destination === e.destination &&
                    !deposits[i]!.held.includes(e.haulTaskId!),
                ),
            ) &&
            deposits[i]!.minute > f.minute &&
            deposits[i]!.reserved === f.reserved - 1,
        ) &&
        !end.reserved &&
        !end.carry,
      trips[0],
    );
  }
  const fault = frames.find(
    (f) =>
      !f.sound ||
      f.free < 0 ||
      f.carry > 1 ||
      new Set(f.held).size !== f.reserved ||
      f.woodTotal !==
        f.wood +
          f.input +
          f.recovered +
          f.people.filter((p) => p.load === 'wood').reduce((n, p) => n + p.quantity, 0) ||
      f.woodTotal + f.commits !== first.woodTotal ||
      f.plankTotal + f.used !== first.plankTotal + batch * f.commits ||
      f.plankTotal !==
        f.stored +
          f.local +
          f.spare +
          f.pending +
          f.people.filter((p) => p.load === 'plank').reduce((n, p) => n + p.quantity, 0),
  );
  check('전 구간 자원 보존·물류 무결성', !fault, fault);
  return checks;
}

// Keep pre-command and post-command observations separate even at the same game time.
export function replay(mode: Scenario, long = false) {
  if (long && mode !== 'space') throw Error('장기 재생은 공간 회복 전용');
  let s = opening(mode),
    used = 0,
    commits = 0,
    changed = false,
    ordered = false;
  const frames: Frame[] = [];
  function record(action = '', events: Events = []) {
    commits += events.filter((e) => e.kind === 'commit').length;
    frames.push(snapshot(s, events, action, used, commits));
  }
  record('개장');
  // 07:45 to 18:15, 25 ms per frame (0.6 game minutes at 1×).
  for (let i = 0; i < (long ? 5850 : 1050); i++) {
    const { result, events } = advanceWithProductionTrace(s, 25);
    s = ok(result);
    record('', events);
    if (
      mode === 'space' &&
      !used &&
      (!long || s.time.day === frames[0]!.day + 2) &&
      s.time.minuteOfDay >= 720
    ) {
      s = ok(
        consumeStored(s, {
          facilityId: 'storage-1',
          slotId: 'storage-1:slot-2',
          resourceId: 'plank',
          quantity: 1,
        }),
      );
      used++;
      record('창고 판자 1개 사용');
    }
    if (
      !changed &&
      frames.at(-1)!.progress > 0 &&
      (mode === 'relief' || mode === 'vacant' || mode === 'remove')
    ) {
      frames.at(-1)!.action = mode === 'remove' ? '취소 직전' : '교체 직전';
      changed = true;
      if (mode === 'vacant') {
        s = ok(setLaborEligibility(s, 'B', false));
        s = ok(setLaborEligibility(s, 'A', false));
        record('미충원');
      } else if (mode === 'relief') {
        s = ok(setLaborEligibility(s, 'A', false));
        record('교체');
      } else {
        s = cancelProduction(ok(setWorkerTarget(s, site, 0)), site);
        record('취소');
      }
    }
    if (mode === 'remove' && changed && !ordered && !s.uniformReturns?.length) {
      const mill = s.construction.facilities.find((f) => f.id === site)!;
      const request = cancelTargets(s, [{ type: 'facility', id: site, ...mill.anchor }]);
      if (!request) throw Error('철거 요청 거부');
      s = request;
      ordered = true;
      record('철거 요청');
    }
  }
  return { frames, checks: verify(mode, frames) };
}
