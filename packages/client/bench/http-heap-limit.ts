import { gateLimit } from "../test/failure-limit.js";

/**
 * The most growth of the objects of the program for each HTTP call, in bytes. One pointer takes 8 bytes, so a structure
 * that keeps one entry for each call is above the limit. The limit is for the value of `leakPerCall`.
 *
 * Runs of `HEAP_WINDOWS` windows in CI on 2027-01-01, on Node.js 24.24.0:
 *
 * - 10 runs with no leak gave -0.90 to 0.12 bytes, and the tables of the engine grew by up to 131 kB in them.
 * - 10 runs with `--leak pointer` gave 8.98 to 10.07, 4 with `--leak table` 20.0 to 20.6, and 2 with `--leak object` 40.4 and 40.8.
 *
 * The same runs on Node.js 22 and 26 gave -0.55 to 0.29 with no leak, and 9.21 to 9.96 with `--leak pointer`.
 */
export const OBJECT_BYTES_PER_CALL = 4;

/** The calls of one window of the test, and of its warm-up. */
export const HEAP_WINDOW_CALLS = 8000;

/** The windows of a run before its verdict. The middle is after the first window, thus the parts have one window and three. */
export const HEAP_WINDOWS = 4;

/**
 * This function gives the number of windows before the middle snapshot. There, a run has half of its calls or a little
 * less, with the warm-up. So the number of calls becomes two times as large or more in each of the two parts. A list or a
 * table that leaks takes more room than it needs, a `Map` up to two times. Thus a shorter part can pass with no growth of
 * a structure that leaks.
 */
export function middleWindow(windows: number): number {
  return Math.floor((windows + 1) / 2) - 1;
}

/**
 * This function gives the growth of the objects that a leak explains, in bytes for each call: the least growth of the two
 * parts of one run. A leak grows in each part. A table that doubles one time grows in one part only.
 */
export function leakPerCall(parts: readonly [first: number, second: number]): number {
  return Math.min(...parts);
}

/** The growth of the engine ends after this number of calls, with the warm-up. */
export const GROWTH_END_CALLS = 200_000;

/** The least calls after `GROWTH_END_CALLS` for a verdict. A shorter run cannot show the end of the growth. */
export const GROWTH_TAIL_CALLS = 150_000;

/**
 * The most growth of the heap after `GROWTH_END_CALLS`, in bytes for each call. The objects gate cannot see a list of the
 * engine that grows without an end: this limit can.
 *
 * The values are the means of the last three windows of the nightly runs 51492048993, 51709883279, 51884194252, 52044757871
 * and 52210136220 (12-24 to 12-28). The first window of each run has 6.7 to 8.4 bytes for each call.
 * 0.92 + (0.92 + 0.2) = 2.04, so 2.1.
 */
export const TAIL_BYTES_PER_CALL = gateLimit([0.59, 0.92, -0.2, 0.33, 0.51], "ceiling", 0.1);

/** The part of a result of `http-heap-arm.ts` that the verdict reads. */
export interface HeapRun {
  /** The calls of the warm-up, and of each window. */
  readonly calls: number;
  /** The growth of the objects that `leakPerCall` gives, in bytes for each call. */
  readonly objectsPerCall: number;
  /** The growth of `heapUsed` in each window, in bytes for each call. */
  readonly perWindow: readonly number[];
}

/**
 * This function gives the mean growth of the windows that start at `GROWTH_END_CALLS` or later, in bytes for each call.
 * It gives undefined for a run with less than `GROWTH_TAIL_CALLS` calls in these windows.
 */
export function tailPerCall({ calls, perWindow }: Pick<HeapRun, "calls" | "perWindow">): number | undefined {
  // The warm-up is before the window 0, thus the window `index` starts after `index + 1` times the calls
  const tail = perWindow.filter((_, index) => (index + 1) * calls >= GROWTH_END_CALLS);
  if (tail.length === 0 || tail.length * calls < GROWTH_TAIL_CALLS) return undefined;
  return tail.reduce((sum, growth) => sum + growth, 0) / tail.length;
}

/** This function gives a text for each limit that a run is above. An empty list is a pass. */
export function heapFailures(run: HeapRun): string[] {
  const tail = tailPerCall(run);
  return [
    ...(run.objectsPerCall >= OBJECT_BYTES_PER_CALL ? [`The objects of the program grow by ${run.objectsPerCall.toFixed(2)} bytes for each call. The limit is ${OBJECT_BYTES_PER_CALL}.`] : []),
    ...(tail !== undefined && tail > TAIL_BYTES_PER_CALL
      ? [`The heap grows by ${tail.toFixed(2)} bytes for each call after ${GROWTH_END_CALLS} calls. The limit is ${TAIL_BYTES_PER_CALL}. The growth does not end.`]
      : []),
  ];
}
