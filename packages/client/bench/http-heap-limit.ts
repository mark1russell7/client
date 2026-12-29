import { gateLimit } from "../test/failure-limit.js";

/**
 * The most growth of the objects of the program for each HTTP call, in bytes. One pointer takes 8 bytes, so a structure
 * that keeps one entry for each call is above the limit. Three runs of 10,000 calls gave -0.43 to 0.44 bytes.
 */
export const OBJECT_BYTES_PER_CALL = 4;

/** The calls of one window of the test, and of its warm-up. */
export const HEAP_WINDOW_CALLS = 8000;

/**
 * The windows of the run with no leak before its verdict. A table that doubles one time is not a leak, but in one window
 * it can go above the limit. One run on Node.js 22 gave 41,376 bytes in 8,000 calls, and 32,768 of them were one table.
 * More windows make the part of such a table small. A leak grows in each window, so its bytes for each call stay the same.
 */
export const HEAP_WINDOWS = 3;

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
