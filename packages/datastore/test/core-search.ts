/** The search of the core on the rows of one adapter, with its own capability list. The proofs are the ones of the contract. */

import { expect, it } from "vitest";
import type { Catalog } from "../src/catalog/index.js";
import { openDatastore, type StoreAdapter } from "../src/contract/index.js";
import { fill } from "../src/testing/proof.js";
import { SOURCE_PROOFS } from "../src/testing/source-proofs.js";

/** This function makes the tests of the search by words and by vectors on the rows of an adapter. */
export function searchCases(create: (catalog: Catalog) => StoreAdapter | Promise<StoreAdapter>): void {
  it.each(["search", "vector"] as const)("does the proof of the capability %s in the core", async (capability) => {
    const { catalog, has } = SOURCE_PROOFS[capability]!;
    const adapter = await create(catalog!);
    const store = openDatastore({ catalog: catalog!, adapter });
    try {
      expect(adapter.capabilities[capability].level).toBe("core");
      await has!(store as Parameters<NonNullable<typeof has>>[0], { adapter, pass: async () => undefined, fill: (table, rows) => fill(store, table, rows), runs: [] });
    } finally {
      await store.close();
    }
  });
}
