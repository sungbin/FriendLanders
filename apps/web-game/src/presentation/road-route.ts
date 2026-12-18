export type RouteCell = { x: number; y: number };

/**
 * A road from the press to the release.
 * An open elbow is kept. If that corner is blocked, the other elbow is used.
 * If both are blocked, a shortest walk around the obstacle is used.
 * `open` must reject cells outside the map.
 */
export function roadRoute(
  start: RouteCell,
  end: RouteCell,
  open: (cell: RouteCell) => boolean,
): RouteCell[] {
  if (!open(start)) return [];
  if (start.x === end.x && start.y === end.y) return [{ x: start.x, y: start.y }];

  const longerX = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  const preferred = elbow(start, end, longerX);
  if (preferred.every(open)) return preferred;
  const alternate = elbow(start, end, !longerX);
  if (alternate.every(open)) return alternate;
  return search(start, end, open);
}

function elbow(start: RouteCell, end: RouteCell, alongXFirst: boolean): RouteCell[] {
  const list = [{ x: start.x, y: start.y }];
  let x = start.x;
  let y = start.y;
  while (x !== end.x || y !== end.y) {
    if ((alongXFirst && x !== end.x) || y === end.y) x += Math.sign(end.x - x);
    else y += Math.sign(end.y - y);
    list.push({ x, y });
  }
  return list;
}

function search(start: RouteCell, end: RouteCell, open: (cell: RouteCell) => boolean): RouteCell[] {
  const key = (cell: RouteCell) => cell.x + ',' + cell.y;
  const queue = [start];
  const previous = new Map<string, RouteCell | null>();
  previous.set(key(start), null);
  let closest = start;
  let closestDistance = Math.abs(end.x - start.x) + Math.abs(end.y - start.y);
  const steps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index]!;
    if (current.x === end.x && current.y === end.y) {
      closest = current;
      break;
    }

    for (const [dx, dy] of steps) {
      const next = { x: current.x + dx, y: current.y + dy };
      const id = key(next);
      if (previous.has(id) || !open(next)) continue;
      previous.set(id, current);
      queue.push(next);
      const distance = Math.abs(end.x - next.x) + Math.abs(end.y - next.y);
      if (distance < closestDistance) {
        closest = next;
        closestDistance = distance;
      }
    }
  }

  const path: RouteCell[] = [];
  let cursor: RouteCell | null = closest;
  while (cursor) {
    path.push(cursor);
    cursor = previous.get(key(cursor)) ?? null;
  }
  path.reverse();
  return path;
}
