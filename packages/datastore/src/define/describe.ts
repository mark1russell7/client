/** The tables of a catalog in words for a reader that has no catalog, for example a page or an agent. */

import { isLive, type Catalog } from "../catalog/records.js";
import { fieldsUnder, liveContainers } from "./part.js";

/** One column of a described table. */
export interface DescribedColumn {
  readonly name: string;
  readonly type: string;
  readonly required?: true;
  /** For a column that points to a table: the name of that table. */
  readonly pointsTo?: string;
}

/** One live table of a catalog, with its live columns in their order. */
export interface DescribedTable {
  /** The name of the table in a query. */
  readonly table: string;
  readonly title: string;
  /** The name in the store. It does not change. */
  readonly stored: string;
  readonly columns: readonly DescribedColumn[];
}

/** This function gives the live tables of a catalog with their columns, in the order of the catalog. */
export function describedTables({ tables, columns, links }: Catalog): DescribedTable[] {
  const names = new Map(tables.map(({ id, name }) => [id, name] as const));
  const byLink = new Map(links.map((link) => [link.id, link] as const));
  const byTable = Map.groupBy(columns.filter(isLive), ({ table }) => table);
  return tables.filter(isLive).map(({ id, name, title, stored }) => ({
    table: name,
    title,
    stored,
    columns: (byTable.get(id) ?? [])
      .toSorted((one, two) => one.order - two.order)
      .map(({ name: column, type, required, link, side }): DescribedColumn => {
        const target = link === undefined || side === undefined ? undefined : names.get(byLink.get(link)?.[side].table ?? "");
        return { name: column, type, ...(required === true ? { required: true } : {}), ...(target === undefined ? {} : { pointsTo: target }) };
      }),
  }));
}

/** This function gives the stored names of the fields of the first level in each container that is not a table. For an event log, they are the types of its events. */
export const storedFields = (catalog: Catalog): readonly string[] => liveContainers(catalog).flatMap(({ id }) => fieldsUnder(catalog, id).map(({ stored }) => stored));
