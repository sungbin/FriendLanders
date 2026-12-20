import type { GameState } from '../time/types';

export type ProductionEvent = {
  kind: 'start' | 'commit' | 'reserved' | 'pickup' | 'deposit';
  facilityId: string;
  resourceId: string;
  quantity: number;
  buffer: number;
  haulTaskId?: string;
  destination?: string;
};

// advance is synchronous. Keep the optional collector outside serialized game state.
let active: ProductionEvent[] | undefined;
export function collectProduction<T>(run: () => T) {
  const previous = active;
  const events: ProductionEvent[] = [];
  active = events;
  try {
    return { result: run(), events };
  } finally {
    active = previous;
  }
}
export function noteOutput(
  state: GameState,
  kind: ProductionEvent['kind'],
  facilityId: string,
  resourceId: string,
  quantity: number,
  haulTaskId?: string,
  destination?: string,
) {
  if (active)
    active.push({
      kind,
      facilityId,
      resourceId,
      quantity,
      haulTaskId,
      destination,
      buffer: state.production.outputBuffer
        .filter((b) => b.facilityId === facilityId && b.resourceId === resourceId)
        .reduce((n, b) => n + b.quantity, 0),
    });
  return state;
}
