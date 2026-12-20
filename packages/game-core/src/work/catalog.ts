import type { GameState } from '../time/types';
type Stage = GameState['stage'];
function group<T extends { facilityKind: string }>(items: readonly T[]) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const list = map.get(item.facilityKind);
    if (list) list.push(item);
    else map.set(item.facilityKind, [item]);
  }
  return map as ReadonlyMap<string, readonly T[]>;
}
function index(stage: Stage) {
  return {
    labor: new Map(stage.laborCatalog.map((d) => [d.facilityKind, d])),
    recipes: group(stage.productionCatalog),
    sources: group(stage.gatheringCatalog),
  };
}
// Never share mutable stage definitions between plays. Cache only immutable catalogs.
const catalogs = new WeakMap<Stage, ReturnType<typeof index>>();
export function workCatalog(stage: Stage) {
  const existing = catalogs.get(stage);
  if (existing) return existing;
  const result = index(stage);
  if (
    Object.isFrozen(stage) &&
    Object.isFrozen(stage.laborCatalog) &&
    Object.isFrozen(stage.productionCatalog) &&
    Object.isFrozen(stage.gatheringCatalog)
  )
    catalogs.set(stage, result);
  return result;
}
