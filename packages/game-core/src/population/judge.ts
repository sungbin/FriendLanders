import { absoluteGameMinute, mealsEnabled } from '../food/sources';
import { endResident } from '../food/progress';
import { assignHomes } from '../housing/assign';
import { idleResident } from '../resident/move';
import type { GameState } from '../time/types';
import { childSex, earliestAdultFemale, lifeStage, populationRoll } from './life';
import { addResidentHealth } from '../wellbeing/health';
import { effectiveBirthProbability } from '../wellbeing/query';

/**
 * One morning judgment. Starvation has already run.
 * Aging deaths are applied before births so the sex count matches the survivors.
 */
export function judgePopulation(state: GameState): GameState {
  return giveBirth(judgeAging(state));
}

/**
 * Residents born in play become eligible once they are no longer children.
 * Stage residents keep the eligibility list they were given.
 */
export function grantGrownEligibility(state: GameState): GameState {
  const initial = new Set(state.stage.residents.map((resident) => resident.id));
  let eligibility = state.labor.eligibility;
  let changed = false;

  for (const resident of state.residents) {
    if (initial.has(resident.id)) {
      continue;
    }

    if (lifeStage(state, resident) === 'child') {
      continue;
    }

    if (eligibility.some((record) => record.residentId === resident.id)) {
      continue;
    }

    eligibility = [...eligibility, { residentId: resident.id, eligible: true }];
    changed = true;
  }

  if (!changed) {
    return state;
  }

  return { ...state, labor: { ...state.labor, eligibility } };
}

function judgeAging(state: GameState): GameState {
  if (state.stage.agingDeathChancePerDay <= 0) {
    return state;
  }

  const ids = state.residents
    .filter((resident) => lifeStage(state, resident) === 'elderly')
    .map((resident) => resident.id)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  let current = state;

  for (const id of ids) {
    const roll = populationRoll(current.stage.populationSeed, `aging|${current.time.day}|${id}`);

    if (roll >= current.stage.agingDeathChancePerDay) {
      continue;
    }

    current = endResident(current, id, 'aging');
  }

  return current;
}

function giveBirth(state: GameState): GameState {
  const probability = effectiveBirthProbability(state);

  if (probability <= 0) {
    return state;
  }

  let current = state;

  for (let index = 0; index < current.stage.maxBirthsPerJudgment; index += 1) {
    const roll = populationRoll(current.stage.populationSeed, `birth|${current.time.day}|${index}`);

    if (roll >= probability) {
      break;
    }

    const mother = earliestAdultFemale(current);

    if (mother === undefined) {
      break;
    }

    current = bear(current, mother.cell.x, mother.cell.y, index);
  }

  return current;
}

function bear(state: GameState, x: number, y: number, index: number): GameState {
  const issued = issueId(state);
  const bornAtMinute = absoluteGameMinute(
    issued.state.time.day,
    issued.state.time.minuteOfDay,
    issued.state.stage.ticksPerDay,
  );
  const sex = childSex(issued.state.stage.populationSeed, issued.state.time.day, index);
  const withResident: GameState = {
    ...issued.state,
    residents: [...issued.state.residents, idleResident(issued.id, x, y, null, sex, bornAtMinute)],
  };
  const fed = mealsEnabled(withResident.stage)
    ? {
        ...withResident,
        food: {
          ...withResident.food,
          residents: [
            ...withResident.food.residents,
            {
              residentId: issued.id,
              hungryAt: bornAtMinute,
              lastMealAt: bornAtMinute,
              supplyMark: null,
            },
          ],
        },
      }
    : withResident;

  return assignHomes(addResidentHealth(fed, issued.id));
}

function issueId(state: GameState): { state: GameState; id: string } {
  const taken = new Set([
    ...state.residents.map((resident) => resident.id),
    ...state.stage.residents.map((resident) => resident.id),
    ...state.food.deceased.map((resident) => resident.residentId),
  ]);
  let serial = state.nextResidentSerial;
  let id = `born-${serial}`;

  while (taken.has(id)) {
    serial += 1;
    id = `born-${serial}`;
  }

  return { id, state: { ...state, nextResidentSerial: serial + 1 } };
}
