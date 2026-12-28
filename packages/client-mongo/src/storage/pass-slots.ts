/**
 * The places of the passes of the materialized views. All partitions share the places. A pass keeps its place while a view
 * runs, so a set of partitions with slow views can hold each place for a long time. Two rules prevent that:
 *
 * - A pass of a slow partition takes one of the slow places first, and the slow places are one half of all places. The
 *   other half stays for the partitions with fast views.
 * - A pass that holds a normal place for more than `SLOW_RUN_MS` gives it back before its next view, and then takes a slow
 *   place. So a pass with many short views does not hold a normal place until its last view.
 *
 * The first slow run of a view still holds a normal place until it ends: nothing tells its time before.
 */

import { semaphore, type Semaphore } from "@mark1russell7/collections";
import { realClock, type Clock } from "@procedures/client";

/** The time of a run of a view, or of the hold of a normal place, in milliseconds, above which it is slow. */
export const SLOW_RUN_MS = 1000;

/** The kind of a place: a slow place counts against all places and against the slow ones. */
export type PlaceKind = "normal" | "slow";

/** A place that a pass holds. */
interface Place {
  readonly kind: PlaceKind;
  /** The time at which the pass got the place. */
  readonly since: number;
  /** The time that the pass waited for the place, in milliseconds. */
  readonly waitedMs: number;
  release(): void;
}

/** The function that a pass calls before each view: it gives a normal place back when the pass held it for too long. */
export type NextView = () => Promise<void>;

/** The places of the passes, with a smaller number of places for the passes of slow partitions. */
export class PassSlots {
  private readonly all: Semaphore;
  private readonly slow: Semaphore;
  private readonly clock: Clock;
  /** The slow views of each partition: the last run of the view took more than `SLOW_RUN_MS`. */
  private readonly slowViews = new Map<string, Set<string>>();

  constructor(places: number, clock: Clock = realClock) {
    this.all = semaphore(places);
    this.slow = semaphore(Math.max(1, Math.floor(places / 2)));
    this.clock = clock;
  }

  /**
   * This method runs the pass of a partition when it has a place. The passes wait in the order of their calls, and a pass of
   * a slow partition does not stop the passes of the other partitions behind it. The pass gets the function `next`, which it
   * calls before each view. The observer `onPlace` gets the kind of each place and the time of the wait for it.
   */
  async run<R>(partition: string, pass: (next: NextView) => Promise<R>, onPlace?: (kind: PlaceKind, waitedMs: number) => void): Promise<R> {
    const take = async (kind: PlaceKind): Promise<Place> => {
      const taken = await this.take(kind);
      onPlace?.(kind, taken.waitedMs);
      return taken;
    };
    let place = await take(this.slowViews.has(partition) ? "slow" : "normal");
    const next: NextView = async () => {
      if (place.kind === "slow" || this.clock.now() - place.since <= SLOW_RUN_MS) return;
      place.release();
      place = await take("slow");
    };
    try {
      return await pass(next);
    } finally {
      place.release();
    }
  }

  /** This method waits for a place. A slow place needs a permit of the slow places first, so a waiting slow pass holds no normal place. */
  private async take(kind: PlaceKind): Promise<Place> {
    const asked = this.clock.now();
    const releaseSlow = kind === "slow" ? await this.slow.acquire() : undefined;
    const releaseAny = await this.all.acquire();
    const since = this.clock.now();
    return {
      kind,
      since,
      waitedMs: since - asked,
      release: () => {
        releaseAny();
        releaseSlow?.();
      },
    };
  }

  /** This method notes the time of a run of a view. It gives true when the view becomes slow. */
  note(partition: string, view: string, runMs: number): boolean {
    if (runMs <= SLOW_RUN_MS) {
      this.forget(partition, view);
      return false;
    }
    const views = this.slowViews.get(partition) ?? new Set();
    const isNew = !views.has(view);
    this.slowViews.set(partition, views.add(view));
    return isNew;
  }

  /** This method removes a view from the slow views, for example when its document changes. */
  forget(partition: string, view: string): void {
    const views = this.slowViews.get(partition);
    if (views?.delete(view) && views.size === 0) this.slowViews.delete(partition);
  }
}
