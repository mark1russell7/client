/**
 * The looks of a feed: a store with no push looks for the writes of other processes at an interval. The looks run on the loop core,
 * so each one counts in `loop.rounds`, and a look that fails counts in `loop.failures`.
 */

import { loop, pollSchedule } from "@mark1russell7/service/loop";

/**
 * This function starts `look` each `ms` milliseconds, and it returns the stop. The looks do not keep the process alive. After a
 * look that fails, the next look comes at its time.
 *
 * @param name - The name of the loop in the metrics.
 * @param ms - The time between the starts of two looks. The first look comes after this time.
 * @param look - The look. It does its work before its return, so the stop has nothing to wait for.
 */
export function startLooks(name: string, ms: number, look: () => void): () => void {
  const interval = { value: ms, unit: "ms" } as const;
  const looks = loop(pollSchedule({ interval, jitter: 0, timeout: interval }, { first: interval, hold: false }), look, { name });
  looks.start();
  // The stop fails only when a round has a resource that does not close, and a look has none.
  return () => void looks.stop();
}
