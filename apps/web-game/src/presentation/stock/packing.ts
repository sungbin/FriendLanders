import { townCapacity } from '../../application/storage-settings';
import type { StockLine } from './building-stock';

export const goods = ['wood', 'stone', 'plank', 'carrot', 'wheat', 'apple'] as const;
export type Good = (typeof goods)[number];
export type Layer = { id: Good; count: number }[];
export const sockets = [
  'stored-log',
  'stored-plank',
  'stored-stone',
  'stored-wheat',
  'stored-carrot',
  'stored-apple',
];
export const models: Record<Good, string> = {
  wood: 'log-stack',
  plank: 'plank-stack',
  stone: 'stone-stack',
  carrot: 'carrot-crate',
  wheat: 'wheat-stack',
  apple: 'apple-crate',
};

export const tierCount = 4;
export const bayCount = sockets.length;

// A compact projection of physical inventory. Never count incoming reservations here.
export function pack(
  lines: readonly Pick<StockLine, 'resourceId' | 'quantity' | 'role' | 'storedVolume'>[],
  capacity = townCapacity,
  bays = bayCount,
) {
  if (!Number.isSafeInteger(capacity) || capacity <= 0) return [];
  const layerCount = Math.min(capacity, bays * tierCount);
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (line.role !== 'stored' || !(line.quantity > 0)) continue;
    const id = line.resourceId === 'food' ? 'wheat' : line.resourceId;
    totals.set(id, (totals.get(id) ?? 0) + (line.storedVolume ?? line.quantity));
  }
  const layers: Layer[] = [];
  // Split by cumulative boundaries, so a remainder never becomes a seventh bay.
  let used = 0,
    end = 0;
  for (const id of goods) {
    let remaining = totals.get(id) ?? 0;
    while (remaining > 0 && used < capacity) {
      if (used === end) {
        layers.push([]);
        end = Math.floor((capacity * layers.length) / layerCount);
      }
      const count = Math.min(end - used, remaining);
      layers[layers.length - 1]!.push({ id, count });
      remaining -= count;
      used += count;
    }
  }
  return layers;
}
export function visible(layer: Layer) {
  return [...layer]
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
    .sort((a, b) => goods.indexOf(a.id) - goods.indexOf(b.id))
    .map((x) => x.id);
}
