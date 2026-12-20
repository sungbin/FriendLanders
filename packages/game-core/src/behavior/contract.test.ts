import { advance } from '../time/advance';
import { UNITS_PER_MILLISECOND } from '../time/scale';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActiveWorkUnit } from './state';
import { decide } from './decision';
import { checkWorkInvariants } from './invariants';
import { canContinueCurrentUnit, canStartNewUnit } from './schedule';
import { createPlay } from '../time/create-play';
import { MVP_STAGE } from '../time/stage';
import type { GameState } from '../time/types';
import { clearWorkRegistry, registerWorkHandler, registerWorkProvider } from '../work/registry';
import { abortOnce, commitOnce, runWorkUnits } from '../work/executor';

afterEach(() => {
  clearWorkRegistry();
});

function unit(phase: string, applied: readonly string[] = []): ActiveWorkUnit {
  return {
    id: 'unit-1',
    kind: 'haul-probe',
    phase,
    residentId: 'resident-1',
    jobId: 'job-1',
    targetId: 'tree-1',
    reservationIds: [],
    unitAmount: 1,
    remainingUnits: 5n,
    remainingFraction: 0,
    commitState: 'pending',
    appliedTransitions: applied,
  };
}

describe('work unit contract', () => {
  it('commits three timed units and preserves the last millisecond independently of frame size', () => {
    const simulate = (frames: number[]) => {
      let sequence = 0,
        completed = 0;
      registerWorkProvider({
        id: 'timed',
        candidates: () => [
          { kind: 'haul-probe', jobId: 'job', targetId: 'target', priority: 1, reachable: true },
        ],
      });
      registerWorkHandler({
        kind: 'haul-probe',
        canStart: () => true,
        reserve: (state) => ({
          state,
          unit: {
            ...unit('work'),
            id: 'step-' + ++sequence,
            remainingUnits: 3n * UNITS_PER_MILLISECOND,
          },
        }),
        advance: (state, u, elapsed) => {
          const left = u.remainingUnits - elapsed;
          expect(left).toBeGreaterThanOrEqual(0n);
          return {
            state,
            unit: { ...u, remainingUnits: left },
            outcome: left === 0n ? 'completed' : 'running',
          };
        },
        commit: (state) => {
          completed++;
          return state;
        },
        abort: (state) => state,
      });
      let current = holding();
      for (const frame of frames) {
        const result = advance(current, frame);
        if (!result.ok) throw Error(result.reason);
        current = result.state;
      }
      return [completed, current.behavior?.activeUnits[0]?.remainingUnits];
    };
    expect(simulate([10])).toEqual([3, 2n * UNITS_PER_MILLISECOND]);
    expect(simulate([2, 4, 4])).toEqual([3, 2n * UNITS_PER_MILLISECOND]);
  });

  it('does not change state while reading candidates', () => {
    const state = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'behavior-contract',
        initialMinuteOfDay: 8 * 60,
        residents: [{ id: 'resident-1', x: 1, y: 1 }],
      },
      { playId: 'play-1' },
    );
    registerWorkProvider({
      id: 'probe',
      candidates: () => [
        { kind: 'haul-probe', jobId: 'job-1', targetId: 'tree-1', priority: 1, reachable: true },
      ],
    });
    const choice = decide(state, 'resident-1');
    expect(choice.choice).toBe('work');
    expect(choice.candidate?.targetId).toBe('tree-1');
    expect(state.behavior).toBeUndefined();
  });

  it('applies an internal acquire once and a final commit once', () => {
    let acquires = 0;
    let commits = 0;
    let aborts = 0;
    registerWorkHandler({
      kind: 'haul-probe',
      canStart: () => true,
      reserve: (state, residentId, candidate) => ({
        state,
        unit: { ...unit('to-source'), residentId, targetId: candidate.targetId },
      }),
      advance: (state, current) => {
        if (current.phase === 'to-source') {
          return { state, unit: { ...current, phase: 'acquire' }, outcome: 'running' };
        }

        if (current.phase === 'acquire') {
          if (current.appliedTransitions.includes('acquire')) {
            return { state, unit: current, outcome: 'running' };
          }

          acquires += 1;
          return {
            state,
            unit: { ...current, phase: 'to-dest', appliedTransitions: ['acquire'] },
            outcome: 'running',
          };
        }

        return { state, unit: current, outcome: 'completed' };
      },
      commit: (state) => {
        commits += 1;
        return state;
      },
      abort: (state) => {
        aborts += 1;
        return state;
      },
    });
    const started = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'behavior-contract',
        initialMinuteOfDay: 8 * 60,
        residents: [{ id: 'resident-1', x: 1, y: 1 }],
      },
      { playId: 'play-1' },
    );
    const holding: GameState = {
      ...started,
      behavior: {
        workUnitResidentIds: ['resident-1'],
        sessions: [],
        blockedKeys: [],
        activeUnits: [unit('to-source')],
      },
    };
    const walking = runWorkUnits(holding, 1n, 0);
    expect(walking.behavior?.activeUnits[0]?.phase).toBe('acquire');
    expect(acquires).toBe(0);
    const acquired = runWorkUnits(walking, 1n, 0);
    expect(acquires).toBe(1);
    expect(acquired.behavior?.activeUnits[0]?.phase).toBe('to-dest');
    const again = runWorkUnits(
      {
        ...acquired,
        behavior: {
          ...acquired.behavior!,
          activeUnits: [{ ...acquired.behavior!.activeUnits[0]!, phase: 'acquire' }],
        },
      },
      1n,
      0,
    );
    expect(acquires).toBe(1);
    expect(again.behavior?.activeUnits[0]?.appliedTransitions).toEqual(['acquire']);
    const finished = runWorkUnits(acquired, 1n, 0);
    expect(finished.behavior?.activeUnits).toEqual([]);
    expect(commits).toBe(1);
    expect(commitOnce(finished, 'unit-1')).toBe(finished);
    expect(commits).toBe(1);
    expect(abortOnce(finished, 'unit-1')).toBe(finished);
    expect(aborts).toBe(0);
    expect(checkWorkInvariants(finished)).toEqual([]);
  });

  it('refuses a new labor unit outside the work phase and keeps a living resident continuable', () => {
    const morning = createPlay(
      {
        ...MVP_STAGE,
        stageId: 'behavior-contract',
        initialMinuteOfDay: 8 * 60,
        residents: [{ id: 'resident-1', x: 1, y: 1 }],
      },
      { playId: 'play-1' },
    );
    const evening = {
      ...morning,
      time: { ...morning.time, minuteOfDay: 17 * 60 },
    };
    expect(canStartNewUnit(morning, 'resident-1')).toBe(true);
    expect(canStartNewUnit(evening, 'resident-1')).toBe(false);
    expect(canContinueCurrentUnit(evening, 'resident-1')).toBe(true);
    expect(canContinueCurrentUnit(evening, 'missing')).toBe(false);
    expect(decide(evening, 'resident-1').choice).toBe('wander');
  });

  it('tries the next candidate when the first reserve fails, then accepts it after the cause changes', () => {
    let stock = 0;
    registerWorkProvider({
      id: 'probe',
      candidates: () => [
        { kind: 'haul-probe', jobId: 'job-full', targetId: 'full', priority: 2, reachable: true },
        { kind: 'haul-probe', jobId: 'job-open', targetId: 'open', priority: 1, reachable: true },
      ],
    });
    registerWorkHandler({
      kind: 'haul-probe',
      canStart: () => true,
      reserve: (state, residentId, candidate) => {
        if (candidate.targetId === 'full' && stock === 0) {
          return null;
        }

        return {
          state,
          unit: {
            ...unit('running'),
            id: `unit-${candidate.targetId}`,
            residentId,
            targetId: candidate.targetId,
          },
        };
      },
      advance: (state, current) => ({ state, unit: current, outcome: 'running' }),
      commit: (state) => state,
      abort: (state) => state,
    });
    const first = runWorkUnits(holding(), 0n, 0);
    expect(first.behavior?.activeUnits.map((item) => item.targetId)).toEqual(['open']);
    expect(first.behavior?.blockedKeys).toHaveLength(1);
    const stuck = runWorkUnits(
      { ...first, behavior: { ...first.behavior!, activeUnits: [] } },
      0n,
      0,
    );
    expect(stuck.behavior?.activeUnits.map((item) => item.targetId)).toEqual(['open']);
    expect(stuck.behavior?.blockedKeys).toHaveLength(1);
    stock = 1;
    const rerouted = runWorkUnits(
      {
        ...stuck,
        behavior: { ...stuck.behavior!, activeUnits: [] },
        world: {
          ...stuck.world,
          terrain: stuck.world.terrain.map((cell, i) =>
            i === 0 ? { ...cell, walkable: !cell.walkable } : cell,
          ),
        },
      },
      0n,
      0,
    );
    expect(rerouted.behavior?.activeUnits[0]?.targetId).toBe('full');
    const changed: GameState = {
      ...stuck,
      behavior: { ...stuck.behavior!, activeUnits: [] },
      logistics: {
        ...stuck.logistics,
        sources: [
          { id: 'tree-x', x: 1, y: 1, kind: 'timber', resourceId: 'wood', quantity: stock },
        ],
      },
    };
    const retried = runWorkUnits(changed, 0n, 0);
    expect(retried.behavior?.activeUnits[0]?.targetId).toBe('full');
  });

  it('keeps a replan pending and commits it only after the next step completes', () => {
    let commits = 0;
    let aborts = 0;
    registerWorkHandler({
      kind: 'haul-probe',
      canStart: () => true,
      reserve: (state, residentId) => ({ state, unit: { ...unit('running'), residentId } }),
      advance: (state, current) =>
        current.phase === 'replan'
          ? { state, unit: current, outcome: 'completed' }
          : { state, unit: current, outcome: 'replan' },
      commit: (state) => {
        commits += 1;
        return state;
      },
      abort: (state) => {
        aborts += 1;
        return state;
      },
    });
    const replanned = runWorkUnits(holding([unit('running')]), 1n, 0);
    expect(replanned.behavior?.activeUnits[0]?.phase).toBe('replan');
    expect(replanned.behavior?.activeUnits[0]?.commitState).toBe('pending');
    expect(commits).toBe(0);
    expect(aborts).toBe(0);
    const finished = runWorkUnits(replanned, 1n, 0);
    expect(finished.behavior?.activeUnits).toEqual([]);
    expect(commits).toBe(1);
    expect(aborts).toBe(0);
  });

  it('does not accumulate finished units or repeated blocks', () => {
    let serial = 0;
    registerWorkProvider({
      id: 'probe',
      candidates: () => [
        { kind: 'haul-probe', jobId: 'job-full', targetId: 'full', priority: 2, reachable: true },
        { kind: 'haul-probe', jobId: 'job-open', targetId: 'open', priority: 1, reachable: true },
      ],
    });
    registerWorkHandler({
      kind: 'haul-probe',
      canStart: () => true,
      reserve: (state, residentId, candidate) => {
        if (candidate.targetId === 'full') {
          return null;
        }

        serial += 1;
        return {
          state,
          unit: {
            ...unit('running'),
            id: `unit-${serial}`,
            residentId,
            targetId: candidate.targetId,
          },
        };
      },
      advance: (state, current) => ({ state, unit: current, outcome: 'completed' }),
      commit: (state) => state,
      abort: (state) => state,
    });
    let current = holding();
    let peak = 0;

    for (let step = 0; step < 200; step += 1) {
      current = runWorkUnits(current, 1n, 0);
      peak = Math.max(peak, current.behavior?.activeUnits.length ?? 0);
    }

    expect(peak).toBeLessThanOrEqual(1);
    expect(current.behavior?.activeUnits).toEqual([]);
    expect(current.behavior?.blockedKeys).toHaveLength(1);
    expect(serial).toBe(100);
  });
});

function holding(activeUnits: ActiveWorkUnit[] = []): GameState {
  const started = createPlay(
    {
      ...MVP_STAGE,
      stageId: 'behavior-contract',
      initialMinuteOfDay: 8 * 60,
      residents: [{ id: 'resident-1', x: 1, y: 1 }],
    },
    { playId: 'play-1' },
  );

  return {
    ...started,
    behavior: {
      workUnitResidentIds: ['resident-1'],
      sessions: [],
      blockedKeys: [],
      activeUnits,
    },
  };
}
