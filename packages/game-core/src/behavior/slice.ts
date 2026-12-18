import { activeBuildRemaining } from '../construction/progress';
import { activeProductionRemaining } from '../production/progress';
import type { GameState } from '../time/types';

type Moment = { units: bigint; fraction: number };

/** Soonest time until a moving resident reaches the next cell. */
export function soonestResidentArrival(state: GameState): Moment | null {
  let best: Moment | null = null;

  for (const resident of state.residents) {
    if (resident.status !== 'moving' || resident.nextCell === null) {
      continue;
    }

    const moment = { units: resident.remainingUnits, fraction: resident.remainingFraction };

    if (!isPositive(moment)) {
      continue;
    }

    if (best === null || earlier(moment, best)) {
      best = moment;
    }
  }

  return best;
}

/** Soonest running gather, build, or production timer. Walk time is not included. */
export function soonestRunningLabor(state: GameState): Moment | null {
  let best: Moment | null = null;

  const consider = (moment: Moment | null): void => {
    if (moment === null || !isPositive(moment)) {
      return;
    }

    if (best === null || earlier(moment, best)) {
      best = moment;
    }
  };

  for (const activity of state.logistics.activities) {
    if (activity.phase !== 'gathering') {
      continue;
    }

    consider({ units: activity.remainingUnits, fraction: activity.remainingFraction });
  }

  for (const unit of state.behavior?.activeUnits ?? []) {
    if (unit.commitState === 'pending')
      consider({ units: unit.remainingUnits, fraction: unit.remainingFraction });
  }
  consider(activeBuildRemaining(state));
  consider(activeProductionRemaining(state));
  return best;
}

function earlier(left: Moment, right: Moment): boolean {
  return left.units < right.units || (left.units === right.units && left.fraction < right.fraction);
}

function isPositive(moment: Moment): boolean {
  return moment.units > 0n || (moment.units === 0n && moment.fraction > 0);
}
