import { hasChanged, returningUniform } from 'game-core';
import type { GameState } from 'game-core';
import type { Appearance, WorkRole } from './models/resident-assets';
export type Activity = Pick<Appearance, 'animation' | 'heldProp'>;
import { productionArt, legacyRoles, outfits as wardrobe } from './profession-art';

/** Derive visuals from current assignments. No inventory or labor mutation. */
export function residentWork(state: GameState, visits?: ReadonlyMap<string, string>) {
  const roles: Record<string, WorkRole | undefined> = Object.fromEntries(legacyRoles);
  for (const site of state.stage.laborCatalog)
    if (site.professionId) roles[site.facilityKind] = wardrobe[site.professionId];
  const outfits = new Map<string, string>(visits);
  const activities = new Map<string, Activity>();
  const sites = new Map(state.construction.facilities.map((f) => [f.id, f.kind]));
  for (const r of state.uniformReturns ?? []) {
    const role = roles[sites.get(r.facilityId) ?? ''];
    if (role && !visits && returningUniform(state, r.id)) outfits.set(r.id, role);
  }
  for (const f of state.labor.facilities) {
    const job = roles[sites.get(f.facilityId) ?? ''];
    if (!job) continue;
    for (const id of f.generalAssignedIds) {
      if (!hasChanged(state, id, f.facilityId)) continue;
      if (!visits) outfits.set(id, job);
      const look: Partial<Record<WorkRole, Activity>> = productionArt;
      if (look[job] && state.production.work.some((w) => w.facilityId === f.facilityId))
        activities.set(id, look[job]!);
      if (
        job === 'builder' &&
        state.constructionProgress.work.some((w) => {
          const cells = state.construction.orders.find((o) => o.id === w.orderId)?.cells;
          const pos = state.residents.find((r) => r.id === id)?.cell;
          return pos && cells?.some((c) => Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y) <= 1);
        })
      )
        activities.set(id, { animation: 'hammer', heldProp: 'hammer' });
    }
  }
  for (const task of state.logistics.activities) {
    if (!task.residentId || task.phase !== 'gathering') continue;
    const stone =
      state.logistics.sources.find((s) => s.id === task.sourceId)?.resourceId === 'stone';
    if (stone && !visits) outfits.set(task.residentId, 'quarry-worker');
    activities.set(
      task.residentId,
      stone
        ? { animation: 'mine-rock', heldProp: 'pickaxe' }
        : { animation: 'chop-tree', heldProp: 'axe' },
    );
  }
  for (const task of state.agriculture.tasks) {
    if (!task.residentId) continue;
    if (!visits && !state.workplaceVisits) outfits.set(task.residentId, 'farmer');
    const pos = state.residents.find((r) => r.id === task.residentId)?.cell;
    if (task.phase === 'to-plot' && pos && task.approach?.x === pos.x && task.approach.y === pos.y)
      activities.set(
        task.residentId,
        task.purpose === 'sow'
          ? { animation: 'sow-seeds', heldProp: 'seed-bag' }
          : { animation: 'harvest-with-sickle', heldProp: 'sickle' },
      );
  }
  for (const task of state.forestry.tasks) {
    if (task.residentId && task.purpose === 'fell' && !visits && !state.workplaceVisits)
      outfits.set(task.residentId, 'lumberjack');
  }
  return { outfits, activities };
}
