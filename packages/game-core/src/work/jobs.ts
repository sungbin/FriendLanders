import type { GameState } from '../time/types';
import { newLaborAllowed } from '../behavior/policy';
import { canContinueCurrentUnit } from '../behavior/schedule';
import { domainOwned } from '../behavior/ownership';

type Job = { key: string; residentId: string; continuing: boolean };
type JobProvider = (state: GameState, key: string) => Job | null;
type JobHandler = (state: GameState, job: Job, canStart: boolean) => GameState;

/** Snapshot the queue order, re-read ownership after each mutation. Assignment
 * and prior work are separate: a resident may finish after losing a seat. */
export function executeJobs(
  state: GameState,
  keys: readonly string[],
  provide: JobProvider,
  handle: JobHandler,
  open: boolean,
) {
  const seen = new Set<string>();
  let current = state;
  for (const key of keys) {
    const job = provide(current, key);
    if (!job || seen.has(job.residentId) || !domainOwned(current, job.residentId)) continue;
    const canStart = open && newLaborAllowed(current, job.residentId);
    if (job.continuing ? !canContinueCurrentUnit(current, job.residentId) : !canStart) continue;
    seen.add(job.residentId);
    current = handle(current, job, canStart);
  }
  return current;
}

export function runPostJobs(
  state: GameState,
  open: boolean,
  busy: (state: GameState, id: string) => boolean,
  step: (state: GameState, id: string, canStart: boolean) => GameState,
) {
  const ids = state.residents.map((r) => r.id).sort();
  return executeJobs(
    state,
    ids,
    (s, id) => ({ key: id, residentId: id, continuing: busy(s, id) }),
    (s, job, canStart) => step(s, job.residentId, canStart),
    open,
  );
}
