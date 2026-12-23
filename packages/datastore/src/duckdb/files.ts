/** The files that DuckDB reads as tables. A file table is a view on its files, so each query reads the files as they are at that time. */

import { cellColumns, ID_COLUMN, REST_COLUMN, type SqlTable } from "../sql/tables.js";
import { kindOf, literal, quotedName, tableName } from "../sql/dialect.js";
import { DUCKDB_DIALECT } from "./dialect.js";

/** The files of one table. A column of the table has its stored name in the files. */
export interface DuckdbFiles {
  /** The kind of the files. */
  readonly format: "parquet" | "csv" | "json";
  /** The paths. A path can have the marks `*` and `?`, and it can be an address that the instance can read. The host gives it, and not a person. */
  readonly paths: readonly string[];
  /** The column of the files with the id of each row. Without it, the id is the number of the row. */
  readonly id?: string;
}

/** This function gives the statement of the view of a file table. */
export function fileView(table: SqlTable, { format, paths, id }: DuckdbFiles): string {
  const { conversions, place } = DUCKDB_DIALECT;
  const quoted = (name: string): string => quotedName(DUCKDB_DIALECT, name);
  const number = "row_number() OVER ()";
  const cells: Readonly<Record<string, string>> = {
    [ID_COLUMN]: conversions.cast(id === undefined ? number : quoted(id), "id"),
    [REST_COLUMN]: conversions.cast("NULL", "json"),
    ...Object.fromEntries(
      table.columns.map(({ stored, type }) => {
        const kind = kindOf(type);
        return [stored, kind === "json" ? conversions.toJson(quoted(stored), kind) : conversions.cast(quoted(stored), kind)];
      }),
    ),
  };
  const items = [...cellColumns(table).map((name) => `${cells[name]!} AS ${quoted(name)}`), `${number} AS ${quoted(place.column)}`];
  return `CREATE OR REPLACE VIEW ${tableName(DUCKDB_DIALECT, table.stored)} AS SELECT ${items.join(", ")} FROM read_${format}([${paths.map(literal).join(", ")}])`;
}
