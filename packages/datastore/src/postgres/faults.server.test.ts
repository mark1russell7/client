/**
 * The faults of a real network between the Postgres adapter and a real server. Set `POSTGRES_TEST_URL`: the job `sql` of CI starts the
 * server. Without the URL, the tests do not start. Each case gets a new schema, and the end of the file drops each one.
 */

import pg from "pg";
import { afterAll } from "vitest";
import { describeServerFaults } from "../../test/server-faults.js";
import { postgresAdapter } from "./index.js";

const url = process.env["POSTGRES_TEST_URL"] ?? "";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const schemas: string[] = [];

/** This function makes a pool. A connection that waits in the pool can end too, and the pool then drops it. */
function poolOf(address: string): InstanceType<typeof pg.Pool> {
  const pool = new pg.Pool({ connectionString: address, max: 2, connectionTimeoutMillis: 5_000, query_timeout: 10_000 });
  pool.on("error", () => undefined);
  return pool;
}

afterAll(async () => {
  if (url === "") return;
  const pool = poolOf(url);
  for (const schema of schemas) await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await pool.end();
});

describeServerFaults("the Postgres adapter", {
  url,
  place: () => {
    schemas.push(`faults_${suffix}_${schemas.length}`);
    return schemas.at(-1)!;
  },
  open: async (address, catalog, schema) => {
    const pool = poolOf(address);
    try {
      const adapter = await postgresAdapter({ catalog, pool, schema });
      return {
        ...adapter,
        close: async () => {
          await adapter.close();
          await pool.end();
        },
      };
    } catch (error) {
      await pool.end();
      throw error;
    }
  },
});
