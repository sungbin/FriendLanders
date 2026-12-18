import { describe, expect, it } from 'vitest';

import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { deriveSessions } from './session';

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

function stage(minuteOfDay: number, workplaceEntry = false): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'session-fixture',
    world: world(),
    initialMinuteOfDay: minuteOfDay,
    facilityCatalog: [
      { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'gather-1', kind: 'test-gather', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 7, y: 7 }, rotation: 0 },
    ],
    residents: [{ id: 'resident-1', x: 4, y: 3 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 4,
        slotCapacityVolume: 8,
        allowedResourceIds: ['wood', 'food', 'stone'],
      },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-gather', maxWorkers: 2 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [{ facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' }],
    initialSources: [{ id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 3 }],
    lifeWanderRadius: 0,
    workplaceEntry,
  };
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

describe('assignment, session, and active unit', () => {
  it('keeps the open haul after the desired assignment is cleared', () => {
    const started = tick(
      accepted(setWorkerTarget(createPlay(stage(8 * 60), { playId: 'play-1' }), 'gather-1', 1)),
      1,
    );
    const haulId = started.logistics.activities[0]?.id;
    expect(haulId).toBeDefined();
    const released = tick(accepted(setWorkerTarget(started, 'gather-1', 0)), 1);
    expect(released.labor.facilities[0]?.generalAssignedIds).toEqual([]);
    expect(
      released.logistics.activities.some(
        (activity) => activity.id === haulId && activity.residentId === 'resident-1',
      ),
    ).toBe(true);
  });

  it('derives commute, duty, and clock-out without folding them into the desired seat', () => {
    const assigned = accepted(
      setWorkerTarget(createPlay(stage(8 * 60, true), { playId: 'play-1' }), 'gather-1', 1),
    );
    expect(deriveSessions(assigned)).toEqual([
      { residentId: 'resident-1', facilityId: 'gather-1', phase: 'commuting' },
    ]);
    const ready = {
      ...assigned,
      workplaceVisits: [
        {
          id: 'resident-1',
          facilityId: 'gather-1',
          entered: 0,
          door: { x: 1, y: 0 },
          inside: { x: 0, y: 0 },
          ready: true,
        },
      ],
    };
    expect(deriveSessions(ready)[0]?.phase).toBe('on-duty');
    const returning = {
      ...ready,
      labor: {
        ...ready.labor,
        facilities: ready.labor.facilities.map((facility) => ({
          ...facility,
          generalAssignedIds: [],
        })),
      },
      uniformReturns: [{ id: 'resident-1', facilityId: 'gather-1' }],
    };
    expect(deriveSessions(returning)).toEqual([
      { residentId: 'resident-1', facilityId: 'gather-1', phase: 'clocking-out' },
    ]);
  });

  it('clocks out after 17:00 without clearing the seat and commutes again the next morning', () => {
    let current = tick(
      accepted(
        setWorkerTarget(createPlay(stage(8 * 60, true), { playId: 'play-1' }), 'gather-1', 1),
      ),
      1,
    );

    for (let step = 0; step < 80 && current.time.minuteOfDay < 18 * 60; step += 1) {
      current = tick(current, 500);
    }

    expect(current.time.minuteOfDay).toBeGreaterThanOrEqual(18 * 60);
    expect(current.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(current.behavior?.sessions[0]?.phase ?? 'off').not.toBe('on-duty');

    for (let step = 0; step < 200 && current.time.day < 2; step += 1) {
      current = tick(current, 2_000);
    }

    for (let step = 0; step < 40 && current.time.minuteOfDay < 9 * 60; step += 1) {
      current = tick(current, 500);
    }

    expect(current.time.day).toBeGreaterThanOrEqual(2);
    expect(current.labor.facilities[0]?.generalAssignedIds).toEqual(['resident-1']);
    expect(['commuting', 'on-duty']).toContain(current.behavior?.sessions[0]?.phase);
  });
});
