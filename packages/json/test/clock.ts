/**
 * The rule for the tests that read the clock. They examine the time in CI, or on a computer with
 * `TIMING_GATE=1`. On another computer, the load of other programs changes the time, so there they
 * examine only the result.
 *
 * The time is the CPU time of the thread of the test. Each call is synchronous, so this is the time
 * that the call needs. In CI, the tests of many packages share the cores. The clock on the wall also
 * counts the time in which the call waits for a core: one call of 200 ms had 1447 ms there.
 */

import { expect } from "vitest";

/** The parts of the process of Node that this file uses. Node 22 has no `threadCpuUsage`. */
interface NodeProcess {
  readonly env: Record<string, string | undefined>;
  readonly threadCpuUsage?: () => { readonly user: number; readonly system: number };
}

const node = (globalThis as unknown as { process: NodeProcess }).process;
const { env } = node;

/** True when the tests examine the time. */
export const WALL_CLOCK: boolean = env["CI"] === "true" || env["TIMING_GATE"] === "1";

/** The CPU time of this thread in milliseconds, or the clock on the wall for a Node that cannot read it. */
function threadTime(): number {
  const usage = node.threadCpuUsage?.();
  return usage ? (usage.user + usage.system) / 1000 : Date.now();
}

/** The longest time of one call, in milliseconds. */
const ONE_SECOND = 1000;

/** The result of a call, or the error that it threw. */
export interface Outcome<T> {
  readonly result?: T;
  readonly error?: unknown;
}

/** This function starts a call and gives its result or its error. It examines that the call needs less than one second. */
export function inOneSecond<T>(call: () => T, name = "the call"): Outcome<T> {
  const start = threadTime();
  let outcome: Outcome<T>;
  try {
    outcome = { result: call() };
  } catch (error) {
    outcome = { error };
  }
  if (WALL_CLOCK) expect(threadTime() - start, `the milliseconds of ${name}`).toBeLessThan(ONE_SECOND);
  return outcome;
}
