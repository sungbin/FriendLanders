import { clearQueuedPath } from '../resident/commands';
import { releaseHaul } from '../work/transport';
import { untrackTarget } from '../work/station';
import type { GameState } from '../time/types';
import type { ConstructionCarry, DemolitionJob } from './types';

export type CancelSubject = {
  type: string;
  id: string;
  x: number;
  y: number;
};

/**
 * One cancel for a single target or a dragged batch.
 * A second call does not drop the same goods again.
 */
export function cancelTargets(
  state: GameState,
  subjects: readonly CancelSubject[],
): GameState | null {
  if (subjects.length === 0) {
    return null;
  }

  const keep = (type: string, id: string) =>
    !subjects.some((subject) => subject.type === type && subject.id === id);
  // UR-04-024: pending demolitions still appear in the finished facility list.
  const workshops = state.construction.facilities.filter((f) => f.kind === 'builders-workshop');
  if (
    workshops.some((f) => !keep('facility', f.id)) &&
    !workshops.some(
      (f) =>
        keep('facility', f.id) &&
        !demolitionJobs(state).some(
          (job) => job.targetType === 'facility' && job.targetId === f.id,
        ),
    )
  )
    return null;
  const refs = (value: unknown, id: string): boolean =>
    value === id ||
    (!!value && typeof value === 'object' && Object.values(value).some((item) => refs(item, id)));
  const { agriculture: plots, labor, economy } = state;
  const storage = economy.storage.filter((slot) => keep('facility', slot.facilityId));

  for (const subject of subjects) {
    if (
      subject.type === 'facility' &&
      (state.uniformReturns?.some((item) => item.facilityId === subject.id) ||
        economy.storage.some(
          (slot) => slot.facilityId === subject.id && slot.slots.some((item) => item.quantity),
        ) ||
        labor.facilities.some(
          (slot) => slot.facilityId === subject.id && slot.generalAssignedIds.length,
        ))
    ) {
      return null;
    }

    if (subject.type === 'plant') {
      const task = state.forestry.tasks.find((item) => item.id === subject.id);

      if (
        task?.residentId !== null &&
        task?.residentId !== undefined &&
        state.forestry.carries.some((carry) => carry.residentId === task.residentId)
      ) {
        return null;
      }
    }

    if (subject.type === 'road' || subject.type === 'plant' || subject.type === 'order') {
      continue;
    }

    if (
      refs(
        [
          state.constructionProgress,
          state.production,
          state.logistics,
          state.forestry,
          state.food,
          plots.tasks,
          plots.carries,
          plots.yields,
          { ...economy, storage },
        ],
        subject.id,
      )
    ) {
      return null;
    }
  }

  const waiting = new Set(demolitionJobs(state).map((job) => job.id));
  const jobs = subjects.flatMap((subject) => {
    if (subject.type !== 'facility' && subject.type !== 'road' && subject.type !== 'order') {
      return [];
    }

    const targetType = subject.type;
    const id = `demolish:${targetType}:${subject.id}`;

    if (waiting.has(id)) {
      return [];
    }

    const job: DemolitionJob = {
      id,
      targetType: targetType as DemolitionJob['targetType'],
      targetId: subject.id,
      x: subject.x,
      y: subject.y,
      residentId: null,
    };

    return [job];
  });
  let current: GameState = {
    ...state,
    constructionProgress: {
      ...state.constructionProgress,
      demolitions: [...demolitionJobs(state), ...jobs],
    },
    agriculture: { ...plots, plots: plots.plots.filter((plot) => keep('plot', plot.id)) },
    labor: {
      ...labor,
      facilities: labor.facilities.filter((slot) => keep('facility', slot.facilityId)),
      queue: labor.queue.filter((slot) => keep('facility', slot.facilityId)),
    },
    forestry: {
      ...state.forestry,
      tasks: state.forestry.tasks.filter(
        (task) => task.purpose !== 'plant' || keep('plant', task.id),
      ),
    },
    residents: state.residents.map((resident) => {
      const walking = state.forestry.tasks.some(
        (task) =>
          task.purpose === 'plant' && !keep('plant', task.id) && task.residentId === resident.id,
      );
      return walking ? { ...resident, path: [] } : resident;
    }),
  };

  for (const subject of subjects) {
    if (subject.type === 'order') {
      current = sealOrder(current, subject.id);
    }
  }

  return current;
}

export function orderCancelled(state: GameState, orderId: string): boolean {
  return demolitionJobs(state).some(
    (job) => job.targetType === 'order' && job.targetId === orderId,
  );
}

function demolitionJobs(state: GameState): readonly DemolitionJob[] {
  return state.constructionProgress.demolitions ?? [];
}

function sealOrder(state: GameState, orderId: string): GameState {
  let current = state;
  const carries = current.constructionProgress.carries.filter((carry) => carry.orderId === orderId);

  for (const task of current.constructionProgress.tasks) {
    if (task.orderId !== orderId || carries.some((carry) => carry.residentId === task.residentId)) {
      continue;
    }

    current = clearQueuedPath(current, task.residentId);
  }

  for (const carry of carries) {
    current = spillConstructionCarry(current, carry);
  }

  const sealed: GameState = {
    ...current,
    constructionProgress: {
      ...current.constructionProgress,
      tasks: current.constructionProgress.tasks.filter((task) => task.orderId !== orderId),
      carries: current.constructionProgress.carries.filter((carry) => carry.orderId !== orderId),
      work: current.constructionProgress.work.filter((work) => work.orderId !== orderId),
    },
  };

  return untrackTarget(sealed, 'wu-06', orderId);
}

function spillConstructionCarry(state: GameState, carry: ConstructionCarry): GameState {
  const resident = state.residents.find((item) => item.id === carry.residentId);
  const serial = state.economy.nextRecoverySerial;
  const released = releaseHaul(state, carry.residentId, 'wu-05');
  const stopped = clearQueuedPath(released, carry.residentId);

  return {
    ...stopped,
    economy: {
      ...stopped.economy,
      nextRecoverySerial: serial + 1,
      recoveries: [
        ...stopped.economy.recoveries,
        {
          id: `recovery-${serial}`,
          resourceId: carry.resourceId,
          quantity: carry.quantity,
          x: resident?.cell.x ?? 0,
          y: resident?.cell.y ?? 0,
        },
      ],
    },
  };
}
