import { bindProfessions } from '../apps/web-game/src/application/professions';
import { it, expect } from 'vitest';
import {
  advance,
  createPlay,
  setWorkerTarget,
  checkLogisticsInvariants,
  type StageDefinition,
} from 'game-core';
import {
  readSimulationMetrics,
  resetSimulationMetrics,
} from '../packages/game-core/src/behavior/metrics';
import { cycle } from '../apps/web-game/src/dev/harness/seeds/fg07-production';
import { flatWorld } from '../apps/web-game/src/dev/harness/seeds/world';

export function scaleStage(count: number): StageDefinition {
  const base = cycle.createStage();
  const sites = Array.from({ length: 50 }, (_, i) => 'shop-' + i);
  const residents = Array.from({ length: count }, (_, i) => ({
    id: 'r' + i,
    x: i % 32,
    y: 10 + Math.floor(i / 32),
  }));
  return {
    ...base,
    world: flatWorld(32, 32, []),
    residents,
    initialLaborEligibility: residents.map((r) => ({ residentId: r.id, eligible: true })),
    facilityCatalog: [
      base.facilityCatalog[1]!,
      ...sites.map((kind) => ({ ...base.facilityCatalog[0]!, kind })),
    ],
    initialFacilities: [
      { ...base.initialFacilities[1]!, anchor: { x: 15, y: 8 } },
      ...sites.map((kind, i) => ({
        id: kind,
        kind,
        rotation: 0 as const,
        anchor: { x: 1 + 3 * (i % 10), y: 1 + Math.floor(i / 10) },
      })),
    ],
    laborCatalog: sites.map((facilityKind) => ({ facilityKind, maxWorkers: 1 })),
    productionCatalog: sites.map((facilityKind) => ({
      ...base.productionCatalog[0]!,
      facilityKind,
      jobId: 'make-' + facilityKind,
    })),
    storageCatalog: base.storageCatalog.map((d) => ({ ...d, slotCapacityVolume: 100 })),
    initialStorage: [{ ...base.initialStorage[0]!, quantity: 75 }],
  };
}
it('advances fifty staffed production sites without invalid reservations', () => {
  for (const count of [50, 100, 300, 500]) {
    const stage = scaleStage(count);
    const spec = bindProfessions(
      stage,
      stage.laborCatalog.map(({ facilityKind }) => ({
        facilityKind,
        id: 'worker-' + facilityKind,
        action: 'process',
      })),
    );
    let state = createPlay(spec, { playId: 'scale' });
    for (const f of spec.laborCatalog) {
      const r = setWorkerTarget(state, f.facilityKind, 1);
      if (!r.ok) throw Error(r.reason);
      state = r.state;
    }
    expect(new Set(state.stage.laborCatalog.map((d) => d.professionId).filter(Boolean)).size).toBe(
      50,
    );
    resetSimulationMetrics();
    const start = performance.now();
    const r = advance(state, 100);
    if (!r.ok) throw Error(r.reason);
    console.info(
      'scale',
      count,
      Math.round(performance.now() - start),
      JSON.stringify(readSimulationMetrics()),
    );
    expect(r.state.labor.facilities.flatMap((f) => f.generalAssignedIds)).toHaveLength(50);
    expect(checkLogisticsInvariants(r.state)).toEqual([]);
  }
}, 120000);
