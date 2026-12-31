/** The readers of a record: the live views and formulas that read it. A drop of a record with a reader is refused. */

import { readsOfProgram, readsOfQuery } from "@mark1russell7/coeval/query";
import { isLive, type Catalog } from "./records.js";

/** A live view or formula that reads a record. */
export interface Reader {
  /** The id of the view or of the formula. */
  readonly id: string;
  readonly kind: "view" | "formula";
  /** The words for a person: the name of the view, or the name of the formula and the name of its table. */
  readonly words: string;
  /** The ids of the records that it reads, of the ids of the question. */
  readonly reads: readonly string[];
}

/** This function gives the live views and formulas that read one of the records. A reader in the list of the records does not count. */
export function readersOf(catalog: Catalog, records: Iterable<string>): Reader[] {
  const asked = new Set(records);
  const readsOf = (reads: Iterable<{ readonly id: string }>): string[] => [...new Set(Array.from(reads, ({ id }) => id))].filter((id) => asked.has(id));
  const names = new Map(catalog.tables.map(({ id, name }) => [id, name]));
  const views = catalog.tables.map(
    (table): Reader => ({ id: table.id, kind: "view", words: `the view "${table.name}"`, reads: isLive(table) && table.query !== undefined ? readsOf(readsOfQuery(table.query)) : [] }),
  );
  const formulas = catalog.columns.map(
    (column): Reader => ({
      id: column.id,
      kind: "formula",
      words: `the formula "${column.name}" of "${names.get(column.table) ?? column.table}"`,
      reads: isLive(column) && column.program !== undefined ? readsOf(readsOfProgram(column.program)) : [],
    }),
  );
  return [...views, ...formulas].filter(({ id, reads }) => reads.length > 0 && !asked.has(id));
}
