/** The containers that a record of a catalog belongs to. */

import type { CatalogRecord } from "../catalog/records.js";
import type { CollectionName } from "../catalog/shapes.js";

interface Side {
  readonly table?: string;
  readonly container?: string;
}

/** This function gives the ids of the containers of a record. A namespace and a feature have none. */
export function holdersOf(collection: CollectionName, record: CatalogRecord): string[] {
  const { id, table, container, left, right } = record as CatalogRecord & Side & { readonly left?: Side; readonly right?: Side };
  if (collection === "tables" || collection === "containers") return [id];
  return [table, container, left?.table, left?.container, right?.table, right?.container].filter((holder) => holder !== undefined);
}
