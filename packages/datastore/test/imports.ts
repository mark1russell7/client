/** The parts that the tests of the adapters of others share: a catalog from a draft, and the answer of a query. */

import { applyChanges, recordsIn, type Catalog } from "../src/catalog/index.js";
import type { Datastore } from "../src/contract/index.js";
import { importChanges, type ContainerDraft, type ImportOptions } from "../src/source/index.js";

/** A catalog with no table. */
export const EMPTY: Catalog = { workspace: "test", tables: [], columns: [], links: [] };

/** This function gives the catalog after an import. It throws when the changes do not apply. */
export function imported(catalog: Catalog, draft: ContainerDraft, options?: ImportOptions): Catalog {
  const result = applyChanges(catalog, importChanges(catalog, draft, options));
  if (result.tag === "err") throw new Error(JSON.stringify(result.error));
  return result.value;
}

/** This function gives the live fields of a catalog as lines: the path, the type of the value and the target. */
export function fieldLines(catalog: Catalog): string[] {
  const fields = recordsIn(catalog, "fields").filter(({ dropped }) => dropped !== true);
  const nameOf = (id: string | undefined): string => {
    const field = fields.find((one) => one.id === id);
    return field === undefined ? "" : `${nameOf(field.parent)}${field.parent === undefined ? "" : " > "}${field.name}`;
  };
  return fields.map(({ id, kind, value, of, required, operation }) => [kind, nameOf(id), value?.type, value?.format, of === undefined ? undefined : `of ${nameOf(of)}`, required === true ? "required" : undefined, operation].filter((part) => part !== undefined).join(" "));
}

/** This function gives the rows of a query. It throws when the query has problems. */
export async function rowsOf(store: Datastore, query: object): Promise<readonly unknown[]> {
  const result = await store.query({ format: "query/1", ...query });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.rows;
}
