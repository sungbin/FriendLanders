import {
  checkLogisticsInvariants,
  dayPhase,
  homeApproach,
  lifeStage,
  residentActivity,
  residentPose,
} from 'game-core';
import type { GameState } from 'game-core';

import type { Boundary, ClockView, Observation } from './types';

export function formatClock(clock: ClockView): string {
  const hour = Math.floor(clock.minuteOfDay / 60);
  const minute = clock.minuteOfDay % 60;
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `Day ${clock.day} ${hh}:${mm}`;
}

export function observeState(state: GameState): Observation {
  const absolute = (state.time.day - 1) * state.stage.ticksPerDay + state.time.minuteOfDay;

  return {
    clock: {
      day: state.time.day,
      minuteOfDay: state.time.minuteOfDay,
      absolute,
      paused: state.time.paused,
      phase: dayPhase(state.stage, state.time.minuteOfDay),
    },
    sources: state.logistics.sources.map((source) => ({
      id: source.id,
      x: source.x,
      y: source.y,
      resourceId: source.resourceId,
      quantity: source.quantity,
    })),
    residents: state.residents.map((resident) => {
      const approach = homeApproach(state, resident.id);
      const destination = resident.path[resident.path.length - 1] ?? resident.nextCell;
      const food = state.food.residents.find((item) => item.residentId === resident.id);
      return {
        id: resident.id,
        sex: resident.sex,
        bornAtMinute: resident.bornAtMinute,
        age: absolute - resident.bornAtMinute,
        stage: lifeStage(state, resident),
        homeFacilityId: resident.homeFacilityId,
        x: resident.cell.x,
        y: resident.cell.y,
        status: resident.status,
        homeApproachX: approach?.x ?? null,
        homeApproachY: approach?.y ?? null,
        activity: residentActivity(state, resident),
        pose: residentPose(state, resident),
        destinationX: destination?.x ?? null,
        destinationY: destination?.y ?? null,
        hungry: food !== undefined && absolute >= food.hungryAt,
      };
    }),
    hauls: state.logistics.hauls.map((haul) => {
      const activity = state.logistics.activities.find((item) => item.id === haul.id);
      const source =
        activity === undefined
          ? undefined
          : state.logistics.sources.find((item) => item.id === activity.sourceId);
      return {
        id: haul.id,
        resourceId: haul.resourceId,
        quantity: haul.quantity,
        acquired: haul.acquired,
        residentId: activity?.residentId ?? haul.residentId,
        phase: activity?.phase ?? null,
        sourceX: source?.x ?? null,
        sourceY: source?.y ?? null,
        approachX: activity?.approach.x ?? null,
        approachY: activity?.approach.y ?? null,
      };
    }),
    reservations: state.economy.inboundReservations.map((reservation) => ({
      reservationId: reservation.reservationId,
      haulTaskId: reservation.haulTaskId,
      resourceId: reservation.resourceId,
      quantity: reservation.quantity,
      facilityId: reservation.destinationFacilityId,
      slotId: reservation.destinationSlotId,
    })),
    waits: state.economy.inboundWaits.map((wait) => ({
      haulTaskId: wait.haulTaskId,
      resourceId: wait.resourceId,
      quantity: wait.quantity,
      waitingSequence: wait.waitingSequence,
    })),
    stocks: state.economy.storage.flatMap((facility) =>
      facility.slots.map((slot) => ({
        facilityId: facility.facilityId,
        slotId: slot.id,
        resourceId: slot.resourceId,
        quantity: slot.quantity,
      })),
    ),
    carries: state.logistics.carries.map((carry) => ({
      residentId: carry.residentId,
      resourceId: carry.resourceId,
      quantity: carry.quantity,
    })),
    deaths: state.food.deceased.map((death) => ({
      residentId: death.residentId,
      cause: death.cause,
    })),
    assignments: state.labor.facilities.flatMap((facility) =>
      facility.generalAssignedIds.map((residentId) => ({
        facilityId: facility.facilityId,
        residentId,
      })),
    ),
    violationIds: checkLogisticsInvariants(state).map((violation) => violation.id),
    presentation: null,
  };
}

export function cloneObservation(observation: Observation): Observation {
  return {
    clock: { ...observation.clock },
    sources: observation.sources.map((source) => ({ ...source })),
    residents: observation.residents.map((resident) => ({ ...resident })),
    hauls: observation.hauls.map((haul) => ({ ...haul })),
    reservations: observation.reservations.map((reservation) => ({ ...reservation })),
    waits: observation.waits.map((wait) => ({ ...wait })),
    stocks: observation.stocks.map((stock) => ({ ...stock })),
    carries: observation.carries.map((carry) => ({ ...carry })),
    deaths: observation.deaths.map((death) => ({ ...death })),
    assignments: observation.assignments.map((assignment) => ({ ...assignment })),
    violationIds: [...observation.violationIds],
    presentation:
      observation.presentation === null
        ? null
        : {
            rendered: observation.presentation.rendered,
            pickable: observation.presentation.pickable,
            animations: observation.presentation.animations.map((item) => ({ ...item })),
          },
  };
}

function sameId(left: { id: string }, right: { id: string }): boolean {
  return left.id === right.id;
}

export function diffBoundary(previous: Observation, next: Observation): Boundary {
  const previousHaul = new Map(previous.hauls.map((haul) => [haul.id, haul]));
  const nextHaul = new Map(next.hauls.map((haul) => [haul.id, haul]));
  const haulIdsAdded = next.hauls
    .filter((haul) => !previousHaul.has(haul.id))
    .map((haul) => haul.id);
  const haulIdsRemoved = previous.hauls
    .filter((haul) => !nextHaul.has(haul.id))
    .map((haul) => haul.id);
  const haulIdsAcquired = next.hauls
    .filter((haul) => {
      const before = previousHaul.get(haul.id);
      return before !== undefined && !before.acquired && haul.acquired;
    })
    .map((haul) => haul.id);

  const reservationKey = (reservation: Observation['reservations'][number]) =>
    reservation.reservationId;
  const previousReservation = new Set(previous.reservations.map(reservationKey));
  const nextReservation = new Set(next.reservations.map(reservationKey));

  return {
    clock: { ...next.clock },
    haulIdsAdded,
    haulIdsRemoved,
    haulIdsAcquired,
    reservationsAdded: next.reservations.filter(
      (reservation) => !previousReservation.has(reservation.reservationId),
    ),
    reservationsRemoved: previous.reservations.filter(
      (reservation) => !nextReservation.has(reservation.reservationId),
    ),
    waitsAdded: next.waits.filter(
      (wait) => !previous.waits.some((item) => item.haulTaskId === wait.haulTaskId),
    ),
    waitsRemoved: previous.waits.filter(
      (wait) => !next.waits.some((item) => item.haulTaskId === wait.haulTaskId),
    ),
    carriesAdded: next.carries.filter(
      (carry) => !previous.carries.some((item) => item.residentId === carry.residentId),
    ),
    carriesRemoved: previous.carries.filter(
      (carry) => !next.carries.some((item) => item.residentId === carry.residentId),
    ),
    stockDeltas: next.stocks
      .map((stock) => {
        const before = previous.stocks.find(
          (item) => item.facilityId === stock.facilityId && item.slotId === stock.slotId,
        );
        return {
          facilityId: stock.facilityId,
          slotId: stock.slotId,
          resourceId: stock.resourceId,
          before: before?.quantity ?? 0,
          after: stock.quantity,
        };
      })
      .filter((stock) => stock.before !== stock.after),
    residentMoves: next.residents
      .filter((resident) => {
        const before = previous.residents.find((item) => item.id === resident.id);
        return (
          before !== undefined &&
          (before.x !== resident.x || before.y !== resident.y || before.status !== resident.status)
        );
      })
      .map((resident) => {
        const before = previous.residents.find((item) => sameId(item, resident));
        return {
          id: resident.id,
          fromX: before?.x ?? resident.x,
          fromY: before?.y ?? resident.y,
          toX: resident.x,
          toY: resident.y,
          fromStatus: before?.status ?? resident.status,
          toStatus: resident.status,
        };
      }),
    deathsAdded: next.deaths.filter(
      (death) => !previous.deaths.some((item) => item.residentId === death.residentId),
    ),
    residentIdsAdded: next.residents
      .filter((resident) => !previous.residents.some((item) => item.id === resident.id))
      .map((resident) => resident.id),
    assignmentsAdded: next.assignments.filter(
      (assignment) =>
        !previous.assignments.some(
          (item) =>
            item.facilityId === assignment.facilityId && item.residentId === assignment.residentId,
        ),
    ),
    assignmentsRemoved: previous.assignments.filter(
      (assignment) =>
        !next.assignments.some(
          (item) =>
            item.facilityId === assignment.facilityId && item.residentId === assignment.residentId,
        ),
    ),
    stageChanges: next.residents
      .filter((resident) => {
        const before = previous.residents.find((item) => item.id === resident.id);
        return before !== undefined && before.stage !== resident.stage;
      })
      .map((resident) => {
        const before = previous.residents.find((item) => item.id === resident.id);
        return { id: resident.id, from: before?.stage ?? resident.stage, to: resident.stage };
      }),
  };
}

export function describeBoundary(boundary: Boundary): string {
  const parts: string[] = [];

  if (boundary.haulIdsAdded.length > 0) {
    parts.push(`Hauls started ${boundary.haulIdsAdded.join(', ')}`);
  }

  if (boundary.reservationsAdded.length > 0) {
    parts.push(
      `Reservations created ${boundary.reservationsAdded.map((item) => item.reservationId).join(', ')}`,
    );
  }

  if (boundary.waitsAdded.length > 0) {
    parts.push(`Waits opened ${boundary.waitsAdded.map((item) => item.haulTaskId).join(', ')}`);
  }

  if (boundary.carriesAdded.length > 0) {
    parts.push(`Carries taken ${boundary.carriesAdded.map((item) => item.residentId).join(', ')}`);
  }

  if (boundary.residentMoves.length > 0) {
    parts.push(`Residents moved ${boundary.residentMoves.map((item) => item.id).join(', ')}`);
  }

  if (boundary.stockDeltas.length > 0) {
    parts.push(
      `Stock changed ${boundary.stockDeltas.map((item) => `${item.slotId} ${item.before}->${item.after}`).join(', ')}`,
    );
  }

  if (boundary.reservationsRemoved.length > 0) {
    parts.push(
      `Reservations released ${boundary.reservationsRemoved.map((item) => item.reservationId).join(', ')}`,
    );
  }

  if (boundary.carriesRemoved.length > 0) {
    parts.push(
      `Carries cleared ${boundary.carriesRemoved.map((item) => item.residentId).join(', ')}`,
    );
  }

  if (boundary.deathsAdded.length > 0) {
    parts.push(
      `Deaths ${boundary.deathsAdded.map((item) => `${item.residentId} ${item.cause}`).join(', ')}`,
    );
  }

  if (boundary.residentIdsAdded.length > 0) {
    parts.push(`Residents born ${boundary.residentIdsAdded.join(', ')}`);
  }

  if (boundary.assignmentsAdded.length > 0) {
    parts.push(
      `Assignments added ${boundary.assignmentsAdded.map((item) => item.residentId).join(', ')}`,
    );
  }

  if (parts.length === 0) {
    return `${formatClock(boundary.clock)} — No tracked change`;
  }

  return `${formatClock(boundary.clock)} — ${parts.join(' · ')}`;
}
