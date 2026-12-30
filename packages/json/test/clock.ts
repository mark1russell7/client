/**
 * The rule for the tests that read the clock. They examine the time in CI, or on a computer with
 * `TIMING_GATE=1`. On another computer, the load of other programs changes the time, so there they
 * examine only the result.
 */

import { expect } from "vitest";

const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process;

/** True when the tests examine the time. */
export const WALL_CLOCK: boolean = env["CI"] === "true" || env["TIMING_GATE"] === "1";

/** The longest time of one call, in milliseconds. */
const ONE_SECOND = 1000;

/** The result of a call, or the error that it threw. */
export interface Outcome<T> {
  readonly result?: T;
  readonly error?: unknown;
}

/** This function starts a call and gives its result or its error. It examines that the call ends in less than one second. */
export function inOneSecond<T>(call: () => T, name = "the call"): Outcome<T> {
  const start = Date.now();
  let outcome: Outcome<T>;
  try {
    outcome = { result: call() };
  } catch (error) {
    outcome = { error };
  }
  if (WALL_CLOCK) expect(Date.now() - start, `the milliseconds of ${name}`).toBeLessThan(ONE_SECOND);
  return outcome;
}
