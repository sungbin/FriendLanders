import { describe, expect, it } from 'vitest';

import type { StockLine } from './building-stock';
import { resourceForSlot, stageForSlot, stackModelForSlot } from './slot-map';

function line(
  resourceId: string,
  stage: StockLine['stage'],
  role: StockLine['role'] = 'stored',
): StockLine {
  return {
    resourceId,
    role,
    label: resourceId,
    quantity: 1,
    reserved: 0,
    available: 0,
    inTransit: 0,
    capacity: 10,
    stage,
    status: 'ok',
    modelId: 'log',
  };
}

describe('slot map', () => {
  it('keeps apples and planks in independent warehouse stacks', () => {
    expect(stackModelForSlot('stored-apple')).toBe('apple-crate');
    expect(stackModelForSlot('stored-plank')).toBe('plank-stack');
    for (const stage of [0, 1, 2, 3, 4] as const) {
      const apples = line('apple', stage);
      const planks = line('plank', stage);
      expect(stageForSlot('stored-apple', [apples])).toBe(stage);
      expect(stageForSlot('stored-plank', [apples])).toBe(0);
      expect(stageForSlot('stored-apple', [planks])).toBe(0);
      expect(stageForSlot('stored-plank', [planks])).toBe(stage);
    }
  });

  it('keeps wheat, carrot, and apple in their own warehouse stacks', () => {
    const wheat = line('wheat', 2);
    const carrot = line('carrot', 3);
    const apple = line('apple', 1);

    expect(resourceForSlot('stored-wheat', [wheat, carrot, apple])).toBe('wheat');
    expect(resourceForSlot('stored-carrot', [wheat, carrot, apple])).toBe('carrot');
    expect(resourceForSlot('stored-apple', [wheat, carrot, apple])).toBe('apple');
    expect(stageForSlot('stored-wheat', [carrot, apple])).toBe(0);
    expect(stageForSlot('stored-carrot', [wheat, apple])).toBe(0);
    expect(stageForSlot('stored-apple', [wheat, carrot])).toBe(0);
  });

  it('uses the wheat stack for a single food id and leaves the other crates empty', () => {
    const lines = [line('food', 2), line('wood', 3), line('stone', 1)];

    expect(resourceForSlot('stored-wheat', lines)).toBe('food');
    expect(stageForSlot('stored-wheat', lines)).toBe(2);
    expect(resourceForSlot('stored-carrot', lines)).toBeNull();
    expect(resourceForSlot('stored-apple', lines)).toBeNull();
    expect(stageForSlot('stored-log', lines)).toBe(3);
  });

  it('keeps sawmill input and output on different piles', () => {
    const lines = [line('wood', 1, 'input'), line('plank', 4, 'output')];

    expect(stageForSlot('input-log', lines)).toBe(1);
    expect(stageForSlot('output-plank', lines)).toBe(4);
    expect(stageForSlot('input-log', [line('wood', 4, 'output')])).toBe(0);
  });
});
