import { existsSync, readdirSync } from 'node:fs';

export const catalogDirName = /^fg-\d{2}$/;
export function catalogNames(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && catalogDirName.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}
export function currentCases(rows) {
  const latest = new Map();
  for (const c of rows) if ((latest.get(c.id)?.version ?? 0) < c.version) latest.set(c.id, c);
  return [...latest.values()];
}
export function caseStatus(votes) {
  return (
    ['FAIL', 'TIMEOUT', 'BLOCKED', 'UNOBSERVABLE'].find((v) => votes.includes(v)) ??
    (votes.length && votes.every((v) => v === 'PASS')
      ? 'PASS'
      : votes.some((v) => v === 'PASS')
        ? 'PARTIAL'
        : 'NOT_RUN')
  );
}
