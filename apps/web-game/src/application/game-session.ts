import {
  advancePlayback,
  automaticSleep as night,
  playbackRate,
  canBuildFacility,
  canPlaceRoad,
  availableGeneralIds,
  consumeStored,
  createPlay,
  plantSeedling,
  sharedCapacityVolume,
  sharedAvailableVolume,
  inboundCapacity,
  MVP_STAGE,
  pause,
  PLAYER_FACILITY_KIND,
  queryConstructionOrders,
  fellTree,
  pickFruit,
  plantTree,
  playerSetDestination,
  queryForestryCell,
  queryForestryYields,
  queryPlantReservations as listPlantReservations,
  queryTrees,
  harvestCrop,
  lifeStage,
  queryAgricultureCell,
  queryDeceased,
  queryFoodResident,
  queryPlots,
  queryProductionSite,
  registerPlot,
  sowCrop,
  stopResowing,
  placeFacility,
  placeRoad,
  queryFacilityLabor,
  queryLaborQueue,
  queryResidents,
  queryCampaign,
  queryHappiness,
  queryTime,
  queryVillageStats,
  queryWorld,
  residentHealth,
  environmentPhase,
  realMillisecondsUntil,
  totalQuantity,
  resume,
  setSpeed,
  setWorkerTarget as commitWorkerTarget,
} from 'game-core';
import type {
  CommandResult,
  FacilityCheck,
  FacilityPlacementRequest,
  GameState,
  GridCoord,
  ResidentView,
  RoadCheck,
  ConstructionOrderView,
  AgricultureCellView,
  ForestryCellView,
  DeceasedResidentView,
  FoodResidentView,
  PlotView,
  TreeDefinition,
  TreeView,
  ProductionSiteView,
  StageDefinition,
  TimeView,
  WorldView,
  CampaignView,
  HappinessView,
  VillageStats,
} from 'game-core';
import {
  resourceCategory,
  resourceTitle,
  type ResourceCategory,
} from '../../../../packages/game-content/src/goods';

import { nextClockSample } from '../infrastructure/frame-clock';
import type { LaborPanelSource } from '../presentation/labor-panel';
import { residentFigure, type ResidentFigure } from '../presentation/models/resident-figure';

type AppliedCommand = CommandResult & { changed: boolean };

function nextPhaseClock(state: GameState): { day: number; minuteOfDay: number } | null {
  const { sleepStartMinute, sleepEndMinute } = state.stage;

  if (sleepStartMinute === sleepEndMinute) {
    return null;
  }

  const target = night(state) ? sleepEndMinute : sleepStartMinute;
  const day = target <= state.time.minuteOfDay ? state.time.day + 1 : state.time.day;
  return { day, minuteOfDay: target };
}

function withClock(state: GameState, day: number, minuteOfDay: number): GameState {
  return {
    ...state,
    time: {
      ...state.time,
      day,
      minuteOfDay,
      accumulatorUnits: 0n,
      accumulatorFraction: 0,
    },
  };
}

/** Real milliseconds to a clock time, using 4x through each night segment. */
function realMsUntilClock(state: GameState, day: number, minuteOfDay: number): number | null {
  let cursor = state;
  let total = 0;
  const target = day * 1_440 + minuteOfDay;

  while (true) {
    const now = cursor.time.day * 1_440 + cursor.time.minuteOfDay;

    if (target <= now) {
      return total === 0 ? null : total;
    }

    const boundary = nextPhaseClock(cursor);
    const boundaryAbs = boundary === null ? target : boundary.day * 1_440 + boundary.minuteOfDay;
    const destAbs = Math.min(target, boundaryAbs);
    const raw = realMillisecondsUntil(cursor, Math.floor(destAbs / 1_440), destAbs % 1_440);

    if (raw === null) {
      return null;
    }

    total += (raw * cursor.time.speed) / playbackRate(cursor);

    if (destAbs === target) {
      return total;
    }

    cursor = withClock(cursor, Math.floor(destAbs / 1_440), destAbs % 1_440);
  }
}

export type { ResourceCategory };

export type ResourceStockView = {
  id: string;
  title: string;
  category: ResourceCategory;
  quantity: number;
};

export type VillageStatus = {
  population: number;
  adults: number;
  children: number;
  elderly: number;
  hungry: number;
  assigned: number;
  unassigned: number;
  workable: number;
  producing: number;
  shortOrders: number;
  storageFull: number;
};

export class GameSession {
  private state: GameState;
  scenarioAdvance?: (s: GameState, ms: number) => GameState;
  private baselineMs: number | null = null;
  private acceptingTime = false;

  private constructor(state: GameState) {
    this.state = state;
  }

  static newPlay(playId: string, stage: StageDefinition = MVP_STAGE): GameSession {
    return new GameSession(createPlay(stage, { playId }));
  }

  playback() {
    const { stage, time } = this.state;
    return {
      automatic: night(this.state),
      speed: playbackRate(this.state),
      selected: time.speed,
      environment: environmentPhase(stage, time.minuteOfDay),
      paused: time.paused,
    };
  }

  query(): TimeView {
    return queryTime(this.state);
  }

  queryWorld(): WorldView {
    return queryWorld(this.state);
  }

  queryCampaign(): CampaignView {
    return queryCampaign(this.state);
  }

  queryResidents(): readonly ResidentView[] {
    return queryResidents(this.state);
  }

  queryResidentFigure(id: string): ResidentFigure {
    const resident = this.state.residents.find((item) => item.id === id);

    if (resident === undefined) {
      return 'man';
    }

    return residentFigure(lifeStage(this.state, resident), resident.sex);
  }

  queryResources(): readonly { id: string; quantity: number }[] {
    return this.state.stage.resourceCatalog.map((resource) => ({
      id: resource.id,
      quantity: totalQuantity(this.state, resource.id),
    }));
  }

  /**
   * Stock rows for Codex. `all` returns every catalog resource.
   * Quantity uses `totalQuantity`, so reservations are not added again.
   */
  queryStock(category: ResourceCategory | 'all' = 'all'): readonly ResourceStockView[] {
    return this.queryResources()
      .map((resource) => ({
        id: resource.id,
        title: resourceTitle(resource.id),
        category: resourceCategory(resource.id),
        quantity: resource.quantity,
      }))
      .filter((resource) => category === 'all' || resource.category === category);
  }

  queryVillageStats(): VillageStats {
    return queryVillageStats(this.state);
  }

  queryHappiness(): HappinessView {
    return queryHappiness(this.state);
  }

  queryHealth(residentId?: string): number | readonly { residentId: string; health: number }[] {
    if (residentId !== undefined) {
      return residentHealth(this.state, residentId);
    }

    return this.state.residents.map((resident) => ({
      residentId: resident.id,
      health: residentHealth(this.state, resident.id),
    }));
  }

  /** Living residents, hunger, and general labor. Presentation only. */
  queryVillage(): VillageStatus {
    let adults = 0;
    let children = 0;
    let elderly = 0;

    for (const resident of this.state.residents) {
      const stage = lifeStage(this.state, resident);

      if (stage === 'child') {
        children += 1;
      } else if (stage === 'elderly') {
        elderly += 1;
      } else {
        adults += 1;
      }
    }

    const assignedIds = new Set(
      this.state.labor.facilities.flatMap((facility) => [...facility.generalAssignedIds]),
    );
    const unassigned = availableGeneralIds(this.state).length;
    const hungry = this.queryFoodResidents().filter(
      (resident) => resident.status !== 'satiated',
    ).length;
    const producing = this.state.construction.facilities.filter(
      (facility) => queryProductionSite(this.state, facility.id)?.status === 'producing',
    ).length;
    const shortOrders = queryConstructionOrders(this.state).filter(
      (order) => order.status === 'short',
    ).length;
    const storageFull = this.state.economy.storage.filter((storage) => {
      const available = sharedAvailableVolume(this.state, storage.facilityId);
      if (available !== null) return available === 0;
      return (
        storage.slots.length > 0 &&
        storage.slots.every(
          (slot) =>
            inboundCapacity(this.state, storage.facilityId, slot.id)?.availableIncomingVolume === 0,
        )
      );
    }).length;

    return {
      population: this.state.residents.length,
      adults,
      children,
      elderly,
      hungry,
      assigned: assignedIds.size,
      unassigned,
      workable: assignedIds.size + unassigned,
      producing,
      shortOrders,
      storageFull,
    };
  }

  queryLabor(facilityId: string): LaborPanelSource {
    const labor = queryFacilityLabor(this.state, facilityId);

    if (labor === null) {
      return null;
    }

    const kind =
      this.state.construction.facilities.find((facility) => facility.id === facilityId)?.kind ?? '';

    return {
      facilityId,
      facilityKind: kind,
      generalTarget: labor.generalTarget,
      assignedIds: labor.generalAssignedIds,
      shortage: labor.shortage,
      availableCount: labor.availableGeneralCount,
      queue: queryLaborQueue(this.state)
        .filter((request) => request.facilityId === facilityId)
        .map((request) => ({ sequence: request.sequence, seats: request.seats })),
    };
  }

  setWorkerTarget(facilityId: string, targetCount: number): AppliedCommand {
    return this.apply(commitWorkerTarget(this.state, facilityId, targetCount));
  }

  storageReservationEnabled(): boolean {
    return (
      this.state.stage.stageId === 'dev-storage-reservation' ||
      this.state.stage.stageId === 'dev-forestry-scenario' ||
      this.state.stage.stageId === 'dev-logistics-lifecycle' ||
      this.state.stage.stageId === 'dev-forestry-roomy' ||
      this.state.stage.stageId === 'dev-work-schedule' ||
      this.state.stage.stageId === 'dev-housing-scenario' ||
      this.state.stage.stageId === 'dev-population-scenario' ||
      this.state.stage.stageId.startsWith('dev-seed-')
    );
  }

  queryStorageReservation(): {
    shared: { facilityId: string; capacityVolume: number; availableIncomingVolume: number }[];
    slots: readonly {
      slotId: string;
      resourceId: string | null;
      quantity: number;
      capacityVolume: number | null;
      storedVolume: number;
      reservedIncomingVolume: number;
      availableIncomingVolume: number | null;
    }[];
    hauls: readonly {
      residentId: string | null;
      phase: string;
      status: string;
      carrying: boolean;
      haulTaskId: string | null;
      queueSequence: number | null;
      resourceId: string | null;
      quantity: number | null;
      reservationId: string | null;
    }[];
  } {
    const slots = this.state.economy.storage.flatMap((facility) =>
      facility.slots.map((slot) => {
        const volume = inboundCapacity(this.state, facility.facilityId, slot.id);
        return {
          slotId: slot.id,
          resourceId: slot.resourceId,
          quantity: slot.quantity,
          capacityVolume:
            sharedCapacityVolume(this.state, facility.facilityId) === null
              ? slot.capacityVolume
              : null,
          storedVolume: volume?.storedVolume ?? 0,
          reservedIncomingVolume: volume?.reservedIncomingVolume ?? 0,
          availableIncomingVolume:
            sharedCapacityVolume(this.state, facility.facilityId) === null
              ? (volume?.availableIncomingVolume ?? 0)
              : null,
        };
      }),
    );
    const haulIds = [
      ...this.state.economy.inboundWaits.map((wait) => wait.haulTaskId),
      ...this.state.economy.inboundReservations.map((reservation) => reservation.haulTaskId),
    ];
    const hauls = [...new Set(haulIds)].map((haulTaskId) => {
      const reservation = this.state.economy.inboundReservations.find(
        (item) => item.haulTaskId === haulTaskId,
      );
      const wait = this.state.economy.inboundWaits.find((item) => item.haulTaskId === haulTaskId);
      const residentId =
        this.state.logistics.hauls.find((haul) => haul.id === haulTaskId)?.residentId ??
        this.state.logistics.activities.find((activity) => activity.id === haulTaskId)
          ?.residentId ??
        this.state.logistics.recoveryHauls.find((haul) => haul.id === haulTaskId)?.residentId ??
        this.state.forestry.tasks.find((task) => task.id === haulTaskId)?.residentId ??
        this.state.production.tasks.find((task) => task.id === haulTaskId)?.residentId ??
        this.state.agriculture.tasks.find((task) => task.haulTaskId === haulTaskId)?.residentId ??
        null;
      const carry =
        residentId === null
          ? undefined
          : (this.state.logistics.carries.find((item) => item.residentId === residentId) ??
            this.state.forestry.carries.find((item) => item.residentId === residentId));
      const status = carry
        ? 'Carrying'
        : reservation
          ? 'Inbound capacity reserved'
          : 'Waiting for storage';
      return {
        residentId,
        phase: wait ? 'queued' : 'reserved',
        status,
        carrying: carry !== undefined,
        haulTaskId,
        queueSequence: wait?.waitingSequence ?? null,
        resourceId: carry?.resourceId ?? reservation?.resourceId ?? wait?.resourceId ?? null,
        quantity: carry?.quantity ?? reservation?.quantity ?? wait?.quantity ?? null,
        reservationId: reservation?.reservationId ?? null,
      };
    });
    const shared = this.state.economy.storage.flatMap(({ facilityId }) => {
      const capacityVolume = sharedCapacityVolume(this.state, facilityId);
      return capacityVolume === null
        ? []
        : [
            {
              facilityId,
              capacityVolume,
              availableIncomingVolume: sharedAvailableVolume(this.state, facilityId) ?? 0,
            },
          ];
    });
    return { slots, hauls, shared };
  }

  freeOneStoredUnit(): boolean {
    for (const facility of this.state.economy.storage) {
      for (const slot of facility.slots) {
        if (slot.quantity <= 0 || slot.resourceId === null) {
          continue;
        }

        const freed = consumeStored(this.state, {
          facilityId: facility.facilityId,
          slotId: slot.id,
          resourceId: slot.resourceId,
          quantity: 1,
        });

        if (freed.ok) {
          this.state = freed.state;
          return true;
        }
      }
    }

    return false;
  }

  queryGatherSources(): readonly { id: string; resourceId: string; quantity: number }[] {
    return this.state.logistics.sources.map((source) => ({
      id: source.id,
      resourceId: source.resourceId,
      quantity: source.quantity,
    }));
  }

  queryCarries(): readonly { residentId: string; resourceId: string; quantity: number }[] {
    return [
      ...this.state.logistics.carries.map((carry) => ({
        residentId: carry.residentId,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
      })),
      ...this.state.constructionProgress.carries.map((carry) => ({
        residentId: carry.residentId,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
      })),
      ...this.state.production.carries.map((carry) => ({
        residentId: carry.residentId,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
      })),
      ...this.state.agriculture.carries.map((carry) => ({
        residentId: carry.residentId,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
      })),
      ...this.state.forestry.carries.map((carry) => ({
        residentId: carry.residentId,
        resourceId: carry.resourceId,
        quantity: carry.quantity,
      })),
    ];
  }

  queryProduction(facilityId: string): ProductionSiteView | null {
    return queryProductionSite(this.state, facilityId);
  }

  queryFood(residentId: string): FoodResidentView | null {
    return queryFoodResident(this.state, residentId);
  }

  queryFoodResidents(): readonly FoodResidentView[] {
    return this.state.food.residents
      .map((food) => queryFoodResident(this.state, food.residentId))
      .filter((view): view is FoodResidentView => view !== null);
  }

  queryDeceasedResidents(): readonly DeceasedResidentView[] {
    return queryDeceased(this.state);
  }

  hasCrops(): boolean {
    return this.state.stage.cropCatalog.length > 0;
  }

  queryCropId(): string | null {
    return this.state.stage.cropCatalog[0]?.cropId ?? null;
  }

  queryCrop(): {
    cropId: string;
    resourceId: string;
    growthGameMinutes: number;
    yieldQuantity: number;
  } | null {
    return this.state.stage.cropCatalog[0] ?? null;
  }

  /** True when the current crop command would be accepted. The check is the command itself. */
  canSowAgriculture(plotId: string): boolean {
    const cropId = this.queryCropId();
    return cropId !== null && sowCrop(this.state, { plotId, cropId }).ok;
  }

  /** True when the harvest command would be accepted. The check is the command itself. */
  canHarvestAgriculture(plotId: string): boolean {
    return harvestCrop(this.state, plotId).ok;
  }

  queryAgriculturePlots(): readonly PlotView[] {
    return queryPlots(this.state);
  }

  queryAgricultureAt(x: number, y: number): AgricultureCellView {
    return queryAgricultureCell(this.state, x, y);
  }

  registerAgriculturePlot(x: number, y: number): { ok: boolean; reason?: string } {
    let serial = this.state.agriculture.plots.length + 1;
    while (this.state.agriculture.plots.some((p) => p.id === 'plot-' + serial)) serial++;
    const plotId = 'plot-' + serial;
    const applied = this.apply(registerPlot(this.state, { plotId, x, y }));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  sowAgriculture(plotId: string, cropId?: string): { ok: boolean; reason?: string } {
    const chosen = cropId ?? this.queryCropId();

    if (chosen === null || this.state.stage.cropCatalog.every((crop) => crop.cropId !== chosen)) {
      return { ok: false, reason: 'crops-disabled' };
    }

    const applied = this.apply(sowCrop(this.state, { plotId, cropId: chosen, repeat: true }));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  stopResowing(plotId: string) {
    return this.apply(stopResowing(this.state, plotId)).ok;
  }

  harvestAgriculture(plotId: string): { ok: boolean; reason?: string } {
    const applied = this.apply(harvestCrop(this.state, plotId));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  hasTrees(): boolean {
    return this.state.stage.treeCatalog.length > 0;
  }

  queryTreeCatalog(): readonly TreeDefinition[] {
    return this.state.stage.treeCatalog;
  }

  queryForestryTrees(): readonly TreeView[] {
    return queryTrees(this.state);
  }

  queryPlantReservations(): readonly {
    taskId: string;
    x: number;
    y: number;
    speciesId: string | null;
  }[] {
    return [
      ...listPlantReservations(this.state),
      ...(this.state.nursery?.tasks ?? [])
        .filter((t) => t.purpose === 'plant')
        .map((t) => ({ taskId: t.id, x: t.x, y: t.y, speciesId: t.speciesId })),
    ];
  }

  queryRecoveries(): readonly {
    id: string;
    x: number;
    y: number;
    resourceId: string;
    quantity: number;
  }[] {
    return this.state.economy.recoveries.map((goods) => ({
      id: goods.id,
      x: goods.x,
      y: goods.y,
      resourceId: goods.resourceId,
      quantity: goods.quantity,
    }));
  }

  queryForestryPiles(): readonly {
    id: string;
    x: number;
    y: number;
    resourceId: string;
    quantity: number;
  }[] {
    return queryForestryYields(this.state);
  }

  queryForestryAt(x: number, y: number): ForestryCellView {
    return queryForestryCell(this.state, x, y);
  }

  canPlantForestry(x: number, y: number, speciesId: string): boolean {
    return this.plantCommand(x, y, speciesId).ok;
  }
  private plantCommand(x: number, y: number, speciesId: string): CommandResult {
    const state = this.state;
    if (!state.nursery?.pots.length) return plantTree(state, { x, y, speciesId });
    const pot = state.nursery.pots.find(
      (p) =>
        p.speciesId === speciesId &&
        p.phase === 'ready' &&
        !state.nursery?.tasks.some((t) => t.potId === p.id),
    );
    if (!pot) return { ok: false, state, reason: 'invalid-cell' };
    return plantSeedling(state, pot.id, x, y);
  }

  canFellForestry(treeId: string): boolean {
    return fellTree(this.state, treeId).ok;
  }

  canPickForestry(treeId: string): boolean {
    return pickFruit(this.state, treeId).ok;
  }

  plantForestry(x: number, y: number, speciesId: string): { ok: boolean; reason?: string } {
    const applied = this.apply(this.plantCommand(x, y, speciesId));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  fellForestry(treeId: string): { ok: boolean; reason?: string } {
    const applied = this.apply(fellTree(this.state, treeId));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  pickForestry(treeId: string): { ok: boolean; reason?: string } {
    const applied = this.apply(pickFruit(this.state, treeId));
    return applied.ok ? { ok: true } : { ok: false, reason: applied.reason };
  }

  queryProductionGoods(): readonly {
    facilityId: string;
    resourceId: string;
    quantity: number;
    role: 'input' | 'output';
  }[] {
    return [
      ...this.state.production.inputStock.map((stock) => ({
        facilityId: stock.facilityId,
        resourceId: stock.resourceId,
        quantity: stock.quantity,
        role: 'input' as const,
      })),
      ...this.state.production.outputBuffer.map((stock) => ({
        facilityId: stock.facilityId,
        resourceId: stock.resourceId,
        quantity: stock.quantity,
        role: 'output' as const,
      })),
    ];
  }

  queryConstructionOrders(): readonly ConstructionOrderView[] {
    return queryConstructionOrders(this.state);
  }

  querySiteGoods(): readonly { orderId: string; resourceId: string; quantity: number }[] {
    return this.state.constructionProgress.siteStock.map((stock) => ({
      orderId: stock.orderId,
      resourceId: stock.resourceId,
      quantity: stock.quantity,
    }));
  }

  queryPlacementKind(): string {
    return this.state.stage.constructionCatalog[0]?.facilityKind ?? PLAYER_FACILITY_KIND;
  }

  queryStoredSlots(): readonly {
    facilityId: string;
    slotId: string;
    resourceId: string | null;
    quantity: number;
  }[] {
    return this.state.economy.storage.flatMap((facility) =>
      facility.slots.map((slot) => ({
        facilityId: facility.facilityId,
        slotId: slot.id,
        resourceId: slot.resourceId,
        quantity: slot.quantity,
      })),
    );
  }

  previewFacility(request: FacilityPlacementRequest): FacilityCheck {
    const check = canBuildFacility(this.state, request);
    if (
      check.ok &&
      check.cells.some((c) => this.state.agriculture.plots.some((p) => p.x === c.x && p.y === c.y))
    )
      return { ok: false, reason: 'occupied', cells: check.cells };
    return check;
  }

  previewRoad(cell: GridCoord): RoadCheck {
    if (this.state.agriculture.plots.some((p) => p.x === cell.x && p.y === cell.y))
      return { ok: false, reason: 'occupied', cell };
    return canPlaceRoad(this.state, cell);
  }

  placeFacility(request: FacilityPlacementRequest): CommandResult {
    const check = this.previewFacility(request);
    if (!check.ok) return { ok: false, state: this.state, reason: check.reason };
    const result = placeFacility(this.state, request);
    this.state = result.state;
    return result;
  }

  placeRoad(cell: GridCoord): CommandResult {
    const check = this.previewRoad(cell);
    if (!check.ok) return { ok: false, state: this.state, reason: check.reason };
    if (this.state.stage.facilityCatalog.some((f) => f.kind === 'road'))
      return this.placeFacility({ kind: 'road', anchor: cell, rotation: 0 });
    const result = placeRoad(this.state, cell);
    this.state = result.state;
    return result;
  }

  setDestination(residentId: string, cell: GridCoord): CommandResult {
    const result = playerSetDestination(this.state, residentId, cell);
    this.state = result.state;
    return result;
  }

  onFrame(nowMs: number, visible: boolean, stopAt?: { day: number; minuteOfDay: number }): boolean {
    if (!visible) {
      this.acceptingTime = false;
      this.baselineMs = null;
      return false;
    }

    if (!Number.isFinite(nowMs)) {
      return false;
    }

    this.acceptingTime = true;
    const sample = nextClockSample(this.baselineMs, nowMs, true);
    this.baselineMs = sample.baselineMs;

    if (sample.deltaMs === null) {
      return false;
    }

    let deltaMs = sample.deltaMs;
    let reachedStop = false;

    if (stopAt) {
      const cap = realMsUntilClock(this.state, stopAt.day, stopAt.minuteOfDay);

      if (cap !== null && deltaMs >= cap) {
        deltaMs = cap;
        reachedStop = true;
      }
    }

    this.applyAdvance(deltaMs);
    return reachedStop;
  }

  readState(): GameState {
    return this.state;
  }

  /** Replaces the session with the state returned by a core command. */
  replaceState(state: GameState): void {
    this.state = state;
  }

  /**
   * One core advance of one game minute, then the previous pause flag.
   * The clock step is one advance, so a haul phase is not collapsed inside the step.
   */
  stepOneGameMinute(nowMs: number): void {
    this.flush(nowMs);
    const wasPaused = this.state.time.paused;

    if (wasPaused) {
      this.state = resume(this.state).state;
    }

    const deltaMs = 41.66666666666667 / playbackRate(this.state);
    this.applyAdvance(deltaMs);

    if (wasPaused) {
      this.state = pause(this.state).state;
    }

    this.baselineMs = Number.isFinite(nowMs) ? nowMs : null;
  }

  pause(nowMs: number): void {
    this.flush(nowMs);
    this.state = pause(this.state).state;
  }

  resume(nowMs: number): void {
    this.state = resume(this.state).state;
    this.baselineMs = this.acceptingTime && Number.isFinite(nowMs) ? nowMs : null;
  }

  setSpeed(nowMs: number, speed: number): CommandResult {
    this.flush(nowMs);
    const result = setSpeed(this.state, speed);

    if (night(this.state) && result.ok) {
      return { ok: false, state: this.state, reason: 'invalid-speed' };
    }

    this.state = result.state;
    return result;
  }

  private flush(nowMs: number): void {
    if (!this.acceptingTime || !Number.isFinite(nowMs) || this.baselineMs === null) {
      return;
    }

    const deltaMs = nowMs - this.baselineMs;
    this.baselineMs = nowMs;

    if (Number.isFinite(deltaMs) && deltaMs >= 0) {
      this.applyAdvance(deltaMs);
    }
  }

  private apply(result: CommandResult): AppliedCommand {
    const changed = result.state !== this.state;
    this.state = result.state;
    return { ...result, changed };
  }

  private applyAdvance(deltaMs: number): void {
    if (this.scenarioAdvance) {
      this.state = this.scenarioAdvance(this.state, deltaMs);
      return;
    }

    const result = advancePlayback(this.state, deltaMs);
    if (result.ok) this.state = result.state;
  }
}
