/**
 * The parts of the MongoDB adapter that need no server: the two capability lists, the unique indexes of a catalog, and the
 * read of the topology at the start. A stub of the driver gives the answer of `hello`. The contract tests run against a
 * real server in `mongo.contract.test.ts`.
 */

import type { MongoClient } from "mongodb";
import { describe, expect, it } from "vitest";
import type { Catalog, ColumnRecord } from "../catalog/index.js";
import { adapterProblems, CAPABILITY_IDS, type StoreAdapter } from "../contract/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { MONGO_REPLICA_CAPABILITIES, MONGO_SINGLE_CAPABILITIES, MONGO_SYSTEM, mongoAdapter, mongoCapabilities, mongoIndexes, REPLICA_SET } from "./index.js";

/** One call of the stub to the server. */
type Call = readonly [operation: string, collection: string, value?: unknown];

/** This function makes a stub of the driver: a server with the answer of `hello` and the indexes of each collection. */
function stubClient(hello: Record<string, unknown>, indexes: Record<string, string[]> = {}): { client: MongoClient; calls: Call[] } {
  const calls: Call[] = [];
  const db = {
    databaseName: "stub",
    admin: () => ({ command: async () => hello }),
    collection: (name: string) => ({
      listIndexes: () => ({
        toArray: async () => {
          calls.push(["listIndexes", name]);
          if (indexes[name] === undefined) throw Object.assign(new Error("ns does not exist"), { code: 26 });
          return [{ name: "_id_" }, ...indexes[name]!.map((index) => ({ name: index }))];
        },
      }),
      createIndexes: async (specs: unknown) => {
        calls.push(["createIndexes", name, specs]);
        return [];
      },
      dropIndex: async (index: string) => {
        calls.push(["dropIndex", name, index]);
      },
    }),
  };
  const client = { db: () => db } as unknown as MongoClient;
  (db as { client?: unknown }).client = client;
  return { client, calls };
}

describe("the capability lists of the MongoDB adapter", () => {
  it("differ in the lines of a batch, of a change of the catalog and of the feed, and each line of a replica set that the single server does not have needs a replica set", () => {
    const changed = CAPABILITY_IDS.filter((id) => JSON.stringify(MONGO_REPLICA_CAPABILITIES[id]) !== JSON.stringify(MONGO_SINGLE_CAPABILITIES[id]));
    expect(changed).toEqual(["commit", "keys", "one-container", "feed", "define-container", "define-field", "define-type", "define-rename", "define-drop", "define-key", "define-index", "define-rule", "define-link", "native-read", "native-write"]);
    for (const id of changed) {
      expect(MONGO_REPLICA_CAPABILITIES[id].needs).toBe(REPLICA_SET);
      expect(MONGO_SINGLE_CAPABILITIES[id].level).toBe("none");
    }
    expect([MONGO_REPLICA_CAPABILITIES.commit.level, MONGO_REPLICA_CAPABILITIES.keys.level, MONGO_REPLICA_CAPABILITIES.feed.level]).toEqual(["store", "core", "store"]);
    expect(mongoCapabilities(true)).toEqual(MONGO_REPLICA_CAPABILITIES);
    expect(mongoCapabilities(false)).toEqual(MONGO_SINGLE_CAPABILITIES);
  });

  it("have one good line for each capability, with the methods of the adapter", () => {
    const methods = { system: MONGO_SYSTEM, collection: () => undefined as never, write: async () => [], versionOf: () => "v", documents: () => undefined as never, close: async () => undefined };
    const replica: StoreAdapter = { ...methods, capabilities: MONGO_REPLICA_CAPABILITIES, observe: () => () => undefined, native: { read: async () => ({ rows: [], changes: 0 }), write: async () => ({ rows: [], changes: 0 }) } };
    const single: StoreAdapter = { ...methods, capabilities: MONGO_SINGLE_CAPABILITIES };
    expect(adapterProblems(replica)).toEqual([]);
    expect(adapterProblems(single)).toEqual([]);
    // The feed of a replica set needs the method observe, and a text needs the two sessions.
    expect(adapterProblems({ ...single, capabilities: MONGO_REPLICA_CAPABILITIES })).toEqual([
      { capability: "feed", problem: "the adapter has no method observe" },
      ...["native-read", "native-write"].map((capability) => ({ capability, problem: "the adapter has no method native" })),
    ]);
  });
});

describe("the unique indexes of a catalog", () => {
  it("give one index to the pair of a join table and one to the ref column of a link from one to one", () => {
    expect(mongoIndexes(CONTRACT_CATALOG, "p_")).toEqual([
      { collection: "p_s-badges", name: "ux:s_person", key: { "values.s_person": 1 }, partialFilterExpression: { "values.s_person": { $type: "string" } } },
      {
        collection: "p_s-members",
        name: "ux:s_left:s_right",
        key: { "values.s_left": 1, "values.s_right": 1 },
        partialFilterExpression: { "values.s_left": { $type: "string" }, "values.s_right": { $type: "string" } },
      },
    ]);
  });

  it("give one index to each key of a table, with the type of each column", () => {
    const people = CONTRACT_CATALOG.tables[0]!;
    const column = (name: string, type: string): ColumnRecord => ({ id: `col-${name.padEnd(10, "0")}`, table: people.id, name, stored: `s_${name}`, type, order: 90 });
    const withKey = (type: string): Catalog => ({
      ...CONTRACT_CATALOG,
      columns: [...CONTRACT_CATALOG.columns, column("code", "text"), column("part", type)],
      keys: [{ id: "key-0000000001", container: people.id, name: "code_part", fields: [column("code", "text").id, column("part", type).id] }],
    });
    const own = (type: string) => mongoIndexes(withKey(type)).find(({ name }) => name.includes("s_code"));
    const index = (name: string, type: string) => ({ collection: people.stored, name, key: { "values.s_code": 1, "values.s_part": 1 }, partialFilterExpression: { "values.s_code": { $type: "string" }, "values.s_part": { $type: type } } });
    expect(own("date")).toEqual(index("ux:s_code:s_part", "string"));
    expect(own("number")).toEqual(index("ux:s_code:s_part(number)", "number"));
    expect(own("yes-no")).toEqual(index("ux:s_code:s_part(bool)", "bool"));
    // A list has one entry in an index for each item, so two different lists can break the key.
    expect(() => mongoIndexes(withKey("json"))).toThrow(expect.objectContaining({ code: "BAD_CATALOG", message: expect.stringContaining("the type json") }));
  });

  it("refuse a stored name that a path of MongoDB cannot hold", () => {
    const catalog = { ...CONTRACT_CATALOG, columns: CONTRACT_CATALOG.columns.map((column) => (column.stored === "s_person" ? { ...column, stored: "s.person" } : column)) };
    expect(() => mongoIndexes(catalog)).toThrow(expect.objectContaining({ code: "BAD_CATALOG" }));
  });
});

describe("the start of the MongoDB adapter", () => {
  it("gives the list of a replica set when hello names a set, and makes the missing unique indexes", async () => {
    const { client, calls } = stubClient({ setName: "rs0" }, { "s-badges": ["ux:s_person", "ux:old"] });
    const adapter = await mongoAdapter({ client, database: "stub", catalog: CONTRACT_CATALOG });
    expect(adapter.capabilities).toBe(MONGO_REPLICA_CAPABILITIES);
    expect(adapter.system).toBe("mongodb");
    expect(typeof adapter.observe).toBe("function");
    expect(calls.filter(([operation]) => operation !== "listIndexes")).toEqual([
      ["dropIndex", "s-badges", "ux:old"],
      ["createIndexes", "s-members", [{ name: "ux:s_left:s_right", key: { "values.s_left": 1, "values.s_right": 1 }, unique: true, partialFilterExpression: { "values.s_left": { $type: "string" }, "values.s_right": { $type: "string" } } }]],
    ]);
    await adapter.close();
  });

  it("gives the list of a single server when hello names no set, and when the option asks for it", async () => {
    const single = await mongoAdapter({ client: stubClient({ isWritablePrimary: true }).client, database: "stub", catalog: CONTRACT_CATALOG });
    expect(single.capabilities).toBe(MONGO_SINGLE_CAPABILITIES);
    expect(single.observe).toBeUndefined();
    const forced = await mongoAdapter({ client: stubClient({ setName: "rs0" }).client, database: "stub", catalog: CONTRACT_CATALOG, topology: "single-server" });
    expect(forced.capabilities).toBe(MONGO_SINGLE_CAPABILITIES);
    await Promise.all([single.close(), forced.close()]);
  });

  it("refuses a batch of two writes on a single server before a call to the server", async () => {
    const { client, calls } = stubClient({});
    const adapter = await mongoAdapter({ client, database: "stub", catalog: CONTRACT_CATALOG });
    const before = calls.length;
    const row = { id: "p1", values: { s_name: "Ada" } };
    await expect(adapter.write([{ type: "set", collection: "s-people", id: "p1", row }, { type: "delete", collection: "s-people", id: "p2" }])).rejects.toMatchObject({ code: "NO_CAPABILITY", capability: "commit" });
    expect(calls.length).toBe(before);
    await adapter.close();
  });
});
