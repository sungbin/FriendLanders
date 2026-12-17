import type { DeceasedResidentView, FoodResidentView } from 'game-core';

export function mountFoodPanel(
  read: (residentId: string | null) => {
    residents: readonly FoodResidentView[];
    deceased: readonly DeceasedResidentView[];
    selected: FoodResidentView | null;
  },
): { select: (residentId: string | null) => void; refresh: () => void } {
  const root = document.createElement('section');
  root.id = 'food-panel';
  root.hidden = true;
  root.dataset.collapsed = 'true';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'food-panel-toggle';
  toggle.textContent = 'Residents';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => {
    const collapsed = root.dataset.collapsed !== 'true';
    root.dataset.collapsed = collapsed ? 'true' : 'false';
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  });

  const body = document.createElement('div');
  body.id = 'food-panel-body';
  root.append(toggle, body);
  document.body.append(root);
  let residentId: string | null = null;
  let signature = '';

  const refresh = (): void => {
    const view = read(residentId);
    const lines = linesFor(view, residentId);
    root.hidden = lines.length === 0;
    const next = JSON.stringify(lines);

    if (next === signature) {
      return;
    }

    signature = next;
    body.replaceChildren();

    for (const line of lines) {
      const row = document.createElement('p');
      row.textContent = line;
      body.append(row);
    }
  };

  return {
    select(next: string | null): void {
      residentId = next;
      refresh();
    },
    refresh,
  };
}

function linesFor(
  view: {
    residents: readonly FoodResidentView[];
    deceased: readonly DeceasedResidentView[];
    selected: FoodResidentView | null;
  },
  residentId: string | null,
): string[] {
  if (residentId !== null) {
    if (view.selected === null) {
      const dead = view.deceased.find((resident) => resident.residentId === residentId);
      return dead === undefined ? [] : [`${dead.residentId}`, dead.cause];
    }

    return residentLines(view.selected);
  }

  return [
    ...view.residents.flatMap((resident) => residentLines(resident)),
    ...view.deceased.map((resident) => `${resident.residentId} ${resident.cause}`),
  ];
}

function residentLines(resident: FoodResidentView): string[] {
  return [
    `${resident.residentId}  ${resident.reason}  hungry ${resident.hungryAt}  meal ${resident.lastMealAt}`,
  ];
}
