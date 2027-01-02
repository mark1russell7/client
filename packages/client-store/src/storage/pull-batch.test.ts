/**
 * The cost of a pull in the local copy, and the limit of the memory of a `HybridStorage`.
 *
 * - A pull reads and writes the local copy in batches, and the observers get one batch for many items.
 * - The rules of one item stay: a queued write, a write during the pull and a conflict keep their results.
 * - The numbers of the local writes go when no work runs, and the base versions of old deletes go after a pull.
 */

import { describe, expect, it, vi } from "vitest";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { HybridStorage, type HybridStorageOptions } from "./hybrid.js";
import { MemorySyncStateStore } from "./sync-state.js";

interface Item {
  readonly n: number;
  readonly v?: string;
}

const versionOf = (item: unknown): string | undefined => (item as Item).v;
const base: HybridStorageOptions = { mode: "write-back", syncInterval: ms(0), syncOnInit: false };
const idOf = (index: number): string => `k${String(index).padStart(4, "0")}`;
const items = (count: number, v?: string): Array<[string, Item]> =>
  Array.from({ length: count }, (_, index): [string, Item] => [idOf(index), { n: index, ...(v !== undefined && { v }) }]);

/** A local copy that counts its calls. */
function countedLocal(): { local: InMemoryStorage<Item>; calls: Record<string, number> } {
  const local = new InMemoryStorage<Item>();
  const calls: Record<string, number> = {};
  for (const name of ["get", "getBatch", "set", "setBatch", "delete", "deleteBatch"] as const) {
    const original = (local[name] as (...args: unknown[]) => unknown).bind(local);
    (local as unknown as Record<string, unknown>)[name] = (...args: unknown[]): unknown => {
      calls[name] = (calls[name] ?? 0) + 1;
      return original(...args);
    };
  }
  return { local, calls };
}

/** A remote with no delta: each pull is a full pull. */
function fullRemote(data: InMemoryStorage<Item>): CollectionStorage<Item> {
  return new Proxy(data, {
    get(target, property) {
      if (property === "getChangesSince") return undefined;
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
}

/** The sizes of the three maps that grew for the life of a storage. */
function sizes(hybrid: HybridStorage<Item>): { bases: number; writeVersions: number; lastWrite: number } {
  const inner = hybrid as unknown as Record<"bases" | "writeVersions" | "lastWrite", Map<string, unknown>>;
  return { bases: inner.bases.size, writeVersions: inner.writeVersions.size, lastWrite: inner.lastWrite.size };
}

/** A local copy with a validator: a batch with a bad item changes nothing. */
class CheckedLocal extends InMemoryStorage<Item> {
  bad = (item: Item): boolean => item.n === 3;
  private check(item: Item): void {
    if (this.bad(item)) throw new Error("The validator refuses the item");
  }
  override async set(...args: Parameters<InMemoryStorage<Item>["set"]>): Promise<void> {
    this.check(args[1]);
    await super.set(...args);
  }
  override async setBatch(...args: Parameters<InMemoryStorage<Item>["setBatch"]>): Promise<void> {
    for (const [, item] of args[0]) this.check(item);
    await super.setBatch(...args);
  }
}

describe("a pull writes the local copy in batches", () => {
  it("an item that the local copy refuses does not stop the items before it", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(5, "1"));
    const local = new CheckedLocal();
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf, local });
    await expect(hybrid.syncFromRemote()).rejects.toThrow("validator");
    expect(await local.getIds()).toEqual([idOf(0), idOf(1), idOf(2)]);
    // Only the written items have a base version
    expect(sizes(hybrid).bases).toBe(3);
    local.bad = () => false;
    await hybrid.syncFromRemote();
    expect(await local.size()).toBe(5);
    await hybrid.close();
  });

  it("a merge that throws does not stop the items before it", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(5));
    const local = new InMemoryStorage<Item>();
    await local.set(idOf(3), { n: 99 });
    const mergeFn = (): never => {
      throw new Error("no merge");
    };
    const hybrid = new HybridStorage<Item>(data, { ...base, local, conflictResolution: "merge", mergeFn });
    await expect(hybrid.syncFromRemote()).rejects.toThrow("no merge");
    expect((await local.getIds()).sort()).toEqual([idOf(0), idOf(1), idOf(2), idOf(3)]);
    expect(await local.get(idOf(3))).toEqual({ n: 99 });
    await hybrid.close();
  });

  it("a local write during the single writes keeps its value", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(5, "1"));
    const local = new CheckedLocal();
    local.bad = (item) => item.n === 4;
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf, local });
    const set = local.set.bind(local);
    let first = true;
    local.set = async (...args) => {
      await set(...args);
      if (!first) return;
      first = false;
      await hybrid.set(idOf(1), { n: 77, v: "L" });
    };
    await expect(hybrid.syncFromRemote()).rejects.toThrow("validator");
    expect(await local.get(idOf(1))).toEqual({ n: 77, v: "L" });
    expect(await local.get(idOf(2))).toEqual({ n: 2, v: "1" });
    await hybrid.close();
  });

  for (const delta of [true, false]) {
    for (const versions of [true, false]) {
      it(`1000 new items, 1000 changes and 1000 deletes (${delta ? "delta" : "full"}, ${versions ? "with" : "without"} versionOf)`, async () => {
        const data = new InMemoryStorage<Item>();
        await data.setBatch(items(1000, "1"));
        const { local, calls } = countedLocal();
        const hybrid = new HybridStorage<Item>(delta ? data : fullRemote(data), { ...base, local, ...(versions && { versionOf }) });
        const batches: number[] = [];
        hybrid.observe((batch) => void batches.push(batch.length));

        await hybrid.syncFromRemote();
        expect(calls).toEqual({ getBatch: 1, setBatch: 1 });
        expect(batches).toEqual([1000]);
        expect(await hybrid.getEntries()).toEqual(items(1000, "1"));

        await data.setBatch(items(1000, "2"));
        await hybrid.syncFromRemote();
        expect(calls["set"]).toBeUndefined();
        expect(calls["get"]).toBeUndefined();
        expect(calls["setBatch"]).toBe(2);
        expect(batches).toEqual([1000, 1000]);

        await data.deleteBatch(items(1000).map(([id]) => id));
        await hybrid.syncFromRemote();
        expect(calls["delete"]).toBeUndefined();
        expect(calls["deleteBatch"]).toBe(1);
        expect(batches).toEqual([1000, 1000, 1000]);
        expect(await hybrid.size()).toBe(0);
        await hybrid.close();
      });
    }
  }

  it("writes more than 1000 items in parts", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(2500));
    const { local, calls } = countedLocal();
    const hybrid = new HybridStorage<Item>(data, { ...base, local });
    await hybrid.syncFromRemote();
    expect(calls).toEqual({ getBatch: 3, setBatch: 3 });
    expect(await hybrid.size()).toBe(2500);
    await hybrid.close();
  });

  it("keeps the local value of an id that the application writes while the pull reads the batch", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(3));
    const local = new InMemoryStorage<Item>();
    const hybrid = new HybridStorage<Item>(data, { ...base, local });
    const read = local.getBatch.bind(local);
    vi.spyOn(local, "getBatch").mockImplementationOnce(async (ids) => {
      const found = await read(ids);
      await hybrid.set(idOf(1), { n: 99 });
      return found;
    });
    await hybrid.syncFromRemote();
    expect(await hybrid.getEntries()).toEqual(expect.arrayContaining([[idOf(0), { n: 0 }], [idOf(1), { n: 99 }], [idOf(2), { n: 2 }]]));
    expect(hybrid.getPendingOpsCount()).toBe(1);
    await hybrid.close();
  });

  it("keeps an item that the application writes while the pull reads which deleted items exist", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(3));
    const local = new InMemoryStorage<Item>();
    const hybrid = new HybridStorage<Item>(data, { ...base, local });
    await hybrid.syncFromRemote();
    const deletes: string[] = [];
    hybrid.observe((batch) => void deletes.push(...batch.flatMap((change) => (change.type === "delete" ? [change.id] : []))));
    await data.deleteBatch([idOf(0), idOf(1), idOf(2)]);
    const read = local.getBatch.bind(local);
    vi.spyOn(local, "getBatch").mockImplementationOnce(async (ids) => {
      const found = await read(ids);
      await hybrid.set(idOf(1), { n: 99 });
      return found;
    });
    await hybrid.syncFromRemote();
    expect(await hybrid.getEntries()).toEqual([[idOf(1), { n: 99 }]]);
    expect(deletes).toEqual([idOf(0), idOf(2)]);
    await hybrid.close();
  });

  it("applies the conflict policy to a queued write between the items of a batch", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(5, "1"));
    const dropped: string[] = [];
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf, conflictResolution: "remote", onDropped: (drop) => void dropped.push(drop.id) });
    await hybrid.syncFromRemote();
    await hybrid.set(idOf(2), { n: 50, v: "L" });
    await hybrid.set(idOf(3), { n: 60, v: "L" });
    // The remote changes each item but the fourth
    await data.setBatch(items(5, "2").filter(([id]) => id !== idOf(3)));
    await hybrid.syncFromRemote();
    expect(dropped).toEqual([idOf(2)]);
    expect(new Map(await hybrid.getEntries())).toEqual(new Map([...items(5, "2"), [idOf(3), { n: 60, v: "L" }]]));
    expect(hybrid.getPendingOpsCount()).toBe(1);
    await hybrid.close();
  });
});

describe("the memory of a HybridStorage has a limit", () => {
  for (const mode of ["write-through", "write-back"] as const) {
    it(`3000 items that come and go leave at most 1000 base versions and no write number (${mode})`, async () => {
      const data = new InMemoryStorage<Item>();
      const syncState = new MemorySyncStateStore();
      const hybrid = new HybridStorage<Item>(data, { ...base, mode, maxOfflineOps: 10_000, versionOf, syncState });
      for (const [id, item] of items(3000, "1")) {
        await hybrid.set(id, item);
        await hybrid.delete(id);
      }
      await hybrid.sync();
      expect(await hybrid.size()).toBe(0);
      expect(sizes(hybrid)).toEqual({ bases: 1000, writeVersions: 0, lastWrite: 0 });
      // The newest deletes stay, also in the sync state
      await hybrid.close();
      const kept = (await syncState.load())?.bases ?? [];
      expect(kept).toHaveLength(1000);
      expect(kept.every(([id, version]) => version === null && id >= idOf(2000))).toBe(true);
    });
  }

  for (const mode of ["write-through", "remote-only"] as const) {
    it(`a storage that never pulls keeps at most 2000 base versions of deletes (${mode})`, async () => {
      const syncState = new MemorySyncStateStore();
      const hybrid = new HybridStorage<Item>(new InMemoryStorage<Item>(), { ...base, mode, versionOf, syncState });
      for (const [id, item] of items(5000, "1")) {
        await hybrid.set(id, item);
        await hybrid.delete(id);
      }
      expect(sizes(hybrid).bases).toBeLessThanOrEqual(2000);
      await hybrid.close();
      expect(((await syncState.load())?.bases ?? []).length).toBeLessThanOrEqual(2000);
    });
  }

  it("the mode remote-only keeps no base versions, and the next mode reads them again", async () => {
    const data = new InMemoryStorage<Item>();
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf });
    for (const [id, item] of items(10, "1")) await hybrid.set(id, item);
    await hybrid.setMode("remote-only");
    for (const [id, item] of items(3000, "2")) await hybrid.set(id, item);
    expect(sizes(hybrid).bases).toBe(0);
    await hybrid.setMode("write-back");
    expect(sizes(hybrid).bases).toBe(3000);
    await hybrid.close();
  });

  it("the reads of ids that the remote does not have keep at most 2000 base versions", async () => {
    const hybrid = new HybridStorage<Item>(new InMemoryStorage<Item>(), { ...base, mode: "write-through", versionOf });
    for (const [id] of items(5000)) await hybrid.get(id);
    expect(sizes(hybrid).bases).toBeLessThanOrEqual(2000);
    expect(sizes(hybrid).bases).toBeGreaterThanOrEqual(1000);
    await hybrid.close();
  });

  it("keeps the base version of a deleted id that a queued write changes again", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(1500, "1"));
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf });
    await hybrid.syncFromRemote();
    await data.delete(idOf(0));
    await hybrid.syncFromRemote();
    await hybrid.set(idOf(0), { n: 7, v: "L" });
    await data.deleteBatch(items(1500).map(([id]) => id));
    await hybrid.syncFromRemote();
    // 1499 new deletes, and the oldest delete has a queued write: it stays
    const bases = (hybrid as unknown as { bases: Map<string, string | null> }).bases;
    expect(bases.size).toBe(1000);
    expect(bases.get(idOf(0))).toBeNull();
    await hybrid.close();
  });

  it("keeps the base versions of the items that exist", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(1500, "1"));
    const hybrid = new HybridStorage<Item>(data, { ...base, versionOf });
    await hybrid.syncFromRemote();
    expect(sizes(hybrid)).toEqual({ bases: 1500, writeVersions: 0, lastWrite: 0 });
    await hybrid.close();
  });

  it("a local write during a pull still counts after the other writes ended", async () => {
    const data = new InMemoryStorage<Item>();
    await data.setBatch(items(2));
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const slow = fullRemote(data);
    const remote = new Proxy(slow, {
      get(target, property) {
        if (property !== "getEntries") return Reflect.get(target, property, target) as unknown;
        return async () => {
          const entries = await data.getEntries();
          await held;
          return entries;
        };
      },
    });
    const hybrid = new HybridStorage<Item>(remote, { ...base, mode: "write-through" });
    const pull = hybrid.syncFromRemote();
    await vi.waitFor(() => expect(hybrid.getStatus().syncing).toBe(true));
    // The write ends before the pull gets its answer: the pull must not put the old value back
    await hybrid.set(idOf(0), { n: 42 });
    release();
    await pull;
    expect(await hybrid.get(idOf(0))).toEqual({ n: 42 });
    await hybrid.close();
  });
});
