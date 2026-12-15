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

/** Labels come from the same visual record as the world model. An unknown id stays visible. */
export function resourceHudEntries(resources: readonly ResourceQuantity[]): ResourceHudEntry[] {
  return resources.map((resource) => ({
    id: resource.id,
    label: resourceVisual(resource.id).displayName,
    quantity: resource.quantity,
  }));
}

export function mountResourceHud(): {
  update: (resources: readonly ResourceQuantity[]) => void;
} {
  const root = document.createElement('section');
  root.id = 'resource-hud';
  document.body.append(root);
  let signature = '';
  const counts = new Map<string, HTMLParagraphElement>();

  return {
    update(resources: readonly ResourceQuantity[]): void {
      const entries = resourceHudEntries(resources);
      const next = entries.map((entry) => entry.id).join('|');

      if (next !== signature) {
        signature = next;
        counts.clear();
        root.replaceChildren();

        for (const entry of entries) {
          const item = document.createElement('div');
          item.className = 'resource-item';
          const copy = document.createElement('div');
          const name = document.createElement('p');
          name.textContent = entry.label;
          const count = document.createElement('p');
          count.className = 'resource-count';
          count.textContent = String(entry.quantity);
          copy.append(name, count);
          item.append(resourceIcon(entry.id), copy);
          root.append(item);
          counts.set(entry.id, count);
        }
      }

      for (const entry of entries) {
        const count = counts.get(entry.id);

        if (count !== undefined) {
          count.textContent = String(entry.quantity);
        }
      }
    },
  };
}
