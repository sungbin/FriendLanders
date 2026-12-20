import { requestOutputTransfer } from './batch';
import { advanceProduction } from './progress';
import { until } from '../behavior/test-until';
import { describe, expect, it } from 'vitest';

import { consumeStored } from '../economy/commands';
import { availableForNewSupply, storedQuantity, totalQuantity } from '../economy/query';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { pause, setSpeed } from '../time/commands';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { unmetInput } from './requirements';

function world(): WorldDefinition {
  const width = 10;
  const height = 10;

  return {
    width,
    height,
    cellSize: 1,
    terrain: Array.from({ length: width * height }, () => ({
      kind: 'ground',
      buildable: true,
      walkable: true,
    })),
    naturalElements: [],
  };
}

function stage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    // These fixtures stay on duty. The shift itself is covered in labor/schedule.test.ts.
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    stageId: 'production-fixture',
    world: world(),
    facilityCatalog: [
      { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 1 }],
    resourceCatalog: [
      { id: 'wood', unitVolume: 1 },
      { id: 'plank', unitVolume: 1 },
    ],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 2,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood', 'plank'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
    ],
    laborCatalog: [{ facilityKind: 'test-mill', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [],
    productionCatalog: [
      {
        facilityKind: 'test-mill',
        jobId: 'dev-saw',
        inputs: [{ resourceId: 'wood', quantity: 1 }],
        outputs: [{ resourceId: 'plank', quantity: 1 }],
        outputCapacity: 1,
      },
    ],
    ...overrides,
  };
}

function play(definition: StageDefinition = stage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function tick(state: GameState, deltaMs: number): GameState {
  const stepped = advance(state, deltaMs);

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return stepped.state;
}

// Inspect the output before the next Decision can reserve and pick it up.
function finishCycle(state: GameState) {
  const running = until(state, (s) => s.production.work.length > 0);
  const work = running.production.work[0]!;
  return advanceProduction(running, work.remainingUnits, work.remainingFraction, false);
}
function staffed(definition: StageDefinition = stage()): GameState {
  return accepted(setWorkerTarget(play(definition), 'mill-1', 1));
}

describe('production catalog and supply', () => {
  it('leaves the MVP city idle when the production catalog is empty', () => {
    const state = play(MVP_STAGE);
    expect(state.stage.productionCatalog).toEqual([]);
    expect(state.stage.laborCatalog).toEqual([]);
    expect(totalQuantity(state, 'wood')).toBe(24);
    expect(totalQuantity(state, 'stone')).toBe(16);
    expect(totalQuantity(state, 'food')).toBe(8);
    const later = tick(state, 20_000);
    expect(later.production.work).toEqual([]);
    expect(totalQuantity(later, 'wood')).toBe(24);
    expect(later.stage.laborCatalog).toEqual([]);
  });

  it('does not define a fruit gathering facility or labor role on the MVP stage', () => {
    const names = [
      ...MVP_STAGE.facilityCatalog.map((item) => item.kind),
      ...MVP_STAGE.laborCatalog.map((item) => item.facilityKind),
      ...MVP_STAGE.gatheringCatalog.map((item) => item.facilityKind),
      ...MVP_STAGE.productionCatalog.map((item) => item.jobId),
    ];
    expect(names.some((name) => /fruit|berry|forage/i.test(name))).toBe(false);
  });

  it('consumes the recipe input quantity of two wood for one plank', () => {
    const made = finishCycle(
      staffed(
        stage({
          productionCatalog: [
            {
              facilityKind: 'test-mill',
              jobId: 'dev-saw',
              inputs: [{ resourceId: 'wood', quantity: 2 }],
              outputs: [{ resourceId: 'plank', quantity: 1 }],
              outputCapacity: 1,
            },
          ],
        }),
      ),
    );
    expect(totalQuantity(made, 'wood')).toBe(0);
    expect(totalQuantity(made, 'plank')).toBe(1);
    expect(made.production.outputBuffer).toEqual([
      { facilityId: 'mill-1', resourceId: 'plank', quantity: 1 },
    ]);
  });

  it('does not produce when the stored input cannot cover the recipe', () => {
    const state = staffed(
      stage({
        initialStorage: [],
      }),
    );
    const waited = tick(state, 20_000);
    expect(waited.production.work).toEqual([]);
    expect(waited.production.carries).toEqual([]);
    expect(totalQuantity(waited, 'plank')).toBe(0);
  });

  it('recovers a WU-07 input exactly once if the mill disappears in transit', () => {
    const loaded = tick(staffed(), 1);
    expect(loaded.behavior?.activeUnits).toContainEqual(
      expect.objectContaining({ kind: 'wu-07', targetId: 'mill-1', phase: 'to-dest' }),
    );
    const lost = tick(
      {
        ...loaded,
        construction: {
          ...loaded.construction,
          facilities: loaded.construction.facilities.filter((f) => f.id !== 'mill-1'),
        },
      },
      1,
    );
    expect(lost.production.carries).toHaveLength(0);
    expect(lost.production.inputStock).toHaveLength(0);
    expect(lost.economy.recoveries).toHaveLength(1);
    expect(totalQuantity(tick(lost, 1), 'wood')).toBe(2);
  });
  it('keeps the total steady while wood moves from storage to the mill', () => {
    const picked = tick(staffed(), 1);
    expect(picked.production.carries).toEqual([
      {
        residentId: 'resident-1',
        facilityId: 'mill-1',
        direction: 'input',
        resourceId: 'wood',
        quantity: 1,
      },
    ]);
    expect(totalQuantity(picked, 'wood')).toBe(2);
    expect(storedQuantity(picked, 'wood')).toBe(1);
    expect(availableForNewSupply(picked, 'wood')).toBe(1);
    expect(unmetInput(picked, 'mill-1', 'wood')).toBe(0);

    const delivered = until(picked, (s) => s.production.inputStock.length > 0);
    expect(delivered.production.carries).toEqual([]);
    expect(delivered.production.inputStock).toEqual([
      { facilityId: 'mill-1', resourceId: 'wood', quantity: 1 },
    ]);
    expect(totalQuantity(delivered, 'wood')).toBe(2);
    expect(availableForNewSupply(delivered, 'wood')).toBe(1);
    expect(storedQuantity(delivered, 'wood')).toBe(1);
  });
});

describe('production completion and output', () => {
  it('consumes wood and creates one plank, then stores that plank without changing its total', () => {
    const delivered = until(staffed(), (s) => s.production.work.length > 0, 1);
    expect(delivered.production.work[0]?.remainingUnits).toBeGreaterThan(0n);
    const made = finishCycle(delivered);
    expect(made.production.work).toEqual([]);
    expect(totalQuantity(made, 'wood')).toBe(1);
    expect(totalQuantity(made, 'plank')).toBe(1);
    expect(storedQuantity(made, 'plank')).toBe(0);
    expect(availableForNewSupply(made, 'plank')).toBe(0);
    expect(made.production.outputBuffer).toEqual([
      { facilityId: 'mill-1', resourceId: 'plank', quantity: 1 },
    ]);

    const again = tick(made, 42);
    expect(totalQuantity(again, 'wood')).toBe(1);
    expect(totalQuantity(again, 'plank')).toBe(1);

    const carried = tick(requestOutputTransfer(made, 'mill-1'), 1);
    expect(carried.production.outputBuffer).toEqual([]);
    expect(carried.production.carries[0]?.direction).toBe('output');
    expect(totalQuantity(carried, 'plank')).toBe(1);
    expect(availableForNewSupply(carried, 'plank')).toBe(0);

    expect(carried.economy.inboundReservations).toHaveLength(1);
    expect(carried.economy.inboundReservations[0]?.quantity).toBe(1);
    expect(carried.production.carries[0]?.quantity).toBe(
      carried.economy.inboundReservations[0]?.quantity,
    );

    const stored = until(carried, (s) => storedQuantity(s, 'plank') === 1);
    // The next input haul can start in the same slice as the plank deposit.
    expect(stored.production.carries.filter((c) => c.direction === 'output')).toEqual([]);
    expect(totalQuantity(stored, 'wood')).toBe(1);
    expect(stored.economy.inboundReservations.some((r) => r.resourceId === 'plank')).toBe(false);
    expect(storedQuantity(stored, 'plank')).toBe(1);
    expect(totalQuantity(stored, 'plank')).toBe(1);
    expect(availableForNewSupply(stored, 'plank')).toBe(1);
  });

  it('pauses production while the output buffer is full and resumes after the plank is stored', () => {
    const made = finishCycle(staffed());
    expect(made.production.outputBuffer).toHaveLength(1);
    const held = tick(requestOutputTransfer(made, 'mill-1'), 1);
    expect(held.production.work).toEqual([]);
    expect(totalQuantity(held, 'plank')).toBe(1);
    const resumed = until(held, (s) => storedQuantity(s, 'plank') === 1);
    expect(storedQuantity(resumed, 'plank')).toBe(1);
    expect(resumed.production.outputBuffer).toEqual([]);
  });

  it('keeps finished goods when every slot is bound to wood, then deposits after a slot opens', () => {
    const full = staffed(
      stage({
        initialStorage: [
          { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 2 },
          { facilityId: 'storage-1', slotId: 'storage-1:slot-2', resourceId: 'wood', quantity: 1 },
        ],
      }),
    );
    const made = tick(
      until(requestOutputTransfer(full, 'mill-1'), (s) => s.production.work.length > 0, 1),
      42,
    );
    const waiting = until(made, (s) => s.economy.inboundWaits.length === 1);
    expect(storedQuantity(waiting, 'plank')).toBe(0);
    expect(totalQuantity(waiting, 'plank')).toBe(1);
    expect(waiting.production.carries).toEqual([]);
    expect(waiting.production.outputBuffer).toEqual([
      { facilityId: 'mill-1', resourceId: 'plank', quantity: 1 },
    ]);
    expect(waiting.economy.inboundReservations).toEqual([]);
    expect(waiting.economy.inboundWaits).toHaveLength(1);
    const opened = accepted(
      consumeStored(waiting, {
        facilityId: 'storage-1',
        slotId: 'storage-1:slot-2',
        resourceId: 'wood',
        quantity: 1,
      }),
    );
    let deposited = opened;

    for (let step = 0; step < 6 && storedQuantity(deposited, 'plank') === 0; step += 1) {
      deposited = until(deposited, (s) => storedQuantity(s, 'plank') === 1);
    }

    expect(storedQuantity(deposited, 'plank')).toBe(1);
    expect(totalQuantity(deposited, 'plank')).toBe(1);
  });

  it('ticks a facility once even when two workers are present', () => {
    const definition = stage({
      residents: [
        { id: 'resident-2', x: 8, y: 8 },
        { id: 'resident-1', x: 4, y: 1 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
    });
    const both = accepted(setWorkerTarget(play(definition), 'mill-1', 2));
    const supplied = {
      ...until(both, (s) => s.production.inputStock.length > 0),
    };
    expect(supplied.production.inputStock).toEqual([
      { facilityId: 'mill-1', resourceId: 'wood', quantity: 1 },
    ]);
    const started = tick(supplied, 1);
    const paired = tick(started, 20);
    const solo = tick(
      tick(
        {
          ...started,
          labor: {
            ...started.labor,
            facilities: started.labor.facilities.map((facility) =>
              facility.facilityId === 'mill-1'
                ? { ...facility, generalAssignedIds: ['resident-1'] }
                : facility,
            ),
          },
        },
        20,
      ),
      0,
    );
    expect(paired.production.work[0]?.remainingUnits).toBe(solo.production.work[0]?.remainingUnits);
  });

  it('gives the last wood to the earlier resident when two mills compete', () => {
    const definition = stage({
      initialFacilities: [
        { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 0 }, rotation: 0 },
        { id: 'mill-2', kind: 'test-mill', anchor: { x: 0, y: 5 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
      ],
      residents: [
        { id: 'resident-2', x: 4, y: 1 },
        { id: 'resident-1', x: 4, y: 1 },
      ],
      initialLaborEligibility: [
        { residentId: 'resident-1', eligible: true },
        { residentId: 'resident-2', eligible: true },
      ],
      initialStorage: [
        { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 1 },
      ],
    });
    const state = accepted(
      setWorkerTarget(accepted(setWorkerTarget(play(definition), 'mill-1', 1)), 'mill-2', 1),
    );
    const picked = tick(state, 1);
    expect(picked.production.carries).toEqual([
      {
        residentId: 'resident-1',
        facilityId: 'mill-1',
        direction: 'input',
        resourceId: 'wood',
        quantity: 1,
      },
    ]);
    expect(storedQuantity(picked, 'wood')).toBe(0);
  });

  it('follows game time and stops while paused', () => {
    const delivered = until(staffed(), (s) => s.production.work.length > 0, 1);
    const duration = delivered.production.work[0]?.remainingUnits;
    const held = tick(accepted(pause(delivered)), 10_000);
    expect(held.production.work[0]?.remainingUnits).toBe(duration);
    const slow = tick(delivered, 20);
    const fast = tick(accepted(setSpeed(delivered, 2)), 10);
    expect(fast.production.work[0]?.remainingUnits).toBe(slow.production.work[0]?.remainingUnits);
  });

  it('lets an assigned resident produce at the same pace and ignores an unassigned resident', () => {
    const definition = stage({
      residents: [
        { id: 'hero-1', x: 4, y: 1 },
        { id: 'resident-1', x: 1, y: 1 },
      ],
      initialLaborEligibility: [{ residentId: 'hero-1', eligible: true }],
    });
    expect(tick(play(definition), 1).production.tasks).toEqual([]);
    const assigned = accepted(setWorkerTarget(play(definition), 'mill-1', 1));
    const picked = tick(assigned, 1);
    expect(picked.production.carries[0]?.residentId).toBe('hero-1');
    const heroDone = tick(
      until(picked, (s) => s.production.inputStock.length > 0),
      42,
    );
    const generalDone = tick(
      until(staffed(), (s) => s.production.work.length > 0, 1),
      42,
    );
    expect(totalQuantity(heroDone, 'plank')).toBe(totalQuantity(generalDone, 'plank'));
  });

  it('cancels a walk before pickup and still delivers a load already taken', () => {
    const walking = tick(staffed(stage({ residents: [{ id: 'resident-1', x: 1, y: 1 }] })), 1);
    expect(walking.production.tasks[0]?.phase).toBe('to-storage');
    expect(walking.production.carries).toEqual([]);
    const released = tick(accepted(setWorkerTarget(walking, 'mill-1', 0)), 5_000);
    // FL-REQ-WORK-UNIT v0.2 I1. The walk to storage keeps its execution right.
    expect(released.labor.facilities[0]?.generalAssignedIds).toEqual([]);
    expect(totalQuantity(released, 'wood')).toBe(2);

    const carrying = tick(staffed(), 1);
    const delivered = tick(accepted(setWorkerTarget(carrying, 'mill-1', 0)), 20_000);
    expect(delivered.production.inputStock).toHaveLength(1);
    expect(delivered.production.carries).toEqual([]);
    expect(delivered.production.work).toEqual([]);
  });

  it('does not start production while the resident is already gathering', () => {
    const definition = stage({
      initialFacilities: [
        { id: 'mill-1', kind: 'test-mill', anchor: { x: 0, y: 0 }, rotation: 0 },
        { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 2 }, rotation: 0 },
        { id: 'gather-1', kind: 'test-gather', anchor: { x: 8, y: 8 }, rotation: 0 },
      ],
      facilityCatalog: [
        { kind: 'test-mill', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
        { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      ],
      laborCatalog: [
        { facilityKind: 'test-mill', maxWorkers: 1 },
        { facilityKind: 'test-gather', maxWorkers: 1 },
      ],
      gatheringCatalog: [
        { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
      ],
      initialSources: [
        { id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 2 },
      ],
      residents: [{ id: 'resident-1', x: 4, y: 3 }],
    });
    const carrying = tick(tick(accepted(setWorkerTarget(play(definition), 'gather-1', 1)), 1), 42);
    expect(carrying.logistics.carries).toHaveLength(1);
    expect(carrying.production.carries).toEqual([]);
    expect(carrying.production.tasks).toEqual([]);
  });
});
