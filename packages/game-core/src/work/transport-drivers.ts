import { progressAgricultureHaul, agricultureHaulClaim } from '../agriculture/progress';
import { progressConstructionHaul, constructionHaulClaim } from '../construction/progress';
import { progressForestryHaul, forestryHaulClaim } from '../forestry/progress';
import { progressGatherHaul, gatherHaulClaim } from '../logistics/advance-haul';
import { progressRecoveryHaul, recoveryHaulClaim } from '../logistics/advance-recovery';
import { progressProductionHaul, productionHaulClaim } from '../production/progress';
import type { GameState } from '../time/types';
import { registerTransportDriver, type TransportClaim } from './transport';

registerTransportDriver('wu-05', {
  step: progressConstructionHaul,
  open: constructionHaulClaim,
});

registerTransportDriver('wu-07', {
  step: progressProductionHaul,
  open: (state, residentId) => {
    const claim = productionHaulClaim(state, residentId);
    return claim?.kind === 'wu-07' ? claim : null;
  },
});

registerTransportDriver('wu-13', {
  step: progressYieldHaul,
  open: yieldClaim,
});

function yieldClaim(state: GameState, residentId: string): TransportClaim | null {
  return (
    gatherHaulClaim(state, residentId) ??
    outputClaim(state, residentId) ??
    agricultureHaulClaim(state, residentId) ??
    forestryHaulClaim(state, residentId) ??
    recoveryHaulClaim(state, residentId)
  );
}

function outputClaim(state: GameState, residentId: string): TransportClaim | null {
  const claim = productionHaulClaim(state, residentId);
  return claim?.kind === 'wu-13' ? claim : null;
}

function progressYieldHaul(state: GameState, residentId: string): GameState {
  if (gatherHaulClaim(state, residentId) !== null) {
    return progressGatherHaul(state, residentId);
  }

  if (outputClaim(state, residentId) !== null) {
    return progressProductionHaul(state, residentId);
  }

  if (agricultureHaulClaim(state, residentId) !== null) {
    return progressAgricultureHaul(state, residentId);
  }

  if (forestryHaulClaim(state, residentId) !== null) {
    return progressForestryHaul(state, residentId);
  }

  if (recoveryHaulClaim(state, residentId) !== null) {
    return progressRecoveryHaul(state, residentId);
  }

  return state;
}
