/** The files that DuckDB reads as tables. A file table is a view on its files, so each query reads the files as they are at that time. */

import { existsSync } from "node:fs";
import { join } from "node:path";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { writeFileAtomic } from "@procedures/fs/files";
import type { Bucket } from "../contract/bucket.js";
import { DatastoreRefusal } from "../contract/refusal.js";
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

/** The files of a bucket for `bucketFiles`. */
export interface BucketFilesOptions extends Omit<DuckdbFiles, "paths"> {
  /** The names of the files in the bucket. */
  readonly names: readonly string[];
  /** The folder of the host for the copies. It must exist, and the instance reads it. */
  readonly folder: string;
}

/**
 * This function copies files of a bucket to a folder of the host, and gives the source of a file table on them. A file store keeps the
 * chunks of a file, and DuckDB reads paths. The path has the hash of the name and the version, so the function copies a version one time.
 * It keeps the copies of the old versions: a query can read one of them at that time.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` when the bucket has no file with a name
 */
export async function bucketFiles(bucket: Pick<Bucket, "stream">, { names, folder, ...source }: BucketFilesOptions): Promise<DuckdbFiles> {
  const paths: string[] = [];
  for (const name of names) {
    const file = await bucket.stream(name);
    if (file === undefined) throw new DatastoreRefusal("BAD_ROWS", `The bucket has no file with the name "${name}"`);
    const path = join(folder, `${canonicalHash([name, file.info.version])}.${source.format}`);
    if (!existsSync(path)) await writeFileAtomic(path, file.chunks);
    paths.push(path);
  }
  return { ...source, paths };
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
