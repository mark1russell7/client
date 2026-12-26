/**
 * The entry `@procedures/datastore/postgres`: an adapter that keeps the tables of a catalog in one schema of Postgres 14 or later.
 * The SQL layer of the entry `@procedures/datastore/sql` does the work, and this adapter has the dialect of Postgres, its pool and its feed.
 *
 * ```ts
 * import pg from "pg";
 *
 * const pool = new pg.Pool({ connectionString });
 * const adapter = await postgresAdapter({ catalog, pool, schema: "garden" });
 * ```
 *
 * - Each namespace of the catalog is a schema of its own, with the name `<schema>:<stored name>`. A dropped namespace keeps its schema.
 * - A catalog that has a table in a different namespace moves the table when it opens. This is true for an older catalog too, so the rows stay.
 * - The caller makes the pool of the package `pg`, and closes it after the adapter. The adapter does not import `pg`.
 * - Each table has typed columns: `text`, `double precision`, `boolean` and `jsonb`. A list is `jsonb`, because the catalog has no type of a list item.
 * - Each change of the definitions is one transaction. A change that fails changes nothing.
 * - A trigger of each table tells each changed row with `NOTIFY`, so the feed has the writes of other programs too. The feed holds
 *   one connection of the pool, and it needs a connection to the server, not to a pooler of transactions.
 * - The changes during a lost connection of the feed have no message. A log record tells the new start.
 * - An arithmetic of a query that leaves the range of a double is a refusal. The reference evaluator gives no value there.
 */

import { realClock, type Clock } from "@procedures/client";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { openSqlAdapter } from "../sql/adapter.js";
import { contractLine, dialectWords, sqlCapabilities } from "../sql/capabilities.js";
import { serverDriver } from "../sql/server.js";
import { channelOf, postgresDialect } from "./dialect.js";
import { listenTo } from "./feed.js";
import { connectionOf, type PostgresPool } from "./pool.js";

export { postgresDialect, type PostgresDialectOptions } from "./dialect.js";
export type { PostgresClient, PostgresPool } from "./pool.js";

/** The capability list of the Postgres adapter. */
export const POSTGRES_CAPABILITIES: CapabilityList = sqlCapabilities({
  product: "Postgres",
  values: "The typed columns refuse a value of a wrong kind.",
  keys: "Postgres checks it at the commit.",
  container: "The adapter makes a table in one transaction.",
  type: "The adapter changes the type of the column in one transaction.",
  ...dialectWords(postgresDialect({ schema: "public", writer: "" })),
  feed: contractLine("store", "The adapter tells each commit of its process. A trigger of each table tells the writes of other programs with NOTIFY."),
});

/** The options of `postgresAdapter`. */
export interface PostgresAdapterOptions {
  /** The catalog of the store. The adapter makes or changes the tables of the schema for it when it opens. */
  readonly catalog: Catalog;
  /** A pool of the package `pg`. */
  readonly pool: PostgresPool;
  /** The schema of the tables. The adapter makes a schema that is not there. The default is `public`. */
  readonly schema?: string;
  /** The clock of the waits before the feed opens its connection again. */
  readonly clock?: Clock;
}

/** The standard global `crypto`. The types of this package have no DOM and no Node.js. */
const { crypto } = globalThis as unknown as { readonly crypto: { randomUUID(): string } };

/** This function makes an adapter of a schema of Postgres with the tables of a catalog. */
export function postgresAdapter({ catalog, pool, schema = "public", clock = realClock }: PostgresAdapterOptions): Promise<StoreAdapter> {
  const writer = crypto.randomUUID();
  const dialect = postgresDialect({ schema, writer });
  return openSqlAdapter({
    dialect,
    catalog,
    capabilities: POSTGRES_CAPABILITIES,
    driver: {
      ...serverDriver(dialect, () => connectionOf(pool)),
      watch: (tell) => listenTo({ pool, channel: channelOf(schema), writer, clock, tell }),
      close: async () => undefined,
    },
  });
}
