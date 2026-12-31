/**
 * The places of the passes of the materialized views. All partitions share the places. A pass keeps its place while a view
 * runs, so a set of partitions with slow views can hold each place for a long time. Three rules prevent that:
 *
 * - A pass of a slow partition takes one of the slow places first, and the slow places are one half of all places. The
 *   other half stays for the partitions with fast views.
 * - A pass that holds a normal place for more than `SLOW_RUN_MS` gives it back before its next view, and then takes a slow
 *   place. So a pass with many short views does not hold a normal place until its last view.
 * - A run of a view on a normal place has a limit of `SLOW_RUN_MS`. The materializer stops a run at that limit, and the pass
 *   runs the view again on a slow place. So a view that becomes slow does not hold a normal place for its whole run.
 */

import { semaphore, type Semaphore } from "@mark1russell7/collections";
import { realClock, type Clock } from "@procedures/client";

/** The time of a run of a view, or of the hold of a normal place, in milliseconds, above which it is slow. */
export const SLOW_RUN_MS = 1000;

/**
 * The time of a run, in milliseconds, up to which a slow view is normal again. It is under `SLOW_RUN_MS`, so a view with a time
 * near that limit stays slow, and the limit does not stop each second run of it.
 */
export const NORMAL_RUN_MS: number = SLOW_RUN_MS / 2;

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

/**
 * The function that a pass calls before each view. It gives a normal place back when the pass held it for too long, or when the partition
 * became slow. It gives the limit of the run of the view in milliseconds, or `undefined` for a place with no limit.
 */
export type NextView = () => Promise<number | undefined>;

/** The places of the passes, with a smaller number of places for the passes of slow partitions. */
export class PassSlots {
  private readonly all: Semaphore;
  private readonly slow: Semaphore;
  private readonly clock: Clock;
  /** The slow views of each partition: a run took more than `SLOW_RUN_MS`, and no whole run after it took `NORMAL_RUN_MS` or less. */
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
      if (place.kind === "normal" && (this.slowViews.has(partition) || this.clock.now() - place.since > SLOW_RUN_MS)) {
        place.release();
        place = await take("slow");
      }
      return place.kind === "normal" ? SLOW_RUN_MS : undefined;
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
      if (runMs <= NORMAL_RUN_MS) this.forget(partition, view);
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
