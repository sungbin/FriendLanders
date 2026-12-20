import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const manual = () => ({ verdict: 'NOT_RUN', actual: '실제 모델의 화면 검수 대기', evidence: [] });
export function runSampledWorld(core, plan, checks) {
  assert(
    Number.isSafeInteger(plan.steps) &&
      plan.steps > 0 &&
      Number.isFinite(plan.stepMs) &&
      plan.stepMs > 0,
    'Invalid sampling interval',
  );
  for (const rule of checks)
    if (rule.kind !== 'MANUAL')
      assert(
        rule.kind === 'WORLD_CHECK' &&
          Object.hasOwn(plan.checks, rule.checkId) &&
          typeof plan.checks[rule.checkId] === 'function',
        'Unknown check ' + rule.checkId,
      );
  let state = core.createPlay(plan.createStage(), { playId: plan.id });
  if (plan.setup) state = plan.setup(state);
  const samples = [];
  const events = [];
  for (let i = 0; i <= plan.steps; i++) {
    if (i) {
      const traced = plan.traceProduction
        ? core.advanceWithProductionTrace(state, plan.stepMs)
        : null;
      if (traced) for (const event of traced.events) events.push({ ...event, step: i });
      const step = traced?.result ?? core.advance(state, plan.stepMs);
      if (!step.ok) throw Error(step.reason);
      state = step.state;
    }
    samples.push(structuredClone(plan.sample(state)));
  }
  return checks.map((r) => {
    if (r.kind === 'MANUAL') return { assertionId: r.id, ...manual() };
    const { pass, actual } = plan.checks[r.checkId](
      structuredClone(samples),
      structuredClone(events),
    );
    assert(
      typeof pass === 'boolean' && typeof actual === 'string' && actual.length,
      'Invalid outcome ' + r.checkId,
    );
    return {
      assertionId: r.id,
      verdict: pass ? 'PASS' : 'FAIL',
      actual,
      evidence: [
        plan.id +
          ' v' +
          plan.version +
          ' / ' +
          r.checkId +
          ' · ' +
          plan.steps +
          ' × ' +
          plan.stepMs +
          'ms',
      ],
    };
  });
}
export async function checkWorld(seed, checks, read) {
  const file = seed.world.module;

  read(file);
  const { createServer } = await import(
    pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
  );
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { 'game-core': path.resolve('packages/game-core/src/index.ts') } },
  });
  try {
    const h = '/apps/web-game/src/dev/harness/';
    const plan = (await vite.ssrLoadModule('/' + file))[seed.world.export];
    assert.equal(plan.id, seed.id);
    assert.equal(plan.version, seed.version);
    const core = await vite.ssrLoadModule('/packages/game-core/src/index.ts');
    if (typeof plan.sample === 'function') return runSampledWorld(core, plan, checks);
    const { compileWorld } = await vite.ssrLoadModule(h + 'blueprint.ts');
    const { createRunner } = await vite.ssrLoadModule(h + 'runner.ts');
    const original = compileWorld(plan);
    const runner = createRunner(original);
    let state = original.setup(
      core.pause(core.createPlay(original.createStage(), { playId: seed.id })).state,
    );
    const samples = [];
    function observe() {
      runner.noteState(state);
      const view = core.queryWorld(state);
      samples.push({
        minute: state.time.minuteOfDay,
        cells: state.residents.map((r) => ({
          ...r.cell,
          id: r.id,
          walkable: view.cells[r.cell.y * view.width + r.cell.x]?.walkable === true,
        })),
      });
    }
    observe();
    state = core.resume(state).state;
    for (let i = 0; i < original.timeoutGameMinutes && runner.view().status === 'RUNNING'; i++) {
      const step = core.advance(
        state,
        (1000 * state.stage.realSecondsPerDay) / state.stage.ticksPerDay,
      );
      if (!step.ok) throw Error(step.reason);
      state = step.state;
      observe();
    }
    const view = runner.view();
    console.log('Legacy runner', view.status, view.results.length, 'checks');
    return checks.map((r) => {
      if (r.kind === 'MANUAL') return { assertionId: r.id, ...manual() };
      if (r.kind === 'WORLD_CHECK') {
        const a = view.results.find((x) => x.id === r.checkId);
        assert(a, 'Unknown check ' + r.checkId);
        const verdict = ['PASS', 'FAIL', 'BLOCKED', 'TIMEOUT', 'UNOBSERVABLE'].includes(a.status)
          ? a.status
          : 'UNOBSERVABLE';
        return {
          assertionId: r.id,
          verdict,
          actual: a.actual || a.reason || a.status,
          evidence: [
            'Day ' +
              a.observedClock?.day +
              ', minute ' +
              a.observedClock?.minuteOfDay +
              ' · ' +
              a.entityIds.join(', '),
          ],
        };
      }
      assert.equal(r.kind, 'WALKABLE_SAMPLES');
      const observed = samples.map((s) => s.cells.find((x) => x.id === r.residentId));
      assert(observed.every(Boolean), 'Unknown resident');
      const bad = observed.filter((x) => !x.walkable);
      const route = observed.map((p) => p.x + ',' + p.y).filter((p, i, a) => p !== a[i - 1]);
      return {
        assertionId: r.id,
        verdict: bad.length ? 'FAIL' : view.status === 'PASS' ? 'PASS' : 'UNOBSERVABLE',
        actual: observed.length + ' samples, ' + bad.length + ' blocked',
        evidence: [
          'minute ' + samples[0].minute + '–' + samples.at(-1).minute + ' · ' + route.join(' → '),
        ],
      };
    });
  } finally {
    await vite.close();
  }
}
export function checkScene(seed, checks, read) {
  const { objects, timeline, transfers } = seed.scene;
  const models = new Map(
    objects.map((o) => {
      const bytes = read('assets/exported/' + o.model + '.glb');
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
      assert.equal(bytes.readUInt32LE(8), bytes.length);
      const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
      return [
        o.id,
        {
          nodes: new Set(g.nodes.map((n) => n.name)),
          clips: (g.animations ?? []).map((a) => a.name.split(/[|:/]/).pop()),
        },
      ];
    }),
  );
  function checkAnchor(at) {
    if (at?.object)
      assert(models.get(at.object)?.nodes.has(at.socket), 'Missing socket ' + at.socket);
  }
  for (const obj of objects) checkAnchor(obj.at);
  for (const cut of timeline)
    for (const [actor, m] of Object.entries(cut.motions)) {
      assert(models.get(actor).clips.includes(m.clip), m.clip);
      for (const at of [m.from, m.to, m.face, ...(m.via ?? [])]) checkAnchor(at);
    }
  for (const e of transfers)
    for (const key of e.target.sockets) assert(models.get(e.target.object).nodes.has(key), key);
  return checks.map((r) => {
    if (r.kind === 'MANUAL') return { assertionId: r.id, ...manual() };
    assert.equal(r.kind, 'SCENE_BINDING');
    const i = timeline.findIndex((c) => c.id === r.cutId);
    const start = timeline.slice(0, i).reduce((n, c) => n + c.seconds, 0);
    const end = start + timeline[i].seconds;
    const events = transfers.filter((e) => e.id === r.propId);
    const times = [start, ...events.filter((e) => e.at > start && e.at < end).map((e) => e.at)];
    const at = objects.find((o) => o.id === r.propId).at;
    const initial = at.object ? { object: at.object, sockets: [at.socket] } : undefined;
    const bindings = times.map((t) => events.findLast((e) => e.at <= t)?.target ?? initial);
    const ok = bindings.every(
      (b) =>
        b?.object === r.actorId &&
        b.sockets.length === r.sockets.length &&
        r.sockets.every((k) => b.sockets.includes(k)),
    );
    return {
      assertionId: r.id,
      verdict: ok ? 'PASS' : 'FAIL',
      actual: '[' + start + ', ' + end + ')s · ' + JSON.stringify(bindings),
      evidence: [
        models.size +
          ' GLBs · clip ' +
          timeline[i].motions[r.actorId].clip +
          ' · socket names checked',
      ],
    };
  });
}
