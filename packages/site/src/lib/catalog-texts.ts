/**
 * The descriptions of the catalog, in two parts. The catalog of the site (`data/generated/catalog.js`)
 * keeps the description of a procedure that the Composer or the page of the MCP tools shows. The other
 * descriptions are in `catalog-texts.js`. Only the command palette and the build load them.
 *
 * Thus these two pages do not grow by a description for each procedure of a wrapped library. Before,
 * the descriptions were most of the catalog, and the Composer went over its budget of 256 kB of gzip.
 */

import type { ProcedureSummary } from "../data";

/** A procedure of the catalog. It has no description when no page shows the description. */
export interface PageProcedure extends Omit<ProcedureSummary, "description"> {
  description?: string;
}

/** The descriptions that the catalog does not have, by the key of the procedure. */
export type CatalogTexts = Readonly<Record<string, string>>;

/** This function divides the procedures into the entries of the catalog and the descriptions that the entries do not have. */
export function splitTexts(procedures: readonly ProcedureSummary[]): { procedures: PageProcedure[]; texts: Record<string, string> } {
  const texts: Record<string, string> = {};
  const entries = procedures.map((procedure): PageProcedure => {
    if (procedure.browser || procedure.mcp) return procedure;
    const { description, ...entry } = procedure;
    texts[procedure.key] = description;
    return entry;
  });
  return { procedures: entries, texts };
}

/** This function gives the procedures with their descriptions. It is the inverse of `splitTexts`. */
export function joinTexts(entries: readonly PageProcedure[], texts: CatalogTexts): ProcedureSummary[] {
  return entries.map((entry) => {
    const description = entry.description ?? texts[entry.key];
    if (description === undefined) throw new Error(`The site data has no description entry for the procedure ${entry.key}.`);
    return { ...entry, description };
  });
}
