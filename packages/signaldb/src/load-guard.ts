/**
 * The guard of the writes that the app makes during the first load of a SignalDB 1 collection.
 *
 * SignalDB 1 loads the persistence two times, and each load replaces the items in memory. It applies
 * the writes of the first load again. A write during the last load leaves the memory, and SignalDB does
 * not save it (upstream issue 2938). The guard keeps the last write of each id during the load, and it
 * writes each lost one again. SignalDB 2.0.1 keeps these writes itself, so it needs no guard.
 */

import { valuesEqual } from "@procedures/collections";
import type { SignalDbCollection } from "./storage.js";

/** The guard of the first load of one collection. */
export class LoadGuard {
  /** True while the guard writes an item again: its event is not a new change of the app */
  restoring = false;
  private readonly collection: SignalDbCollection;
  /** The last item of each id that the app wrote during the load. The value is undefined after a removal. */
  private readonly written = new Map<unknown, { readonly id: unknown } | undefined>();

  constructor(collection: SignalDbCollection) {
    this.collection = collection;
    collection.on("added", this.onSet);
    collection.on("changed", this.onSet);
    collection.on("removed", this.onRemoved);
  }

  private readonly onSet = (item: { readonly id: unknown }): void => void this.written.set(item.id, item);
  private readonly onRemoved = (item: { readonly id: unknown }): void => void this.written.set(item.id, undefined);

  /** This method stops the guard and forgets the writes. */
  stop(): void {
    this.collection.off("added", this.onSet);
    this.collection.off("changed", this.onSet);
    this.collection.off("removed", this.onRemoved);
    this.written.clear();
  }

  /** This method writes each lost write again, and stops the guard. SignalDB then saves the item. */
  restore(): void {
    const written = [...this.written];
    this.stop();
    this.restoring = true;
    try {
      for (const [id, item] of written) {
        const current: unknown = this.collection.findOne({ id }, { reactive: false, fieldTracking: false });
        if (item === undefined) {
          if (current !== undefined) this.collection.removeOne({ id });
        } else if (!valuesEqual(current, item)) this.collection.replaceOne({ id }, item, { upsert: true });
      }
    } finally {
      this.restoring = false;
    }
  }
}
