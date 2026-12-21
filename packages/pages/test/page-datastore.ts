/** A datastore of the tests with the table of the page documents, and the pages of a list. */

import type { StoredPage } from "@mark1russell7/render-page";
import type { Catalog } from "@procedures/datastore/catalog";
import { openDatastore, type Datastore, type StoreAdapter } from "@procedures/datastore/contract";
import { memoryAdapter } from "@procedures/datastore/memory";
import { addPage, withPageTable } from "../src/datastore/index.js";
import { firstVersion } from "./pages.js";

/** The catalog of a host with one table of its own. */
export const HOST_CATALOG: Catalog = {
  workspace: "garden",
  tables: [{ id: "tbl-beds000000", name: "beds", title: "Beds", kind: "table", stored: "beds" }],
  columns: [{ id: "col-bedsname00", table: "tbl-beds000000", name: "name", stored: "name", type: "text", order: 0 }],
  links: [],
};

/** This function opens a datastore with the table of the page documents, and adds each page with its version 1. */
export async function pageDatastore(pages: readonly StoredPage[], adapter: (catalog: Catalog) => StoreAdapter = () => memoryAdapter()): Promise<Datastore> {
  const catalog = withPageTable(HOST_CATALOG);
  const datastore = openDatastore({ catalog, adapter: adapter(catalog) });
  for (const page of pages) {
    if (!(await addPage(datastore, page, firstVersion(page)))) throw new Error(`The datastore has the page ${page.id} already`);
  }
  return datastore;
}
