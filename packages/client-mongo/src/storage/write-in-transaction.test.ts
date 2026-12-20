/**
 * `writeInTransaction` of `MongoDocumentStorage`: the writes of many collections in one transaction of the caller. The
 * tests run against a real MongoDB: set `MONGO_TEST_URL`. The writes need a replica set, so on a single server only the
 * test of the refusal runs.
 */

import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoDocumentStorage } from "./document-storage.js";

const url = process.env["MONGO_TEST_URL"];
const live = url !== undefined && url !== "";
const database = `wit_${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
let client: MongoClient;
let replicaSet = false;

interface Item {
  readonly name: string;
}

const versionOf = (item: Item): string => item.name;

/** This function makes a storage of a collection of the test database. */
const storageOf = (collection: string): MongoDocumentStorage<Item> => new MongoDocumentStorage<Item>({ collection, db: () => client.db(database), client: () => client, versionOf });

beforeAll(async () => {
  if (!live) return;
  client = await new MongoClient(url).connect();
  const hello = await client.db(database).admin().command({ hello: 1 });
  replicaSet = typeof hello["setName"] === "string";
  if (process.env["MONGO_TEST_TOPOLOGY"] === "replica-set" && !replicaSet) throw new Error("MONGO_TEST_TOPOLOGY is replica-set, but the test database is a single server");
});

afterAll(async () => {
  if (!live) return;
  await client.db(database).dropDatabase().catch(() => undefined);
  await client.close();
});

describe.runIf(live)("writeInTransaction", () => {
  it("refuses a session that is not in a transaction", async () => {
    const session = client.startSession();
    try {
      await expect(storageOf("refuse").writeInTransaction(session, [{ type: "set", id: "a", value: { name: "A" } }])).rejects.toThrow(TypeError);
    } finally {
      await session.endSession();
    }
    expect(await storageOf("refuse").size()).toBe(0);
  });

  it("writes two collections in one commit, with the change log and the order of each collection", async () => {
    if (!replicaSet) return;
    const [left, right] = [storageOf("left"), storageOf("right")];
    await left.set("old", { name: "Old" });
    const since = (await left.getChangesSince()).version;
    const session = client.startSession();
    let done: boolean[][] = [];
    try {
      await session.withTransaction(async () => {
        done = [
          await left.writeInTransaction(session, [{ type: "set", id: "a", value: { name: "A" } }, { type: "delete", id: "old" }, { type: "delete", id: "missing" }]),
          await right.writeInTransaction(session, [{ type: "set", id: "b", value: { name: "B" } }, { type: "set", id: "c", value: { name: "C" } }]),
        ];
      });
    } finally {
      await session.endSession();
    }
    expect(done).toEqual([[true, true, false], [true, true]]);
    expect(await left.getEntries()).toEqual([["a", { name: "A" }]]);
    expect(await right.getEntries()).toEqual([["b", { name: "B" }], ["c", { name: "C" }]]);
    const changes = await left.getChangesSince(since);
    expect(changes.changed).toEqual([["a", { name: "A" }]]);
    expect(changes.deleted).toEqual(["old"]);
  });

  it("aborts each collection when a version conflicts, and a clear deletes each item", async () => {
    if (!replicaSet) return;
    const [left, right] = [storageOf("conflict-left"), storageOf("conflict-right")];
    await left.set("x", { name: "X" });
    await right.set("y", { name: "Y" });
    const run = async (body: (session: import("mongodb").ClientSession) => Promise<unknown>) => {
      const session = client.startSession();
      try {
        await session.withTransaction(() => body(session));
      } finally {
        await session.endSession();
      }
    };
    const conflict = run(async (session) => {
      await left.writeInTransaction(session, [{ type: "clear" }]);
      await right.writeInTransaction(session, [{ type: "set", id: "y", value: { name: "Z" } }], { expectedVersions: [["y", "old"]] });
    });
    await expect(conflict).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect([await left.getEntries(), await right.getEntries()]).toEqual([[["x", { name: "X" }]], [["y", { name: "Y" }]]]);
    let cleared: boolean[] = [];
    await run(async (session) => {
      cleared = await left.writeInTransaction(session, [{ type: "clear" }, { type: "clear" }]);
      await right.writeInTransaction(session, [{ type: "set", id: "y", value: { name: "Z" } }], { expectedVersions: [["y", "Y"]] });
    });
    expect(cleared).toEqual([true, false]);
    expect([await left.size(), await right.getEntries()]).toEqual([0, [["y", { name: "Z" }]]]);
  });
});
