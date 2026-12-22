/** The feed of an adapter that tells its own commits: one change for each write that changed the store. */

import type { StoreChange, StoreWrite } from "./contract/adapter.js";

/** This function gives the changes of a batch for the listeners. `done` tells for each write if it changed the store. */
export function changesOfBatch(writes: readonly StoreWrite[], done: readonly boolean[], origin: string | undefined): StoreChange[] {
  const tag = origin === undefined ? {} : { origin };
  return writes.flatMap((write, index): StoreChange[] => {
    if (!done[index]) return [];
    const { collection } = write;
    if (write.type === "set") return [{ type: "set", collection, id: write.id, value: write.row, ...tag }];
    return [write.type === "delete" ? { type: "delete", collection, id: write.id, ...tag } : { type: "clear", collection, ...tag }];
  });
}
