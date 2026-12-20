import { walkKeepsDestination } from '../life/query';
import { clearQueuedPath, setDestination } from '../resident/commands';
import { recoverResidentLoads } from './recover';
import { consumeStored } from '../economy/commands';
import type { Resident } from '../resident/types';
import type { GameState } from '../time/types';
import type { GridCoord } from '../world/types';
import { approachDoor } from './approach';
type Supply = { kind: 'wu-05' | 'wu-07'; targetId: string; resourceId: string; quantity: number };

// Domain tasks are the durable source claims. Do not subtract a Carry twice:
// only a journey to an uncollected source reserves stock and destination demand.
function claims(state: GameState) {
  return [
    ...state.logistics.recoveryHauls.flatMap((h) =>
      h.transfer && h.phase === 'to-source'
        ? [
            {
              kind: 'wu-13',
              targetId: h.id,
              storageId: h.transfer.facilityId,
              resourceId: h.transfer.resourceId,
            },
          ]
        : [],
    ),
    ...state.production.tasks
      .filter((t) => t.direction === 'output' && t.phase === 'to-facility' && !t.direct)
      .map((t) => ({
        kind: 'wu-13',
        targetId: t.id,
        storageId: t.facilityId,
        resourceId: t.resourceId,
      })),
    ...state.constructionProgress.tasks
      .filter((t) => t.phase === 'to-storage')
      .map((t) => ({
        kind: 'wu-05',
        targetId: t.orderId,
        storageId: t.storageId,
        resourceId: t.resourceId,
      })),
    ...state.production.tasks
      .filter((t) => t.direction === 'input' && t.phase === 'to-storage')
      .map((t) => ({
        kind: 'wu-07',
        targetId: t.facilityId,
        storageId: t.storageId,
        resourceId: t.resourceId,
      })),
  ];
}

export function supplySource(state: GameState, resident: Resident, unit: Supply, demand: number) {
  const held = claims(state).filter((t) => t.resourceId === unit.resourceId);
  if (
    demand - held.filter((t) => t.kind === unit.kind && t.targetId === unit.targetId).length <
    unit.quantity
  )
    return null;
  let best: { facilityId: string; cell: GridCoord; cost: bigint } | null = null;
  for (const site of state.construction.facilities) {
    if (unclaimedStock(state, site.id, unit.resourceId) < unit.quantity) continue;
    const route = site && approachDoor(state, resident.cell, site);
    if (
      route &&
      (!best || route.cost < best.cost || (route.cost === best.cost && site.id < best.facilityId))
    )
      best = { ...route, facilityId: site.id };
  }
  return best;
}

export function unclaimedStock(state: GameState, storageId: string, resourceId: string) {
  const slots = state.economy.storage.find((s) => s.facilityId === storageId)?.slots ?? [];
  return (
    state.production.outputBuffer.reduce(
      (n, b) => n + (b.facilityId === storageId && b.resourceId === resourceId ? b.quantity : 0),
      0,
    ) +
    slots.reduce((sum, s) => sum + (s.resourceId === resourceId ? s.quantity : 0), 0) -
    claims(state).filter((c) => c.storageId === storageId && c.resourceId === resourceId).length
  );
}
export function withdraw(
  state: GameState,
  facilityId: string,
  resourceId: string,
  quantity: number,
) {
  if (!state.construction.facilities.some((f) => f.id === facilityId)) return null;
  const slot = state.economy.storage
    .find((s) => s.facilityId === facilityId)
    ?.slots.find((s) => s.resourceId === resourceId && s.quantity >= quantity);
  if (!slot) {
    const stock = state.production.outputBuffer.find(
      (b) => b.facilityId === facilityId && b.resourceId === resourceId,
    );
    if (!stock || stock.quantity < quantity) return null;
    const outputBuffer = state.production.outputBuffer
      .map((b) => (b === stock ? { ...b, quantity: b.quantity - quantity } : b))
      .filter((b) => b.quantity > 0);
    return { ...state, production: { ...state.production, outputBuffer } };
  }
  const result = consumeStored(state, { facilityId, slotId: slot.id, resourceId, quantity });
  return result.ok ? result.state : null;
}
/** Loaded supply is bound to a specific site. It must never be redirected to another job. */
export function deliverSupply(
  state: GameState,
  resident: Resident,
  site: Parameters<typeof approachDoor>[2] | undefined,
  route: (s: GameState, cell: GridCoord) => GameState,
  credit: (s: GameState) => GameState,
) {
  const path = site && approachDoor(state, resident.cell, site);
  if (path) {
    const { cell } = path;
    if (resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y)
      return credit(state);
    if (walkKeepsDestination(resident, cell)) return route(state, cell);
    const moved = setDestination(state, resident.id, cell);
    if (moved.ok) return route(moved.state, cell);
  }
  return recoverResidentLoads(clearQueuedPath(state, resident.id), resident.id);
}
