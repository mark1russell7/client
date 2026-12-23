/** The part of the package `@duckdb/node-api` that the adapter uses, and its connections for the SQL layer. */

import type { SqlRecord } from "../sql/program.js";
import type { SqlConnection } from "../sql/server.js";

/** The answer of a statement. */
export interface DuckdbReader {
  /** This function gives the rows with JSON values: a large whole number is a text, and a date too. */
  getRowObjectsJson(): SqlRecord[];
}

/** A prepared statement. */
export interface DuckdbStatement {
  bind(values: (string | number | null)[]): void;
  runAndReadAll(): Promise<DuckdbReader>;
}

/** A connection of an instance. */
export interface DuckdbConnection {
  /** This function takes one statement only. DuckDB refuses a text with two. */
  prepare(sql: string): Promise<DuckdbStatement>;
  closeSync(): void;
}

/** An instance of `@duckdb/node-api`. The caller makes it and closes it. */
export interface DuckdbInstance {
  connect(): Promise<DuckdbConnection>;
}

/** This function gives the count of the rows that a write changed. DuckDB gives it as one row with the column `Count`. */
function countOf([first, ...others]: readonly SqlRecord[]): number | undefined {
  return first !== undefined && others.length === 0 && Object.keys(first).join() === "Count" ? Number(first["Count"]) : undefined;
}

/** This function opens a connection of an instance for the SQL layer. A connection is cheap, so no pool keeps one. */
export async function connectionOf(instance: DuckdbInstance): Promise<SqlConnection> {
  const connection = await instance.connect();
  return {
    run: async ({ kind, text, parameters }) => {
      const statement = await connection.prepare(text);
      if (parameters.length > 0) statement.bind([...parameters]);
      const rows = (await statement.runAndReadAll()).getRowObjectsJson();
      const count = kind === "read" ? undefined : countOf(rows);
      return count === undefined ? { rows, changes: 0 } : { rows: [], changes: count };
    },
    release: () => connection.closeSync(),
  };
}
