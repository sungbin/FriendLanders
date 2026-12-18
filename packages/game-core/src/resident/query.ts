import { clock, crossing, exitStart } from '../labor/workplace';
import { residentPose } from '../life/query';
import type { LifePose } from '../life/types';
import type { GameState } from '../time/types';
import type { Resident, ResidentStatus } from './types';

export type ResidentView = {
  id: string;
  x: number;
  y: number;
  nextX: number | null;
  nextY: number | null;
  progress: number;
  status: ResidentStatus;
  pose: LifePose;
};

export function queryResidents(state: GameState): readonly ResidentView[] {
  return state.residents.map((resident): ResidentView => {
    const v = state.workplaceVisits?.find((x) => x.id === resident.id && !x.ready);
    if (
      v &&
      residentPose(state, resident) !== 'hidden' &&
      resident.status === 'idle' &&
      v.door.x === resident.cell.x &&
      v.door.y === resident.cell.y
    ) {
      const t = clock(state) - v.entered;
      const exiting = t >= exitStart;
      const inside = t >= crossing && !exiting;
      const from = exiting ? v.inside : v.door,
        to = exiting ? v.door : v.inside;
      if (t >= 0 && t < exitStart + crossing)
        return {
          id: resident.id,
          x: from.x,
          y: from.y,
          nextX: to.x,
          nextY: to.y,
          progress: inside ? 1 : (exiting ? t - exitStart : t) / crossing,
          status: 'moving',
          pose: inside ? 'hidden' : 'walk',
        };
    }
    return {
      id: resident.id,
      x: resident.cell.x,
      y: resident.cell.y,
      nextX: resident.nextCell === null ? null : resident.nextCell.x,
      nextY: resident.nextCell === null ? null : resident.nextCell.y,
      progress: movementProgress(resident),
      status: resident.status,
      pose: residentPose(state, resident),
    };
  });
}

export function movementProgress(resident: Resident): number {
  if (resident.status !== 'moving' || resident.stepDurationUnits <= 0n) {
    return 0;
  }

  if (resident.remainingUnits >= resident.stepDurationUnits) {
    return 0;
  }

  const scale = 1_000_000n;
  const fractionUnits = BigInt(Math.floor(resident.remainingFraction * Number(scale)));
  const remaining = resident.remainingUnits * scale + fractionUnits;
  const duration = resident.stepDurationUnits * scale;

  if (remaining <= 0n) {
    return 1;
  }

  if (remaining >= duration) {
    return 0;
  }

  return Number(duration - remaining) / Number(duration);
}
