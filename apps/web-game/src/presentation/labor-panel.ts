export type LaborHeroEligibility = 'unconfirmed' | 'eligible' | 'ineligible';

export type LaborPanelSource = {
  facilityId: string;
  facilityKind: string;
  generalTarget: number;
  assignedIds: readonly string[];
  shortage: number;
  availableCount: number;
  queue: readonly { sequence: number; seats: number }[];
  heroes: readonly {
    id: string;
    eligibility: LaborHeroEligibility;
    assignedFacilityId: string | null;
    canAssign: boolean;
    canUnassign: boolean;
  }[];
} | null;

export type LaborHeroRow = {
  id: string;
  eligibility: string;
  assignment: string;
  canAssign: boolean;
  canUnassign: boolean;
};

export type LaborPanelState = {
  visible: boolean;
  facilityId: string;
  kind: string;
  status: string;
  target: string;
  assigned: string;
  shortage: string;
  shortageMarked: boolean;
  available: string;
  residents: readonly { id: string; status: string }[];
  showQueue: boolean;
  queue: readonly { sequence: number; seats: number; label: string }[];
  showHeroes: boolean;
  heroes: readonly LaborHeroRow[];
  decreaseEnabled: boolean;
};

const EMPTY_PANEL: LaborPanelState = {
  visible: false,
  facilityId: '',
  kind: '',
  status: '',
  target: '',
  assigned: '',
  shortage: '',
  shortageMarked: false,
  available: '',
  residents: [],
  showQueue: false,
  queue: [],
  showHeroes: false,
  heroes: [],
  decreaseEnabled: false,
};

export function laborCommandNotice(reason: string): string {
  if (reason === 'capacity-exceeded') {
    return 'Capacity exceeded';
  }

  if (reason === 'invalid-target') {
    return 'Invalid target';
  }

  if (reason === 'already-assigned') {
    return 'Already assigned';
  }

  if (reason === 'hero-ineligible') {
    return 'Hero ineligible';
  }

  if (reason === 'not-assigned') {
    return 'Not assigned';
  }

  if (reason === 'unknown-hero') {
    return 'Unknown hero';
  }

  return reason;
}

function eligibilityLabel(eligibility: LaborHeroEligibility): string {
  if (eligibility === 'eligible') {
    return 'Eligible';
  }

  if (eligibility === 'ineligible') {
    return 'Ineligible';
  }

  return 'No record';
}

export function laborPanelState(source: LaborPanelSource): LaborPanelState {
  if (source === null) {
    return EMPTY_PANEL;
  }

  const status =
    source.generalTarget === 0 ? 'Unstaffed' : source.shortage > 0 ? 'Short' : 'Staffed';

  return {
    visible: true,
    facilityId: source.facilityId,
    kind: source.facilityKind,
    status,
    target: `Target ${source.generalTarget}`,
    assigned: `Assigned ${source.assignedIds.length}`,
    shortage: `Shortage ${source.shortage}`,
    shortageMarked: source.shortage > 0,
    available: `Available ${source.availableCount}`,
    residents: source.assignedIds.map((id) => ({ id, status: 'Assigned' })),
    showQueue: source.queue.length > 0,
    queue: source.queue.map((request) => ({
      sequence: request.sequence,
      seats: request.seats,
      label: `Sequence ${request.sequence}, ${request.seats} waiting`,
    })),
    showHeroes: source.heroes.length > 0,
    heroes: source.heroes.map((hero) => ({
      id: hero.id,
      eligibility: eligibilityLabel(hero.eligibility),
      assignment:
        hero.assignedFacilityId === null ? 'Unassigned' : `Assigned to ${hero.assignedFacilityId}`,
      canAssign: hero.canAssign,
      canUnassign: hero.canUnassign,
    })),
    decreaseEnabled: source.generalTarget > 0,
  };
}

export function mountLaborPanel(handlers: {
  onTarget: (facilityId: string, targetCount: number) => void;
  onAssign: (facilityId: string, heroId: string) => void;
  onUnassign: (facilityId: string, heroId: string) => void;
}): {
  update: (labor: LaborPanelSource) => void;
  setNotice: (notice: string) => void;
} {
  const root = document.createElement('section');
  root.id = 'labor-panel';
  root.hidden = true;

  const facility = document.createElement('p');
  facility.id = 'labor-facility';
  const kind = document.createElement('p');
  kind.id = 'labor-kind';
  const status = document.createElement('p');
  status.id = 'labor-status';
  const target = document.createElement('p');
  target.id = 'labor-target';
  const assigned = document.createElement('p');
  assigned.id = 'labor-assigned';
  const shortage = document.createElement('p');
  shortage.id = 'labor-shortage';
  const available = document.createElement('p');
  available.id = 'labor-available';
  const controls = document.createElement('div');
  controls.id = 'labor-controls';
  const decrease = document.createElement('button');
  decrease.id = 'labor-decrease';
  decrease.type = 'button';
  decrease.textContent = '-';
  decrease.setAttribute('aria-label', 'Decrease');
  const increase = document.createElement('button');
  increase.id = 'labor-increase';
  increase.type = 'button';
  increase.textContent = '+';
  increase.setAttribute('aria-label', 'Increase');
  controls.append(decrease, increase);
  const residents = document.createElement('ul');
  residents.id = 'labor-residents';
  const queue = document.createElement('div');
  queue.id = 'labor-queue';
  queue.hidden = true;
  const heroes = document.createElement('div');
  heroes.id = 'labor-heroes';
  heroes.hidden = true;
  const notice = document.createElement('p');
  notice.id = 'labor-notice';

  root.append(
    facility,
    kind,
    status,
    target,
    assigned,
    shortage,
    available,
    controls,
    residents,
    queue,
    heroes,
    notice,
  );
  document.body.append(root);

  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'click', 'contextmenu']) {
    root.addEventListener(type, (event) => {
      event.stopPropagation();
    });
  }

  let currentId: string | null = null;
  let currentTarget = 0;
  let signature = '';

  root.addEventListener('click', (event) => {
    const button = event.target;

    if (!(button instanceof HTMLButtonElement) || currentId === null || button.disabled) {
      return;
    }

    if (button.id === 'labor-increase') {
      handlers.onTarget(currentId, currentTarget + 1);
      return;
    }

    if (button.id === 'labor-decrease') {
      handlers.onTarget(currentId, currentTarget - 1);
      return;
    }

    const assign = button.dataset['assign'];

    if (assign !== undefined) {
      handlers.onAssign(currentId, assign);
      return;
    }

    const unassign = button.dataset['unassign'];

    if (unassign !== undefined) {
      handlers.onUnassign(currentId, unassign);
    }
  });

  return {
    update(labor): void {
      const next = JSON.stringify(labor);

      if (next === signature) {
        return;
      }

      signature = next;
      const model = laborPanelState(labor);
      root.hidden = !model.visible;
      currentId = model.visible ? model.facilityId : null;
      currentTarget = labor?.generalTarget ?? 0;
      facility.textContent = model.facilityId;
      kind.textContent = model.kind;
      status.textContent = model.status;
      target.textContent = model.target;
      assigned.textContent = model.assigned;
      shortage.textContent = model.shortage;
      shortage.className = model.shortageMarked ? 'is-short' : '';
      available.textContent = model.available;
      decrease.disabled = !model.decreaseEnabled;
      notice.textContent = '';
      replaceResidents(residents, model.residents);
      replaceQueue(queue, model);
      replaceHeroes(heroes, model.heroes, model.showHeroes);
    },
    setNotice(text: string): void {
      notice.textContent = text;
    },
  };
}

function replaceResidents(
  list: HTMLElement,
  residents: readonly { id: string; status: string }[],
): void {
  list.replaceChildren();

  for (const resident of residents) {
    const item = document.createElement('li');
    item.textContent = `${resident.id} ${resident.status}`;
    list.append(item);
  }
}

function replaceQueue(queue: HTMLElement, model: LaborPanelState): void {
  queue.hidden = !model.showQueue;
  queue.replaceChildren();

  if (!model.showQueue) {
    return;
  }

  const heading = document.createElement('p');
  heading.textContent = 'Waiting';
  queue.append(heading);

  for (const request of model.queue) {
    const line = document.createElement('p');
    line.textContent = request.label;
    queue.append(line);
  }
}

function replaceHeroes(section: HTMLElement, heroes: readonly LaborHeroRow[], show: boolean): void {
  section.hidden = !show;
  section.replaceChildren();

  if (!show) {
    return;
  }

  const heading = document.createElement('p');
  heading.textContent = 'Heroes';
  section.append(heading);

  for (const hero of heroes) {
    const row = document.createElement('div');
    const name = document.createElement('p');
    name.textContent = hero.id;
    const eligibility = document.createElement('p');
    eligibility.textContent = hero.eligibility;
    const assignment = document.createElement('p');
    assignment.textContent = hero.assignment;
    const assign = document.createElement('button');
    assign.type = 'button';
    assign.id = `labor-assign-${hero.id}`;
    assign.textContent = 'Assign';
    assign.disabled = !hero.canAssign;
    assign.dataset['assign'] = hero.id;
    const unassign = document.createElement('button');
    unassign.type = 'button';
    unassign.id = `labor-unassign-${hero.id}`;
    unassign.textContent = 'Unassign';
    unassign.disabled = !hero.canUnassign;
    unassign.dataset['unassign'] = hero.id;
    row.append(name, eligibility, assignment, assign, unassign);
    section.append(row);
  }
}
