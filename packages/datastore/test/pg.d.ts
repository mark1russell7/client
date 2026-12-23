/** The part of the package `pg` that the tests use. The package has no types of its own. */
declare module "pg" {
  import type { PostgresPool } from "../src/postgres/index.js";

  /** A pool of connections. */
  class Pool implements PostgresPool {
    constructor(options: { readonly connectionString: string; readonly max?: number; readonly connectionTimeoutMillis?: number; readonly query_timeout?: number });
    connect: PostgresPool["connect"];
    query(text: string, values?: unknown[]): Promise<{ readonly rows: Record<string, unknown>[] }>;
    on(event: "error", listener: (error: Error) => void): this;
    end(): Promise<void>;
  }
  const pg: { readonly Pool: typeof Pool };
  export default pg;
}
