/** The part of a pool of the package `pg` that the adapter uses, and its connections for the SQL layer. */

import type { SqlRecord } from "../sql/program.js";
import type { SqlConnection } from "../sql/server.js";

/** A connection of a pool of `pg`. */
export interface PostgresClient {
  readonly query: (query: { readonly text: string; readonly values?: unknown[]; readonly queryMode?: "extended" }) => Promise<{ readonly rows: SqlRecord[]; readonly rowCount: number | null }>;
  on(event: "notification", listener: (message: { readonly payload?: string | undefined }) => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  on(event: "end", listener: () => void): unknown;
  removeListener(event: "error", listener: (error: Error) => void): unknown;
  /** This function gives the connection back. With `true`, the pool closes it. */
  release(isBroken?: boolean): void;
}

/** A pool of the package `pg`. The caller makes it and closes it. */
export interface PostgresPool {
  connect(): Promise<PostgresClient>;
}

/** This function takes a connection of a pool for the SQL layer. */
export async function connectionOf(pool: PostgresPool): Promise<SqlConnection> {
  const client = await pool.connect();
  let isLost = false;
  // The query of now gives the error too. Without a listener, a lost connection stops the process.
  const lost = (): void => {
    isLost = true;
  };
  client.on("error", lost);
  return {
    run: async ({ kind, text, parameters }) => {
      // The extended protocol takes one statement only, so no second statement hides in the text of a person.
      const { rows, rowCount } = await client.query(kind === "native" ? { text, values: [...parameters], queryMode: "extended" } : parameters.length === 0 ? { text } : { text, values: [...parameters] });
      return { rows, changes: rowCount ?? 0 };
    },
    release: (isBroken) => {
      client.removeListener("error", lost);
      client.release(isBroken || isLost);
    },
  };
}
