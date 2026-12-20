import { workCatalog } from '../work/catalog';
import { newLaborAllowed } from '../behavior/policy';
import { runPostJobs } from '../work/jobs';
import { syncJob, type TransportClaim } from '../work/transport';
import { trackUnit, untrackUnit } from '../work/station';
import { releaseHaul } from '../work/transport';
import { readyForPost } from '../labor/workplace';
import { commitInboundStorage, releaseInboundStorageReservation } from '../economy/commands';
import { freeToAssign, walkKeepsDestination } from '../life/query';
import { clearQueuedPath, setDestination } from '../resident/commands';
import { stopAt } from '../resident/move';
import type { Resident } from '../resident/types';
import { unitsPerTick } from '../time/scale';
import type { GameState, StageDefinition } from '../time/types';
import type { GridCoord } from '../world/types';
import { holdsPlotWork } from '../agriculture/query';
import { holdsForestryWork } from '../forestry/query';
import { holdsMealTask } from '../food/progress';
import { holdsProductionLoad } from '../production/progress';
import { approachDoor, bestApproach, cellKey } from './approach';
import {
  claimInboundCapacity,
  issueHaulTaskId,
  promoteInboundWaits,
  releaseHaulInbound,
  mirrorHaulOccupant,
  reservationFor,
  upsertHaul,
} from './inbound-queue';
import { inboundAssignmentBlocked } from './inbound-priority';
import { acceptingSlots, chooseStorage } from './storage-target';
import type { Carry, GatherActivity, GatheringDefinition, LogisticsState } from './types';

export { acceptingSlots, chooseStorage };

/**
 * Provisional implementation values, not product rules.
 * One unit per completion, one load at a time, and one game minute of gathering.
 */
export const GATHER_QUANTITY = 1;

type Moment = {
  units: bigint;
  fraction: number;
};

export function gatherDurationUnits(stage: StageDefinition): bigint {
  return unitsPerTick(stage.realSecondsPerDay, stage.ticksPerDay);
}

function workDuration(state: GameState, facilityId: string, sourceId: string) {
  const source = state.logistics.sources.find((s) => s.id === sourceId);
  const job = definitionsFor(state, facilityId).find(
    (d) => d.naturalKind === source?.kind && d.resourceId === source.resourceId,
  );
  return gatherDurationUnits(state.stage) * BigInt(job?.durationTicks ?? 1);
}
export function advanceHaul(
  state: GameState,
  elapsedUnits: bigint,
  elapsedFraction: number,
  assignNew = true,
): GameState {
  const prepared = assignNew
    ? attachWaitingHauls(dropUnstaffedWaits(promoteInboundWaits(releaseOrphanWaits(state))))
    : state;
  return runPostJobs(
    prepared,
    assignNew,
    (s, id) => !!findCarry(s, id) || !!findActivity(s, id),
    (s, id, canStart) =>
      noteGatherHaul(stepResidentHaul(s, id, elapsedUnits, elapsedFraction, canStart), id),
  );
}

export function progressGatherHaul(state: GameState, residentId: string): GameState {
  return noteGatherHaul(stepResidentHaul(state, residentId, 0n, 0, false), residentId);
}

export function gatherHaulClaim(state: GameState, residentId: string): TransportClaim | null {
  const activity = state.logistics.activities.find((item) => item.residentId === residentId);

  if (
    activity === undefined ||
    (activity.phase !== 'to-storage' && activity.phase !== 'awaiting-storage')
  ) {
    return null;
  }

  const reservation = reservationFor(state, activity.id);

  return {
    kind: 'wu-13',
    residentId,
    jobId: 'gather',
    targetId: activity.id,
    phase: activity.phase,
    reservationIds: reservation === undefined ? [] : [reservation.reservationId],
  };
}

function noteGatherHaul(state: GameState, residentId: string): GameState {
  const noted = syncJob(state, residentId, 'gather', gatherHaulClaim(state, residentId));
  const activity = noted.logistics.activities.find((item) => item.residentId === residentId);
  const source = noted.logistics.sources.find((item) => item.id === activity?.sourceId);

  if (
    (activity?.phase === 'to-source' || activity?.phase === 'gathering') &&
    source?.kind === 'rock'
  ) {
    return trackUnit(noted, {
      kind: 'wu-04',
      residentId,
      jobId: 'quarry',
      targetId: source.id,
      phase: activity.phase === 'to-source' ? 'to-source' : 'quarry',
      timer: { units: activity.remainingUnits, fraction: activity.remainingFraction },
    });
  }

  return untrackUnit(noted, residentId, 'wu-04');
}

function leaveRockYield(
  state: GameState,
  residentId: string,
  activity: GatherActivity,
  source: { id: string; x: number; y: number; resourceId: string; quantity: number },
  quantity: number,
): GameState {
  const left = source.quantity - quantity;
  const sources =
    left > 0
      ? state.logistics.sources.map((item) =>
          item.id === source.id ? { ...item, quarryProgress: 0, quantity: left } : item,
        )
      : state.logistics.sources.filter((item) => item.id !== source.id);
  const serial = state.economy.nextRecoverySerial;
  const released = upsertHaul(state, {
    id: activity.id,
    module: 'recovery',
    resourceId: source.resourceId,
    quantity,
    acquired: false,
    residentId: null,
  });
  const cleared = withLogistics(released, {
    ...released.logistics,
    recoveryHauls: [
      ...released.logistics.recoveryHauls,
      {
        id: activity.id,
        recoveryId: `recovery-${serial}`,
        residentId: null,
        phase: 'awaiting-capacity',
        approachX: null,
        approachY: null,
      },
    ],
    sources,
    carries: released.logistics.carries.filter((item) => item.residentId !== residentId),
    activities: released.logistics.activities.filter((item) => item.id !== activity.id),
  });

  return untrackUnit(
    {
      ...cleared,
      world:
        left > 0
          ? cleared.world
          : {
              ...cleared.world,
              naturalElements: cleared.world.naturalElements.filter(
                (e) => e.id !== source.id || e.kind !== 'rock',
              ),
            },
      economy: {
        ...cleared.economy,
        nextRecoverySerial: serial + 1,
        recoveries: [
          ...cleared.economy.recoveries,
          {
            id: `recovery-${serial}`,
            resourceId: source.resourceId,
            quantity,
            x: source.x,
            y: source.y,
          },
        ],
      },
    },
    residentId,
    'wu-04',
  );
}

function stepResidentHaul(
  state: GameState,
  residentId: string,
  elapsedUnits: bigint,
  elapsedFraction: number,
  assignNew: boolean,
): GameState {
  const resident = findResident(state, residentId);

  if (resident === undefined) {
    return state;
  }

  const activity = findActivity(state, residentId);

  if (
    activity !== undefined &&
    (activity.phase === 'to-source' ||
      activity.phase === 'gathering' ||
      activity.phase === 'awaiting-capacity') &&
    !(
      activity.phase !== 'awaiting-capacity' &&
      state.logistics.sources.some((s) => s.id === activity.sourceId && s.kind === 'rock')
    ) &&
    !stillAssigned(state, residentId, activity.laborFacilityId)
  ) {
    return dropActivity(state, residentId);
  }

  if (activity?.phase === 'to-source') {
    const alreadyThere =
      resident.status === 'moving' &&
      resident.cell.x === activity.approach.x &&
      resident.cell.y === activity.approach.y;
    const walked = stepTowardSource(state, resident, activity);
    const arrived = findActivity(walked, residentId);

    if (alreadyThere && arrived?.phase === 'gathering') {
      return stepGathering(walked, residentId, arrived, elapsedUnits, elapsedFraction, assignNew);
    }

    return walked;
  }

  if (activity?.phase === 'gathering') {
    return stepGathering(state, residentId, activity, elapsedUnits, elapsedFraction, assignNew);
  }

  if (activity?.phase === 'to-storage') {
    return stepTowardStorage(state, resident, activity);
  }

  if (activity?.phase === 'awaiting-storage') {
    const carry = findCarry(state, residentId);

    if (carry === undefined) {
      return dropActivity(state, residentId);
    }

    return walkToReservedStorage(state, resident, activity, carry);
  }

  if (activity?.phase === 'awaiting-capacity') {
    return resumeReservedGather(state, resident, activity);
  }

  if (findCarry(state, residentId) !== undefined || !assignNew) {
    return state;
  }

  return startGather(state, resident);
}

function gatherRule(state: GameState, activity: GatherActivity) {
  const source = state.logistics.sources.find((s) => s.id === activity.sourceId);
  return definitionsFor(state, activity.laborFacilityId).find(
    (d) => d.naturalKind === source?.kind && d.resourceId === source.resourceId,
  );
}
function stepTowardSource(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
): GameState {
  if (!idleOn(resident, activity.approach)) {
    if (
      resident.status === 'moving' &&
      resident.cell.x === activity.approach.x &&
      resident.cell.y === activity.approach.y
    ) {
      const index = state.residents.findIndex((item) => item.id === resident.id);
      const parked = {
        ...state,
        residents: state.residents.map((item, itemIndex) =>
          itemIndex === index ? stopAt(item, item.cell.x, item.cell.y) : item,
        ),
      };
      const standing = parked.residents[index];
      return standing === undefined ? parked : stepTowardSource(parked, standing, activity);
    }

    if (walkKeepsDestination(resident, activity.approach)) {
      return state;
    }

    const walked = setDestination(state, resident.id, activity.approach);
    return walked.ok
      ? walked.state
      : gatherRule(state, activity)?.exclusiveApproach
        ? dropActivity(state, resident.id)
        : state;
  }

  return putActivity(state, {
    ...activity,
    phase: 'gathering',
    remainingUnits: workDuration(state, activity.laborFacilityId, activity.sourceId),
    remainingFraction: 0,
  });
}

function stepGathering(
  state: GameState,
  residentId: string,
  activity: GatherActivity,
  elapsedUnits: bigint,
  elapsedFraction: number,
  assignNew: boolean,
): GameState {
  const left = subtract(
    activity.remainingUnits,
    activity.remainingFraction,
    elapsedUnits,
    elapsedFraction,
  );

  if (left.units > 0n || (left.units === 0n && left.fraction > 0)) {
    return putActivity(state, {
      ...activity,
      remainingUnits: left.units,
      remainingFraction: left.fraction,
    });
  }

  const taken = take(state, residentId, activity);

  if (findActivity(taken, residentId) === undefined && findCarry(taken, residentId) === undefined) {
    const resident = findResident(taken, residentId);

    if (resident === undefined || !assignNew) {
      return taken;
    }

    return startGather(taken, resident);
  }

  return taken;
}

function stepTowardStorage(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
): GameState {
  const carry = findCarry(state, resident.id);

  if (carry === undefined || activity.storageId === null) {
    return dropActivity(state, resident.id);
  }

  const finished = state.construction.facilities.find(
    (facility) => facility.id === activity.storageId,
  );

  if (finished === undefined) {
    return retargetGatherStorage(state, resident, activity, carry);
  }

  if (!idleOn(resident, activity.approach)) {
    if (walkKeepsDestination(resident, activity.approach)) {
      return state;
    }

    const walked = setDestination(state, resident.id, activity.approach);
    return walked.ok ? walked.state : state;
  }

  const deposited = deposit(state, activity, carry);

  if (deposited !== null) {
    return finishDelivery(deposited, resident.id);
  }

  return putActivity(state, {
    ...activity,
    phase: 'awaiting-storage',
    remainingUnits: 0n,
    remainingFraction: 0,
  });
}

function startGather(state: GameState, resident: Resident): GameState {
  if (
    !freeToAssign(state, resident) ||
    findCarry(state, resident.id) !== undefined ||
    holdsConstructionLoad(state, resident.id) ||
    holdsProductionLoad(state, resident.id) ||
    holdsMealTask(state, resident.id) ||
    holdsPlotWork(state, resident.id) ||
    holdsForestryWork(state, resident.id)
  ) {
    return state;
  }

  if (findActivity(state, resident.id) !== undefined) {
    return state;
  }

  const post = assignedPost(state, resident.id);

  if (post === null) {
    return state;
  }

  // Avoid path searches over the entire region when every eligible destination is full.
  const available = post.definitions.filter(
    (d) =>
      !d.deliverToWorkplace ||
      acceptingSlots(state, post.facilityId, d.resourceId).length > 0 ||
      state.economy.storage.some(
        (s) => acceptingSlots(state, s.facilityId, d.resourceId).length > 0,
      ),
  );
  if (!available.length) return state;
  const source = chooseSource(state, resident, available, post.facilityId);

  if (source === null) {
    return state;
  }

  const target = state.logistics.sources.find((item) => item.id === source.sourceId);
  const resourceId = target?.resourceId;

  if (resourceId === undefined) {
    return state;
  }

  const labor = state.labor.facilities.find((item) => item.facilityId === post.facilityId);
  const assignedCount = labor === undefined ? 0 : labor.generalAssignedIds.length;
  const haulCount = state.logistics.activities.filter(
    (activity) => activity.laborFacilityId === post.facilityId,
  ).length;
  const resourceWaiting = state.economy.inboundWaits.some(
    (wait) =>
      wait.resourceId === resourceId && reservationFor(state, wait.haulTaskId) === undefined,
  );

  if (resourceWaiting && haulCount >= assignedCount) {
    return state;
  }

  const targetKind = target?.kind;
  const local = post.definitions.find(
    (d) => d.naturalKind === targetKind && d.resourceId === resourceId,
  )?.deliverToWorkplace;
  const issued = issueHaulTaskId(state);
  const claimed = claimInboundCapacity(issued.state, {
    preferredFacilityId: local ? post.facilityId : undefined,
    haulTaskId: issued.haulTaskId,
    resourceId,
    quantity: GATHER_QUANTITY,
    resident: { ...resident, cell: source.cell },
  });
  const reservation = claimed.reservation;

  if (reservation === null) {
    // No haul exists yet. Retry when either the workplace or a warehouse has room.
    if (local) return state;
    return putActivity(claimed.state, {
      id: issued.haulTaskId,
      residentId: null,
      laborFacilityId: post.facilityId,
      phase: 'awaiting-capacity',
      sourceId: source.sourceId,
      storageId: null,
      slotId: null,
      approach: source.cell,
      remainingUnits: 0n,
      remainingFraction: 0,
    });
  }

  const walked = setDestination(claimed.state, resident.id, source.cell);

  if (!walked.ok) {
    return releaseHaulInbound(claimed.state, issued.haulTaskId);
  }

  const arrived = idleOnResident(walked.state, resident.id, source.cell);

  return putActivity(walked.state, {
    id: issued.haulTaskId,
    residentId: resident.id,
    laborFacilityId: post.facilityId,
    phase: arrived ? 'gathering' : 'to-source',
    sourceId: source.sourceId,
    storageId: reservation.destinationFacilityId,
    slotId: reservation.destinationSlotId,
    approach: source.cell,
    remainingUnits: arrived ? workDuration(walked.state, post.facilityId, source.sourceId) : 0n,
    remainingFraction: 0,
  });
}

function resumeReservedGather(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
): GameState {
  const source = state.logistics.sources.find((item) => item.id === activity.sourceId);
  const reservation = reservationFor(state, activity.id);

  if (
    source === undefined ||
    source.quantity < GATHER_QUANTITY ||
    reservation === undefined ||
    reservation.resourceId !== source.resourceId
  ) {
    if (reservation === undefined && source !== undefined && source.quantity >= GATHER_QUANTITY) {
      const resourceId = source.resourceId;
      const claimed = claimInboundCapacity(state, {
        haulTaskId: activity.id,
        resourceId,
        quantity: GATHER_QUANTITY,
        resident,
      });

      if (claimed.reservation === null) {
        const cleared = clearQueuedPath(claimed.state, resident.id);
        return putActivity(cleared, { ...activity, residentId: null });
      }

      const updated = claimed.state.logistics.activities.find(
        (item) => item.id === activity.id,
      ) ?? {
        ...activity,
        storageId: claimed.reservation.destinationFacilityId,
        slotId: claimed.reservation.destinationSlotId,
      };
      return resumeReservedGather(claimed.state, resident, updated);
    }

    return dropActivity(state, resident.id);
  }

  const walked = setDestination(state, resident.id, activity.approach);

  if (!walked.ok) {
    return gatherRule(state, activity)?.exclusiveApproach
      ? dropActivity(state, resident.id)
      : state;
  }
  const arrived = idleOnResident(walked.state, resident.id, activity.approach);

  return putActivity(walked.state, {
    ...activity,
    phase: arrived ? 'gathering' : 'to-source',
    storageId: reservation.destinationFacilityId,
    slotId: reservation.destinationSlotId,
    remainingUnits: arrived
      ? workDuration(walked.state, activity.laborFacilityId, activity.sourceId)
      : 0n,
    remainingFraction: 0,
  });
}

function take(state: GameState, residentId: string, activity: GatherActivity): GameState {
  const reservation = reservationFor(state, activity.id);
  const source = state.logistics.sources.find((item) => item.id === activity.sourceId);

  if (
    reservation === undefined ||
    source === undefined ||
    source.quantity < reservation.quantity ||
    source.resourceId !== reservation.resourceId
  ) {
    return dropActivity(state, residentId);
  }

  if (source.kind === 'rock') {
    const progress = (source.quarryProgress ?? 0) + 1;
    if (progress < (source.unitsPerStone ?? 1)) {
      const cleared = dropActivity(state, residentId);
      return withLogistics(cleared, {
        ...cleared.logistics,
        sources: cleared.logistics.sources.map((s) =>
          s.id === source.id ? { ...s, quarryProgress: progress } : s,
        ),
      });
    }
    return leaveRockYield(state, residentId, activity, source, reservation.quantity);
  }

  const sources = state.logistics.sources.map((item) =>
    item.id === source.id ? { ...item, quantity: item.quantity - reservation.quantity } : item,
  );
  const carries = [
    ...state.logistics.carries.filter((item) => item.residentId !== residentId),
    { residentId, resourceId: source.resourceId, quantity: reservation.quantity },
  ];
  const carried = withLogistics(state, { ...state.logistics, sources, carries });
  const resident = findResident(carried, residentId);
  const carry = findCarry(carried, residentId);

  if (resident === undefined || carry === undefined || activity.storageId === null) {
    return dropActivity(carried, residentId);
  }

  return walkToReservedStorage(carried, resident, activity, carry);
}

function retargetGatherStorage(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
  carry: Carry,
): GameState {
  const reservation = reservationFor(state, activity.id);
  const released =
    reservation === undefined
      ? state
      : releaseInboundStorageReservation(state, reservation.reservationId).state;
  const claimed = claimInboundCapacity(released, {
    haulTaskId: activity.id,
    resourceId: carry.resourceId,
    quantity: carry.quantity,
    resident,
  });

  if (claimed.reservation === null) {
    return spillGatherCarry(claimed.state, resident, activity, carry);
  }

  const facility = claimed.state.construction.facilities.find(
    (item) => item.id === claimed.reservation?.destinationFacilityId,
  );
  const door = facility === undefined ? null : approachDoor(claimed.state, resident.cell, facility);

  if (door === null || claimed.reservation === null) {
    return spillGatherCarry(claimed.state, resident, activity, carry);
  }

  const walked = setDestination(claimed.state, resident.id, door.cell);
  const base = walked.ok ? walked.state : claimed.state;
  return putActivity(base, {
    ...activity,
    phase: 'to-storage',
    storageId: claimed.reservation.destinationFacilityId,
    slotId: claimed.reservation.destinationSlotId,
    approach: door.cell,
    remainingUnits: 0n,
    remainingFraction: 0,
  });
}

function spillGatherCarry(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
  carry: Carry,
): GameState {
  const serial = state.economy.nextRecoverySerial;
  const released = releaseHaulInbound(state, activity.id);
  return {
    ...released,
    economy: {
      ...released.economy,
      nextRecoverySerial: serial + 1,
      recoveries: [
        ...released.economy.recoveries,
        {
          id: `recovery-${serial}`,
          resourceId: carry.resourceId,
          quantity: carry.quantity,
          x: resident.cell.x,
          y: resident.cell.y,
        },
      ],
    },
    logistics: {
      ...released.logistics,
      carries: released.logistics.carries.filter((item) => item.residentId !== resident.id),
      activities: released.logistics.activities.filter((item) => item.id !== activity.id),
    },
  };
}

function walkToReservedStorage(
  state: GameState,
  resident: Resident,
  activity: GatherActivity,
  carry: Carry,
): GameState {
  if (activity.storageId === null) {
    return putActivity(state, { ...activity, phase: 'awaiting-storage' });
  }

  const finished = state.construction.facilities.find(
    (facility) => facility.id === activity.storageId,
  );
  const approach = finished === undefined ? null : approachDoor(state, resident.cell, finished);

  if (approach === null) {
    return retargetGatherStorage(state, resident, activity, carry);
  }

  if (idleOn(resident, approach.cell)) {
    const deposited = deposit(state, activity, carry);
    return deposited === null
      ? putActivity(state, { ...activity, phase: 'awaiting-storage' })
      : finishDelivery(deposited, resident.id);
  }

  const walked = setDestination(state, resident.id, approach.cell);

  if (!walked.ok) {
    return putActivity(state, { ...activity, phase: 'awaiting-storage' });
  }

  return putActivity(walked.state, {
    ...activity,
    phase: 'to-storage',
    approach: approach.cell,
    remainingUnits: 0n,
    remainingFraction: 0,
  });
}

function finishDelivery(state: GameState, residentId: string): GameState {
  const activity = findActivity(state, residentId);
  const released = activity === undefined ? state : releaseHaulInbound(state, activity.id);
  const cleared = withLogistics(released, {
    ...released.logistics,
    carries: released.logistics.carries.filter((item) => item.residentId !== residentId),
    activities: released.logistics.activities.filter((item) => item.residentId !== residentId),
  });

  const ready = releaseHaul(cleared, residentId, 'wu-13');
  if (!newLaborAllowed(ready, residentId)) {
    return ready;
  }

  const resident = findResident(cleared, residentId);
  return resident === undefined ? ready : startGather(ready, resident);
}

function deposit(state: GameState, activity: GatherActivity, carry: Carry): GameState | null {
  const reservation = reservationFor(state, activity.id);

  if (
    reservation === undefined ||
    reservation.destinationFacilityId !== activity.storageId ||
    reservation.destinationSlotId !== activity.slotId ||
    reservation.resourceId !== carry.resourceId ||
    reservation.quantity !== carry.quantity
  ) {
    return null;
  }

  const committed = commitInboundStorage(state, {
    reservationId: reservation.reservationId,
    haulTaskId: activity.id,
    quantity: carry.quantity,
  });

  return committed.ok ? committed.state : null;
}

// Follow orthogonal water connectivity from this workplace. No shoreline data is stored.
export function connectedTerrainCells(state: GameState, facilityId: string, terrainKind: string) {
  const site = state.construction.facilities.find((f) => f.id === facilityId);
  const { width, height, terrain } = state.world;
  const cells = new Set<number>();
  function visit(x: number, y: number) {
    if (x >= 0 && x < width && y >= 0 && y < height && terrain[y * width + x]?.kind === terrainKind)
      cells.add(y * width + x);
  }
  function expand(x: number, y: number) {
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  for (const c of site?.cells ?? []) expand(c.x, c.y);
  for (const i of cells) expand(i % width, Math.floor(i / width));
  return cells;
}
function chooseSource(
  state: GameState,
  resident: Resident,
  definitions: readonly GatheringDefinition[],
  facilityId: string,
): { sourceId: string; cell: GridCoord; cost: bigint } | null {
  const regions = new Map<string, Set<number>>();
  let best: { sourceId: string; cell: GridCoord; cost: bigint } | null = null;

  for (const source of state.logistics.sources) {
    const job = definitions.find(
      (d) => d.resourceId === source.resourceId && d.naturalKind === source.kind,
    );
    if (!job || source.quantity < GATHER_QUANTITY) continue;
    if (
      (source.kind === 'rock' || job.exclusiveApproach) &&
      state.logistics.activities.some((a) => a.sourceId === source.id)
    )
      continue;
    const terrain = job.connectedTerrain;
    if (terrain) {
      let region = regions.get(terrain);
      if (!region) {
        region = connectedTerrainCells(state, facilityId, terrain);
        regions.set(terrain, region);
      }
      if (!region.has(source.y * state.world.width + source.x)) continue;
    }
    const blocked = new Set([cellKey(source.x, source.y)]);
    if (job.exclusiveApproach)
      for (const a of state.logistics.activities)
        if (a.phase !== 'to-storage' && a.phase !== 'awaiting-storage')
          blocked.add(cellKey(a.approach.x, a.approach.y));
    const approach = bestApproach(state, resident.cell, [source], blocked);
    if (approach === null) continue;
    if (
      best === null ||
      approach.cost < best.cost ||
      (approach.cost === best.cost && source.id < best.sourceId)
    ) {
      best = { sourceId: source.id, cell: approach.cell, cost: approach.cost };
    }
  }

  return best;
}

function assignedPost(
  state: GameState,
  residentId: string,
): { facilityId: string; definitions: readonly GatheringDefinition[] } | null {
  for (const facility of state.labor.facilities) {
    const assigned =
      facility.generalAssignedIds.includes(residentId) &&
      readyForPost(state, residentId, facility.facilityId);

    if (!assigned) {
      continue;
    }

    const definitions = definitionsFor(state, facility.facilityId);

    if (definitions.length === 0) {
      continue;
    }

    return { facilityId: facility.facilityId, definitions };
  }

  return null;
}

function definitionsFor(state: GameState, facilityId: string): readonly GatheringDefinition[] {
  const site = state.construction.facilities.find((facility) => facility.id === facilityId);

  if (site === undefined) {
    return [];
  }

  return workCatalog(state.stage).sources.get(site.kind) ?? [];
}

function stillAssigned(state: GameState, residentId: string, facilityId: string): boolean {
  const facility = state.labor.facilities.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return false;
  }

  const seated =
    facility.generalAssignedIds.includes(residentId) && readyForPost(state, residentId, facilityId);

  if (seated) {
    return true;
  }

  // I1. Desired assignment can change while this unit still has execution rights.
  const activity = findActivity(state, residentId);
  return activity?.laborFacilityId === facilityId;
}

function findResident(state: GameState, residentId: string): Resident | undefined {
  return state.residents.find((resident) => resident.id === residentId);
}

function findActivity(state: GameState, residentId: string): GatherActivity | undefined {
  return state.logistics.activities.find((activity) => activity.residentId === residentId);
}

function findCarry(state: GameState, residentId: string): Carry | undefined {
  return state.logistics.carries.find((carry) => carry.residentId === residentId);
}

function idleOn(resident: Resident, cell: GridCoord): boolean {
  return resident.status === 'idle' && resident.cell.x === cell.x && resident.cell.y === cell.y;
}

function idleOnResident(state: GameState, residentId: string, cell: GridCoord): boolean {
  return idleOnResidentState(findResident(state, residentId), cell);
}

function idleOnResidentState(resident: Resident | undefined, cell: GridCoord): boolean {
  return resident !== undefined && idleOn(resident, cell);
}

function withLogistics(state: GameState, logistics: LogisticsState): GameState {
  return { ...state, logistics };
}

function putActivity(state: GameState, activity: GatherActivity): GameState {
  const written = withLogistics(state, {
    ...state.logistics,
    activities: [
      ...state.logistics.activities.filter(
        (item) =>
          item.id !== activity.id &&
          (activity.residentId === null || item.residentId !== activity.residentId),
      ),
      activity,
    ],
  });

  return mirrorHaulOccupant(written, activity.id, activity.residentId);
}

function releaseOrphanWaits(state: GameState): GameState {
  let current = state;

  for (const wait of state.economy.inboundWaits) {
    if (haulExists(current, wait.haulTaskId)) {
      continue;
    }

    current = releaseHaulInbound(current, wait.haulTaskId);
  }

  for (const reservation of current.economy.inboundReservations) {
    if (haulExists(current, reservation.haulTaskId)) {
      continue;
    }

    current = releaseHaulInbound(current, reservation.haulTaskId);
  }

  return current;
}

function haulExists(state: GameState, haulTaskId: string): boolean {
  if (state.production.work.some((w) => w.trips?.includes(haulTaskId))) return true;
  return (
    state.logistics.activities.some((activity) => activity.id === haulTaskId) ||
    state.forestry.tasks.some((task) => task.id === haulTaskId) ||
    state.agriculture.tasks.some((task) => task.haulTaskId === haulTaskId) ||
    state.production.tasks.some((task) => task.id === haulTaskId) ||
    state.logistics.recoveryHauls.some((haul) => haul.id === haulTaskId)
  );
}

function dropUnstaffedWaits(state: GameState): GameState {
  let current = state;

  for (const activity of state.logistics.activities) {
    if (activity.phase !== 'awaiting-capacity' || activity.residentId !== null) {
      continue;
    }

    const facility = current.labor.facilities.find(
      (item) => item.facilityId === activity.laborFacilityId,
    );
    const staffed = facility !== undefined && facility.generalAssignedIds.length > 0;

    if (staffed) {
      continue;
    }

    const released = releaseHaulInbound(current, activity.id);
    current = withLogistics(released, {
      ...released.logistics,
      activities: released.logistics.activities.filter((item) => item.id !== activity.id),
    });
  }

  return current;
}

function attachWaitingHauls(state: GameState): GameState {
  const waiting = state.logistics.activities
    .filter((activity) => activity.residentId === null && activity.phase === 'awaiting-capacity')
    .sort((left, right) => waitSequence(state, left.id) - waitSequence(state, right.id));
  let current = state;

  for (const activity of waiting) {
    const latest = current.logistics.activities.find((item) => item.id === activity.id);

    if (
      latest === undefined ||
      latest.residentId !== null ||
      gatherWaitingForSpace(current, latest)
    ) {
      continue;
    }

    const workerId = freeGatherWorker(current, latest.laborFacilityId);

    if (workerId === null) {
      continue;
    }

    current = putActivity(current, { ...latest, residentId: workerId });
  }

  return current;
}

function waitSequence(state: GameState, haulTaskId: string): number {
  return (
    state.economy.inboundWaits.find((item) => item.haulTaskId === haulTaskId)?.waitingSequence ?? 0
  );
}

function gatherWaitingForSpace(state: GameState, activity: GatherActivity): boolean {
  const wait = state.economy.inboundWaits.find((item) => item.haulTaskId === activity.id);

  if (wait === undefined || reservationFor(state, activity.id) !== undefined) {
    return false;
  }

  return inboundAssignmentBlocked(state, activity.id);
}

function freeGatherWorker(state: GameState, facilityId: string): string | null {
  const facility = state.labor.facilities.find((item) => item.facilityId === facilityId);

  if (facility === undefined) {
    return null;
  }

  for (const residentId of facility.generalAssignedIds) {
    if (!newLaborAllowed(state, residentId) || !readyForPost(state, residentId, facilityId))
      continue;
    const resident = findResident(state, residentId);

    if (
      resident === undefined ||
      !freeToAssign(state, resident) ||
      findActivity(state, residentId) !== undefined ||
      findCarry(state, residentId) !== undefined ||
      holdsPlotWork(state, residentId) ||
      holdsForestryWork(state, residentId) ||
      holdsMealTask(state, residentId) ||
      holdsProductionLoad(state, residentId) ||
      holdsConstructionLoad(state, residentId)
    ) {
      continue;
    }

    return residentId;
  }

  return null;
}

function dropActivity(state: GameState, residentId: string): GameState {
  const activity = findActivity(state, residentId);
  const released = activity === undefined ? state : releaseHaulInbound(state, activity.id);

  return withLogistics(released, {
    ...released.logistics,
    activities: released.logistics.activities.filter((item) => item.residentId !== residentId),
  });
}

function subtract(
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

function holdsConstructionLoad(state: GameState, residentId: string): boolean {
  return (
    state.constructionProgress.carries.some((carry) => carry.residentId === residentId) ||
    state.constructionProgress.tasks.some((task) => task.residentId === residentId)
  );
}
