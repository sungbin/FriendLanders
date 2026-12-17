import type { StockLine, StockRole } from './building-stock';

const SLOT_MODEL: Readonly<Record<string, string>> = {
  'output-log': 'log-stack',
  'input-log': 'log-stack',
  'stored-log': 'log-stack',
  'output-plank': 'plank-stack',
  'input-plank': 'plank-stack',
  'stored-plank': 'plank-stack',
  'output-stone': 'stone-stack',
  'input-stone': 'stone-stack',
  'stored-stone': 'stone-stack',
  'output-wheat': 'wheat-stack',
  'stored-wheat': 'wheat-stack',
  'output-carrot': 'carrot-crate',
  'stored-carrot': 'carrot-crate',
  'stored-apple': 'apple-crate',
};

export function slotKey(nodeName: string): string {
  const slash = nodeName.lastIndexOf('/');
  return slash === -1 ? nodeName : nodeName.slice(slash + 1);
}

export function stackModelForSlot(nodeName: string): string | null {
  return SLOT_MODEL[slotKey(nodeName)] ?? null;
}

function roleForSlot(name: string): StockRole {
  if (name.startsWith('input-')) {
    return 'input';
  }

  if (name.startsWith('output-')) {
    return 'output';
  }

  return 'stored';
}

/** One resource per slot. A lone food id uses the wheat stack and no other crate. */
export function resourceForSlot(nodeName: string, lines: readonly StockLine[]): string | null {
  const name = slotKey(nodeName);
  const role = roleForSlot(name);
  const present = (resourceId: string): boolean =>
    lines.some((line) => line.resourceId === resourceId && line.role === role);

  if (name.endsWith('log') && present('wood')) {
    return 'wood';
  }

  if (name.endsWith('plank') && present('plank')) {
    return 'plank';
  }

  if (name.endsWith('stone') && present('stone')) {
    return 'stone';
  }

  if (name.endsWith('wheat') && present('wheat')) {
    return 'wheat';
  }

  if (name.endsWith('wheat') && present('food')) {
    return 'food';
  }

  if (name.endsWith('carrot') && present('carrot')) {
    return 'carrot';
  }

  if (name.endsWith('apple') && present('apple')) {
    return 'apple';
  }

  return null;
}

export function stageForSlot(nodeName: string, lines: readonly StockLine[]): number {
  const resourceId = resourceForSlot(nodeName, lines);

  if (resourceId === null) {
    return 0;
  }

  const role = roleForSlot(slotKey(nodeName));
  return lines.find((line) => line.resourceId === resourceId && line.role === role)?.stage ?? 0;
}
