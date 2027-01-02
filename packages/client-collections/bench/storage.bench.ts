/**
 * The cost of the copies of `InMemoryStorage` (the contract of `CollectionStorage`): the storage
 * with copies (`structuredClone` at each write and each read) against the option `copies: false`.
 * A second group has the work that the apps do most. It has a query with a limit, a patch and a set
 * with observers. It also has the first item of an iterator, a small delta and the record of an undo.
 * Each one has two sizes, so a cost that grows with the size of the storage shows.
 * The nightly workflow runs these benchmarks with `vitest bench`, and each one writes its result to
 * `bench/results/`. Run them in CI, not on a shared machine.
 *
 * Vitest 5 gives the benchmarks as the `bench` fixture of a test.
 */

import { test } from "vitest";
import { InMemoryStorage } from "../src/storage/memory.js";
import { UndoLog, type UndoEntry } from "../src/undo/index.js";

/** An item of the size of a procedure record: a path, metadata with lists, and a time. */
interface Item {
  path: string[];
  metadata: { description: string; tags: string[]; effects: { reads: string[]; writes: string[] } };
  storedAt: number;
}

const item = (n: number): Item => ({
  path: ["bench", "items", `item${n}`],
  metadata: { description: `The item number ${n}`, tags: ["bench", "storage", `n${n % 10}`], effects: { reads: ["collection:items"], writes: [] } },
  storedAt: 1_760_000_000_000 + n,
});

const COUNT = 1000;
const items = Array.from({ length: COUNT }, (_, n): [string, Item] => [`item${n}`, item(n)]);

/** A storage with the items, with or without copies. */
async function filled(copies: boolean): Promise<InMemoryStorage<Item>> {
  const storage = new InMemoryStorage<Item>({ copies });
  await storage.setBatch(items);
  return storage;
}

/** The file of the result of one benchmark. */
const result = (name: string) => ({ writeResult: `bench/results/${name}.json` });

/** A storage with the items and ten changes after a version, for a small delta. */
async function withDelta(copies: boolean): Promise<{ storage: InMemoryStorage<Item>; version: string }> {
  const storage = await filled(copies);
  const { version } = await storage.getChangesSince();
  for (let index = 0; index < 10; index++) await storage.set(`item${index}`, item(index + COUNT));
  return { storage, version };
}

test("the copies of InMemoryStorage", async ({ bench }) => {
  // The writes of the set benchmarks go to their own storages: the other storages do not change
  const writeWithCopies = await filled(true);
  const writeWithoutCopies = await filled(false);
  const withCopies = await filled(true);
  const withoutCopies = await filled(false);
  const delta = await withDelta(true);
  const deltaWithout = await withDelta(false);
  const one = item(1);
  let n = 0;

  await bench.compare(
    bench("structured-clone-one-item", result("storage-structured-clone-one-item"), () => {
      structuredClone(one);
    }),
    bench("memory-set-copies", result("storage-memory-set-copies"), async () => {
      await writeWithCopies.set(`item${n++ % COUNT}`, one);
    }),
    bench("memory-set-no-copies", result("storage-memory-set-no-copies"), async () => {
      await writeWithoutCopies.set(`item${n++ % COUNT}`, one);
    }),
    bench("memory-get-copies", result("storage-memory-get-copies"), async () => {
      await withCopies.get(`item${n++ % COUNT}`);
    }),
    bench("memory-get-no-copies", result("storage-memory-get-no-copies"), async () => {
      await withoutCopies.get(`item${n++ % COUNT}`);
    }),
    bench("memory-getall-1000-copies", result("storage-memory-getall-1000-copies"), async () => {
      await withCopies.getAll();
    }),
    bench("memory-getall-1000-no-copies", result("storage-memory-getall-1000-no-copies"), async () => {
      await withoutCopies.getAll();
    }),
    bench("memory-delta-10-copies", result("storage-memory-delta-10-copies"), async () => {
      await delta.storage.getChangesSince(delta.version);
    }),
    bench("memory-delta-10-no-copies", result("storage-memory-delta-10-no-copies"), async () => {
      await deltaWithout.storage.getChangesSince(deltaWithout.version);
    }),
  );
});

/** The two sizes of the second group: the work of each benchmark stays the same. */
const SIZES = [100, 10_000] as const;

/** A storage with `count` items, and a version with ten changes after it. */
async function ofSize(count: number): Promise<{ storage: InMemoryStorage<Item>; version: string }> {
  const storage = new InMemoryStorage<Item>();
  await storage.setBatch(Array.from({ length: count }, (_, n): [string, Item] => [`item${n}`, item(n)]));
  const { version } = await storage.getChangesSince();
  for (let index = 0; index < 10; index++) await storage.set(`item${index}`, item(index + count));
  return { storage, version };
}

/** An undo log that holds `cap` entries, so each record also removes the oldest one. */
async function fullLog(cap: number): Promise<UndoLog> {
  const notes = new InMemoryStorage<unknown>();
  const log = new UndoLog(new InMemoryStorage<UndoEntry>(), () => notes, { cap });
  for (let n = 0; n < cap; n++) await log.record({ collection: "items", id: "a", before: { n }, patch: { n: n + 1 } });
  return log;
}

test("the work of InMemoryStorage and UndoLog at two sizes", async ({ bench }) => {
  const arms = [];
  for (const size of SIZES) {
    const { storage, version } = await ofSize(size);
    const { storage: observed } = await ofSize(size);
    for (let n = 0; n < 10; n++) observed.observe(() => undefined);
    const { storage: patched } = await ofSize(size);
    let n = 0;
    arms.push(
      bench(`memory-query-limit-10-of-${size}`, result(`storage-memory-query-limit-10-of-${size}`), async () => {
        await storage.query({ "metadata.tags": "n3" }, { limit: 10 });
      }),
      bench(`memory-first-of-${size}`, result(`storage-memory-first-of-${size}`), () => {
        storage.values().next();
      }),
      bench(`memory-delta-10-of-${size}`, result(`storage-memory-delta-10-of-${size}`), async () => {
        await storage.getChangesSince(version);
      }),
      bench(`memory-set-10-observers-of-${size}`, result(`storage-memory-set-10-observers-of-${size}`), async () => {
        await observed.set("item1", item(1));
      }),
      bench(`memory-patch-of-${size}`, result(`storage-memory-patch-of-${size}`), async () => {
        await patched.patch("item1", { storedAt: n++ });
      }),
    );
  }
  for (const cap of [50, 1000]) {
    const log = await fullLog(cap);
    let n = 0;
    arms.push(
      bench(`undo-record-cap-${cap}`, result(`undo-record-cap-${cap}`), async () => {
        await log.record({ collection: "items", id: "a", before: { n }, patch: { n: ++n } });
      }),
    );
  }
  await bench.compare(...arms);
});
