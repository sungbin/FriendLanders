import { describe, expect, it } from 'vitest';

import { UNITS_PER_MILLISECOND } from '../time/scale';
import { registerPlot } from '../agriculture/commands';
import { queryPlot } from '../agriculture/query';
import { placeFacility } from '../construction/commands';
import { setWorkerTarget } from '../labor/commands';
import { advance } from '../time/advance';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { CommandResult, GameState, StageDefinition } from '../time/types';
import type { WorldDefinition } from '../world/types';
import { clearWorkRegistry, registerWorkHandler } from '../work/registry';

function world(): WorldDefinition {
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

function buildStage(residentCount: number): StageDefinition {
  const residents = Array.from({ length: residentCount }, (_, index) => ({
    id: `resident-${index + 1}`,
    x: index % 8,
    y: Math.floor(index / 8),
  }));

  return {
    ...MVP_STAGE,
    stageId: 'legacy-global',
    world: world(),
    workStartMinute: 0,
    workEndMinute: 1_439,
    sleepStartMinute: 0,
    sleepEndMinute: 0,
    facilityCatalog: [
      { kind: 'builders-workshop', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'storage', width: 1, depth: 1, rotationAllowed: false },
      { kind: 'test-build', width: 1, depth: 1, rotationAllowed: false },
    ],
    initialFacilities: [
      { id: 'workshop-1', kind: 'builders-workshop', anchor: { x: 0, y: 0 }, rotation: 0 },
      { id: 'storage-1', kind: 'storage', anchor: { x: 4, y: 2 }, rotation: 0 },
    ],
    residents,
    resourceCatalog: [{ id: 'wood', unitVolume: 1 }],
    storageCatalog: [
      {
        facilityKind: 'storage',
        slotCount: 1,
        slotCapacityVolume: 40,
        allowedResourceIds: ['wood'],
      },
    ],
    initialStorage: [
      { facilityId: 'storage-1', slotId: 'storage-1:slot-1', resourceId: 'wood', quantity: 4 },
    ],
    laborCatalog: [{ facilityKind: 'builders-workshop', maxWorkers: 4 }],
    initialLaborEligibility: [{ residentId: 'resident-1', eligible: true }],
    gatheringCatalog: [],
    initialSources: [],
    constructionCatalog: [{ facilityKind: 'test-build', resourceId: 'wood', quantity: 1 }],
    lifeWanderRadius: 0,
  };
}

function building(residentCount: number): GameState {
  const staffed = accepted(
    setWorkerTarget(createPlay(buildStage(residentCount), { playId: 'play-1' }), 'workshop-1', 1),
  );
  return accepted(
    placeFacility(staffed, { kind: 'test-build', anchor: { x: 4, y: 6 }, rotation: 0 }),
  );
}

describe('legacy global updates', () => {
  it('does not build faster because idle residents were added', () => {
    const midBuild = (count: number): bigint => {
      let current = building(count);

      for (
        let step = 0;
        step < 400 &&
        current.construction.orders.length > 0 &&
        current.constructionProgress.work.length === 0;
        step += 1
      ) {
        current = tick(current, 40);
      }

      const running = tick(current, 10);
      return running.constructionProgress.work[0]?.remainingUnits ?? 0n;
    };
    const alone = midBuild(1);
    const crowded = midBuild(6);
    expect(alone).toBeGreaterThan(0n);
    expect(crowded).toBe(alone);
  });

  it('does not mature crops or trees faster because more residents exist', () => {
    const crop = (count: number): string | undefined => {
      const residents = Array.from({ length: count }, (_, index) => ({
        id: `resident-${index + 1}`,
        x: index % 8,
        y: 3 + Math.floor(index / 8),
      }));
      const registered = accepted(
        registerPlot(
          createPlay(
            {
              ...MVP_STAGE,
              stageId: 'growth',
              world: world(),
              initialMinuteOfDay: 8 * 60,
              residents,
              cropCatalog: [
                {
                  cropId: 'grain',
                  resourceId: 'food',
                  growthGameMinutes: 60,
                  yieldQuantity: 1,
                },
              ],
              treeCatalog: [
                {
                  speciesId: 'pine',
                  growthGameMinutes: 60,
                  woodResourceId: 'wood',
                  woodQuantity: 1,
                  fruitResourceId: null,
                  fruitQuantity: 0,
                  fruitRegenGameMinutes: 0,
                },
              ],
              lifeWanderRadius: 0,
              initialFacilities: [],
              initialStorage: [],
              storageCatalog: [],
            },
            { playId: 'play-1' },
          ),
          { plotId: 'plot-1', x: 2, y: 2 },
        ),
      );
      const seeded: GameState = {
        ...registered,
        agriculture: {
          ...registered.agriculture,
          plots: registered.agriculture.plots.map((plot) =>
            plot.id === 'plot-1'
              ? { ...plot, phase: 'growing' as const, cropId: 'grain', sownAt: 8 * 60 }
              : plot,
          ),
        },
        forestry: {
          ...registered.forestry,
          trees: [
            {
              id: 'tree-1',
              x: 6,
              y: 6,
              speciesId: 'pine',
              plantedAt: 8 * 60,
              phase: 'growing' as const,
              fruitReadyAt: null,
            },
          ],
        },
      };
      const grown = tick(seeded, 3_000);
      return `${queryPlot(grown, 'plot-1')?.phase ?? 'missing'}:${grown.forestry.trees[0]?.phase ?? 'missing'}`;
    };

    expect(crop(1)).toBe(crop(5));
    expect(crop(1)?.startsWith('mature')).toBe(true);
  });

  it('does not let legacy and a work unit advance the same resident', () => {
    let steps = 0;
    registerWorkHandler({
      kind: 'probe',
      canStart: () => false,
      reserve: () => null,
      advance: (state, current, elapsed) => {
        steps += 1;
        return {
          state,
          unit: { ...current, remainingUnits: current.remainingUnits - elapsed },
          outcome: 'running',
        };
      },
      commit: (state) => state,
      abort: (state) => state,
    });
    const started = createPlay(buildStage(1), { playId: 'play-1' });
    const residentId = 'resident-1';
    const owned: GameState = {
      ...started,
      behavior: {
        workUnitResidentIds: [residentId],
        sessions: [],
        blockedKeys: [],
        activeUnits: [
          {
            id: 'unit-1',
            kind: 'probe',
            phase: 'work',
            residentId,
            jobId: 'job-1',
            targetId: 'order-1',
            reservationIds: [],
            unitAmount: 1,
            remainingUnits: 40n * UNITS_PER_MILLISECOND,
            remainingFraction: 0,
            commitState: 'pending',
            appliedTransitions: [],
          },
        ],
      },
    };
    const once = tick(owned, 20);
    expect(steps).toBe(1);
    expect(once.behavior?.activeUnits[0]?.remainingUnits).toBe(20n * UNITS_PER_MILLISECOND);
    expect(once.constructionProgress.tasks.some((task) => task.residentId === residentId)).toBe(
      false,
    );
    clearWorkRegistry();
  });
});
