/** The arms of the speed gate against the drivers. The two arms of a store give the same answer, so the gate compares the same work. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "@mark1russell7/sqlite";
import { MongoClient } from "mongodb";
import type { Catalog } from "../src/catalog/index.js";
import { openDatastore } from "../src/contract/index.js";
import { mongoAdapter } from "../src/mongo/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";
import { PAGE, ROWS, type Operation, type Store } from "./driver-cases.js";

/** One row: its id, a text and a number. */
export type Visit = readonly [id: string, guest: string, days: number];

/** The hot paths of a store, with `n` as the number of the call. */
export type HotPaths = Readonly<Record<Operation, (n: number) => Promise<readonly Visit[]>>> & { readonly close: () => Promise<void> };

const TABLE = "tbl-visits0000";
const CONTAINER = "ctr-visits0000";

/** The catalog of the arms: one table for SQLite, and one container of documents for MongoDB. */
const TABLES: Catalog = {
  workspace: "bench",
  tables: [{ id: TABLE, name: "visits", title: "Visits", kind: "table", stored: "visits" }],
  columns: [
    { id: "col-guest00000", table: TABLE, name: "guest", stored: "guest", type: "text", order: 0 },
    { id: "col-days000000", table: TABLE, name: "days", stored: "days", type: "number", order: 1 },
  ],
  links: [],
};
const DOCUMENTS: Catalog = {
  workspace: "bench",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: CONTAINER, shape: "document", name: "visits", title: "Visits", stored: "visits" }],
  fields: [
    { id: "fld-guest00000", container: CONTAINER, kind: "field", name: "guest", stored: "guest", value: { type: "string" }, order: 0 },
    { id: "fld-days000000", container: CONTAINER, kind: "field", name: "days", stored: "days", value: { type: "number" }, order: 1 },
  ],
};

const idOf = (n: number): string => `v${String(n % ROWS).padStart(6, "0")}`;
const first = (n: number): Visit => [idOf(n), `guest ${n % 10}`, n];
/** The row after the write `n`. Each write changes the row. */
const written = (n: number): Visit => [idOf(n * 7), `guest ${n % 10}`, ROWS + n];
/** The row after which the page `n` starts. */
const before = (n: number): string => idOf((n * 37) % (ROWS - PAGE - 1));
const visits: readonly Visit[] = Array.from({ length: ROWS }, (_, n) => first(n));

type Fields = Readonly<Record<string, unknown>>;
const visitOf = (id: unknown, fields: Fields): Visit => [id as string, fields["guest"] as string, fields["days"] as number];

/** This function opens the driver of SQLite with a table of its own. */
function plainSqlite(path: string): HotPaths {
  const db = openDatabase(path);
  db.exec("CREATE TABLE visits (id TEXT PRIMARY KEY, guest TEXT, days REAL) STRICT");
  const set = db.prepare("INSERT INTO visits VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET guest = excluded.guest, days = excluded.days");
  const get = db.prepare("SELECT id, guest, days FROM visits WHERE id = ?");
  const page = db.prepare(`SELECT id, guest, days FROM visits WHERE id > ? ORDER BY id LIMIT ${PAGE}`);
  db.exec("BEGIN");
  for (const visit of visits) set.run(...visit);
  db.exec("COMMIT");
  const rowsOf = (rows: readonly Fields[]): Visit[] => rows.map((row) => visitOf(row["id"], row));
  return {
    read: async (n) => rowsOf(get.all(idOf(n)) as Fields[]),
    write: async (n) => (set.run(...written(n)), [written(n)]),
    page: async (n) => rowsOf(page.all(before(n)) as Fields[]),
    close: async () => db.close(),
  };
}

/** This function opens a table of SQLite through the datastore. */
async function tableStore(path: string): Promise<HotPaths> {
  const store = openDatastore({ catalog: TABLES, adapter: sqliteAdapter({ catalog: TABLES, path }) });
  const table = store.collection("visits");
  const rowOf = ([id, guest, days]: Visit) => ({ id, values: { guest, days } });
  await store.write(visits.map((visit) => ({ type: "set", table: "visits", id: visit[0], row: rowOf(visit) })));
  return {
    read: async (n) => {
      const row = await table.get(idOf(n));
      return row === undefined ? [] : [visitOf(row.id, row.values)];
    },
    write: async (n) => {
      await table.set(written(n)[0], rowOf(written(n)));
      return [written(n)];
    },
    page: async (n) => {
      const result = await store.query({
        format: "query/1",
        from: { table: "visits" },
        where: { "visits._id": { $gt: before(n) } },
        order: [{ column: "visits._id" }],
        limit: PAGE,
        select: [{ column: "visits._id", as: "visit" }, { column: "visits.guest", as: "guest" }, { column: "visits.days", as: "days" }],
      });
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      return result.rows.map((row) => visitOf(row["visit"], row));
    },
    close: () => store.close(),
  };
}

/** This function opens the driver of MongoDB with a collection of its own. */
async function plainMongo(client: MongoClient, database: string): Promise<HotPaths> {
  const collection = client.db(database).collection<{ _id: string; guest: string; days: number }>("visits");
  await collection.insertMany(visits.map(([_id, guest, days]) => ({ _id, guest, days })));
  return {
    read: async (n) => {
      const found = await collection.findOne({ _id: idOf(n) });
      return found === null ? [] : [visitOf(found._id, found)];
    },
    write: async (n) => {
      const [_id, guest, days] = written(n);
      await collection.replaceOne({ _id }, { guest, days }, { upsert: true });
      return [written(n)];
    },
    page: async (n) => (await collection.find({ _id: { $gt: before(n) } }).sort({ _id: 1 }).limit(PAGE).toArray()).map((found) => visitOf(found._id, found)),
    close: async () => undefined,
  };
}

/** This function opens a container of documents of MongoDB through the datastore. */
async function documentStore(client: MongoClient, database: string): Promise<HotPaths> {
  const store = openDatastore({ catalog: DOCUMENTS, adapter: await mongoAdapter({ client, database, catalog: DOCUMENTS }) });
  const documents = store.documents("visits");
  for (const [id, guest, days] of visits) await documents.set(id, { guest, days });
  return {
    read: async (n) => {
      const found = await documents.get(idOf(n));
      return found === undefined ? [] : [visitOf(found.id, found.value)];
    },
    write: async (n) => {
      const [id, guest, days] = written(n);
      await documents.set(id, { guest, days });
      return [written(n)];
    },
    page: async (n) => (await documents.list({ after: before(n), limit: PAGE })).map(({ id, value }) => visitOf(id, value)),
    close: () => store.close(),
  };
}

/** This function opens the hot paths of a store, with the driver or through the datastore. The close removes the data. */
export async function openPaths(store: Store, isPlain: boolean, url?: string): Promise<HotPaths> {
  if (store === "sqlite") {
    const folder = mkdtempSync(join(tmpdir(), "driver-speed-"));
    const paths = await (isPlain ? plainSqlite : tableStore)(join(folder, "visits.db"));
    return { ...paths, close: () => paths.close().finally(() => rmSync(folder, { recursive: true, force: true })) };
  }
  if (url === undefined) throw new RangeError("the cases of MongoDB need MONGO_TEST_URL");
  const client = await new MongoClient(url).connect();
  const database = `store_speed_${process.pid}`;
  const paths = await (isPlain ? plainMongo : documentStore)(client, database);
  return {
    ...paths,
    close: async () => {
      await paths.close();
      await client.db(database).dropDatabase();
      await client.close();
    },
  };
}
