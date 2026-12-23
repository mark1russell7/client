/**
 * The contract tests of a store adapter, on the MySQL adapter, against a real server. Set `MYSQL_TEST_URL`: the job `sql` of CI
 * starts MySQL and MariaDB, and sets `MYSQL_TEST_PRODUCT`. Without the URL, the tests do not start. Each adapter gets a new
 * database, and the end of the file drops each one. The client of the tests has the shape of `mysql2/promise`.
 */

import { afterAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { mysqlPool } from "../../test/mysql-wire.js";
import { describeServerStore } from "../../test/server-store.js";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter } from "../contract/index.js";
import { CONTRACT_CATALOG, NEXT_CATALOG, PEOPLE, row } from "../testing/fixtures.js";
import { describeAdapterContract } from "../testing/index.js";
import { MARIADB_CAPABILITIES, MYSQL_CAPABILITIES, mysqlAdapter } from "./index.js";

const url = process.env["MYSQL_TEST_URL"] ?? "";
const product = process.env["MYSQL_TEST_PRODUCT"] === "MariaDB" ? "MariaDB" : "MySQL";
const live = url !== "";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const server = mysqlPool({ url: url === "" ? "mysql://root@127.0.0.1:3306" : url });
const pools = new Map<string, ReturnType<typeof mysqlPool>>();
let places = 0;

/** This function gives the name of a new database. */
const place = (): string => `test_${suffix}_${places++}`;

/** This function does one statement on the server. */
async function ask(sql: string): Promise<unknown> {
  const connection = await server.getConnection();
  const [result] = await connection.query(sql);
  connection.release();
  return result;
}

async function open(catalog: Catalog, database: string): Promise<StoreAdapter> {
  if (!pools.has(database)) {
    pools.set(database, mysqlPool({ url, database }));
    await ask(`CREATE DATABASE \`${database}\``);
  }
  const pool = pools.get(database)!;
  const adapter = await mysqlAdapter({ catalog, pool });
  // Each place has its own pool. A pool that stays open holds a connection, and the server permits 151 of them.
  const close = async (): Promise<void> => {
    await adapter.close();
    pool.end();
  };
  return { ...adapter, close };
}

afterAll(async () => {
  for (const [database, pool] of pools) {
    pool.end();
    await ask(`DROP DATABASE \`${database}\``);
  }
  server.end();
});

describeAdapterContract("mysqlAdapter", { create: (catalog) => open(catalog, place()), table: tableOf(product) }, { describe: describe.runIf(live), it });
describeServerStore(`the ${product} adapter`, { live, place, open: async (catalog, database) => open(catalog, database), checkedAt: "write" });

describe.runIf(live)(`the definitions of ${product}`, () => {
  it("finds the product from the version of the server", async () => {
    const adapter = await open(CONTRACT_CATALOG, place());
    expect(adapter.capabilities).toBe(product === "MariaDB" ? MARIADB_CAPABILITIES : MYSQL_CAPABILITIES);
    await adapter.close();
  });

  it("puts the old tables back after a change that fails in the middle, because a definition commits at once", async () => {
    const database = place();
    const adapter = await open(CONTRACT_CATALOG, database);
    await adapter.write(PEOPLE.slice(0, 2).map((one) => ({ type: "set", collection: "s-people", id: one.id, row: one })));
    await adapter.write([0, 1].map((n) => ({ type: "set", collection: "s-notes", id: `n${n}`, row: row(`n${n}`, { person: "p1" }) })));
    // The new catalog adds a table, and it changes a link to one row for each person. Two notes have the same person, so the unique index fails.
    const after: Catalog = { ...NEXT_CATALOG, links: NEXT_CATALOG.links.map((link) => (link.id.startsWith("lnk-notes") ? { ...link, cardinality: "one-to-one" as const } : link)) };
    await expect(adapter.reshape!({ before: CONTRACT_CATALOG, after })).rejects.toMatchObject({ code: "BAD_ROWS" });
    const tables = (await ask(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = '${database}'`)) as { name: string }[];
    expect(tables.map(({ name }) => name)).not.toContain("s-plants");
    expect(await adapter.collection("s-people").getAll()).toEqual(PEOPLE.slice(0, 2));
    await adapter.write([{ type: "set", collection: "s-notes", id: "n2", row: row("n2", { person: "p1" }) }]);
    expect(await adapter.collection("s-notes").getAll()).toHaveLength(3);
    // The same change passes after the bad rows go.
    await adapter.write(["n1", "n2"].map((id) => ({ type: "delete", collection: "s-notes", id })));
    await adapter.reshape!({ before: CONTRACT_CATALOG, after });
    await adapter.close();
  });

  it("refuses an id that is too long, and a session with no strict mode", async () => {
    const database = place();
    const adapter = await open(CONTRACT_CATALOG, database);
    const id = "x".repeat(256);
    await expect(adapter.write([{ type: "set", collection: "s-teams", id, row: row(id, {}) }])).rejects.toMatchObject({ code: "BAD_ROWS" });
    await adapter.close();
    const pool = pools.get(database)!;
    const loose = {
      getConnection: async () => {
        const connection = await pool.getConnection();
        await connection.query("SET SESSION sql_mode = ''");
        return { ...connection, release: () => connection.destroy() };
      },
    };
    await expect(mysqlAdapter({ catalog: CONTRACT_CATALOG, pool: loose })).rejects.toMatchObject({ code: "BAD_ADAPTER" });
  });
});
