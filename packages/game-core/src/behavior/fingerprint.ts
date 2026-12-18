import type { GameState } from '../time/types';

/** Changes when stock, reservations, sources, or work targets change. Blocks use this. */
export function workFingerprint(state: GameState): string {
  const sources = state.logistics.sources
    .map((source) => `${source.id}:${source.quantity}`)
    .join(',');
  const reservations = state.economy.inboundReservations
    .map((item) => `${item.reservationId}:${item.quantity}`)
    .join(',');
  const slots = state.economy.storage
    .flatMap((facility) =>
      facility.slots.map(
        (slot) => `${slot.id}:${slot.resourceId}:${slot.quantity}:${slot.capacityVolume}`,
      ),
    )
    .join(',');
  const trees = state.forestry.trees.map((tree) => `${tree.id}:${tree.phase}`).join(',');
  const plots = state.agriculture.plots.map((plot) => `${plot.id}:${plot.phase}`).join(',');
  const orders = state.construction.orders
    .map((order) => order.id + '@' + order.cells.map((c) => c.x + ':' + c.y).join('/'))
    .join(',');
  const carries = state.logistics.carries.length + state.constructionProgress.carries.length;

  const terrain =
    state.world.naturalElements.map((n) => n.x + ':' + n.y).join('/') +
    '|' +
    state.world.terrain.map((t) => (t.walkable ? '1' : '0')).join('');
  const access =
    terrain +
    '|' +
    state.construction.facilities.map((f) => f.id + '@' + f.anchor.x + ',' + f.anchor.y).join(',') +
    '|' +
    state.construction.roads.map((r) => r.id).join(',') +
    '|' +
    state.residents.map((r) => r.cell.x + ':' + r.cell.y).join(',');
  return [access, sources, reservations, slots, trees, plots, orders, carries].join('#');
}

export function blockToken(key: string, fingerprint: string): string {
  return `${fingerprint}\u0000${key}`;
}

export function blockStillApplies(state: GameState, token: string, key: string): boolean {
  const split = token.indexOf('\u0000');

  if (split < 0) {
    return token === key;
  }

  return token.slice(split + 1) === key && token.slice(0, split) === workFingerprint(state);
}

export function pruneBlocks(state: GameState): GameState {
  const blocks = state.behavior?.blockedKeys ?? [];

  if (blocks.length === 0) {
    return state;
  }

  const fingerprint = workFingerprint(state);
  const kept = blocks.filter((token) => token.startsWith(`${fingerprint}\u0000`));

  if (kept.length === blocks.length) {
    return state;
  }

  return {
    ...state,
    behavior: {
      workUnitResidentIds: state.behavior?.workUnitResidentIds ?? [],
      sessions: state.behavior?.sessions ?? [],
      activeUnits: state.behavior?.activeUnits ?? [],
      blockedKeys: kept,
    },
  };
}
