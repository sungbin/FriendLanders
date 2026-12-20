import { expect, it } from 'vitest';
import { dialPosition } from './sky-dial';

it('tracks daylight from sunrise through sunset and wraps the moon across midnight', () => {
  const light = { start: 360, end: 1080 };
  expect(dialPosition(360, light, true)).toMatchObject({ phase: 'dawn', x: 16 });
  expect(dialPosition(720, light, true)).toEqual({ phase: 'day', x: 50, y: 28 });
  expect(dialPosition(1079, light, true).phase).toBe('dusk');
  expect(dialPosition(0, light, false)).toEqual({ phase: 'night', x: 50, y: 28 });
  expect(dialPosition(1140, undefined, false)).toMatchObject({ phase: 'night', x: 16 });
});
