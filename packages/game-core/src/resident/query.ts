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
  return state.residents.map((resident) => ({
    id: resident.id,
    x: resident.cell.x,
    y: resident.cell.y,
    nextX: resident.nextCell === null ? null : resident.nextCell.x,
    nextY: resident.nextCell === null ? null : resident.nextCell.y,
    progress: movementProgress(resident),
    status: resident.status,
    pose: residentPose(state, resident),
  }));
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
