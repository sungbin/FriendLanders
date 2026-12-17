export type GridCoord = {
  x: number;
  y: number;
};

/** Clockwise degrees around the anchor. The anchor cell itself does not move. */
export type Rotation = 0 | 90 | 180 | 270;

export type TerrainCell = {
  buildable: boolean;
  walkable: boolean;
  /** Display label from the stage. Placement uses the flags, not this label. */
  kind: string;
};

export type NaturalElement = {
  id: string;
  x: number;
  y: number;
  /** Stage-provided label. No behavior is defined for it. */
  kind: string;
};

export type WorldDefinition = {
  width: number;
  height: number;
  cellSize: number;
  terrain: readonly TerrainCell[];
  naturalElements: readonly NaturalElement[];
};

export type WorldState = {
  width: number;
  height: number;
  cellSize: number;
  terrain: readonly TerrainCell[];
  naturalElements: readonly NaturalElement[];
};

export type CellInspection = {
  inBounds: boolean;
  buildable: boolean;
  walkable: boolean;
  occupied: boolean;
  terrainKind: string;
  naturalElementIds: readonly string[];
};
