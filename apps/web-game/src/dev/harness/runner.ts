import type { GameState } from 'game-core';

import { cloneObservation, describeBoundary, diffBoundary, observeState } from './observe';
import type {
  Assertion,
  AssertionResult,
  AssertionStatus,
  Boundary,
  Observation,
  RunStatus,
  SampleInput,
  ScenarioContext,
  ScenarioSeed,
  Verdict,
} from './types';
import { emptyContext } from './types';

type Track = {
  assertion: Assertion;
  status: AssertionStatus;
  expected: string;
  actual: string;
  reason: string;
  entityIds: string[];
  startedClock: Observation['clock'] | null;
  closedClock: Observation['clock'] | null;
  observedClock: Observation['clock'] | null;
  watchStartAbsolute: number | null;
  advancedWhileOpen: boolean;
  sequenceIndex: number;
  sawTransitionFrom: boolean;
  userWaitMinutes: number;
};

const LATCHED: ReadonlySet<AssertionStatus> = new Set([
  'PASS',
  'FAIL',
  'TIMEOUT',
  'BLOCKED',
  'UNOBSERVABLE',
]);

const PROGRESS: ReadonlySet<Assertion['kind']> = new Set([
  'INITIAL',
  'EVENTUAL',
  'TRANSITION',
  'SEQUENCE',
]);

export type RunnerView = {
  status: RunStatus;
  frozen: boolean;
  requestPause: boolean;
  waitingInstruction: string | null;
  results: AssertionResult[];
  context: ScenarioContext;
  log: readonly string[];
  observation: Observation | null;
  completion: string;
};

export class ScenarioRunner {
  private readonly seed: ScenarioSeed;
  private readonly tracks: Track[];
  private context: ScenarioContext = emptyContext();
  private previous: Observation | null = null;
  private history: Boundary[] = [];
  private log: string[] = [];
  private live: Observation | null = null;
  private frozen = false;
  private completionMet = false;
  private disposed = false;

  constructor(seed: ScenarioSeed) {
    this.seed = seed;
    this.tracks = seed.assertions.map((assertion) => ({
      assertion,
      status: 'PENDING',
      expected: assertion.expected,
      actual: '',
      reason: '',
      entityIds: [],
      startedClock: null,
      closedClock: null,
      observedClock: null,
      watchStartAbsolute: null,
      advancedWhileOpen: false,
      sequenceIndex: 0,
      sawTransitionFrom: false,
      userWaitMinutes: 0,
    }));
  }

  dispose(): void {
    this.disposed = true;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  noteState(state: GameState, presentation: Observation['presentation'] = null): void {
    this.note({ ...observeState(state), presentation });
  }

  note(observation: Observation): void {
    if (this.disposed) {
      return;
    }

    const next = cloneObservation(observation);
    this.live = next;

    if (this.frozen) {
      return;
    }

    const boundary = this.previous === null ? null : diffBoundary(this.previous, next);
    const elapsed = this.previous === null ? 0 : next.clock.absolute - this.previous.clock.absolute;
    this.context = this.seed.bind(this.context, next, boundary);

    if (boundary !== null) {
      this.history.push(boundary);
      const line = describeBoundary(boundary);
      if (!line.endsWith('No tracked change')) {
        this.log.push(line);
      }
    }

    for (const track of this.tracks) {
      this.advanceTrack(track, next, boundary, elapsed);
    }

    this.closeIfReady(next);
    this.previous = next;
  }

  view(): RunnerView {
    const waiting = this.waitingTrack();
    return {
      status: this.runStatus(),
      frozen: this.frozen,
      requestPause:
        waiting !== null && this.live !== null && !this.live.clock.paused && !this.frozen,
      waitingInstruction: waiting?.assertion.userAction?.instruction ?? null,
      results: this.tracks.map((track) => this.toResult(track)),
      context: {
        ...this.context,
        waitHaulIds: [...this.context.waitHaulIds],
      },
      log: [...this.log],
      observation: this.live === null ? null : cloneObservation(this.live),
      completion: this.seed.completion.description,
    };
  }

  private waitingTrack(): Track | null {
    return (
      this.tracks.find(
        (track) =>
          track.assertion.userAction !== undefined &&
          track.status === 'PENDING' &&
          this.predecessorsPass(track) &&
          track.reason.startsWith('Waiting for user action'),
      ) ?? null
    );
  }

  private runStatus(): RunStatus {
    if (!this.frozen) {
      return this.waitingTrack() === null ? 'RUNNING' : 'WAITING';
    }

    const required = this.tracks.filter((track) => track.assertion.required);

    if (required.some((track) => track.status === 'FAIL')) {
      return 'FAIL';
    }

    if (required.some((track) => track.status === 'TIMEOUT')) {
      return 'TIMEOUT';
    }

    if (required.some((track) => track.status === 'UNOBSERVABLE')) {
      return 'UNOBSERVABLE';
    }

    if (required.some((track) => track.status === 'BLOCKED')) {
      return 'BLOCKED';
    }

    if (required.every((track) => track.status === 'PASS')) {
      return 'PASS';
    }

    return 'FAIL';
  }

  private advanceTrack(
    track: Track,
    observation: Observation,
    boundary: Boundary | null,
    elapsed: number,
  ): void {
    if (
      LATCHED.has(track.status) &&
      track.assertion.kind !== 'ALWAYS' &&
      track.assertion.kind !== 'NEVER'
    ) {
      return;
    }

    if (track.status === 'FAIL' || track.status === 'TIMEOUT' || track.status === 'UNOBSERVABLE') {
      return;
    }

    const input = this.inputFor(track, observation, boundary);
    const alreadyOpen = track.watchStartAbsolute !== null;
    const opened = this.openWatch(track, input, observation, elapsed);

    if (!opened) {
      return;
    }

    const changed = boundary !== null && !describeBoundary(boundary).endsWith('No tracked change');
    if (alreadyOpen && (elapsed > 0 || changed)) {
      track.advancedWhileOpen = true;
    }

    if (track.assertion.kind === 'INITIAL') {
      this.applyVerdict(
        track,
        track.assertion.judge?.call(track.assertion, input) ?? monitoring('No initial judge.'),
        observation,
      );
      return;
    }

    if (track.assertion.kind === 'EVENTUAL') {
      this.applyProgress(track, observation, input);
      return;
    }

    if (track.assertion.kind === 'SEQUENCE') {
      this.applySequence(track, observation, input);
      return;
    }

    if (track.assertion.kind === 'TRANSITION') {
      this.applyTransition(track, observation, input);
      return;
    }

    if (track.assertion.kind === 'ALWAYS' || track.assertion.kind === 'NEVER') {
      this.applyWatch(track, observation, input);
    }
  }

  private applyProgress(track: Track, observation: Observation, input: SampleInput): void {
    const verdict = track.assertion.judge?.call(track.assertion, input) ?? monitoring('No judge.');

    if (verdict.outcome === 'monitoring' || verdict.outcome === 'pending') {
      this.timeoutIfDue(track, observation, input);
      if (track.status !== 'TIMEOUT') {
        this.applyVerdict(track, { ...verdict, outcome: 'monitoring' }, observation);
      }
      return;
    }

    this.applyVerdict(track, verdict, observation);
  }

  private applySequence(track: Track, observation: Observation, input: SampleInput): void {
    const steps = track.assertion.sequence ?? [];
    const pending = steps.slice(track.sequenceIndex);
    const hits = pending.filter((step) => step.seen(input));

    if (hits.length > 1) {
      this.applyVerdict(
        track,
        unobservable(
          track.assertion.expected,
          `Steps ${hits.map((step) => step.id).join(', ')} appeared in the same transition.`,
          'Their order was not visible, so this sequence was not passed.',
          [],
        ),
        observation,
      );
      return;
    }

    if (hits.length === 1 && hits[0] !== pending[0]) {
      this.applyVerdict(
        track,
        fail(
          track.assertion.expected,
          `Saw ${hits[0]?.id ?? 'a later step'} before ${pending[0]?.id ?? 'the next step'}.`,
          'The observed order does not match the required sequence.',
          [],
        ),
        observation,
      );
      return;
    }

    if (hits.length === 1) {
      track.sequenceIndex += 1;
    }

    if (track.sequenceIndex >= steps.length && steps.length > 0) {
      this.applyVerdict(
        track,
        pass(
          track.assertion.expected,
          'The sequence was observed across separate transitions.',
          idsOf(input),
        ),
        observation,
      );
      return;
    }

    this.timeoutIfDue(track, observation, input);
    if (track.status !== 'TIMEOUT') {
      this.applyVerdict(
        track,
        monitoring(`Waiting for ${pending[0]?.id ?? 'the next step'}.`),
        observation,
      );
    }
  }

  private applyTransition(track: Track, observation: Observation, input: SampleInput): void {
    const transition = track.assertion.transition;

    if (transition === undefined) {
      this.applyVerdict(
        track,
        unobservable(track.assertion.expected, '', 'No transition was defined.', []),
        observation,
      );
      return;
    }

    const from = transition.from(input);
    const to = transition.to(input);

    if (from && to && !track.sawTransitionFrom) {
      this.applyVerdict(
        track,
        unobservable(
          track.assertion.expected,
          'The previous and next states were in the same transition.',
          'Their order was not visible.',
          [],
        ),
        observation,
      );
      return;
    }

    if (to && !track.sawTransitionFrom) {
      this.applyVerdict(
        track,
        fail(
          track.assertion.expected,
          'The next state appeared first.',
          'The previous state was not observed.',
          idsOf(input),
        ),
        observation,
      );
      return;
    }

    if (from) {
      track.sawTransitionFrom = true;
    }

    if (to && track.sawTransitionFrom) {
      this.applyVerdict(
        track,
        pass(
          track.assertion.expected,
          'The previous state was observed before the next state.',
          idsOf(input),
        ),
        observation,
      );
      return;
    }

    this.timeoutIfDue(track, observation, input);
    if (track.status !== 'TIMEOUT') {
      this.applyVerdict(
        track,
        monitoring(
          track.sawTransitionFrom
            ? 'Waiting for the next state.'
            : 'Waiting for the previous state.',
        ),
        observation,
      );
    }
  }

  private applyWatch(track: Track, observation: Observation, input: SampleInput): void {
    const violation = track.assertion.violated?.call(track.assertion, input) ?? null;

    if (violation !== null) {
      this.applyVerdict(track, violation, observation);
      return;
    }

    if (track.assertion.watchDone?.(input)) {
      this.gradeWatch(track, observation);
    } else if (track.status === 'PENDING') {
      this.applyVerdict(track, monitoring('Watching.'), observation);
    }
  }

  private gradeWatch(track: Track, observation: Observation): void {
    if (track.status === 'FAIL' || track.status === 'TIMEOUT' || track.status === 'UNOBSERVABLE') {
      return;
    }

    if (!track.advancedWhileOpen) {
      this.applyVerdict(
        track,
        unobservable(
          track.assertion.expected,
          'The watch period did not advance.',
          'A watch cannot pass before time runs inside it.',
          [],
        ),
        observation,
      );
      return;
    }

    this.applyVerdict(
      track,
      pass(track.assertion.expected, 'The watch finished without a violation.', track.entityIds),
      observation,
    );
  }

  private closeIfReady(observation: Observation): void {
    const progress = this.tracks.filter(
      (track) => PROGRESS.has(track.assertion.kind) && track.assertion.required,
    );
    const broken = progress.some(
      (track) =>
        track.status === 'FAIL' ||
        track.status === 'TIMEOUT' ||
        track.status === 'UNOBSERVABLE' ||
        track.status === 'BLOCKED',
    );
    const progressPass = progress.every((track) => track.status === 'PASS');
    const timedOut = this.scenarioTimedOut(observation);
    this.completionMet = progressPass && this.seed.completion.met(observation, this.context);

    if (!this.completionMet && !broken && !timedOut) {
      return;
    }

    if (timedOut) {
      for (const track of progress) {
        if (track.status === 'PENDING' || track.status === 'MONITORING') {
          this.applyVerdict(
            track,
            timeout(
              track.assertion.expected,
              `Still unmet at ${observation.clock.absolute}.`,
              'The scenario time limit ended first.',
              track.entityIds,
            ),
            observation,
          );
        }
      }
    }

    for (const track of this.tracks) {
      if (track.assertion.kind !== 'ALWAYS' && track.assertion.kind !== 'NEVER') {
        continue;
      }

      if (track.assertion.watchDone !== undefined && track.status === 'PASS') {
        continue;
      }

      this.gradeWatch(track, observation);
    }

    for (const track of this.tracks) {
      if (track.assertion.kind !== 'FINAL') {
        continue;
      }

      const input = this.inputFor(track, observation, null);
      this.applyVerdict(
        track,
        track.assertion.judge?.call(track.assertion, input) ?? monitoring('No final judge.'),
        observation,
      );
    }

    for (const track of this.tracks) {
      if (track.status === 'PENDING' || track.status === 'MONITORING') {
        this.applyVerdict(
          track,
          blocked(
            track.assertion.expected,
            'This check was still open when the run closed.',
            'A predecessor or the watch did not finish.',
          ),
          observation,
        );
      }
    }

    this.frozen = true;
    this.log.push(
      `${observation.clock.day} ${observation.clock.minuteOfDay} — Run closed ${this.runStatus()}`,
    );
  }

  private scenarioTimedOut(observation: Observation): boolean {
    if (this.previous === null || this.waitingTrack() !== null) {
      return false;
    }

    return observation.clock.absolute - this.openingAbsolute() >= this.seed.timeoutGameMinutes;
  }

  private openingAbsolute(): number {
    const started = this.tracks.find((track) => track.startedClock !== null)?.startedClock;
    return started?.absolute ?? this.live?.clock.absolute ?? 0;
  }

  private openWatch(
    track: Track,
    input: SampleInput,
    observation: Observation,
    elapsed: number,
  ): boolean {
    if (track.assertion.kind === 'FINAL') {
      return false;
    }

    if (!this.predecessorsPass(track)) {
      const blockedBy = (track.assertion.after ?? []).filter((id) => {
        const previous = this.tracks.find((item) => item.assertion.id === id);
        return previous !== undefined && previous.status !== 'PASS' && LATCHED.has(previous.status);
      });

      if (blockedBy.length > 0) {
        this.applyVerdict(
          track,
          blocked(
            track.assertion.expected,
            `Waiting on ${blockedBy.join(', ')}.`,
            'A previous check did not pass.',
          ),
          observation,
        );
      } else {
        this.applyVerdict(track, pending(`Waiting for a previous check.`), observation);
      }

      return false;
    }

    if (
      track.watchStartAbsolute === null &&
      track.assertion.userAction !== undefined &&
      !track.assertion.userAction.seen(input)
    ) {
      track.userWaitMinutes += elapsed;
      const instruction = track.assertion.userAction.instruction;

      if (track.userWaitMinutes >= this.seed.userWaitGameMinutes && elapsed > 0) {
        this.applyVerdict(
          track,
          timeout(
            track.assertion.expected,
            'The requested action was not observed.',
            `User action was not observed: ${instruction}. This is not a product failure.`,
            [],
          ),
          observation,
        );
        return false;
      }

      this.applyVerdict(track, pending(`Waiting for user action: ${instruction}`), observation);
      return false;
    }

    if (track.watchStartAbsolute === null) {
      track.watchStartAbsolute = observation.clock.absolute;
      track.startedClock = { ...observation.clock };
      track.userWaitMinutes = 0;
    }

    return true;
  }

  private timeoutIfDue(track: Track, observation: Observation, input: SampleInput): void {
    const limit = track.assertion.timeoutGameMinutes;

    if (
      limit === undefined ||
      track.watchStartAbsolute === null ||
      input.elapsedOpenMinutes === null
    ) {
      return;
    }

    if (input.elapsedOpenMinutes >= limit) {
      this.applyVerdict(
        track,
        timeout(
          track.assertion.expected,
          `Still unmet at ${input.observation.clock.absolute}.`,
          `The limit of ${limit} game minutes ended before the condition.`,
          track.entityIds,
        ),
        observation,
      );
    }
  }

  private inputFor(track: Track, observation: Observation, boundary: Boundary | null): SampleInput {
    const elapsed =
      track.watchStartAbsolute === null
        ? null
        : observation.clock.absolute - track.watchStartAbsolute;
    return {
      observation,
      previous: this.previous,
      boundary,
      history: this.history,
      context: this.context,
      elapsedOpenMinutes: elapsed,
    };
  }

  private predecessorsPass(track: Track): boolean {
    return (track.assertion.after ?? []).every((id) =>
      this.tracks.some((item) => item.assertion.id === id && item.status === 'PASS'),
    );
  }

  private applyVerdict(track: Track, verdict: Verdict, observation: Observation): void {
    if (LATCHED.has(track.status)) {
      return;
    }

    const status =
      verdict.outcome === 'pending'
        ? 'PENDING'
        : verdict.outcome === 'monitoring'
          ? 'MONITORING'
          : verdict.outcome === 'pass'
            ? 'PASS'
            : verdict.outcome === 'fail'
              ? 'FAIL'
              : verdict.outcome === 'blocked'
                ? 'BLOCKED'
                : verdict.outcome === 'unobservable'
                  ? 'UNOBSERVABLE'
                  : 'TIMEOUT';

    track.status = status;
    track.expected = verdict.expected || track.assertion.expected;
    track.actual = verdict.actual;
    track.reason = verdict.reason;
    track.entityIds = [...verdict.entityIds];
    track.observedClock = { ...observation.clock };

    if (LATCHED.has(status)) {
      track.closedClock = { ...observation.clock };
    }
  }

  private toResult(track: Track): AssertionResult {
    return {
      id: track.assertion.id,
      name: track.assertion.name,
      testCases: track.assertion.testCases,
      requirements: track.assertion.requirements,
      kind: track.assertion.kind,
      required: track.assertion.required,
      status: track.status,
      expected: track.expected,
      actual: track.actual,
      reason: track.reason,
      entityIds: [...track.entityIds],
      startedClock: track.startedClock === null ? null : { ...track.startedClock },
      closedClock: track.closedClock === null ? null : { ...track.closedClock },
      observedClock: track.observedClock === null ? null : { ...track.observedClock },
    };
  }
}

export function createRunner(seed: ScenarioSeed): ScenarioRunner {
  return new ScenarioRunner(seed);
}

export function pass(expected: string, actual: string, entityIds: string[]): Verdict {
  return { outcome: 'pass', expected, actual, reason: '', entityIds };
}

export function fail(
  expected: string,
  actual: string,
  reason: string,
  entityIds: string[],
): Verdict {
  return { outcome: 'fail', expected, actual, reason, entityIds };
}

export function monitoring(actual: string): Verdict {
  return { outcome: 'monitoring', expected: '', actual, reason: '', entityIds: [] };
}

export function pending(reason: string): Verdict {
  return { outcome: 'pending', expected: '', actual: '', reason, entityIds: [] };
}

export function timeout(
  expected: string,
  actual: string,
  reason: string,
  entityIds: string[],
): Verdict {
  return { outcome: 'timeout', expected, actual, reason, entityIds };
}

export function blocked(expected: string, actual: string, reason: string): Verdict {
  return { outcome: 'blocked', expected, actual, reason, entityIds: [] };
}

export function unobservable(
  expected: string,
  actual: string,
  reason: string,
  entityIds: string[],
): Verdict {
  return { outcome: 'unobservable', expected, actual, reason, entityIds };
}

function idsOf(input: SampleInput): string[] {
  return [
    input.context.targetHaulId,
    input.context.targetReservationId,
    input.context.targetResidentId,
    input.context.bornResidentId,
  ].filter((id): id is string => id !== null);
}
