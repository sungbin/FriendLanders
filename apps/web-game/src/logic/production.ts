export function calculateProduction(workers: number, productionPerWorker: number): number {
  if (workers < 0 || productionPerWorker < 0) {
    throw new RangeError('Production values cannot be negative.');
  }

  return workers * productionPerWorker;
}
