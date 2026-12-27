/** The tables that a query reads from the containers of other shapes, and the value of an event. */

import type { Catalog } from "../catalog/records.js";
import { recordsIn, type Shape } from "../catalog/shapes.js";
import { containerTables } from "../contract/container-tables.js";
import type { LogEvent } from "../events/index.js";

/** One table that a query reads from a container: the names that the query uses. */
export interface TypeTable {
  /** The name of the table in a query. */
  readonly table: string;
  readonly title: string;
  /** The name of the container. */
  readonly container: string;
  readonly shape: Shape;
  readonly fields: readonly { readonly name: string; readonly type: string }[];
}

/** This function gives the tables that a query reads from the containers of a catalog. For example, each type of an event log has a table. */
export function typeTables(catalog: Catalog): readonly TypeTable[] {
  const { tables, columns, sources } = containerTables(catalog);
  const names = new Map(recordsIn(catalog, "containers").map(({ id, name }) => [id, name] as const));
  const fields = Map.groupBy(columns, ({ table }) => table);
  return tables.map(({ id, name, title }) => {
    const { container, shape } = sources.get(id)!;
    return { table: name, title, container: names.get(container)!, shape, fields: (fields.get(id) ?? []).map((one) => ({ name: one.name, type: one.type })) };
  });
}

/** This function gives the value of an event for a person: its fields with no id. The field `actor` has the name of the caller that made the event. */
export const eventValue = ({ type, time, subject, source, workspace, authid, data }: LogEvent): Readonly<Record<string, unknown>> => ({
  type,
  time,
  ...(subject === undefined ? {} : { subject }),
  source,
  workspace,
  ...(authid === undefined ? {} : { actor: authid }),
  ...(data === undefined ? {} : { data }),
});
