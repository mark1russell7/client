/**
 * The contract tests of a store adapter, on the Postgres adapter, against a real server. Set `POSTGRES_TEST_URL`: the job `sql` of CI
 * starts the server. Without the URL, the tests do not start. Each adapter gets a new schema, and the end of the file drops each one.
 */

import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeServerStore } from "../../test/server-store.js";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter, StoreChange } from "../contract/index.js";
import { CONTRACT_CATALOG, NEXT_CATALOG, row } from "../testing/fixtures.js";
import { describeAdapterContract } from "../testing/index.js";
import { postgresAdapter } from "./index.js";

const url = process.env["POSTGRES_TEST_URL"];
const live = url !== undefined && url !== "";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const schemas: string[] = [];
// The pool opens no connection before the first use.
const pool = new pg.Pool({ connectionString: url ?? "", max: 40 });
// A connection that waits in the pool can end too: a test stops connections of the server.
pool.on("error", () => undefined);

/** This function gives the name of a new schema. It needs quotes. */
const place = (): string => {
  schemas.push(`Test "${suffix}" ${schemas.length}`);
  return schemas.at(-1)!;
};
const open = (catalog: Catalog, schema: string): Promise<StoreAdapter> => postgresAdapter({ catalog, pool, schema });
/** This function gives the id of the row of a change. A clear of a table has no id. */
const idOf = (change: StoreChange): string => ("id" in change ? change.id : "");
const wait = (ms: number): Promise<void> => new Promise((resolve) => void setTimeout(resolve, ms));

afterAll(async () => {
  if (live) for (const schema of schemas) await pool.query(`DROP SCHEMA IF EXISTS "${schema.replaceAll('"', '""')}" CASCADE`);
  await pool.end();
});

describeAdapterContract("postgresAdapter", { create: (catalog) => open(catalog, place()), table: tableOf("Postgres") }, { describe: describe.runIf(live), it });
describeServerStore("the Postgres adapter", { live, place, open, checkedAt: "commit" });

describe.runIf(live)("the feed of Postgres", () => {
  /** This function writes rows with an adapter until the list has a change of one of them. */
  async function writeUntilSeen(writer: StoreAdapter, seen: readonly StoreChange[], collection: string, prefix: string): Promise<void> {
    const deadline = Date.now() + 20_000;
    for (let round = 0; !seen.some((change) => idOf(change).startsWith(prefix)) && Date.now() < deadline; round++) {
      const id = `${prefix}${round}`;
      await writer.write([{ type: "set", collection, id, row: row(id, { title: "Far" }) }]);
      await wait(200);
    }
  }

  it("has the writes of a different program, and each own write one time, also after a lost connection and a new table", { timeout: 90_000 }, async () => {
    const schema = place();
    const watcher = await open(CONTRACT_CATALOG, schema);
    const writer = await open(CONTRACT_CATALOG, schema);
    const seen: StoreChange[] = [];
    watcher.observe!((changes) => seen.push(...changes));
    await writeUntilSeen(writer, seen, "s-teams", "first");
    expect(seen).toContainEqual({ type: "set", collection: "s-teams", id: expect.stringMatching(/^first/), value: expect.objectContaining({ values: { s_title: "Far" } }) });

    await watcher.write([{ type: "set", collection: "s-teams", id: "own", row: row("own", { title: "Near" }) }]);
    await writer.write([{ type: "delete", collection: "s-teams", id: "own" }]);
    await wait(1_000);
    expect(seen.filter((change) => idOf(change) === "own")).toEqual([{ type: "set", collection: "s-teams", id: "own", value: row("own", { title: "Near" }) }, { type: "delete", collection: "s-teams", id: "own" }]);

    // The server stops the connection of the feed. The watcher opens a new one.
    const { rows } = await pool.query("SELECT pg_terminate_backend(pid) AS stopped FROM pg_stat_activity WHERE query LIKE 'LISTEN %' AND pid <> pg_backend_pid()");
    expect(rows).toContainEqual({ stopped: true });
    await writeUntilSeen(writer, seen, "s-teams", "second");
    expect(seen.some((change) => idOf(change).startsWith("second"))).toBe(true);

    await watcher.reshape!({ before: CONTRACT_CATALOG, after: NEXT_CATALOG });
    const next = await open(NEXT_CATALOG, schema);
    const added = NEXT_CATALOG.tables.find(({ id }) => !CONTRACT_CATALOG.tables.some((table) => table.id === id))!;
    await writeUntilSeen(next, seen, added.stored, "third");
    expect(seen.some((change) => idOf(change).startsWith("third"))).toBe(true);
    await Promise.all([watcher.close(), writer.close(), next.close()]);
  });

  it("does the writes of many transactions on the same rows, one after the other", { timeout: 60_000 }, async () => {
    const adapter = await open(CONTRACT_CATALOG, place());
    await Promise.all(Array.from({ length: 6 }, (_, n) => adapter.write(["g1", "g2"].map((id) => ({ type: "set", collection: "s-teams", id, row: row(id, { title: `Team ${n}` }) })))));
    const [first, second] = await adapter.collection("s-teams").getAll();
    expect(first!.values).toEqual(second!.values);
    await adapter.close();
  });
});
