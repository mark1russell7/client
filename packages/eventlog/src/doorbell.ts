/**
 * The doorbell of the log: a hint in one process that the log has new events. It holds no data. A follow reads the log
 * after each ring, and also after a time with no ring. Thus a lost ring only delays a follow.
 *
 * The emitter of `@mark1russell7/collections` rings the followers. This module has no browser and no Node import.
 */

import { type Clock } from "@mark1russell7/algebra/clock";
import { createEmitter } from "@mark1russell7/collections";

/** The options of a wait at a doorbell. */
export interface WaitOptions {
  /** The longest time of the wait, in ms. */
  readonly ms: number;
  readonly clock: Clock;
  readonly signal?: AbortSignal | undefined;
}

/** A doorbell. */
export interface Doorbell {
  /** This function rings. Give it to `openLog` as `onAppend`. */
  readonly ring: () => void;
  /** This function gives the count of the rings. */
  count(): number;
  /**
   * This function waits for a ring after the count `seen`, for the time `ms` or for the signal. It gives true when the
   * doorbell rang after `seen`. A ring between the count and the call is not lost.
   */
  wait(seen: number, options: WaitOptions): Promise<boolean>;
}

/** This function makes a doorbell. */
export function createDoorbell(): Doorbell {
  const emitter = createEmitter<{ ring: number }>();
  let rings = 0;
  return {
    ring: () => {
      rings += 1;
      emitter.emit("ring", rings);
    },
    count: () => rings,
    wait(seen, { ms, clock, signal }) {
      if (rings > seen || signal?.aborted === true) return Promise.resolve(rings > seen);
      return new Promise((resolve) => {
        const done = (): void => {
          off();
          cancel();
          signal?.removeEventListener("abort", done);
          resolve(rings > seen);
        };
        const off = emitter.on("ring", done);
        const cancel = clock.after(ms, done);
        signal?.addEventListener("abort", done, { once: true });
      });
    },
  };
}
