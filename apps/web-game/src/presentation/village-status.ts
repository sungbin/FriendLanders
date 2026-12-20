import type { VillageStatus } from '../application/game-session';

export function mountVillageStatus(): { update: (status: VillageStatus) => void } {
  const root = document.createElement('section');
  root.id = 'village-status';
  root.className = 'sheet';

  const title = document.createElement('h2');
  title.className = 'sheet-title';
  title.append(peopleIcon(), text('마을 현황'));

  const population = statRow('population', peopleIcon());
  const mix = document.createElement('p');
  mix.id = 'village-mix';
  mix.className = 'sheet-sub';

  const hunger = statRow('hunger', bowlIcon());
  const laborTitle = document.createElement('h3');
  laborTitle.textContent = '노동 현황';
  const workable = metric('workable', '노동 가능');
  const assigned = metric('assigned', '배정');
  const unassigned = metric('unassigned', '미배정');
  const producing = metric('producing', '생산 중');
  const shortage = metric('shortage', '자재 부족');
  const storage = metric('storage', '저장 공간 부족');

  root.append(
    title,
    population.row,
    mix,
    hunger.row,
    laborTitle,
    workable.row,
    assigned.row,
    unassigned.row,
    producing.row,
    shortage.row,
    storage.row,
  );
  document.body.append(root);

  return {
    update(status: VillageStatus): void {
      population.value.textContent = `${status.population}명`;
      mix.textContent = `성인 ${status.adults} · 어린이 ${status.children} · 노인 ${status.elderly}`;
      hunger.value.textContent = `${status.hungry}명`;
      hunger.value.classList.toggle('is-alert', status.hungry > 0);
      workable.value.textContent = `${status.workable}명`;
      assigned.value.textContent = `${status.assigned}명`;
      unassigned.value.textContent = `${status.unassigned}명`;
      producing.value.textContent = `${status.producing}곳`;
      shortage.value.textContent = `${status.shortOrders}건`;
      storage.value.textContent = `${status.storageFull}곳`;
    },
  };
}

function statRow(id: string, icon: SVGSVGElement): { row: HTMLElement; value: HTMLElement } {
  const row = document.createElement('div');
  row.className = 'village-stat';
  const label = document.createElement('span');
  label.append(icon, text(id === 'population' ? '총 인구' : '배고픔'));
  const value = document.createElement('strong');
  value.id = `village-${id}`;
  row.append(label, value);
  return { row, value };
}

function metric(id: string, label: string): { row: HTMLElement; value: HTMLElement } {
  const row = document.createElement('p');
  row.className = 'village-metric';
  row.id = `village-${id}`;
  const name = document.createElement('span');
  name.textContent = label;
  const value = document.createElement('strong');
  row.append(name, value);
  return { row, value };
}

function text(value: string): Text {
  return document.createTextNode(value);
}

function peopleIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'circle', { cx: '12', cy: '11', r: '3.2', fill: '#d7a15a' });
  shape(icon, 'circle', { cx: '20', cy: '12', r: '2.6', fill: '#e0b56e' });
  shape(icon, 'path', {
    d: 'M6 22c.6-3.2 2.8-5 6-5s5.4 1.8 6 5',
    fill: 'none',
    stroke: '#c4843f',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
  });
  shape(icon, 'path', {
    d: 'M16 22c.4-2.2 1.8-3.4 4-3.4 2 0 3.3 1 3.8 3.4',
    fill: 'none',
    stroke: '#d7a15a',
    'stroke-width': '1.6',
    'stroke-linecap': 'round',
  });
  return icon;
}

function bowlIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M7 14h18c-.6 5-4 8-9 8s-8.4-3-9-8z', fill: '#e7a04a' });
  shape(icon, 'path', {
    d: 'M11 13c.4-2 1.4-3 2.4-3',
    fill: 'none',
    stroke: '#f2d7a2',
    'stroke-width': '1.4',
    'stroke-linecap': 'round',
  });
  return icon;
}

function svg(): SVGSVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', '0 0 32 32');
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function shape(
  parent: SVGSVGElement,
  tag: 'path' | 'circle',
  attributes: Record<string, string>,
): void {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }

  parent.append(element);
}
