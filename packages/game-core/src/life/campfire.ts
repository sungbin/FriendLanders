import type { GameState } from '../time/types';
import type { Resident } from '../resident/types';
import type { GridCoord } from '../world/types';
import { isWalkable } from '../world/query';
import { setDestination } from '../resident/commands';
import { findPath } from '../resident/path';
import { unclaimedStock, withdraw } from '../logistics/supply';
import { setIntake } from '../food/progress';
import { dayPhase } from '../labor/schedule';
import { stopAt } from '../resident/move';
import { recordGrillFish } from '../campaign/progress';

type Seat = { id: string; cell: GridCoord };
export type Campfire = {
  id: string;
  on: boolean;
  grill: boolean;
  litDay?: number;
  mealDay?: number;
  diner?: string;
  seats: Seat[];
};
export const CAMPFIRE_START = 19 * 60;
export function fireHours(s: GameState) {
  const m = s.time.minuteOfDay;
  return m >= CAMPFIRE_START && m < s.stage.sleepStartMinute && dayPhase(s.stage, m) === 'rest';
}
export function fireLit(s: GameState, f: Campfire) {
  return f.on && fireHours(s) && f.litDay === s.time.day;
}
function save(s: GameState, f: Campfire): GameState {
  return { ...s, campfires: [...(s.campfires ?? []).filter((x) => x.id !== f.id), f] };
}
export function toggleFire(s: GameState, id: string, key: 'on' | 'grill') {
  if (!s.construction.facilities.some((x) => x.id === id && x.kind === 'campfire')) return s;
  const f: Campfire = s.campfires?.find((x) => x.id === id) ?? {
    id,
    on: false,
    grill: false,
    seats: [],
  };
  return cleanFires(save(s, { ...f, [key]: !f[key] }));
}
function same(a: GridCoord, b: GridCoord) {
  return a.x === b.x && a.y === b.y;
}
export function cleanFires(s: GameState): GameState {
  if (!s.campfires?.length) return s;
  let result = s;
  for (const f of s.campfires) {
    const exists = s.construction.facilities.some((x) => x.id === f.id && x.kind === 'campfire');
    const seats = f.seats.filter((seat) => {
      const r = s.residents.find((x) => x.id === seat.id);
      if (!r || s.food.tasks.some((t) => t.residentId === seat.id)) return false;
      const target = r.path.at(-1) ?? r.nextCell ?? r.cell;
      if (!same(target, seat.cell)) return false;
      if (exists && f.on && fireHours(s) && isWalkable(s, seat.cell)) return true;
      if (r.status === 'moving')
        result = {
          ...result,
          residents: result.residents.map((x) =>
            x.id === r.id ? stopAt(x, x.cell.x, x.cell.y) : x,
          ),
        };
      return false;
    });
    if (!exists)
      result = { ...result, campfires: result.campfires?.filter((x) => x.id !== f.id) ?? [] };
    else if (seats.length !== f.seats.length) result = save(result, { ...f, seats });
  }
  return result;
}
function supply(s: GameState, resource: string) {
  return s.construction.facilities.find((x) => unclaimedStock(s, x.id, resource) > 0);
}
function arrive(s: GameState, f: Campfire, r: Resident): GameState {
  const day = s.time.day;
  if (f.litDay !== day) {
    const wood = supply(s, 'wood');
    const paid = wood && withdraw(s, wood.id, 'wood', 1);
    if (!paid) return save(s, { ...f, seats: [] });
    f = { ...f, litDay: day };
    s = save(paid, f);
  }
  if (!f.grill || f.mealDay === day) return s;
  const food = s.food.residents.find((x) => x.residentId === r.id);
  const fish = supply(s, 'fish');
  const cooked = fish && withdraw(s, fish.id, 'fish', 1);
  if (!cooked) return s;
  const now = (day - 1) * s.stage.ticksPerDay + s.time.minuteOfDay;
  return recordGrillFish(
    save(food ? setIntake(cooked, r.id, now, Math.max(food.hungryAt, now + 240)) : cooked, {
      ...f,
      mealDay: day,
      diner: r.id,
    }),
  );
}
export function visitFire(s: GameState, r: Resident): GameState | null {
  if (!s.campfires?.length || !fireHours(s)) return null;
  const own = s.campfires.find((f) => f.seats.some((a) => a.id === r.id));
  if (own) return r.status === 'moving' ? s : arrive(s, own, r);
  if (r.status !== 'idle') return null;
  for (const f of s.campfires) {
    if (!f.on || f.seats.length >= 2 || (!fireLit(s, f) && !supply(s, 'wood'))) continue;
    const center = s.construction.facilities.find((x) => x.id === f.id)?.anchor;
    if (!center) continue;
    const { x, y } = center;
    for (const cell of [
      { x: x - 1, y },
      { x: x + 1, y },
      { x, y: y + 1 },
      { x, y: y - 1 },
    ]) {
      if (!isWalkable(s, cell) || s.campfires.some((a) => a.seats.some((b) => same(b.cell, cell))))
        continue;
      if (!same(cell, r.cell) && !findPath(s, r.cell, cell)) continue;
      const move = setDestination(s, r.id, cell);
      if (!move.ok) continue;
      const next = { ...f, seats: [...f.seats, { id: r.id, cell }] };
      const reserved = save(move.state, next);
      return same(cell, r.cell) ? arrive(reserved, next, r) : reserved;
    }
  }
  return null;
}
