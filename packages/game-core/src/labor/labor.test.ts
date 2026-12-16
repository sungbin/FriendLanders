import { describe, expect, it } from 'vitest';

import { placeFacility } from '../construction/commands';
import { setDestination } from '../resident/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import {
  assignHero,
  createFacilityLabor,
  rebalanceLabor,
  removeFacilityLabor,
  setLaborEligibility,
  setWorkerTarget,
  unassignHero,
} from './commands';
import { queryFacilityLabor, queryLaborQueue } from './query';

function ground(width: number, height: number): WorldDefinition {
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

function laborStage(overrides: Partial<StageDefinition> = {}): StageDefinition {
  return {
    ...MVP_STAGE,
    stageId: 'labor-fixture',
    world: ground(8, 8),
    facilityCatalog: [
      { kind: 'test-labor', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'simple-facility', width: 2, depth: 1, rotationAllowed: true },
    ],
    initialFacilities: [
      { id: 'mill-a', kind: 'test-labor', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'mill-b', kind: 'test-labor', anchor: { x: 4, y: 0 }, rotation: 0 },
    ],
    residents: [
      { id: 'resident-b', x: 1, y: 1 },
      { id: 'resident-a', x: 2, y: 1 },
      { id: 'resident-c', x: 3, y: 1 },
    ],
    initialStorage: [],
    laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 3 }],
    heroCatalog: [],
    initialLaborEligibility: [
      { residentId: 'resident-a', eligible: true },
      { residentId: 'resident-b', eligible: true },
      { residentId: 'resident-c', eligible: false },
    ],
    initialAcquiredHeroes: [],
    ...overrides,
  };
}

function play(definition: StageDefinition = laborStage()): GameState {
  return createPlay(definition, { playId: 'play-1' });
}

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function assigned(state: GameState, facilityId: string): readonly string[] {
  return queryFacilityLabor(state, facilityId)?.generalAssignedIds ?? [];
}

describe('labor assignment', () => {
  it('starts the current city with definitions only and no labor sites', () => {
    const state = createPlay(MVP_STAGE, { playId: 'mvp' });

    expect(state.stage.laborCatalog).toEqual([]);
    expect(state.stage.heroCatalog).toEqual([]);
    expect(state.acquiredHeroes).toEqual([]);
    expect(state.labor.facilities).toEqual([]);
    expect(state.labor.eligibility).toEqual([]);
    expect(queryFacilityLabor(state, 'workshop-1')).toBeNull();
    expect(queryFacilityLabor(state, 'storage-1')).toBeNull();
  });

  it('copies start snapshots into the play', () => {
    const source = laborStage();
    const first = createPlay(source, { playId: 'first' });
    const second = createPlay(source, { playId: 'second' });
    source.initialLaborEligibility[0] = { residentId: 'resident-a', eligible: false };

    expect(first.labor).not.toBe(second.labor);
    expect(first.labor.eligibility).not.toBe(second.labor.eligibility);
    expect(first.labor.eligibility[0]?.eligible).toBe(true);
    expect(first.acquiredHeroes).not.toBe(second.acquiredHeroes);
    expect(first.stage.laborCatalog).not.toBe(source.laborCatalog);
  });

  it('keeps a target above the residents who can fill it', () => {
    const state = accepted(setWorkerTarget(play(), 'mill-a', 3));
    const view = queryFacilityLabor(state, 'mill-a');

    expect(view?.generalTarget).toBe(3);
    expect(view?.generalAssignedIds).toEqual(['resident-a', 'resident-b']);
    expect(view?.shortage).toBe(1);
    expect(view?.availableGeneralCount).toBe(0);
    expect(assigned(state, 'mill-a')).not.toContain('resident-c');
    expect(queryLaborQueue(state)).toEqual([{ sequence: 1, facilityId: 'mill-a', seats: 1 }]);
  });

  it('assigns one resident to one facility and releases the latest assignment first', () => {
    const first = accepted(setWorkerTarget(play(), 'mill-a', 1));
    const second = accepted(setWorkerTarget(first, 'mill-b', 1));

    expect(assigned(second, 'mill-a')).toEqual(['resident-a']);
    expect(assigned(second, 'mill-b')).toEqual(['resident-b']);

    const both = accepted(setWorkerTarget(play(), 'mill-a', 2));
    expect(assigned(both, 'mill-a')).toEqual(['resident-a', 'resident-b']);

    const reduced = accepted(setWorkerTarget(both, 'mill-a', 1));
    expect(queryFacilityLabor(reduced, 'mill-a')?.generalTarget).toBe(1);
    expect(assigned(reduced, 'mill-a')).toEqual(['resident-a']);
  });

  it('rejects a target the facility cannot hold and leaves the same state', () => {
    const state = play(
      laborStage({ laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 1 }] }),
    );
    const rejected = setWorkerTarget(state, 'mill-a', 2);

    expect(rejected).toEqual({ ok: false, state, reason: 'capacity-exceeded' });
    expect(rejected.state).toBe(state);

    const missing = setWorkerTarget(state, 'missing', 1);
    expect(missing.state).toBe(state);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.reason).toBe('unknown-facility');
    }

    const workshop = createPlay(MVP_STAGE, { playId: 'mvp' });
    const notLabor = setWorkerTarget(workshop, 'workshop-1', 1);
    expect(notLabor.state).toBe(workshop);
    expect(notLabor.ok).toBe(false);
    if (!notLabor.ok) {
      expect(notLabor.reason).toBe('not-labor');
    }

    const invalid = setWorkerTarget(state, 'mill-a', -1);
    expect(invalid.state).toBe(state);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.reason).toBe('invalid-target');
    }
  });

  it('keeps earlier labor requests in place when a later request is cancelled', () => {
    const idle = play(
      laborStage({
        initialLaborEligibility: [{ residentId: 'resident-a', eligible: true }],
      }),
    );
    const raised = accepted(setWorkerTarget(idle, 'mill-a', 2));
    expect(queryLaborQueue(raised)).toEqual([{ sequence: 1, facilityId: 'mill-a', seats: 1 }]);
    expect(assigned(raised, 'mill-a')).toEqual(['resident-a']);

    const other = accepted(setWorkerTarget(raised, 'mill-b', 1));
    const again = accepted(setWorkerTarget(other, 'mill-a', 3));
    expect(queryLaborQueue(again)).toEqual([
      { sequence: 1, facilityId: 'mill-a', seats: 1 },
      { sequence: 2, facilityId: 'mill-b', seats: 1 },
      { sequence: 3, facilityId: 'mill-a', seats: 1 },
    ]);

    const same = setWorkerTarget(again, 'mill-a', 3);
    expect(same.state).toBe(again);

    const lowered = accepted(setWorkerTarget(again, 'mill-a', 2));
    expect(queryFacilityLabor(lowered, 'mill-a')?.generalTarget).toBe(2);
    expect(queryLaborQueue(lowered)).toEqual([
      { sequence: 1, facilityId: 'mill-a', seats: 1 },
      { sequence: 2, facilityId: 'mill-b', seats: 1 },
    ]);
  });

  it('cancels only the surplus seats of the newest request', () => {
    const state = accepted(
      setWorkerTarget(play(laborStage({ initialLaborEligibility: [] })), 'mill-a', 2),
    );
    const partial = accepted(setWorkerTarget(state, 'mill-a', 1));

    expect(queryLaborQueue(partial)).toEqual([{ sequence: 1, facilityId: 'mill-a', seats: 1 }]);
    expect(queryFacilityLabor(partial, 'mill-a')?.generalTarget).toBe(1);
  });

  it('fills the oldest open seats when eligibility changes', () => {
    const waiting = accepted(
      setWorkerTarget(play(laborStage({ initialLaborEligibility: [] })), 'mill-a', 1),
    );
    expect(rebalanceLabor(waiting).state).toBe(waiting);

    const ready = accepted(setLaborEligibility(waiting, 'resident-b', true));
    expect(assigned(ready, 'mill-a')).toEqual(['resident-b']);
    expect(queryLaborQueue(ready)).toEqual([]);

    const held = accepted(setWorkerTarget(play(), 'mill-a', 2));
    const lost = accepted(setLaborEligibility(held, 'resident-b', false));
    expect(queryFacilityLabor(lost, 'mill-a')?.generalTarget).toBe(2);
    expect(assigned(lost, 'mill-a')).toEqual(['resident-a']);
    expect(queryLaborQueue(lost)).toEqual([{ sequence: 2, facilityId: 'mill-a', seats: 1 }]);

    const replaced = accepted(setLaborEligibility(lost, 'resident-c', true));
    expect(assigned(replaced, 'mill-a')).toEqual(['resident-a', 'resident-c']);
    expect(setLaborEligibility(replaced, 'missing', true).state).toBe(replaced);
  });

  it('assigns acquired heroes apart from the general target', () => {
    const state = play(
      laborStage({
        heroCatalog: [{ id: 'hero-1' }, { id: 'hero-2' }],
        initialAcquiredHeroes: [{ id: 'hero-1', cityId: 'mvp-city' }],
      }),
    );
    const assignedHero = accepted(assignHero(state, 'mill-a', 'hero-1'));
    const view = queryFacilityLabor(assignedHero, 'mill-a');

    expect(view?.generalTarget).toBe(0);
    expect(view?.generalAssignedIds).toEqual([]);
    expect(view?.assignedHeroIds).toEqual(['hero-1']);
    expect(assignHero(assignedHero, 'mill-a', 'hero-1').state).toBe(assignedHero);

    const blocked = assignHero(assignedHero, 'mill-b', 'hero-1');
    expect(blocked.state).toBe(assignedHero);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe('already-assigned');
    }

    const unknown = assignHero(state, 'mill-a', 'hero-2');
    expect(unknown.state).toBe(state);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.reason).toBe('unknown-hero');
    }

    const ineligible = accepted(setLaborEligibility(state, 'hero-1', false));
    const refused = assignHero(ineligible, 'mill-a', 'hero-1');
    expect(refused.state).toBe(ineligible);
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.reason).toBe('hero-ineligible');
    }

    const cleared = accepted(unassignHero(assignedHero, 'mill-a', 'hero-1'));
    expect(queryFacilityLabor(cleared, 'mill-a')?.assignedHeroIds).toEqual([]);
    const moved = accepted(assignHero(cleared, 'mill-b', 'hero-1'));
    expect(queryFacilityLabor(moved, 'mill-b')?.assignedHeroIds).toEqual(['hero-1']);

    const missing = unassignHero(cleared, 'mill-a', 'hero-1');
    expect(missing.state).toBe(cleared);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.reason).toBe('not-assigned');
    }

    const capped = play(
      laborStage({
        laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 1 }],
        heroCatalog: [{ id: 'hero-1' }],
        initialAcquiredHeroes: [{ id: 'hero-1', cityId: 'mvp-city' }],
      }),
    );
    const full = accepted(setWorkerTarget(capped, 'mill-a', 1));
    const over = assignHero(full, 'mill-a', 'hero-1');
    expect(over.state).toBe(full);
    expect(over.ok).toBe(false);
    if (!over.ok) {
      expect(over.reason).toBe('capacity-exceeded');
    }

    const generals = accepted(setWorkerTarget(play(), 'mill-a', 1));
    expect(assigned(generals, 'mill-a')).toEqual(['resident-a']);
  });

  it('releases one hero without changing general staffing or another facility', () => {
    const state = play(
      laborStage({
        laborCatalog: [{ facilityKind: 'test-labor', maxWorkers: 3 }],
        heroCatalog: [{ id: 'hero-1' }, { id: 'hero-2' }, { id: 'hero-3' }],
        initialAcquiredHeroes: [
          { id: 'hero-1', cityId: 'mvp-city' },
          { id: 'hero-2', cityId: 'mvp-city' },
          { id: 'hero-3', cityId: 'mvp-city' },
        ],
      }),
    );
    const staffed = accepted(setWorkerTarget(state, 'mill-a', 1));
    const firstHero = accepted(assignHero(staffed, 'mill-a', 'hero-1'));
    const bothHeroes = accepted(assignHero(firstHero, 'mill-a', 'hero-2'));
    const other = accepted(setWorkerTarget(bothHeroes, 'mill-b', 1));
    const otherFacility = other.labor.facilities.find(
      (facility) => facility.facilityId === 'mill-b',
    );
    const full = assignHero(other, 'mill-a', 'hero-3');
    expect(full.state).toBe(other);
    expect(full.ok).toBe(false);
    if (!full.ok) {
      expect(full.reason).toBe('capacity-exceeded');
    }

    const cleared = accepted(unassignHero(other, 'mill-a', 'hero-1'));
    const millA = queryFacilityLabor(cleared, 'mill-a');

    expect(millA?.assignedHeroIds).toEqual(['hero-2']);
    expect(millA?.generalAssignedIds).toEqual(['resident-a']);
    expect(millA?.generalTarget).toBe(1);
    expect(cleared.labor.facilities.find((facility) => facility.facilityId === 'mill-b')).toBe(
      otherFacility,
    );
    expect(assignHero(cleared, 'mill-a', 'hero-3').ok).toBe(true);

    const repeated = unassignHero(cleared, 'mill-a', 'hero-1');
    expect(repeated.state).toBe(cleared);
    expect(repeated.ok).toBe(false);
    if (!repeated.ok) {
      expect(repeated.reason).toBe('not-assigned');
    }
  });

  it('creates and removes facility labor without a construction command', () => {
    const state = play();
    expect(createFacilityLabor(state, 'mill-a')).toBe(state);
    expect(createFacilityLabor(state, 'not-built')).toBe(state);

    const placed = accepted(
      placeFacility(state, { kind: 'simple-facility', anchor: { x: 0, y: 4 }, rotation: 0 }),
    );
    expect(placed.labor.facilities.map((facility) => facility.facilityId)).toEqual([
      'mill-a',
      'mill-b',
    ]);
    const orderId = placed.construction.orders[0]?.id ?? '';
    expect(createFacilityLabor(placed, orderId)).toBe(placed);

    const staffed = accepted(setWorkerTarget(state, 'mill-a', 1));
    const queued = accepted(setWorkerTarget(staffed, 'mill-b', 2));
    const removed = removeFacilityLabor(queued, 'mill-a');

    expect(removed.labor.facilities.map((facility) => facility.facilityId)).toEqual(['mill-b']);
    expect(queryFacilityLabor(removed, 'mill-b')?.generalTarget).toBe(2);
    expect(queryLaborQueue(removed).every((request) => request.facilityId === 'mill-b')).toBe(true);
    expect(assigned(removed, 'mill-a')).toEqual([]);

    const restored = createFacilityLabor(removed, 'mill-a');
    expect(queryFacilityLabor(restored, 'mill-a')).toMatchObject({
      generalTarget: 0,
      generalAssignedIds: [],
      assignedHeroIds: [],
    });
    expect(removeFacilityLabor(restored, 'missing')).toBe(restored);
  });

  it('keeps assignments when residents move and does not move them when assigning', () => {
    const origin = play();
    const state = accepted(setWorkerTarget(origin, 'mill-a', 1));
    const before = state.residents.find((resident) => resident.id === 'resident-a');
    expect(state.residents).toBe(origin.residents);
    expect(before).toMatchObject({ cell: { x: 2, y: 1 }, status: 'idle' });

    const moved = accepted(setDestination(state, 'resident-a', { x: 2, y: 3 }));
    expect(moved.labor).toBe(state.labor);
    expect(assigned(moved, 'mill-a')).toEqual(['resident-a']);
    expect(moved.residents.find((resident) => resident.id === 'resident-a')?.cell).toEqual({
      x: 2,
      y: 1,
    });

    const stepped = advance(moved, 5_000);
    expect(stepped.ok).toBe(true);
    if (!stepped.ok) {
      return;
    }

    expect(stepped.state.labor).toBe(state.labor);
    expect(assigned(stepped.state, 'mill-a')).toEqual(['resident-a']);
    expect(
      stepped.state.residents.find((resident) => resident.id === 'resident-a')?.cell,
    ).not.toEqual({ x: 2, y: 1 });

    const waiting = accepted(
      setWorkerTarget(play(laborStage({ initialLaborEligibility: [] })), 'mill-a', 1),
    );
    const later = advance(waiting, 5_000);
    expect(later.ok).toBe(true);
    if (later.ok) {
      expect(later.state.labor).toBe(waiting.labor);
      expect(queryLaborQueue(later.state)).toEqual(queryLaborQueue(waiting));
    }
  });
});
