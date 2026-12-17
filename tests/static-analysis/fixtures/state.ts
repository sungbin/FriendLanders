export const stock = { wood: 1, nested: { qty: 2 } };
export const frozenNote = Object.freeze({ a: 1 });
export let counter = 0;

const items: string[] = [];
const lookup = new Map<string, number>();

export function readStock(): number {
  return stock.wood;
}

export function writeStock(next: number): void {
  stock.wood = next;
}

export function bump(): void {
  counter += 1;
  items.push('x');
  lookup.set('a', 1);
}

export function throughAlias(): void {
  const alias = stock;
  alias.wood = 3;
}

export function dynamic(index: string): void {
  const bag: Record<string, number> = { a: 1 };
  bag[index] = 2;
}

export function unknownCall(mutate: (value: { n: number }) => void): void {
  const box = { n: 1 };
  mutate(box);
}
