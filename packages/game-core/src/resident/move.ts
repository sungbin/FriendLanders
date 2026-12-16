import type { GameState } from '../time/types';
import { stepDurationUnits } from './duration';
import type { Resident, ResidentSex } from './types';

type Moment = {
  units: bigint;
  fraction: number;
};

export function idleResident(
  id: string,
  x: number,
  y: number,
  homeFacilityId: string | null = null,
  sex: ResidentSex = 'female',
  bornAtMinute = 0,
): Resident {
  return {
    id,
    sex,
    bornAtMinute,
    homeFacilityId,
    cell: { x, y },
    nextCell: null,
    stepDurationUnits: 0n,
    remainingUnits: 0n,
    remainingFraction: 0,
    path: [],
    status: 'idle',
  };
}

/** Stops on a cell and keeps sex, birth, and home. */
export function stopAt(resident: Resident, x: number, y: number): Resident {
  return idleResident(
    resident.id,
    x,
    y,
    resident.homeFacilityId,
    resident.sex,
    resident.bornAtMinute,
  );
}

export function beginJourney(
  resident: Resident,
  path: readonly { x: number; y: number }[],
  state: GameState,
): Resident {
  const [head, ...rest] = path;

  if (head === undefined) {
    return stopAt(resident, resident.cell.x, resident.cell.y);
  }

  const duration = stepDurationUnits(state, head.x, head.y);

  return {
    id: resident.id,
    sex: resident.sex,
    bornAtMinute: resident.bornAtMinute,
    homeFacilityId: resident.homeFacilityId,
    cell: { x: resident.cell.x, y: resident.cell.y },
    nextCell: { x: head.x, y: head.y },
    stepDurationUnits: duration,
    remainingUnits: duration,
    remainingFraction: 0,
    path: rest.map((cell) => ({ x: cell.x, y: cell.y })),
    status: 'moving',
  };
}

/**
 * Consumes the same converted game-time units advance() added to the clock.
 * The fractional unit is kept so split frames do not drop time.
 */
export function moveResidents(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
): readonly Resident[] {
  if ((elapsedUnits === 0n && elapsedFraction === 0) || state.residents.length === 0) {
    return state.residents;
  }

  let changed = false;
  const residents = state.residents.map((resident) => {
    const moved = stepResident(state, resident, elapsedUnits, elapsedFraction);

    if (moved !== resident) {
      changed = true;
    }

    return moved;
  });

  return changed ? residents : state.residents;
}

function stepResident(
  state: GameState,
  resident: Resident,
  elapsedUnits: bigint,
  elapsedFraction: number,
): Resident {
  if (resident.status !== 'moving' || resident.nextCell === null) {
    return resident;
  }

  let current = resident;
  let budget: Moment = { units: elapsedUnits, fraction: elapsedFraction };

  while (current.status === 'moving' && isPositive(budget)) {
    const remaining = subtractMoment(
      current.remainingUnits,
      current.remainingFraction,
      budget.units,
      budget.fraction,
    );

    if (isPositive(remaining)) {
      return {
        ...current,
        remainingUnits: remaining.units,
        remainingFraction: remaining.fraction,
      };
    }

    if (remaining.units === 0n && remaining.fraction === 0) {
      return arrive(state, current);
    }

    current = arrive(state, current);
    budget = negateMoment(remaining.units, remaining.fraction);
  }

  return current;
}

function arrive(state: GameState, resident: Resident): Resident {
  const arrived = resident.nextCell;

  if (arrived === null) {
    return stopAt(resident, resident.cell.x, resident.cell.y);
  }

  const [head, ...rest] = resident.path;

  if (head === undefined) {
    return stopAt(resident, arrived.x, arrived.y);
  }

  const duration = stepDurationUnits(state, head.x, head.y);

  return {
    id: resident.id,
    sex: resident.sex,
    bornAtMinute: resident.bornAtMinute,
    homeFacilityId: resident.homeFacilityId,
    cell: { x: arrived.x, y: arrived.y },
    nextCell: { x: head.x, y: head.y },
    stepDurationUnits: duration,
    remainingUnits: duration,
    remainingFraction: 0,
    path: rest.map((cell) => ({ x: cell.x, y: cell.y })),
    status: 'moving',
  };
}

function subtractMoment(
  haveUnits: bigint,
  haveFraction: number,
  subUnits: bigint,
  subFraction: number,
): Moment {
  let units = haveUnits - subUnits;
  let fraction = haveFraction - subFraction;

  if (fraction < 0) {
    units -= 1n;
    fraction += 1;
  }

  if (fraction >= 1) {
    units += 1n;
    fraction -= 1;
  }

  return { units, fraction };
}

function negateMoment(units: bigint, fraction: number): Moment {
  if (fraction === 0) {
    return { units: -units, fraction: 0 };
  }

  return { units: -units - 1n, fraction: 1 - fraction };
}

function isPositive(moment: Moment): boolean {
  return moment.units > 0n || (moment.units === 0n && moment.fraction > 0);
}
