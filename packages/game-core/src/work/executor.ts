import type { ActiveWorkUnit } from '../behavior/state';
import { blockToken, workFingerprint } from '../behavior/fingerprint';
import { decide } from '../behavior/decision';
import type { GameState } from '../time/types';
import { clearWorkRegistry, registerWorkHandler, workHandler } from './registry';
import { isTransportKind, progressTransportUnit } from './transport';

export { clearWorkRegistry, registerWorkHandler };

export type WorkPass = 'full' | 'open' | 'progress';

/**
 * Advances each work-unit resident once. Legacy modules do not also step them.
 * `open` only reserves a new unit. `progress` only spends time on one that exists.
 * An internal transition lives in `advance`. `commit` runs only after `completed`.
 */
export function runWorkUnits(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
  pass: WorkPass = 'full',
): GameState {
  const ids = [...(state.behavior?.workUnitResidentIds ?? [])].sort();
  let current = state;

  for (const residentId of ids) {
    current = stepResident(current, residentId, elapsedUnits, elapsedFraction, pass);
  }

  return current;
}

function stepResident(
  state: GameState,
  residentId: string,
  elapsedUnits: bigint,
  elapsedFraction: number,
  pass: WorkPass,
): GameState {
  const unit = pendingUnit(state, residentId);

  if (unit === undefined) {
    return pass === 'progress' ? state : reserveFromDecision(state, residentId);
  }

  if (isTransportKind(unit.kind)) {
    return progressTransportUnit(state, unit);
  }

  if (pass === 'open') {
    return state;
  }

  const handler = workHandler(unit.kind);

  if (handler === undefined || unit.commitState !== 'pending') {
    return state;
  }

  const stepped = handler.advance(state, unit, elapsedUnits, elapsedFraction);
  const next = putUnit(stepped.state, stepped.unit);

  if (stepped.outcome === 'completed') {
    return commitOnce(next, stepped.unit.id);
  }

  if (stepped.outcome === 'replan') {
    return putUnit(next, { ...stepped.unit, phase: 'replan' });
  }

  if (stepped.outcome === 'aborted' || stepped.outcome === 'blocked') {
    const closed = abortOnce(next, stepped.unit.id);

    if (stepped.outcome === 'blocked') {
      return rememberBlock(closed, `${residentId}:${unit.kind}:${unit.targetId}`);
    }

    return closed;
  }

  return next;
}

function reserveFromDecision(state: GameState, residentId: string): GameState {
  let current = state;

  for (let attempt = 0; attempt < 32; attempt += 1) {
    const decision = decide(current, residentId);

    if (decision.choice !== 'work' || decision.candidate === null) {
      return current;
    }

    const handler = workHandler(decision.candidate.kind);
    const key = `${residentId}:${decision.candidate.kind}:${decision.candidate.targetId}`;

    if (handler === undefined) {
      return current;
    }

    if (!handler.canStart(current, residentId, decision.candidate)) {
      const blocked = rememberBlock(current, key);
      if (blocked === current) {
        return current;
      }

      current = blocked;
      continue;
    }

    const reserved = handler.reserve(current, residentId, decision.candidate);

    if (reserved === null) {
      const blocked = rememberBlock(current, key);
      if (blocked === current) {
        return current;
      }

      current = blocked;
      continue;
    }

    return putUnit(reserved.state, reserved.unit);
  }

  return current;
}

/** Final commit. A second call does not run the handler again. */
export function commitOnce(state: GameState, unitId: string): GameState {
  const unit = state.behavior?.activeUnits.find((item) => item.id === unitId);

  if (unit === undefined || unit.commitState !== 'pending') {
    return state;
  }

  const handler = workHandler(unit.kind);
  const committed = handler === undefined ? state : handler.commit(state, unit);
  return removeUnit(committed, unit.id);
}

export function abortOnce(state: GameState, unitId: string): GameState {
  const unit = state.behavior?.activeUnits.find((item) => item.id === unitId);

  if (unit === undefined || unit.commitState !== 'pending') {
    return state;
  }

  const handler = workHandler(unit.kind);
  const aborted = handler === undefined ? state : handler.abort(state, unit);
  return removeUnit(aborted, unit.id);
}

function pendingUnit(state: GameState, residentId: string): ActiveWorkUnit | undefined {
  return state.behavior?.activeUnits.find(
    (unit) => unit.residentId === residentId && unit.commitState === 'pending',
  );
}

function putUnit(state: GameState, unit: ActiveWorkUnit): GameState {
  const previous = state.behavior;
  const units = previous?.activeUnits ?? [];
  const nextUnits = units.some((item) => item.id === unit.id)
    ? units.map((item) => (item.id === unit.id ? unit : item))
    : [...units, unit];

  return {
    ...state,
    behavior: {
      workUnitResidentIds: previous?.workUnitResidentIds ?? [],
      sessions: previous?.sessions ?? [],
      blockedKeys: previous?.blockedKeys ?? [],
      activeUnits: nextUnits,
    },
  };
}

function removeUnit(state: GameState, unitId: string): GameState {
  const previous = state.behavior;

  if (previous === undefined) {
    return state;
  }

  return {
    ...state,
    behavior: {
      ...previous,
      activeUnits: previous.activeUnits.filter((item) => item.id !== unitId),
    },
  };
}

function rememberBlock(state: GameState, key: string): GameState {
  const previous = state.behavior;
  const token = blockToken(key, workFingerprint(state));
  const blocked = previous?.blockedKeys ?? [];

  if (blocked.includes(token)) {
    return state;
  }

  return {
    ...state,
    behavior: {
      workUnitResidentIds: previous?.workUnitResidentIds ?? [],
      sessions: previous?.sessions ?? [],
      activeUnits: previous?.activeUnits ?? [],
      blockedKeys: [...blocked.filter((item) => !item.endsWith(`\u0000${key}`)), token],
    },
  };
}
