/** A datastore of the tests with the table of the app documents. */

import type { Catalog } from "@procedures/datastore/catalog";
import { openDatastore, type Datastore, type StoreAdapter } from "@procedures/datastore/contract";
import { memoryAdapter } from "@procedures/datastore/memory";
import { withAppTable } from "../src/datastore/index.js";

/** The catalog of a host with one table of its own. */
export const HOST_CATALOG: Catalog = {
  workspace: "garden",
  tables: [{ id: "tbl-beds000000", name: "beds", title: "Beds", kind: "table", stored: "beds" }],
  columns: [{ id: "col-bedsname00", table: "tbl-beds000000", name: "name", stored: "name", type: "text", order: 0 }],
  links: [],
};

/** This function opens an empty datastore with the table of the app documents. */
export function appDatastore(adapter: (catalog: Catalog) => StoreAdapter = () => memoryAdapter()): Datastore {
  const catalog = withAppTable(HOST_CATALOG);
  return openDatastore({ catalog, adapter: adapter(catalog) });
}
