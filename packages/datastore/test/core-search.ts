/** The search of the core on a store whose capability list does not have it yet. The proofs are the ones of the contract. */

import { it } from "vitest";
import type { Catalog } from "../src/catalog/index.js";
import { openDatastore, type StoreAdapter } from "../src/contract/index.js";
import { CORE_SEARCH } from "../src/contract/definition-lines.js";
import { fill } from "../src/testing/proof.js";
import { SOURCE_PROOFS } from "../src/testing/source-proofs.js";

/** This function makes the tests of the search by words and by vectors on the rows of an adapter. */
export function searchCases(create: (catalog: Catalog) => StoreAdapter | Promise<StoreAdapter>): void {
  it.each(["search", "vector"] as const)("does the proof of the capability %s in the core", async (capability) => {
    const { catalog, has } = SOURCE_PROOFS[capability]!;
    const own = await create(catalog!);
    // A prototype keeps the private state of the adapter, and only the list is different.
    const adapter: StoreAdapter = Object.assign(Object.create(own) as StoreAdapter, { capabilities: { ...own.capabilities, ...CORE_SEARCH } });
    const store = openDatastore({ catalog: catalog!, adapter });
    try {
      await has!(store as Parameters<NonNullable<typeof has>>[0], { adapter, pass: async () => undefined, fill: (table, rows) => fill(store, table, rows) });
    } finally {
      await store.close();
    }
  });
}
