/**
 * The faults of the connections of an SQL store with a server: seeded plans of rigor-chaos cut, reset and delay the statements of a
 * pool. The engine is in memory, and the pool keeps a dead connection until the driver tells it. The tests with a real server and a
 * real network are in `postgres/faults.server.test.ts` and `mysql/faults.server.test.ts`.
 */

import { faultPlan, faultPlanOf, type Fault } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkFaultyChange, checkFaultyWrites, FAULT_ALGEBRA, FAULT_BATCHES, FAULT_CHANGES } from "../../test/fault-checks.js";
import { faultyPool, type FaultyPool } from "../../test/faulty-connections.js";
import { STORE_SECRET } from "../../test/faulty-adapter.js";
import { onePool, SECOND_CAPABILITIES, secondDialect, type OnePool } from "../../test/second-dialect.js";
import type { Catalog } from "../catalog/records.js";
import { openDatastore, type StoreAdapter } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { openSqlAdapter, read, serverDriver, type SqlConnection, type SqlDialect } from "./index.js";

const NO_FRAME = { begin: [], end: [], fail: [] };
/** The dialects of the tests: the two ways to check a link, and a store whose definitions commit at once, as in MySQL. */
const DIALECTS: readonly (readonly [string, SqlDialect])[] = [
  ["late", secondDialect("late")],
  ["early", secondDialect("early")],
  ["early with no rollback", { ...secondDialect("early"), rollsBack: false, definitions: NO_FRAME }],
];

const openOn = (dialect: SqlDialect, catalog: Catalog, connect: () => Promise<SqlConnection>): Promise<StoreAdapter> =>
  openSqlAdapter({ dialect, catalog, capabilities: SECOND_CAPABILITIES, driver: { ...serverDriver(dialect, connect), close: async () => undefined } });

/** This function opens a store with a pool that can have faults, and an adapter on the same tables with no fault. */
async function begin(dialect: SqlDialect): Promise<{ readonly pool: OnePool; readonly faulty: FaultyPool; readonly direct: StoreAdapter; readonly adapter: StoreAdapter }> {
  const pool = onePool();
  const faulty = faultyPool(pool);
  const direct = await openOn(dialect, CONTRACT_CATALOG, pool.connect);
  return { pool, faulty, direct, adapter: await openOn(dialect, CONTRACT_CATALOG, faulty.connect) };
}

const cutAt = (frame: number, direction: Fault["direction"], connection = 0): Fault => ({ connection, direction, at: { frame }, kind: "cut" });

describe.each(DIALECTS)("the dialect %s behind faults", (_name, dialect) => {
  it("loses no write with a success answer, and leaves each other batch whole or not there", async () => {
    const count = { faults: 0, kept: 0 };
    await fc.assert(
      fc.asyncProperty(FAULT_BATCHES, fc.nat(1_000_000), async (batches, seed) => {
        const { pool, faulty, direct, adapter } = await begin(dialect);
        faulty.start(faultPlan({ connections: 40, perConnection: 1, kinds: { cut: 1, reset: 1, delay: 1 }, within: { frame: 12 }, ranges: { delayMs: [1, 2], delayForMs: [1, 2] } }, seed));
        await checkFaultyWrites(openDatastore({ catalog: CONTRACT_CATALOG, adapter }), direct, batches, count);
        expect(faulty.leaks).toBe(0);
        pool.db.close();
      }),
      { seed: seedOf("datastore: faults in the statements"), numRuns: 40 },
    );
    // The plans reach the two cases: a write that is not there, and a write that lost only its answer.
    expect([count.faults > 20, count.kept > 0]).toEqual([true, true]);
  });

  it("ends a change of the definitions after a cut at each statement, when a person tries the same change again", async () => {
    const start = async () => {
      const own = await begin(dialect);
      await openDatastore({ catalog: CONTRACT_CATALOG, adapter: own.direct, changes: FAULT_ALGEBRA }).change([]);
      await own.direct.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }]);
      return { ...own, store: openDatastore({ catalog: CONTRACT_CATALOG, adapter: own.adapter, changes: FAULT_ALGEBRA }) };
    };
    const clean = await start();
    clean.faulty.start(faultPlanOf([]));
    expect(await clean.store.change(FAULT_CHANGES)).toMatchObject({ ok: true });
    const steps = clean.faulty.statements.length;
    expect(clean.faulty.statements.some((text) => text.startsWith("CREATE TABLE"))).toBe(true);
    clean.pool.db.close();

    let faults = 0;
    for (let frame = 0; frame < steps; frame++) {
      for (const direction of ["up", "down"] as const) {
        const { pool, faulty, store } = await start();
        faulty.start(faultPlanOf([cutAt(frame, direction)]));
        faults += await checkFaultyChange(store, (catalog) => openOn(dialect, catalog, pool.connect), 1);
        expect(faulty.leaks).toBe(0);
        pool.db.close();
      }
    }
    // Each cut stops the change. Only the lost answer of the last commit gives a success.
    expect(faults).toBe(2 * steps - 1);
  });

  it("does not give a connection back as good after a read that lost its answer", async () => {
    for (const direction of ["up", "down"] as const) {
      const { pool, faulty, adapter } = await begin(dialect);
      const people = openDatastore({ catalog: CONTRACT_CATALOG, adapter }).collection("people");
      faulty.start(faultPlanOf([cutAt(0, direction)]));
      const fault = (await people.get("p1").catch((error: unknown) => error)) as Error;
      expect(fault).toMatchObject({ code: "STORE_CUT", work: "read", changed: "nothing", retryable: true });
      expect(fault.message).not.toContain(STORE_SECRET);
      // The same call again gets a new connection.
      expect(await people.get("p1")).toBeUndefined();
      expect(faulty.leaks).toBe(0);
      pool.db.close();
    }
  });
});

it("gives a lock of the definitions its code, and a person can try the same change again", async () => {
  const dialect = secondDialect("late");
  let locked = 1;
  const pool = onePool();
  const behindLock: SqlDialect = { ...dialect, definitions: { ...dialect.definitions, begin: [...dialect.definitions.begin, read("SELECT 1 AS locked")] } };
  const connect = async (): Promise<SqlConnection> => {
    const connection = await pool.connect();
    return { ...connection, run: async (statement) => (statement.text === "SELECT 1 AS locked" ? { rows: [{ locked }], changes: 0 } : connection.run(statement)) };
  };
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await openOn(behindLock, CONTRACT_CATALOG, connect), changes: FAULT_ALGEBRA });
  locked = 0;
  await expect(store.change(FAULT_CHANGES)).rejects.toMatchObject({ code: "STORE_BUSY", work: "definitions", retryable: true });
  expect(store.catalog).toEqual(CONTRACT_CATALOG);
  locked = 1;
  expect(await store.change(FAULT_CHANGES)).toMatchObject({ ok: true });
  pool.db.close();
});
