import type { GameState } from 'game-core';

import { formatClock } from './observe';
import { listSeeds, scenes } from './registry';
import { createRunner, type ScenarioRunner } from './runner';
import type { ScenarioBoot } from './gate';
import type { AssertionStatus, ScenarioSeed } from './types';

const STATUS_MARK: Record<AssertionStatus, string> = {
  PENDING: '대기',
  MONITORING: '관찰 중',
  PASS: '통과',
  FAIL: '실패',
  TIMEOUT: '시간 초과',
  BLOCKED: '차단',
  UNOBSERVABLE: '관찰 불가',
};

export type HarnessActions = {
  read: () => GameState;
  pause: () => void;
  resume: () => void;
  speed: (speed: number) => void;
  step: () => void;
  reset: () => void;
  speeds: readonly number[];
  /** Mesh counts. Omit when no renderer is open. Core sleep must not fill this. */
  presence?: () => {
    rendered: number;
    pickable: number;
    animations: { id: string; clip: string }[];
  };
};

export class ScenarioPanel {
  private readonly seed: ScenarioSeed;
  private readonly actions: HarnessActions;
  private readonly root: HTMLElement;
  private runner: ScenarioRunner;
  private disposed = false;

  constructor(seed: ScenarioSeed, actions: HarnessActions) {
    this.seed = seed;
    this.actions = actions;
    this.runner = createRunner(seed);
    this.root = document.createElement('aside');
    this.root.id = 'scenario-harness';
    document.body.appendChild(this.root);
    this.observe();
  }

  observe(): void {
    if (this.disposed) {
      return;
    }

    const wasFrozen = this.runner.view().frozen;
    const presence = this.actions.presence?.() ?? null;
    this.runner.noteState(this.actions.read(), presence);
    const view = this.runner.view();
    if (view.requestPause || (view.frozen && !wasFrozen)) {
      this.actions.pause();
    }

    this.render();
  }

  restart(): void {
    this.runner.dispose();
    this.runner = createRunner(this.seed);
    this.observe();
  }

  dispose(): void {
    this.disposed = true;
    this.runner.dispose();
    this.root.remove();
  }

  private signature = '';
  private controls: HTMLElement | null = null;
  private dynamic: HTMLElement | null = null;

  private render(): void {
    const view = this.runner.view();
    const signature = JSON.stringify([
      this.root.dataset.collapsed ?? '',
      view.status,
      view.waitingInstruction,
      view.observation?.clock.absolute ?? null,
      view.results.map((result) => [result.status, result.actual, result.reason]),
      view.log.length,
      view.observation?.residents.map((resident) => [
        resident.id,
        resident.x,
        resident.y,
        resident.status,
      ]),
    ]);
    if (signature === this.signature && this.root.childElementCount > 0) {
      return;
    }

    this.signature = signature;
    const required = view.results.filter((result) => result.required);
    const passed = required.filter((result) => result.status === 'PASS').length;
    const failed = required.filter(
      (result) => result.status === 'FAIL' || result.status === 'TIMEOUT',
    ).length;
    const open = required.filter(
      (result) => result.status === 'PENDING' || result.status === 'MONITORING',
    ).length;
    const clock = view.observation === null ? '—' : formatClock(view.observation.clock);
    const collapsed = this.root.dataset.collapsed === 'true';

    const header = this.header(view.status, clock, collapsed);
    if (collapsed) {
      this.controls = null;
      this.dynamic = null;
      this.root.replaceChildren(header);
      return;
    }

    if (this.controls === null) {
      this.controls = this.controlBar();
    }

    const dynamic = this.dynamic ?? document.createElement('div');
    this.dynamic = dynamic;
    dynamic.replaceChildren(
      this.instructions(view.waitingInstruction),
      this.summary(required.length, passed, failed, open, view.status),
      ...view.results.map((result) => this.assertionRow(result)),
      this.inspector(view.observation),
      this.log(view.log),
    );
    this.root.replaceChildren(header, this.controls, dynamic);
  }

  private header(status: string, clock: string, collapsed: boolean): HTMLElement {
    const header = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `${this.seed.id} v${this.seed.version} ${this.seed.name}`;
    const meta = document.createElement('p');
    meta.textContent = `${this.seed.description} ${clock}. Random seed ${this.seed.randomSeed}. ${status}.`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = collapsed ? 'Show harness' : 'Hide harness';
    toggle.addEventListener('click', () => {
      this.root.dataset.collapsed = collapsed ? 'false' : 'true';
      this.render();
    });
    header.append(title, meta, toggle);
    return header;
  }

  private controlBar(): HTMLElement {
    const bar = document.createElement('div');
    bar.append(
      this.button('Resume', () => this.actions.resume()),
      this.button('Pause', () => this.actions.pause()),
      this.button('Reset', () => this.actions.reset()),
      this.button('Step (1 game minute)', () => this.actions.step()),
    );
    for (const speed of this.actions.speeds) {
      bar.append(this.button(`${speed}x`, () => this.actions.speed(speed)));
    }
    const select = document.createElement('select');
    select.ariaLabel = 'Scenario';
    for (const seed of listSeeds()) {
      const option = document.createElement('option');
      option.value = seed.id;
      option.textContent = seed.id;
      option.selected = seed.id === this.seed.id;
      select.append(option);
    }
    select.addEventListener('change', () => {
      const url = new URL(window.location.href);
      url.search = `?scenario=${select.value}`;
      window.location.assign(url.toString());
    });
    bar.append(
      select,
      this.button('Export JSON', () => this.exportJson()),
    );
    return bar;
  }

  private instructions(waiting: string | null): HTMLElement {
    const block = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = waiting === null ? 'Instructions' : `Waiting for user action: ${waiting}`;
    const list = document.createElement('ol');
    for (const instruction of this.seed.instructions) {
      const item = document.createElement('li');
      item.textContent = instruction;
      list.append(item);
    }
    block.append(title, list);
    return block;
  }

  private summary(
    required: number,
    passed: number,
    failed: number,
    open: number,
    status: string,
  ): HTMLElement {
    const block = document.createElement('p');
    const ratio = required === 0 ? 0 : Math.round((passed / required) * 100);
    block.textContent =
      status === 'PASS'
        ? 'All assertions passed'
        : `Required ${required}. PASS ${passed}. FAIL ${failed}. Open ${open}. ${ratio}%. ${status}.`;
    return block;
  }

  private assertionRow(result: ReturnType<ScenarioRunner['view']>['results'][number]): HTMLElement {
    const row = document.createElement('article');
    row.dataset.status = result.status;
    const title = document.createElement('strong');
    title.textContent = `${STATUS_MARK[result.status]} ${result.id} ${result.name}`;
    const body = document.createElement('p');
    const started = result.startedClock === null ? '—' : formatClock(result.startedClock);
    const closed = result.closedClock === null ? '—' : formatClock(result.closedClock);
    body.textContent = [
      `TC ${result.testCases.join(', ') || '—'}`,
      result.expected,
      result.actual || '—',
      result.reason || '—',
      `ids ${result.entityIds.join(', ') || '—'}`,
      `start ${started}`,
      `closed ${closed}`,
    ].join(' | ');
    row.append(title, body);
    return row;
  }

  private inspector(observation: ReturnType<ScenarioRunner['view']>['observation']): HTMLElement {
    const block = document.createElement('pre');
    if (observation === null) {
      block.textContent = 'No observation yet.';
      return block;
    }

    const counts = {
      'indoor-sleep': 0,
      'outdoor-sleep': 0,
      returning: 0,
      wandering: 0,
      working: 0,
      eating: 0,
      idle: 0,
      hungry: 0,
    };

    for (const resident of observation.residents) {
      counts[resident.activity] += 1;

      if (resident.hungry) {
        counts.hungry += 1;
      }
    }

    const view = observation.presentation;
    const lines = [
      `Core indoor ${counts['indoor-sleep']} outdoor ${counts['outdoor-sleep']} return ${counts.returning} wander ${counts.wandering} work ${counts.working} eat ${counts.eating} idle ${counts.idle} hungry ${counts.hungry} pop ${observation.residents.length}`,
      view === null
        ? 'View rendered — pickable — (renderer not attached; Core sleep is not a substitute)'
        : `View rendered ${view.rendered} pickable ${view.pickable}`,
      'Residents',
      ...observation.residents.map(
        (resident) =>
          `${resident.id} ${resident.stage} ${resident.activity} ${resident.status} ${resident.x},${resident.y} -> ${resident.destinationX ?? '—'},${resident.destinationY ?? '—'} home ${resident.homeFacilityId ?? '—'}`,
      ),
      'Hauls',
      ...observation.hauls.map(
        (haul) =>
          `${haul.id} ${haul.phase ?? '—'} resident ${haul.residentId ?? '—'} ${haul.resourceId}`,
      ),
      'Waits',
      ...observation.waits.map(
        (wait) => `${wait.waitingSequence} ${wait.haulTaskId} ${wait.resourceId}`,
      ),
      'Reservations',
      ...observation.reservations.map(
        (reservation) =>
          `${reservation.reservationId} ${reservation.haulTaskId} ${reservation.quantity}`,
      ),
      'Carries',
      ...observation.carries.map(
        (carry) => `${carry.residentId} ${carry.resourceId} ${carry.quantity}`,
      ),
      'Stock',
      ...observation.stocks.map(
        (stock) => `${stock.slotId} ${stock.resourceId ?? 'empty'} ${stock.quantity}`,
      ),
      'Deaths',
      ...observation.deaths.map((death) => `${death.residentId} ${death.cause}`),
      'Assignments',
      ...observation.assignments.map(
        (assignment) => `${assignment.facilityId} ${assignment.residentId}`,
      ),
      `Invariants ${observation.violationIds.join(', ') || 'none'}`,
    ];
    block.textContent = lines.join('\n');
    return block;
  }

  private log(lines: readonly string[]): HTMLElement {
    const block = document.createElement('ol');
    for (const line of lines.slice(-12)) {
      const item = document.createElement('li');
      item.textContent = line;
      block.append(item);
    }
    return block;
  }

  private exportJson(): void {
    const view = this.runner.view();
    const report = {
      scenarioId: this.seed.id,
      version: this.seed.version,
      randomSeed: this.seed.randomSeed,
      status: view.status,
      context: view.context,
      assertions: view.results,
      recentEvents: view.log.slice(-40),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${this.seed.id}-result.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      onClick();
      this.observe();
    });
    return button;
  }
}

export function mountScenarioGate(
  boot: Extract<ScenarioBoot, { kind: 'list' } | { kind: 'error' }>,
): void {
  const panel = document.createElement('main');
  const title = document.createElement('h1');
  title.textContent = boot.kind === 'list' ? 'Scenario seeds' : `Unknown scenario ${boot.id}`;
  panel.append(title);
  if (boot.kind === 'error') {
    const message = document.createElement('p');
    message.textContent = 'The development harness did not start a game for this id.';
    panel.append(message);
    document.body.append(panel);
    return;
  }

  const list = document.createElement('ul');
  for (const seed of boot.seeds) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `?scenario=${seed.id}`;
    link.textContent = `${seed.id} ${seed.name} (${seed.testCases.join(', ') || 'no TC'}) ${seed.assertions.length} checks`;
    item.append(link);
    const description = document.createElement('p');
    description.textContent = seed.description;
    item.append(description);
    list.append(item);
  }
  const heading = document.createElement('h2');
  heading.textContent = '독립 장면';
  const links = document.createElement('ul');
  for (const scene of scenes) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '?scenario=' + scene.id;
    link.textContent = scene.id + ' · ' + scene.name + ' — ' + scene.description;
    item.append(link);
    links.append(item);
  }
  panel.append(heading, links, list);
  document.body.append(panel);
}
