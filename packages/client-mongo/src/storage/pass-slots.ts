/**
 * The places of the passes of the materialized views. All partitions share the places. A pass keeps its place until its views
 * end, so a set of partitions with slow views can hold each place for a long time. Therefore a pass of
 * a slow partition takes one of the slow places first, and the slow places are one half of all places. The other half stays for the
 * partitions with fast views.
 */

import { semaphore, type Semaphore } from "@mark1russell7/collections";

/** The time of a run of a view, in milliseconds, above which the view is slow. */
export const SLOW_RUN_MS = 1000;

/** The places of the passes, with a smaller number of places for the passes of slow partitions. */
export class PassSlots {
  private readonly all: Semaphore;
  private readonly slow: Semaphore;
  /** The slow views of each partition: the last run of the view took more than `SLOW_RUN_MS`. */
  private readonly slowViews = new Map<string, Set<string>>();

  constructor(places: number) {
    this.all = semaphore(places);
    this.slow = semaphore(Math.max(1, Math.floor(places / 2)));
  }

  /**
   * This method runs the pass of a partition when it has a place. The passes wait in the order of their calls, and a pass of
   * a slow partition does not stop the passes of the other partitions behind it.
   */
  run<R>(partition: string, pass: () => Promise<R>): Promise<R> {
    return this.slowViews.has(partition) ? this.slow.run(() => this.all.run(pass)) : this.all.run(pass);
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
