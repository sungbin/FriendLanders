import { workCatalog } from '../work/catalog';
import { hasActiveUnit } from '../behavior/ownership';
import type { GameState } from '../time/types';
import { absoluteGameMinute } from '../food/sources';
import { approachDoor } from '../logistics/approach';
import { setDestination } from '../resident/commands';
import { residentActivity } from '../life/query';
import { residentPhase } from './schedule';

export const crossing = 10;
export const exitStart = 22;
export function clock(s: GameState) {
  return absoluteGameMinute(s.time.day, s.time.minuteOfDay, s.stage.ticksPerDay);
}
export function visitWorkplaces(state: GameState) {
  if (!state.workplaceVisits) return state;
  let current = state;
  const now = clock(state);
  const visits: NonNullable<GameState['workplaceVisits']>[number][] = [];

  const returns = (state.uniformReturns ?? []).filter(
    (r) =>
      state.construction.facilities.some((f) => f.id === r.facilityId) &&
      state.residents.some((x) => x.id === r.id),
  );
  const pending = new Set(returns.map((r) => r.id));
  // The trip starts before a door visit exists. Keep its original destination
  // through schedule and staffing changes until the visit is complete.
  const trips = new Map(
    (state.commutes ?? [])
      .filter(
        (t) =>
          state.residents.some((r) => r.id === t.id) &&
          state.construction.facilities.some((f) => f.id === t.facilityId),
      )
      .map((t) => [t.id, t]),
  );
  const routes = [
    ...Array.from(trips.values(), (t) => ({
      facilityId: t.facilityId,
      generalAssignedIds: [t.id],
      returning: false,
    })),
    ...returns.map((r) => ({
      facilityId: r.facilityId,
      generalAssignedIds: [r.id],
      returning: true,
    })),
    ...state.labor.facilities.map((f) => ({
      ...f,
      generalAssignedIds: f.generalAssignedIds.filter((id) => !pending.has(id) && !trips.has(id)),
      returning: false,
    })),
  ];
  for (const labor of routes) {
    const site = state.construction.facilities.find((f) => f.id === labor.facilityId);
    if (!site) continue;
    const job = workCatalog(state.stage).labor.get(site.kind);
    if (!job?.workAction && !legacyWorkplaces.has(site.kind)) continue;
    for (const id of labor.generalAssignedIds) {
      const r = current.residents.find((x) => x.id === id);
      if (!r) continue;
      const v = state.workplaceVisits.find((x) => x.id === id && x.facilityId === site.id);
      if (v?.ready) {
        visits.push(v);
        continue;
      }
      if (hasActiveUnit(current, id)) continue;
      // Sleep does not start a new commute. A return already underway still finishes.
      // Rest still finishes a commute so a daytime reassignment can change clothes.
      if (
        (residentPhase(state, id) !== 'work' && !labor.returning && !v && !trips.has(id)) ||
        r.status !== 'idle' ||
        !['idle', 'wandering'].includes(residentActivity(current, r))
      )
        continue;
      if (v && v.door.x === r.cell.x && v.door.y === r.cell.y) {
        if (now - v.entered < exitStart + crossing) visits.push(v);
        else if (labor.returning) pending.delete(id);
        else {
          trips.delete(id);
          visits.push({ ...v, ready: true });
        }
        continue;
      }
      const door = approachDoor(current, r.cell, site);
      if (!door) {
        trips.delete(id);
        continue;
      }
      if (!labor.returning) trips.set(id, { id, facilityId: site.id });
      if (door.cost !== 0n) {
        const result = setDestination(current, id, door.cell);
        if (result.ok) current = result.state;
        continue;
      }
      const inside = site.cells.find(
        (c) => Math.abs(c.x - r.cell.x) + Math.abs(c.y - r.cell.y) === 1,
      );
      if (inside)
        visits.push({ id, facilityId: site.id, entered: now, door: r.cell, inside, ready: false });
    }
  }
  return {
    ...current,
    commutes: [...trips.values()],
    workplaceVisits: visits,
    uniformReturns: returns.filter((r) => pending.has(r.id)),
  };
}

export function returningUniform(state: GameState, id: string) {
  const entry = state.uniformReturns?.find((r) => r.id === id);
  const visit = state.workplaceVisits?.find((v) => v.id === id);
  return entry && (!visit || clock(state) - visit.entered < exitStart)
    ? entry.facilityId
    : undefined;
}
export function hasChanged(state: GameState, id: string, facilityId: string) {
  if (!state.workplaceVisits) return true;
  if (state.uniformReturns?.some((r) => r.id === id)) return false;
  const visit = state.workplaceVisits.find((v) => v.id === id && v.facilityId === facilityId);
  return !!visit && (visit.ready || clock(state) - visit.entered >= exitStart);
}

export function readyForPost(state: GameState, id: string, facilityId: string) {
  return (
    !state.workplaceVisits ||
    state.workplaceVisits.some((v) => v.id === id && v.facilityId === facilityId && v.ready)
  );
}

// Saves and standalone scenarios predating profession metadata.
const legacyWorkplaces = new Set([
  'builders-workshop',
  'farm',
  'test-gather',
  'test-mill',
  'quarry',
  'forestry-office',
  'lumbercamp',
  'sawmill',
]);
