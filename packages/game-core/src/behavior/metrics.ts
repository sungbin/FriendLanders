/** Core simulation counters. Rendering cost is not included. */

let pathSearches = 0;
let candidateQueries = 0;
let decisionPasses = 0;

export function recordPathSearch(): void {
  pathSearches += 1;
}

export function recordCandidateQuery(): void {
  candidateQueries += 1;
}

export function recordDecision(): void {
  decisionPasses += 1;
}

export function readSimulationMetrics(): {
  pathSearches: number;
  candidateQueries: number;
  decisionPasses: number;
} {
  return { pathSearches, candidateQueries, decisionPasses };
}

export function resetSimulationMetrics(): void {
  pathSearches = 0;
  candidateQueries = 0;
  decisionPasses = 0;
}
