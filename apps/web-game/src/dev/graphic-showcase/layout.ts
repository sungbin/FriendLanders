export type LayoutKind = 'grid' | 'stages' | 'scenes';

export type LayoutSpec = {
  kind: LayoutKind;
  cols: number;
  rows: number;
  dx: number;
  dz: number;
  tile: number;
};

export type Cell = { x: number; z: number; col: number; row: number };

/** Place every item of the selected group on a centered grid. */
export function placeCells(count: number, spec: LayoutSpec): Cell[] {
  const cols = Math.max(1, spec.cols);
  return Array.from({ length: count }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const rowCount = Math.min(cols, count - row * cols);
    return {
      col,
      row,
      x: (col - (rowCount - 1) / 2) * spec.dx,
      z: ((spec.rows - 1) / 2 - row) * spec.dz,
    };
  });
}

/** Orthographic half-height that keeps every station in view. */
export function fitTop(
  cells: readonly Cell[],
  spec: LayoutSpec,
  width: number,
  height: number,
  zoom: number,
): number {
  if (cells.length === 0 || width <= 0 || height <= 0) return 3.04 / zoom;
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const cell of cells) {
    minX = Math.min(minX, cell.x - spec.tile / 2);
    maxX = Math.max(maxX, cell.x + spec.tile / 2);
    minZ = Math.min(minZ, cell.z - spec.tile / 2);
    maxZ = Math.max(maxZ, cell.z + spec.tile / 2);
  }
  const spanX = Math.max(2.4, maxX - minX + 0.55);
  const spanZ = Math.max(2.4, maxZ - minZ + 1.35);
  const top = Math.max(spanZ * 0.5, (spanX * height) / width / 2 + 0.12);
  return top / zoom;
}
