import { describe, expect, it } from 'vitest';

import { placeFacility } from '../construction/commands';
import { setWorkerTarget } from '../labor/commands';
import { remainingSourceQuantity } from '../logistics/query';
import { readSimulationMetrics, resetSimulationMetrics } from './metrics';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';

/**
 * Core baseline only. There is no pass/fail speed budget.
 * Populations are compared on the same logical interval.
 */
function crowd(count: number): StageDefinition {
  const width = 32;
  const height = 32;

  return {
    ...MVP_STAGE,
    stageId: `perf-${count}`,
    world: {
      width,
      height,
      cellSize: 1,
      terrain: Array.from({ length: width * height }, () => ({
        kind: 'ground',
        buildable: true,
        walkable: true,
      })),
      naturalElements: [],
    },
    initialFacilities: [],
    initialStorage: [],
    storageCatalog: [],
    residents: Array.from({ length: count }, (_, index) => ({
      id: `resident-${index + 1}`,
      x: index % width,
      y: Math.floor(index / width),
    })),
    laborCatalog: [],
    initialLaborEligibility: [],
    gatheringCatalog: [],
    initialSources: [],
    housingCatalog: [],
    lifeWanderRadius: 0,
    lifeEarlyReturnPermille: 0,
    initialMinuteOfDay: 17 * 60,
  };
}

function elapsed(state: GameState): number {
  resetSimulationMetrics();
  const started = performance.now();
  const stepped = advance(state, 2_000);
  const durationMs = performance.now() - started;

  if (!stepped.ok) {
    throw new Error(stepped.reason);
  }

  return durationMs;
}

describe('core simulation baseline', () => {
  it('records advance cost for 10, 50, 100, 300, and 500 residents', () => {
    const samples = [10, 50, 100, 300, 500].map((count) => {
      const state = createPlay(crowd(count), { playId: `perf-${count}` });
      const durationMs = elapsed(state);
      const metrics = readSimulationMetrics();
      return { count, durationMs, ...metrics };
    });

    console.info(`core-baseline ${JSON.stringify(samples)}`);

    for (const sample of samples) {
      expect(Number.isFinite(sample.durationMs)).toBe(true);
      expect(sample.durationMs).toBeGreaterThanOrEqual(0);
      expect(sample.pathSearches).toBeGreaterThanOrEqual(0);
      expect(sample.candidateQueries).toBe(0);
    }
  });
});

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

function accepted(result: CommandResult): GameState {
  if (!result.ok) {
    throw new Error(result.reason);
  }

  return result.state;
}

function laborCrowd(): GameState {
  const count = 10;
  const placed = accepted(
    placeFacility(
      createPlay(
        {
          ...MVP_STAGE,
          stageId: 'perf-labor',
          world: ground(16, 16),
          initialMinuteOfDay: 8 * 60,
          workplaceEntry: true,
          facilityCatalog: [
            { kind: 'test-gather', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'house', width: 1, depth: 1, rotationAllowed: false },
            { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
          ],
          initialFacilities: [
            { id: 'gather-1', kind: 'test-gather', anchor: { x: 1, y: 1 }, rotation: 0 },
            { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 2, y: 1 }, rotation: 0 },
            { id: 'storage-1', kind: 'storage', anchor: { x: 8, y: 8 }, rotation: 0 },
            { id: 'house-1', kind: 'house', anchor: { x: 14, y: 14 }, rotation: 0 },
          ],
          residents: Array.from({ length: count }, (_, index) => ({
            id: `resident-${index + 1}`,
            x: index % 16,
            y: Math.floor(index / 16),
          })),
          resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
          storageCatalog: [
            {
              facilityKind: 'storage',
              slotCount: 4,
              slotCapacityVolume: 40,
              allowedResourceIds: ['wood'],
            },
          ],
          initialStorage: [
            {
              facilityId: 'storage-1',
              slotId: 'storage-1:slot-1',
              resourceId: 'wood',
              quantity: 8,
            },
          ],
          laborCatalog: [
            { facilityKind: 'test-gather', maxWorkers: 4 },
            { facilityKind: 'builders-workshop', maxWorkers: 2 },
          ],
          initialLaborEligibility: Array.from({ length: count }, (_, index) => ({
            residentId: `resident-${index + 1}`,
            eligible: true,
          })),
          gatheringCatalog: [
            { facilityKind: 'test-gather', resourceId: 'wood', naturalKind: 'timber' },
          ],
          initialSources: [
            { id: 'tree-1', x: 4, y: 4, kind: 'timber', resourceId: 'wood', quantity: 6 },
            { id: 'tree-2', x: 5, y: 6, kind: 'timber', resourceId: 'wood', quantity: 6 },
          ],
          constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
          housingCatalog: [{ facilityKind: 'house', residentCapacity: count }],
          housingSeed: 1,
          lifeWanderRadius: 0,
        },
        { playId: 'perf-labor' },
      ),
      { kind: 'test-build', anchor: { x: 10, y: 3 }, rotation: 0 },
    ),
  );

  return accepted(
    setWorkerTarget(accepted(setWorkerTarget(placed, 'gather-1', 4)), 'workshop-1', 2),
  );
}

describe('labor and pathfinding cost', () => {
  it('records path searches while residents work, leave at 17:00, and head home', () => {
    const origin = laborCrowd();
    const sourceBefore = remainingSourceQuantity(origin, 'wood');
    resetSimulationMetrics();
    const started = performance.now();
    const morning = advance(origin, 2_000);
    const morningMs = performance.now() - started;
    if (!morning.ok) {
      throw new Error(morning.reason);
    }

    const morningMetrics = readSimulationMetrics();
    const worked =
      remainingSourceQuantity(morning.state, 'wood') < sourceBefore ||
      morning.state.logistics.activities.length > 0 ||
      morning.state.logistics.carries.length > 0 ||
      morning.state.construction.orders.length < origin.construction.orders.length ||
      morning.state.constructionProgress.tasks.length > 0 ||
      morning.state.constructionProgress.carries.length > 0;
    expect(worked).toBe(true);
    expect(morningMetrics.pathSearches).toBeGreaterThan(0);

    const eveningStart = {
      ...morning.state,
      time: {
        ...morning.state.time,
        minuteOfDay: 17 * 60,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    resetSimulationMetrics();
    const evening = advance(eveningStart, 2_000);
    if (!evening.ok) {
      throw new Error(evening.reason);
    }

    const eveningMetrics = readSimulationMetrics();
    const nightStart = {
      ...evening.state,
      time: {
        ...evening.state.time,
        minuteOfDay: 22 * 60 + 30,
        accumulatorUnits: 0n,
        accumulatorFraction: 0,
      },
    };
    resetSimulationMetrics();
    const night = advance(nightStart, 2_000);
    if (!night.ok) {
      throw new Error(night.reason);
    }

    const nightMetrics = readSimulationMetrics();
    console.info(
      `core-labor ${JSON.stringify({
        morning: { durationMs: morningMs, ...morningMetrics },
        evening: eveningMetrics,
        night: nightMetrics,
      })}`,
    );
    expect(Number.isFinite(morningMs)).toBe(true);
    expect(eveningMetrics.pathSearches).toBeGreaterThanOrEqual(0);
    expect(nightMetrics.pathSearches).toBeGreaterThanOrEqual(0);
    expect(
      evening.state.behavior?.sessions.some((session) => session.phase !== 'on-duty') ||
        (evening.state.uniformReturns?.length ?? 0) > 0 ||
        evening.state.logistics.activities.length > 0 ||
        evening.state.logistics.carries.length > 0 ||
        evening.state.constructionProgress.tasks.length > 0 ||
        evening.state.constructionProgress.work.length > 0,
    ).toBe(true);
    expect(
      night.state.life.residents.some(
        (life) =>
          life.kind === 'return' || life.kind === 'indoor-sleep' || life.kind === 'outdoor-sleep',
      ) || night.state.residents.some((resident) => resident.status === 'moving'),
    ).toBe(true);
  });
});
