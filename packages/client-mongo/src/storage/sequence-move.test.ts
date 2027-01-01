/**
 * The move of a live collection to a counter for each partition: `moveToPartitionSequence()` (roadmap CLI-104).
 *
 * These rows need `MONGO_TEST_URL` (CI starts a `mongo:7` service). The writers and the readers use two clients, as two
 * processes do. The control row starts a partition with the old epoch and low numbers: its reader loses writes, so the same
 * check finds a loss.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, type Db } from "mongodb";
import { MongoDocumentStorage, type MongoDocumentStorageOptions } from "./document-storage.js";
import { moveSequenceProcedure } from "../procedures/collections.move-sequence.js";

const url = process.env["MONGO_TEST_URL"];
const withMongo = url ? describe : describe.skip;

const COUNTERS = "__storage_counters";
const PARTITIONS = ["acme", "beta", "empty"] as const;

interface Item {
  v: number;
}
interface CounterRow {
  _id: string;
  seq?: number;
  epoch?: string;
  sequence?: string;
  start?: number;
  pending?: Array<{ from: number; to: number; at: Date }>;
}

const clients: MongoClient[] = [];
let name = "";
let next = 0;

beforeAll(async () => {
  if (!url) return;
  name = `client_mongo_move_${process.pid}_${Date.now()}`;
  for (let i = 0; i < 2; i += 1) {
    const client = new MongoClient(url);
    await client.connect();
    clients.push(client);
  }
});

afterAll(async () => {
  await clients[0]?.db(name).dropDatabase();
  for (const client of clients) await client.close();
});

const db = (process = 0): Db => clients[process]!.db(name);
const counters = () => db().collection<CounterRow>(COUNTERS);
const counterId = (collection: string, partition: string): string => `seq\u001f${collection}\u001f${partition}`;

/** A store of one of the two processes. */
function store(collection: string, process: number, options: Partial<MongoDocumentStorageOptions<Item>> = {}): MongoDocumentStorage<Item> {
  return new MongoDocumentStorage<Item>({ collection, db: () => db(process), client: () => clients[process]!, ...options });
}

/** A reader that keeps the items of a partition from its change log. */
class Reader {
  readonly items = new Map<string, Item>();
  version: string | undefined;

  async read(source: MongoDocumentStorage<Item>): Promise<void> {
    const changes = await source.getChangesSince(this.version);
    if (changes.full) this.items.clear();
    for (const [id, item] of changes.changed) this.items.set(id, item);
    for (const id of changes.deleted) this.items.delete(id);
    this.version = changes.version;
  }
}

const sorted = (items: Iterable<Item>): number[] => [...items].map((item) => item.v).sort((a, b) => a - b);

/**
 * This function writes to the partitions from two processes at the same time: new items, a second write and a delete.
 * Each write waits for the disk of the server, up to three times with no transaction. With more rows, a slow disk alone
 * takes the test past its time limit, and the rows prove nothing more.
 */
async function write(collection: string, from: number, options: Partial<MongoDocumentStorageOptions<Item>>): Promise<void> {
  await Promise.all(
    [0, 1].map(async (process) => {
      const base = store(collection, process, options);
      for (const partition of ["acme", "beta"]) {
        const target = base.forPartition(partition);
        for (let i = 0; i < 3; i += 1) await target.set(`p${process}-${from + i}`, { v: (process + 1) * 1000 + from + i });
        await target.set("shared", { v: from + process });
        await target.delete(`p${process}-${from}`);
      }
    }),
  );
}

/** The highest number of an item of a partition. */
async function highestOf(collection: string, partition: string): Promise<number> {
  const [last] = await db().collection(collection).find({ _part: partition }).sort({ _seq: -1 }).limit(1).toArray();
  return (last?.["_seq"] as number | undefined) ?? 0;
}

describe("moveToPartitionSequence without a server (CLI-104)", () => {
  it("refuses a store with one counter", async () => {
    await expect(new MongoDocumentStorage({ collection: "c" }).moveToPartitionSequence()).rejects.toThrow(/needs a store with the option sequence/);
  });

  it("the procedure needs the confirmation", async () => {
    await expect(moveSequenceProcedure.handler!({ collection: "c", confirm: false }, { metadata: {} } as never)).rejects.toThrow(/confirm must be true/);
  });
});

withMongo("moveToPartitionSequence on MongoDB (CLI-104)", () => {
  for (const transactions of ["auto", "never"] as const) {
    it(`loses no write for a reader from before the move (transactions ${transactions})`, async () => {
      const collection = `m${++next}`;
      await write(collection, 0, { transactions });
      const plain = store(collection, 1, { transactions });
      const readers = new Map(PARTITIONS.map((partition) => [partition, new Reader()] as const));
      for (const [partition, reader] of readers) await reader.read(plain.forPartition(partition));
      // These writes end before the move, and no reader has them
      await write(collection, 20, { transactions });

      const target = store(collection, 0, { transactions, sequence: "partition" });
      const last = (await counters().findOne({ _id: collection }))!.seq!;
      expect(await target.moveToPartitionSequence()).toEqual({ moved: true, start: last });

      for (const from of [40, 60]) {
        await write(collection, from, { transactions, sequence: "partition" });
        await target.forPartition("empty").set(`e${from}`, { v: from });
        for (const [partition, reader] of readers) {
          await reader.read(store(collection, 1, { transactions, sequence: "partition" }).forPartition(partition));
          expect(sorted(reader.items.values())).toEqual(sorted(await target.forPartition(partition).getAll()));
        }
      }
      expect(readers.get("empty")!.items.size).toBe(2);
    });
  }

  for (const control of [false, true]) {
    it(control ? "the control with no new epoch loses writes, so the check finds a loss" : "the same check finds no loss after the move", async () => {
      const collection = `m${++next}`;
      const plain = store(collection, 1);
      await plain.forPartition("acme").set("first", { v: 0 });
      for (let i = 0; i < 4; i += 1) await plain.forPartition("beta").set(`b${i}`, { v: i });
      const reader = new Reader();
      await reader.read(plain.forPartition("acme"));
      const target = store(collection, 0, { sequence: "partition" });
      const { start } = await target.moveToPartitionSequence();
      if (control) {
        // The wrong move: the numbers go on from the last item of the partition, and the epoch stays
        const { epoch } = (await counters().findOne({ _id: collection }))!;
        await counters().insertOne({ _id: counterId(collection, "acme"), seq: await highestOf(collection, "acme"), epoch: epoch! });
      }
      // The reader is away while the counter of the partition passes its version
      const ids = Array.from({ length: start }, (_, i) => `w${i}`);
      for (const id of ids) await target.forPartition("acme").set(id, { v: 1 });
      await reader.read(target.forPartition("acme"));
      const lost = ids.filter((id) => !reader.items.has(id));
      if (control) expect(lost.length).toBeGreaterThan(0);
      else expect(lost).toEqual([]);
    });
  }

  it("gives no version of an item a second time", async () => {
    const collection = `m${++next}`;
    await write(collection, 0, {});
    const highest = await highestOf(collection, "acme");
    const target = store(collection, 0, { sequence: "partition", versionField: "_version" }).forPartition("acme");
    const { start } = await store(collection, 0, { sequence: "partition" }).moveToPartitionSequence();
    const before = await target.versionOf("shared");
    await target.set("shared", { v: 7 });
    expect(Number(await target.versionOf("shared"))).toBeGreaterThan(start);
    expect(start).toBeGreaterThanOrEqual(highest);
    // A writer with the version from before the write gets a conflict
    await expect(target.set("shared", { v: 8 }, { expectedVersion: before! })).rejects.toThrow(/version/i);
  });

  it("moves a collection with no writes, and a second call changes nothing", async () => {
    const collection = `m${++next}`;
    const target = store(collection, 0, { sequence: "partition" });
    expect(await target.moveToPartitionSequence()).toEqual({ moved: true, start: 0 });
    await target.forPartition("acme").set("a", { v: 1 });
    expect(await target.moveToPartitionSequence()).toEqual({ moved: false, start: 0 });
    expect(await target.forPartition("acme").getAll()).toEqual([{ v: 1 }]);
    expect((await counters().findOne({ _id: counterId(collection, "acme") }))?.seq).toBe(1);
  });

  it("refuses a move while a process writes, and changes nothing", async () => {
    const collection = `m${++next}`;
    const writer = store(collection, 1, { transactions: "never" }).forPartition("acme");
    await writer.set("a", { v: 1 });
    // A write that took its number and did not end: another process has it in flight
    await counters().updateOne({ _id: collection }, [
      { $set: { seq: { $add: ["$seq", 1] }, pending: [{ from: { $add: ["$seq", 1] }, to: { $add: ["$seq", 1] }, at: "$$NOW" }] } },
    ]);
    const target = store(collection, 0, { sequence: "partition" });
    await expect(target.moveToPartitionSequence()).rejects.toThrow(/has a write in its lease, so it did not move/);
    const counter = await counters().findOne({ _id: collection });
    expect(counter).not.toHaveProperty("sequence");
    expect(counter).not.toHaveProperty("start");
    expect(counter).not.toHaveProperty("inLease");
    await writer.set("b", { v: 2 });
    // The process stopped: its number leaves the lease
    await counters().updateOne({ _id: collection }, { $set: { "pending.0.at": new Date(Date.now() - 120_000) } });
    expect(await target.moveToPartitionSequence()).toMatchObject({ moved: true });
  });

  for (const transactions of ["auto", "never"] as const) {
    it(`gives a clear error to a process that stayed on one counter (transactions ${transactions})`, async () => {
      const collection = `m${++next}`;
      const stayed = store(collection, 1, { transactions }).forPartition("acme");
      await stayed.set("a", { v: 1 });
      const target = store(collection, 0, { sequence: "partition", transactions });
      await target.moveToPartitionSequence();
      await expect(stayed.set("b", { v: 2 })).rejects.toThrow(/has a counter for each partition/);
      await expect(stayed.getChangesSince()).rejects.toThrow(/has a counter for each partition/);
      expect(await target.forPartition("acme").getAll()).toEqual([{ v: 1 }]);
    });
  }

  it("cannot see a write that is longer than its lease: a reader does not get its row", async () => {
    const collection = `m${++next}`;
    await store(collection, 1).forPartition("acme").set("a", { v: 1 });
    const target = store(collection, 0, { sequence: "partition" }).forPartition("acme");
    const { start } = await target.moveToPartitionSequence();
    const reader = new Reader();
    await reader.read(target);
    // The row of the write lands after the move, with a number from before it
    await db().collection<{ _id: string }>(collection).insertOne({ _id: "acme\u001flate", _key: "late", _part: "acme", _seq: start, _ord: start, v: 9 } as never);
    await reader.read(target);
    expect([...reader.items.keys()]).toEqual(["a"]);
    expect(sorted(await target.getAll())).toEqual([1, 9]);
  });
});
