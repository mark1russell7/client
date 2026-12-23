/**
 * The faults of a real network between the MySQL adapter and a real server. Set `MYSQL_TEST_URL`: the job `sql` of CI starts MySQL and
 * MariaDB. Without the URL, the tests do not start. Each case gets a new database, and the end of the file drops each one.
 */

import { afterAll } from "vitest";
import { mysqlPool } from "../../test/mysql-wire.js";
import { describeServerFaults } from "../../test/server-faults.js";
import { mysqlAdapter } from "./index.js";

const url = process.env["MYSQL_TEST_URL"] ?? "";
const product = process.env["MYSQL_TEST_PRODUCT"] === "MariaDB" ? "MariaDB" : "MySQL";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const databases = new Set<string>();
const server = mysqlPool({ url: url === "" ? "mysql://root@127.0.0.1:3306" : url });
let places = 0;

/** This function does one statement on the server. */
async function ask(sql: string): Promise<void> {
  const connection = await server.getConnection();
  await connection.query(sql);
  connection.release();
}

afterAll(async () => {
  for (const database of databases) await ask(`DROP DATABASE \`${database}\``);
  server.end();
});

describeServerFaults(`the ${product} adapter`, {
  url,
  place: () => `faults_${suffix}_${places++}`,
  open: async (address, catalog, database) => {
    if (!databases.has(database)) {
      await ask(`CREATE DATABASE \`${database}\``);
      databases.add(database);
    }
    const pool = mysqlPool({ url: address, database });
    try {
      const adapter = await mysqlAdapter({ catalog, pool });
      return {
        ...adapter,
        close: async () => {
          await adapter.close();
          pool.end();
        },
      };
    } catch (error) {
      pool.end();
      throw error;
    }
  },
});
