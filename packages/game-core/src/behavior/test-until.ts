import type { GameState } from '../time/types';
import { advance } from '../time/advance';

/** Observe a transition without running through a second production cycle. */
export function until(state: GameState, reached: (s: GameState) => boolean, stepMs = 5) {
  if (!Number.isFinite(stepMs) || stepMs <= 0) throw Error('Expected a positive sampling interval');
  let current = state;
  for (let ms = 0; ms <= 60000; ms += stepMs) {
    if (reached(current)) return current;
    if (ms === 60000) break;
    const result = advance(current, Math.min(stepMs, 60000 - ms));
    if (!result.ok) throw Error(result.reason);
    current = result.state;
  }
  throw Error('Transition not reached: ' + reached.toString() + ' at ' + current.time.minuteOfDay);
}
