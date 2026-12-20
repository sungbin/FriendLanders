import { runWorkUnits } from './executor';
import { advanceAgriculture } from '../agriculture/progress';
import { advanceConstruction } from '../construction/progress';
import { advanceForestry } from '../forestry/progress';
import { advanceNursery } from '../nursery/progress';
import { grantGrownEligibility } from '../population/judge';
import { rebalanceLabor } from '../labor/commands';
import { anyShift } from '../labor/schedule';
import { yieldWanderToWork } from '../life/advance';
import { visitWorkplaces } from '../labor/workplace';
import { advanceHaul } from '../logistics/advance-haul';
import { advanceRecovery, dispatchStoredOutput } from '../logistics/advance-recovery';
import { queueRecoveryWaits } from '../logistics/advance-recovery';
import { assignInboundWorkers } from '../logistics/schedule-inbound';
import { advanceProduction } from '../production/progress';
import './transport-drivers';
import type { GameState } from '../time/types';

// One ordered pass over the city. Only resident handlers spend personal
// work time; facility clocks and growth run once regardless of headcount.
export function runWorkFrame(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
  pass: 'open' | 'progress' | 'settle',
) {
  const working = anyShift(state);
  const open = pass === 'open' && working;
  let current = working ? openLabor(state) : state;
  current = visitWorkplaces(open ? yieldWanderToWork(current) : current);
  if (open) current = assignInboundWorkers(queueRecoveryWaits(current));
  current = advanceHaul(current, elapsedUnits, elapsedFraction, open);
  current = advanceConstruction(current, elapsedUnits, elapsedFraction, open);
  current = advanceProduction(current, elapsedUnits, elapsedFraction, open);
  current = advanceAgriculture(current, open, elapsedUnits, elapsedFraction);
  current = advanceForestry(current, open, elapsedUnits, elapsedFraction);
  current = advanceRecovery(current);
  if (open) current = dispatchStoredOutput(current);
  current = advanceNursery(current);
  return pass === 'settle' ? current : runWorkUnits(current, elapsedUnits, elapsedFraction, pass);
}

function openLabor(state: GameState): GameState {
  const granted = grantGrownEligibility(state);
  const balanced = rebalanceLabor(granted);
  return balanced.ok ? balanced.state : granted;
}
