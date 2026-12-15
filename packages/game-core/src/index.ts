export { consumeStored, storeResource } from './economy/commands';
export { createStorageSlots } from './economy/create-economy';
export { availableForNewSupply, storedQuantity, totalQuantity } from './economy/query';
export type {
  EconomyRejection,
  EconomyState,
  InitialStorageStock,
  ResourceDefinition,
  ResourceReservation,
  StockChange,
  StorageFacilityDefinition,
  StorageFacilityState,
  StorageSlotState,
} from './economy/types';
export { placeFacility, placeRoad } from './construction/commands';
export { setDestination } from './resident/commands';
export { queryResidents } from './resident/query';
export type { ResidentView } from './resident/query';
export type {
  MovementRejection,
  Resident,
  ResidentDefinition,
  ResidentStatus,
} from './resident/types';
export { canBuildFacility } from './construction/facility';
export { canPlaceRoad } from './construction/road';
export type {
  ConstructionOrder,
  ConstructionState,
  FacilityCheck,
  FacilityDefinition,
  FacilityInstance,
  FacilityPlacementRequest,
  InitialFacilityPlacement,
  PlacementRejection,
  Road,
  RoadCheck,
} from './construction/types';
export { advance } from './time/advance';
export { pause, resume, setSpeed } from './time/commands';
export { createPlay } from './time/create-play';
export { formatClock, queryTime } from './time/query';
export { MVP_STAGE } from './time/stage';
export type {
  AdvanceResult,
  CommandFailure,
  CommandResult,
  GameState,
  StageDefinition,
  TimeBoundary,
  TimeBoundaryKind,
  TimeState,
  TimeView,
} from './time/types';
export { footprintCells, inspectCell, rotateOffset } from './world/grid';
export { PLAYER_FACILITY_KIND } from './world/mvp-world';
export { isWalkable, queryWorld } from './world/query';
export type { CellView, WorldView } from './world/query';
export type {
  CellInspection,
  GridCoord,
  NaturalElement,
  Rotation,
  TerrainCell,
  WorldDefinition,
  WorldState,
} from './world/types';
