/**
 * The rules of `InMemoryStorage` that the contract suite does not fix. They are for its change log, the
 * order of the batches of its observers, its iterators and its metadata.
 */

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { InMemoryStorage } from "./memory.js";

interface Item {
  n: number;
  rev?: string;
}

/** The ids of a delta, and the field `full` of the result. */
async function since(storage: InMemoryStorage<Item>, version: string | undefined): Promise<{ full: boolean; changed: string[]; deleted: string[] }> {
  const { full, changed, deleted } = await storage.getChangesSince(version);
  return { full, changed: changed.map(([id]) => id), deleted };
}

describe("InMemoryStorage: the change log", () => {
  it("refuses a number of tombstones that is not a whole number of 0 or more", async () => {
    for (const maxTombstones of [Number.NaN, -1, 1.5, -Infinity, "10" as unknown as number]) {
      expect(() => new InMemoryStorage({ maxTombstones })).toThrow(RangeError);
    }
    const none = new InMemoryStorage<Item>({ maxTombstones: 0 });
    const { version } = await none.getChangesSince();
    await none.set("a", { n: 1 });
    await none.delete("a");
    expect((await since(none, version)).full).toBe(true);
  });

  it("keeps 10,000 deletes by default, and each delete with Infinity", async () => {
    const ids = Array.from({ length: 10_001 }, (_, n) => `k${n}`);
    for (const [options, full] of [[{}, true], [{ maxTombstones: Infinity }, false]] as const) {
      const storage = new InMemoryStorage<number>({ ...options, copies: false });
      await storage.setBatch(ids.map((id) => [id, 1]));
      const { version } = await storage.getChangesSince();
      await storage.deleteBatch(ids.slice(0, 10_000));
      expect((await storage.getChangesSince(version)).deleted).toHaveLength(10_000);
      await storage.delete(ids[10_000]!);
      expect((await storage.getChangesSince(version)).full).toBe(full);
    }
  });

  it("gives a full result for each version that it did not give", async () => {
    const storage = new InMemoryStorage<Item>();
    await storage.setBatch([["a", { n: 1 }], ["b", { n: 2 }]]);
    const { version } = await storage.getChangesSince();
    const epoch = version.slice(0, version.lastIndexOf(":"));
    expect(version).toBe(`${epoch}:2`);
    for (const wrong of ["3", "-1", "1.5", "x", "NaN"]) expect((await since(storage, `${epoch}:${wrong}`)).full).toBe(true);
    for (const wrong of [`x${epoch}:1`, epoch, ":1", "1"]) expect((await since(storage, wrong)).full).toBe(true);
    expect(await since(storage, `${epoch}:1`)).toEqual({ full: false, changed: ["b"], deleted: [] });
    expect(await since(storage, `${epoch}:0`)).toEqual({ full: false, changed: ["a", "b"], deleted: [] });
  });

  it("a version at the last dropped delete gives a delta, and a version before it gives all items", async () => {
    const storage = new InMemoryStorage<Item>({ maxTombstones: 1 });
    await storage.setBatch([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]]);
    const before = (await storage.getChangesSince()).version;
    await storage.delete("a");
    const at = (await storage.getChangesSince()).version;
    await storage.delete("b");
    expect(await since(storage, at)).toEqual({ full: false, changed: [], deleted: ["b"] });
    expect(await since(storage, before)).toEqual({ full: true, changed: ["c"], deleted: [] });
  });

  it("reads only the writes after the version, not each item", async () => {
    const storage = new InMemoryStorage<number>({ copies: false });
    await storage.setBatch(Array.from({ length: 5_000 }, (_, n): [string, number] => [`k${n}`, n]));
    const { version } = await storage.getChangesSince();
    await storage.set("k7", 0);
    const reads = vi.spyOn(Map.prototype, "get");
    const walks = vi.spyOn(Map.prototype as Map<unknown, unknown>, Symbol.iterator);
    try {
      const { changed } = await storage.getChangesSince(version);
      const counts = [reads.mock.calls.length, walks.mock.calls.length];
      expect(changed).toEqual([["k7", 0]]);
      expect(counts[0]).toBeLessThan(10);
      expect(counts[1]).toBe(0);
    } finally {
      reads.mockRestore();
      walks.mockRestore();
    }
  });

  it("keeps the changes right over the removal of its old entries, and the log in proportion to the ids", async () => {
    const write = fc.oneof(
      fc.record({ kind: fc.constant("set" as const), id: fc.integer({ min: 0, max: 4 }), times: fc.integer({ min: 1, max: 700 }) }),
      fc.record({ kind: fc.constant("delete" as const), id: fc.integer({ min: 0, max: 4 }), times: fc.constant(1) }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(write, { minLength: 1, maxLength: 12 }), async (writes) => {
        const storage = new InMemoryStorage<number>({ copies: false });
        const last = new Map<string, { at: number; live: boolean }>();
        const versions: Array<[string, number]> = [[(await storage.getChangesSince()).version, 0]];
        let at = 0;
        for (const { kind, id, times } of writes) {
          const key = `k${id}`;
          for (let n = 0; n < times; n++) {
            if (kind === "delete" && !last.get(key)?.live) continue;
            if (kind === "set") await storage.set(key, n);
            else await storage.delete(key);
            last.delete(key);
            last.set(key, { at: ++at, live: kind === "set" });
          }
          versions.push([(await storage.getChangesSince()).version, at]);
        }
        for (const [version, from] of versions) {
          const after = [...last].filter(([, change]) => change.at > from);
          const { changed, deleted, full } = await storage.getChangesSince(version);
          expect({ full, changed: changed.map(([id]) => id), deleted }).toEqual({
            full: false,
            changed: after.filter(([, change]) => change.live).map(([id]) => id),
            deleted: after.filter(([, change]) => !change.live).map(([id]) => id),
          });
        }
        expect((storage as unknown as { log: unknown[] }).log.length).toBeLessThanOrEqual(1_010);
      }),
      { seed: 11, numRuns: 30 },
    );
  });
});

describe("InMemoryStorage: the observers", () => {
  it("each observer gets the batches in the order of the writes, also when an observer writes", async () => {
    const storage = new InMemoryStorage<Item>();
    const seen: Record<"first" | "last", string[]> = { first: [], last: [] };
    const note = (who: "first" | "last") => (batch: readonly { type: string; id?: string }[]) => void seen[who].push(batch.map(({ type, id }) => `${type} ${id ?? ""}`.trim()).join("+"));
    storage.observe(note("first"));
    storage.observe((batch) => {
      const [change] = batch;
      if (change?.type === "set" && change.id === "a") void storage.setBatch([["b", { n: 2 }], ["c", { n: 3 }]]);
      if (change?.type === "set" && change.id === "b") void storage.delete("c");
    });
    storage.observe(note("last"));
    await storage.set("a", { n: 1 });
    expect(seen.first).toEqual(["set a", "set b+set c", "delete c"]);
    expect(seen.last).toEqual(seen.first);
    expect(await storage.getIds()).toEqual(["a", "b"]);
  });

  it("tells the next write after an error handler that throws", async () => {
    const storage = new InMemoryStorage<Item>({
      onObserverError: (error) => {
        throw error;
      },
    });
    const stop = storage.observe(() => {
      throw new Error("the observer failed");
    });
    await expect(storage.set("a", { n: 1 })).rejects.toThrow("the observer failed");
    stop();
    const types: string[] = [];
    storage.observe((batch) => types.push(...batch.map((change) => change.type)));
    await storage.delete("a");
    expect(types).toEqual(["delete"]);
  });
});

describe("InMemoryStorage: the iterators and the reads", () => {
  it("keys, values, entries and for…of visit the ids at the call, without the ids that lost their item", async () => {
    const reads: Record<string, (storage: InMemoryStorage<Item>) => Iterable<unknown>> = {
      keys: (storage) => storage.keys(),
      values: (storage) => storage.values(),
      entries: (storage) => storage.entries(),
      "for…of": (storage) => storage,
    };
    const expected: Record<string, unknown[]> = {
      keys: ["a", "c"],
      values: [{ n: 1 }, { n: 30 }],
      entries: [["a", { n: 1 }], ["c", { n: 30 }]],
      "for…of": [["a", { n: 1 }], ["c", { n: 30 }]],
    };
    for (const [name, read] of Object.entries(reads)) {
      const storage = new InMemoryStorage<Item>();
      await storage.setBatch([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]]);
      const seen: unknown[] = [];
      for (const value of read(storage)) {
        if (seen.push(value) > 1) continue;
        void storage.delete("b");
        void storage.set("c", { n: 30 });
        void storage.set("d", { n: 4 });
      }
      expect(seen, name).toEqual(expected[name]);
    }
  });

  it("copies only the values that a loop reads", async () => {
    const storage = new InMemoryStorage<Item>();
    await storage.setBatch(Array.from({ length: 100 }, (_, n): [string, Item] => [`k${n}`, { n }]));
    const copies = vi.spyOn(globalThis, "structuredClone");
    try {
      for (const [id] of storage) if (id === "k1") break;
      expect([...storage.keys()]).toHaveLength(100);
      expect(copies).toHaveBeenCalledTimes(2);
    } finally {
      copies.mockRestore();
    }
  });

  it("gives a stored undefined as an item in each read", async () => {
    const storage = new InMemoryStorage<unknown>();
    await storage.set("a", undefined);
    expect([await storage.has("a"), await storage.size()]).toEqual([true, 1]);
    expect(await storage.getBatch(["a", "missing"])).toEqual(new Map([["a", undefined]]));
  });

  it("gives only the type and the size as metadata: it does not measure its memory", async () => {
    const storage = new InMemoryStorage<Item>();
    await storage.set("a", { n: 1 });
    expect(await storage.getMetadata()).toStrictEqual({ type: "memory", size: 1 });
  });

  it("the value of a conflict is a copy of the current item", async () => {
    const storage = new InMemoryStorage<Item>({ versionOf: (item) => item.rev });
    await storage.set("a", { n: 1, rev: "1" });
    const error = (await storage.set("a", { n: 2, rev: "2" }, { expectedVersion: "0" }).catch((reason: unknown) => reason)) as { conflicts: Array<{ value: Item }> };
    expect(error.conflicts[0]!.value).toEqual({ n: 1, rev: "1" });
    error.conflicts[0]!.value.n = 9;
    expect(await storage.get("a")).toEqual({ n: 1, rev: "1" });
  });
});
