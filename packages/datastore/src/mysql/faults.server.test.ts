/**
 * The faults of a real network between the MySQL adapter and a real server. Set `MYSQL_TEST_URL`: the job `sql` of CI starts MySQL and
 * MariaDB. Without the URL, the tests do not start. Each case gets a new database, and the end of the file drops each one.
 */

import { afterAll } from "vitest";
import { mysqlDatabases } from "../../test/mysql-databases.js";
import { mysqlPool } from "../../test/mysql-wire.js";
import { describeServerFaults } from "../../test/server-faults.js";
import { mysqlAdapter } from "./index.js";

const url = process.env["MYSQL_TEST_URL"] ?? "";
const product = process.env["MYSQL_TEST_PRODUCT"] === "MariaDB" ? "MariaDB" : "MySQL";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const server = mysqlPool({ url: url === "" ? "mysql://root@127.0.0.1:3306" : url });
const databases = mysqlDatabases(server);
let places = 0;

afterAll(async () => {
  await databases.drop();
  server.end();
});

describeServerFaults(`the ${product} adapter`, {
  url,
  place: () => `faults_${suffix}_${places++}`,
  open: async (address, catalog, database) => {
    await databases.make(database);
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
