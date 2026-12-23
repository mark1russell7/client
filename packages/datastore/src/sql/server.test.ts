/**
 * The driver of a store with a server, and the adapter on it: a new try after a conflict, a connection with a state that is not
 * known, the lock of the definitions, a store with no rollback, the feed of other programs, and the telemetry of each one.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { onePool, secondAdapter, secondDialect, SECOND_CAPABILITIES } from "../../test/second-dialect.js";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter, StoreChange, StoreWrite } from "../contract/index.js";
import { CONTRACT_CATALOG, NEXT_CATALOG, PEOPLE, row } from "../testing/fixtures.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SQL_RETRIES, DATASTORE_WATCH_EVENT } from "../telemetry.js";
import type { SqlNative } from "./dialect.js";
import { openSqlAdapter, read, refusalOf, serverDriver, TRANSACTION_TRIES, type SqlConnection, type SqlDialect, type SqlDriver, type SqlFault, type SqlNote } from "./index.js";

/** An error of the store with the fault of the test. */
class StoreError extends Error {
  readonly fault: SqlFault | undefined;
  constructor(fault?: SqlFault) {
    super("the store stopped the statement");
    this.fault = fault;
  }
}

const base = secondDialect("late");
const dialect: SqlDialect = { ...base, faultOf: (error) => (error instanceof StoreError ? error.fault : base.faultOf(error)) };

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterEach(async () => {
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** The faults of a store: `before` can throw before a statement. The list `released` has the state of each connection at its release. */
interface Faults {
  before: (text: string) => void;
  readonly released: boolean[];
}

/** This function opens an adapter on a store with faults. */
async function open(options: { readonly dialect?: SqlDialect; readonly watch?: SqlDriver["watch"] } = {}) {
  const pool = onePool();
  const faults: Faults = { before: () => undefined, released: [] };
  const connect = async (): Promise<SqlConnection> => {
    const connection = await pool.connect();
    return {
      run: async (statement) => {
        faults.before(statement.text);
        return connection.run(statement);
      },
      release: (isBroken) => {
        faults.released.push(isBroken);
        connection.release(isBroken);
      },
    };
  };
  const used = options.dialect ?? dialect;
  const driver: SqlDriver = { ...serverDriver(used, connect), ...(options.watch === undefined ? {} : { watch: options.watch }), close: async () => pool.db.close() };
  const adapter = await openSqlAdapter({ dialect: used, catalog: CONTRACT_CATALOG, capabilities: SECOND_CAPABILITIES, driver });
  faults.released.length = 0;
  pool.done.length = 0;
  return { adapter, faults, pool };
}

const setPerson = (adapter: StoreAdapter): Promise<boolean[]> => adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }]) as Promise<boolean[]>;

/** This function makes a fault that comes some times at a statement. */
function failing(start: string, times: number, error: Error): (text: string) => void {
  let left = times;
  return (text) => {
    if (text.startsWith(start) && left-- > 0) throw error;
  };
}

describe("a transaction", () => {
  it("starts again after a conflict with a different transaction, and counts each new start", async () => {
    const { adapter, faults } = await open();
    faults.before = failing("COMMIT", 2, new StoreError("retry"));
    expect(await setPerson(adapter)).toEqual([true]);
    expect(await adapter.collection("s-people").getAll()).toEqual([PEOPLE[0]]);
    const points = (await capture.metricPoints()).filter(({ name }) => name === DATASTORE_SQL_RETRIES);
    expect(points.map(({ attributes }) => attributes)).toEqual([{ [DATASTORE_ATTRIBUTES.system]: base.system }]);
    await adapter.close();
  });

  it("gives the error of the store after the last try, and the store has no row of it", async () => {
    const { adapter, faults } = await open();
    faults.before = failing("COMMIT", TRANSACTION_TRIES, new StoreError("retry"));
    await expect(setPerson(adapter)).rejects.toThrow("the store stopped the statement");
    expect(faults.released).toEqual(Array.from({ length: TRANSACTION_TRIES }, () => false));
    expect(await adapter.collection("s-people").getAll()).toEqual([]);
    await adapter.close();
  });

  it("does not start again after a different error, and does not give a connection back when the rollback fails", async () => {
    const { adapter, faults, pool } = await open();
    const commit = failing("COMMIT", 1, new StoreError());
    const rollback = failing("ROLLBACK", 1, new Error("the connection is lost"));
    faults.before = (text) => {
      commit(text);
      rollback(text);
    };
    await expect(setPerson(adapter)).rejects.toThrow("the store stopped the statement");
    expect(faults.released).toEqual([true]);
    pool.db.exec("ROLLBACK");
    await adapter.close();
  });
});

describe("a text of a person", () => {
  it("uses its connection one time, because its session can hold the next work to reads. This is also so when the store refuses the text", async () => {
    const reads: SqlNative = { how: "the test holds the session to reads", reads: { begin: [], end: [], fail: [] }, read: (sql, values) => [read(sql, values)], isWrite: () => true };
    const { adapter, faults } = await open({ dialect: { ...dialect, native: reads } });
    expect(await adapter.native!.read("SELECT 1 AS n", [], 11)).toMatchObject({ rows: [{ n: 1 }] });
    await expect(adapter.native!.read("SELECT no_column", [], 11)).rejects.toBeDefined();
    await expect(adapter.native!.write("DELETE FROM no_table", [], 11)).rejects.toBeDefined();
    expect(faults.released).toEqual([true, true, true]);
    await adapter.close();
  });
});

describe("the error of a store", () => {
  it.each(["link", "unique", "value", "range"] as const)("with the fault %s is a refusal with no text of the store", (fault) => {
    expect(refusalOf(dialect, new StoreError(fault))).toMatchObject({ code: "BAD_ROWS", message: expect.not.stringContaining("the store stopped the statement") });
  });

  it("with no fault, or after the last try, goes to the caller", () => {
    for (const error of [new StoreError(), new StoreError("retry")]) expect(refusalOf(dialect, error)).toBe(error);
  });
});

describe("a change of the definitions", () => {
  it("does not start when a different program holds the lock", async () => {
    const locked: SqlDialect = { ...dialect, definitions: { ...dialect.definitions, begin: [...dialect.definitions.begin, read("SELECT 0 AS locked")] } };
    await expect(open({ dialect: locked })).rejects.toThrow(/holds the lock/);
  });

  it("starts when the lock is free", async () => {
    const free: SqlDialect = { ...dialect, definitions: { ...dialect.definitions, begin: [...dialect.definitions.begin, read("SELECT 1 AS locked")] } };
    await (await open({ dialect: free })).adapter.close();
  });

  it("puts the old definitions back in a store with no rollback, and gives the first error", async () => {
    const { adapter, faults, pool } = await open({ dialect: { ...dialect, rollsBack: false, definitions: { begin: [], end: [], fail: [] } } });
    // The new catalog has a new column, a new table and a new delete rule. The last step fails: the drop of the old key.
    const after = { ...NEXT_CATALOG, links: NEXT_CATALOG.links.map((link) => (link.id === "lnk-owned00000" ? { ...link, onDelete: "clear" as const } : link)) };
    const drop = failing("ALTER TABLE `s-tasks` DROP", 1, new StoreError());
    faults.before = drop;
    await expect(adapter.reshape!({ before: CONTRACT_CATALOG, after })).rejects.toThrow("the store stopped the statement");
    // The store has the old key again: a delete of a person with a task is refused.
    const keys = pool.db.prepare("SELECT COUNT(*) AS n FROM temp.keys WHERE owner = 's-tasks'").get();
    expect(keys).toEqual({ n: 2 });
    // The change made a table that was not there before, so it goes again. The old tables stay.
    const names = pool.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => name);
    expect(names).toContain("s-tasks");
    expect(names).not.toContain("s-plants");
    await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }, { type: "set", collection: "s-tasks", id: "t1", row: row("t1", { owner: "p1" }) }]);
    await expect(adapter.write([{ type: "delete", collection: "s-people", id: "p1" }])).rejects.toMatchObject({ code: "BAD_ROWS" });
    await adapter.close();
  });
});

describe("a store with no rollback", () => {
  it("gives the first error, also when the old definitions do not come back", async () => {
    const { adapter, faults } = await open({ dialect: { ...dialect, rollsBack: false, definitions: { begin: [], end: [], fail: [] } } });
    let isFirst = true;
    faults.before = (text) => {
      if (!isFirst) throw new Error("the connection is lost");
      if (!text.startsWith("CREATE TABLE")) return;
      isFirst = false;
      throw new StoreError();
    };
    await expect(adapter.reshape!({ before: CONTRACT_CATALOG, after: NEXT_CATALOG })).rejects.toThrow("the store stopped the statement");
    await adapter.close();
  });
});

describe("a store with no rollback after a time-out", () => {
  it("gets no undo, because the statement that lost its answer can still run", async () => {
    const { adapter, faults } = await open({ dialect: { ...dialect, rollsBack: false, definitions: { begin: [], end: [], fail: [] } } });
    const later: string[] = [];
    let isLost = false;
    faults.before = (text) => {
      if (isLost) later.push(text);
      if (isLost || !text.startsWith("CREATE TABLE")) return;
      isLost = true;
      throw Object.assign(new Error("Query inactivity timeout"), { code: "PROTOCOL_SEQUENCE_TIMEOUT" });
    };
    await expect(adapter.reshape!({ before: CONTRACT_CATALOG, after: NEXT_CATALOG })).rejects.toMatchObject({ code: "PROTOCOL_SEQUENCE_TIMEOUT" });
    expect(later).toEqual([]);
    expect(faults.released).toEqual([true]);
    // The same change again ends it on a new connection.
    faults.before = () => undefined;
    await adapter.reshape!({ before: CONTRACT_CATALOG, after: NEXT_CATALOG });
    await adapter.close();
  });
});

describe("a store that checks a key at each write", () => {
  const early: SqlDialect = { ...secondDialect("early"), faultOf: dialect.faultOf };

  it("gives an error that is not of a link, also when it comes with the second try of a delete", async () => {
    const { adapter, faults } = await open({ dialect: early });
    await adapter.write([{ type: "set", collection: "s-people", id: PEOPLE[0]!.id, row: PEOPLE[0]! }, { type: "set", collection: "s-tasks", id: "t1", row: row("t1", { owner: PEOPLE[0]!.id }) }]);
    let deletes = 0;
    faults.before = (text) => {
      if (text.startsWith("DELETE FROM `s-people`") && ++deletes === 2) throw new StoreError();
    };
    const batch: StoreWrite[] = [{ type: "delete", collection: "s-people", id: PEOPLE[0]!.id }, { type: "delete", collection: "s-tasks", id: "t1" }];
    await expect(adapter.write(batch)).rejects.toThrow("the store stopped the statement");
    expect(deletes).toBe(2);
    expect(await adapter.collection("s-people").getAll()).toHaveLength(1);
    faults.before = () => undefined;
    expect(await adapter.write(batch)).toEqual([true, true]);
    await adapter.close();
  });

  it("clears a table with links to its own rows", async () => {
    const people = CONTRACT_CATALOG.tables.find(({ name }) => name === "people")!;
    const link = CONTRACT_CATALOG.links.find(({ id }) => id.startsWith("lnk-notes"))!;
    const catalog: Catalog = {
      ...CONTRACT_CATALOG,
      columns: [...CONTRACT_CATALOG.columns, { id: "col-parent0000", table: people.id, name: "parent", stored: "s_parent", type: "ref", link: "lnk-parent0000", side: "left", order: 9 }],
      links: [...CONTRACT_CATALOG.links, { ...link, id: "lnk-parent0000", left: { table: people.id, name: "parent" }, right: { table: people.id }, onDelete: "refuse" }],
    };
    const adapter = await secondAdapter(catalog, "early");
    await adapter.write([0, 1, 2].map((n) => ({ type: "set", collection: "s-people", id: `p${n}`, row: row(`p${n}`, { name: "Ada", parent: `p${(n + 1) % 3}` }) })));
    expect(await adapter.write([{ type: "clear", collection: "s-people" }])).toEqual([true]);
    expect(await adapter.collection("s-people").getAll()).toEqual([]);
    await adapter.close();
  });
});

describe("the feed of other programs", () => {
  /** This function opens an adapter with a watch that the test drives. */
  async function watched() {
    let tell: (notes: readonly SqlNote[]) => void = () => undefined;
    let starts = 0;
    let stops = 0;
    const opened = await open({
      watch: (listener) => {
        starts++;
        tell = listener;
        return () => void stops++;
      },
    });
    const seen: StoreChange[][] = [];
    return { ...opened, seen, tell: (...notes: SqlNote[]) => tell(notes), counts: () => ({ starts, stops }) };
  }
  const settle = (): Promise<void> => new Promise((resolve) => void setTimeout(resolve, 5));

  it("starts with the first listener, tells the rows of now, and stops at the close", async () => {
    const { adapter, seen, tell, counts } = await watched();
    await setPerson(adapter);
    expect(counts()).toEqual({ starts: 0, stops: 0 });
    const stop = adapter.observe!((changes) => seen.push([...changes]));
    adapter.observe!(() => undefined);
    expect(counts()).toEqual({ starts: 1, stops: 0 });
    tell({ kind: "delete", collection: "s-people", id: "p1" }, { kind: "set", collection: "s-people", id: "p1" }, { kind: "set", collection: "s-people", id: "gone" }, { kind: "delete", collection: "s-teams", id: "g1" }, { kind: "set", collection: "s-other", id: "x" });
    tell({ kind: "set", collection: "s-other", id: "x" });
    await settle();
    expect(seen).toEqual([
      [
        { type: "set", collection: "s-people", id: "p1", value: PEOPLE[0] },
        { type: "delete", collection: "s-people", id: "gone" },
        { type: "delete", collection: "s-teams", id: "g1" },
      ],
    ]);
    stop();
    await adapter.close();
    await adapter.close();
    expect(counts()).toEqual({ starts: 1, stops: 1 });
    adapter.observe!(() => undefined);
    expect(counts()).toEqual({ starts: 1, stops: 1 });
  });

  it("gives a log record for a read that fails, and tells the next change", async () => {
    const { adapter, faults, seen, tell } = await watched();
    await setPerson(adapter);
    adapter.observe!((changes) => seen.push([...changes]));
    faults.before = failing("SELECT", 1, new StoreError());
    tell({ kind: "set", collection: "s-people", id: "p1" });
    tell({ kind: "set", collection: "s-people", id: "p1" });
    await settle();
    expect(seen).toEqual([[{ type: "set", collection: "s-people", id: "p1", value: PEOPLE[0] }]]);
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_WATCH_EVENT);
    expect(records.map(({ severityText, attributes }) => ({ severityText, attributes }))).toEqual([{ severityText: "ERROR", attributes: expect.objectContaining({ [DATASTORE_ATTRIBUTES.system]: base.system }) }]);
    expect(JSON.stringify(records.map(({ body, attributes }) => ({ body, attributes })))).not.toContain("s-people");
    await adapter.close();
  });
});
