import { resourceIcon } from './resource-icons';
import { resourceVisual } from './resource-visual';

export type ResourceQuantity = {
  id: string;
  quantity: number;
};

export type ResourceHudEntry = {
  id: string;
  label: string;
  quantity: number;
};

const FOOD_ITEM_IDS = new Set(['wheat', 'carrot', 'apple', 'food']);

/** Labels come from the same visual record as the world model. An unknown id stays visible. */
export function resourceHudEntries(resources: readonly ResourceQuantity[]): ResourceHudEntry[] {
  const food = resources.filter((resource) => FOOD_ITEM_IDS.has(resource.id));
  const entries = resources
    .filter((resource) => !FOOD_ITEM_IDS.has(resource.id))
    .map((resource) => ({
      id: resource.id,
      label: resourceVisual(resource.id).displayName,
      quantity: resource.quantity,
    }));

  if (food.length === 0) {
    return entries;
  }

  entries.push({
    id: 'food',
    label: resourceVisual('food').displayName,
    quantity: food.reduce((sum, resource) => sum + resource.quantity, 0),
  });
  return entries;
}

export function mountResourceHud(): {
  update: (resources: readonly ResourceQuantity[]) => void;
  setPopulation: (population: number) => void;
} {
  const root = document.createElement('section');
  root.id = 'resource-hud';
  document.body.append(root);
  let signature = '\0';
  const counts = new Map<string, HTMLParagraphElement>();
  const population = document.createElement('div');
  population.className = 'resource-item';
  population.id = 'resource-population';
  const populationName = document.createElement('p');
  populationName.className = 'resource-name';
  populationName.textContent = '인구';
  const populationCount = document.createElement('p');
  populationCount.className = 'resource-count';
  populationCount.textContent = '0';
  population.append(peopleIcon(), populationName, populationCount);

  return {
    update(resources: readonly ResourceQuantity[]): void {
      const entries = resourceHudEntries(resources);
      const next = entries.map((entry) => entry.id).join('|');

      if (next !== signature) {
        signature = next;
        counts.clear();
        root.replaceChildren();

        for (const entry of entries) {
          if (root.childElementCount > 0) {
            const rule = document.createElement('span');
            rule.className = 'resource-rule';
            root.append(rule);
          }

          const item = document.createElement('div');
          item.className = 'resource-item';
          const name = document.createElement('p');
          name.className = 'resource-name';
          name.textContent = hudLabel(entry.id, entry.label);
          const count = document.createElement('p');
          count.className = 'resource-count';
          count.textContent = String(entry.quantity);
          item.append(resourceIcon(entry.id), name, count);
          root.append(item);
          counts.set(entry.id, count);
        }

        const rule = document.createElement('span');
        rule.className = 'resource-rule';
        root.append(rule, population);
      }

      for (const entry of entries) {
        const count = counts.get(entry.id);

        if (count !== undefined) {
          count.textContent = String(entry.quantity);
        }
      }
    },
    setPopulation(next: number): void {
      populationCount.textContent = String(next);
    },
  };
}

function hudLabel(id: string, fallback: string): string {
  if (id === 'wood') {
    return '목재';
  }

  if (id === 'stone') {
    return '석재';
  }

  if (id === 'food') {
    return '식량';
  }

  if (id === 'plank') {
    return '판자';
  }

  return fallback;
}

function peopleIcon(): SVGSVGElement {
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 32 32');
  icon.setAttribute('aria-hidden', 'true');
  const head = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  head.setAttribute('cx', '16');
  head.setAttribute('cy', '11');
  head.setAttribute('r', '4');
  head.setAttribute('fill', '#d7a15a');
  const body = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  body.setAttribute('d', 'M8 25c1.2-5 4-7.5 8-7.5S22.8 20 24 25');
  body.setAttribute('fill', 'none');
  body.setAttribute('stroke', '#c4843f');
  body.setAttribute('stroke-width', '2');
  body.setAttribute('stroke-linecap', 'round');
  icon.append(head, body);
  return icon;
}
