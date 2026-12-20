type Point = [number, number, number];
type Socket = { object: string; socket: string };
type Binding = { object: string; sockets: string[] };
type Motion = {
  from: Point;
  to?: Point;
  via?: Point[];
  face: Point | Socket;
  clip: string;
  cycles?: number;
};
export type DetailScene = {
  camera: { target: Point; radius: number; alpha: number; beta: number };
  objects: { id: string; model: string; at: Point | Socket; scale?: number }[];
  timeline: { id: string; name: string; seconds: number; motions: Record<string, Motion> }[];
  transfers: { id: string; at: number; target: Binding }[];
};
export function duration(plan: DetailScene) {
  return plan.timeline.reduce((sum, cut) => sum + cut.seconds, 0);
}
export function validate(plan: DetailScene) {
  const ids = new Set<string>();
  for (const obj of plan.objects) {
    if (ids.has(obj.id)) throw Error('Duplicate object ' + obj.id);
    ids.add(obj.id);
  }
  function check(id: string) {
    if (!ids.has(id)) throw Error('Unknown object ' + id);
  }
  for (const { at } of plan.objects) if (!Array.isArray(at)) check(at.object);
  if (!plan.timeline.length) throw Error('Missing duration');
  for (const cut of plan.timeline) {
    if (!Number.isFinite(cut.seconds) || cut.seconds <= 0) throw Error('Invalid duration');
    for (const [id, m] of Object.entries(cut.motions)) {
      check(id);
      if (!Array.isArray(m.face)) check(m.face.object);
    }
  }
  let last = 0;
  for (const { id, at, target } of plan.transfers) {
    check(id);
    check(target.object);
    if (!Number.isFinite(at) || at < last || at > duration(plan) || !target.sockets.length)
      throw Error('Invalid transfer');
    last = at;
  }
}
export function sample(plan: DetailScene, time: number) {
  const t = Math.max(0, Math.min(duration(plan), time));
  let index = 0,
    start = 0;
  while (index < plan.timeline.length - 1 && start + plan.timeline[index]!.seconds <= t) {
    start += plan.timeline[index++]!.seconds;
  }
  const attached = new Map<string, Binding>();
  for (const move of plan.transfers) {
    if (move.at > t) break;
    attached.set(move.id, move.target);
  }
  const cut = plan.timeline[index]!;
  return { index, start, cut, progress: (t - start) / cut.seconds, attached };
}
export function loopTime(t: number, delta: number, start: number, end: number) {
  const span = end - start;
  if (!(span > 0)) throw Error('Invalid loop duration');
  return start + ((((t - start + delta) % span) + span) % span);
}
