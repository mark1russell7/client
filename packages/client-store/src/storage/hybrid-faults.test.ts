/**
 * The decisions of `HybridStorage` at the edges: the limits of the queue, the status, the equality of two values and the
 * options that the constructor refuses.
 */

import { describe, expect, it, vi } from "vitest";
import { InMemoryStorage, type StorageChangeBatch } from "@procedures/collections";
import { ms, seconds } from "@procedures/client";
import { fakeClock } from "@mark1russell7/service/testing";
import { HybridStorage, PendingWriteError, type DroppedWrite, type HybridStorageOptions, type RefusedWrite } from "./hybrid.js";
import { MemoryQueueStore } from "./queue.js";

type Item = { id: string; n: number; rev?: string };

const item = (id: string, n: number, rev?: string): Item => ({ id, n, ...(rev !== undefined && { rev }) });
const versionOf = (value: Item): string | undefined => value.rev;
const coded = (code: string): Error => Object.assign(new Error(code), { code });

/** A remote whose calls fail with `failure` while it is set. It counts its calls. */
class FlakyRemote<T = Item> extends InMemoryStorage<T> {
  failure: Error | undefined;
  readonly calls: string[] = [];
  private note(call: string): void {
    this.calls.push(call);
    if (this.failure) throw this.failure;
  }
  override async get(id: string): Promise<T | undefined> {
    this.note(`get ${id}`);
    return super.get(id);
  }
  override async getBatch(ids: string[]): Promise<Map<string, T>> {
    this.note(`getBatch ${ids.join()}`);
    return super.getBatch(ids);
  }
  override async getEntries(): Promise<Array<[string, T]>> {
    this.note("getEntries");
    return super.getEntries();
  }
  override async set(id: string, value: T): Promise<void> {
    this.note(`set ${id}`);
    return super.set(id, value);
  }
  override async setBatch(items: Array<[string, T]>): Promise<void> {
    this.note(`setBatch ${items.length}`);
    return super.setBatch(items);
  }
  override async delete(id: string): Promise<boolean> {
    this.note(`delete ${id}`);
    return super.delete(id);
  }
}

/** The options of a storage with no work of its own. */
const quiet: HybridStorageOptions = { syncOnInit: false, syncInterval: ms(0) };

describe("the queue and the remote", () => {
  it("sends a captured change of the mode remote-only again after a failed send", async () => {
    const clock = fakeClock();
    const remote = new FlakyRemote();
    const local = new InMemoryStorage<Item>();
    const hybrid = new HybridStorage<Item>(remote, {
      mode: "remote-only", syncOnInit: false, syncInterval: seconds(5), clock, random: () => 0, local, capture: "observe",
    });
    await hybrid.size();
    remote.failure = coded("ECONNREFUSED");
    await local.set("a", item("a", 1));
    await vi.waitFor(() => expect(hybrid.getStatus().error?.operation).toBe("push"));
    expect(hybrid.getPendingOpsCount()).toBe(1);
    remote.failure = undefined;
    await clock.advance(20_000);
    await vi.waitFor(() => expect(hybrid.getPendingOpsCount()).toBe(0));
    expect(await remote.get("a")).toEqual(item("a", 1));
    await hybrid.close();
  });

  it("divides a refused batch with very many ids", async () => {
    const count = 200_000;
    const remote = new FlakyRemote<number>();
    const queueStore = new MemoryQueueStore();
    await queueStore.replace([{ type: "setBatch", data: { items: Array.from({ length: count }, (_, n) => [`k${n}`, n]) }, timestamp: 1 }]);
    const hybrid = new HybridStorage<number>(remote, { ...quiet, mode: "write-back", queueStore });
    remote.failure = coded("PAYLOAD_TOO_LARGE");
    // The storage sends each write alone after the refusal of the batch. The first one finds a remote that is down.
    const set = vi.spyOn(remote, "set").mockImplementation(async () => {
      throw new Error("down");
    });
    await expect(hybrid.syncToRemote()).rejects.toThrow("down");
    expect(set).toHaveBeenCalledTimes(1);
    expect(hybrid.getPendingOpsCount()).toBe(count);
    hybrid["offlineOps"] = [];
    await hybrid.close();
  });

  it.each(["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EPIPE"])("keeps a write in the queue after the network error %s", async (code) => {
    const remote = new FlakyRemote();
    const hybrid = new HybridStorage<Item>(remote, quiet);
    remote.failure = coded(code);
    await expect(hybrid.set("a", item("a", 1))).rejects.toBeInstanceOf(PendingWriteError);
    expect(await hybrid.get("a")).toEqual(item("a", 1));
    expect(hybrid.getPendingOpsCount()).toBe(1);
    remote.failure = undefined;
    await hybrid.flush();
    expect(await remote.get("a")).toEqual(item("a", 1));
    await hybrid.close();
  });

  it("does not tell that the remote is connected after a push of an empty queue", async () => {
    const remote = new FlakyRemote();
    const hybrid = new HybridStorage<Item>(remote, quiet);
    remote.failure = coded("ECONNREFUSED");
    expect(await hybrid.get("a")).toBeUndefined();
    expect(hybrid.getStatus().connected).toBe(false);
    await hybrid.flush();
    expect(hybrid.getStatus().connected).toBe(false);
    await hybrid.close();
  });

  it("clears the failure of a push when a later write sends the queue", async () => {
    const remote = new FlakyRemote();
    const hybrid = new HybridStorage<Item>(remote, quiet);
    remote.failure = coded("ECONNREFUSED");
    await expect(hybrid.set("a", item("a", 1))).rejects.toBeInstanceOf(PendingWriteError);
    await expect(hybrid.flush()).rejects.toThrow("ECONNREFUSED");
    expect(hybrid.getStatus().error?.operation).toBe("push");
    remote.failure = undefined;
    await hybrid.set("b", item("b", 1));
    expect(hybrid.getPendingOpsCount()).toBe(0);
    expect(hybrid.getStatus().error).toBeUndefined();
    await hybrid.close();
  });

  it("does not take the id * for a clear", async () => {
    const remote = new FlakyRemote();
    const refusals: RefusedWrite[] = [];
    const drops: DroppedWrite[] = [];
    const hybrid = new HybridStorage<Item>(remote, {
      ...quiet, mode: "write-back", onRefused: (refusal) => { refusals.push(refusal); }, onDropped: (drop) => { drops.push(drop); },
    });
    await hybrid.set("*", item("*", 1));
    await remote.set("b", item("b", 1));
    // A queued write of "*" is not a write of each id: the read of "b" goes to the remote
    expect(await hybrid.get("b")).toEqual(item("b", 1));
    remote.failure = coded("FORBIDDEN");
    await hybrid.syncToRemote();
    expect(refusals).toMatchObject([{ ids: ["*"] }]);
    expect(drops).toMatchObject([{ id: "*", value: item("*", 1), reason: "refused" }]);
    remote.failure = undefined;
    await hybrid.close();
  });
});

describe("the equality of the local and the remote value", () => {
  it("does not count another order of the keys as a conflict", async () => {
    const remote = new FlakyRemote<Record<string, unknown>>();
    const hybrid = new HybridStorage<Record<string, unknown>>(remote, quiet);
    await hybrid.set("a", { id: "a", x: 1, y: { p: 1, q: 2 } });
    await remote.set("a", { y: { q: 2, p: 1 }, x: 1, id: "a" });
    await hybrid.syncFromRemote();
    expect((await hybrid.getMetadata()).stats?.["conflicts"]).toBe(0);
    await hybrid.close();
  });

  it("pulls an item with a BigInt", async () => {
    const remote = new FlakyRemote<{ id: string; big: bigint }>();
    const hybrid = new HybridStorage<{ id: string; big: bigint }>(remote, quiet);
    await hybrid.set("a", { id: "a", big: 1n });
    await hybrid.syncFromRemote();
    expect((await hybrid.getMetadata()).stats?.["conflicts"]).toBe(0);
    await remote.set("a", { id: "a", big: 2n });
    await hybrid.syncFromRemote();
    expect(await hybrid.get("a")).toEqual({ id: "a", big: 2n });
    await hybrid.close();
  });
});

describe("the base versions", () => {
  it("gives mergeFn copies, so a change of an argument does not change the saved base", async () => {
    const remote = new InMemoryStorage<Item>({ versionOf });
    await remote.set("a", item("a", 1, "1"));
    const bases: unknown[] = [];
    const hybrid = new HybridStorage<Item>(remote, {
      ...quiet, mode: "write-back", versionOf, conflictResolution: "merge",
      mergeFn: (local, theirs, base) => {
        bases.push(structuredClone(base));
        const merged = { ...local, n: 50, rev: "M" };
        Object.assign(theirs as object, { n: -1 });
        Object.assign(base as object, { n: -1 });
        return merged;
      },
    });
    await hybrid.syncFromRemote();
    await hybrid.set("a", item("a", 2, "L"));
    await remote.set("a", item("a", 3, "3"));
    await hybrid.syncFromRemote();
    await remote.set("a", item("a", 4, "4"));
    await hybrid.syncFromRemote();
    expect(bases).toEqual([item("a", 1, "1"), item("a", 3, "3")]);
    await hybrid.close();
  });

  it("keeps a new write of an id that neither side had at the last full pull", async () => {
    const remote = new InMemoryStorage<Item>({ versionOf });
    // Each pull of a remote without changes is a full pull
    Object.assign(remote, { getChangesSince: undefined });
    const local = new InMemoryStorage<Item>({ versionOf });
    await remote.set("a", item("a", 1, "1"));
    const drops: DroppedWrite[] = [];
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", versionOf, local, onDropped: (drop) => { drops.push(drop); } });
    await hybrid.syncFromRemote();
    await remote.delete("a");
    await local.delete("a");
    await hybrid.syncFromRemote();
    await hybrid.set("a", item("a", 2, "L"));
    await hybrid.syncFromRemote();
    await hybrid.syncToRemote();
    expect(drops).toEqual([]);
    expect(await remote.get("a")).toEqual(item("a", 2, "L"));
    await hybrid.close();
  });
});

describe("the capture during the load", () => {
  /** A storage whose queue store loads `n: 1` of "a" after the application wrote to the local copy. */
  async function lateLoad(write: (local: InMemoryStorage<Item>) => Promise<void>): Promise<{ seen: StorageChangeBatch<Item>[number][]; local: InMemoryStorage<Item>; hybrid: HybridStorage<Item> }> {
    const local = new InMemoryStorage<Item>();
    await local.set("old", item("old", 0));
    const queueStore = new MemoryQueueStore();
    await queueStore.replace([{ type: "set", data: { id: "a", value: item("a", 1) }, timestamp: 1 }]);
    const load = queueStore.load.bind(queueStore);
    const gate = Promise.withResolvers<void>();
    queueStore.load = async () => {
      await gate.promise;
      return load();
    };
    const hybrid = new HybridStorage<Item>(new InMemoryStorage<Item>(), { ...quiet, mode: "local-only", local, queueStore, capture: "observe" });
    const seen: StorageChangeBatch<Item>[number][] = [];
    hybrid.observe((batch) => { seen.push(...batch); });
    await write(local);
    gate.resolve();
    await hybrid.whenQueued();
    return { seen, local, hybrid };
  }

  it("gives the observers a captured change one time", async () => {
    const { seen, local, hybrid } = await lateLoad((copy) => copy.set("b", item("b", 2)));
    expect(seen.filter((change) => change.type === "set" && change.id === "b")).toHaveLength(1);
    expect(await local.get("b")).toEqual(item("b", 2));
    await hybrid.close();
  });

  it("gives the observers the newer value again when the loaded queue wrote an older one", async () => {
    const { seen, local, hybrid } = await lateLoad((copy) => copy.set("a", item("a", 2)));
    expect(seen.at(-1)).toMatchObject({ type: "set", id: "a", value: item("a", 2) });
    expect(await local.get("a")).toEqual(item("a", 2));
    await hybrid.close();
  });

  it("keeps the writes after a captured clear", async () => {
    const { local, hybrid } = await lateLoad(async (copy) => {
      await copy.clear();
      await copy.set("b", item("b", 2));
    });
    expect(await local.getEntries()).toEqual([["b", item("b", 2)]]);
    await hybrid.close();
  });
});

describe("the echo ledger", () => {
  it("knows the echo of the first of many quick writes of one id", async () => {
    const remote = new InMemoryStorage<Item>({ versionOf });
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", versionOf });
    await remote.set("a", item("a", 0, "0"));
    await hybrid.syncFromRemote();
    for (let n = 1; n <= 25; n++) await hybrid.set("a", item("a", n, `L${n}`));
    // The echo of the first write comes while the newest write waits in the queue
    await remote.set("a", item("a", 1, "L1"));
    await hybrid.syncFromRemote();
    expect(hybrid.getPendingOpsCount()).toBe(1);
    expect(await hybrid.get("a")).toEqual(item("a", 25, "L25"));
    await hybrid.close();
  });
});

describe("the constructor refuses options that cannot work", () => {
  const remote = new InMemoryStorage<Item>();
  it.each([-1, 1.5, NaN])("refuses maxOfflineOps %s", (maxOfflineOps) => {
    expect(() => new HybridStorage<Item>(remote, { maxOfflineOps })).toThrow(RangeError);
  });
  it("refuses an unknown conflict policy, and merge without mergeFn", () => {
    expect(() => new HybridStorage<Item>(remote, { conflictResolution: "newest" as "local" })).toThrow('Unknown conflictResolution "newest"');
    expect(() => new HybridStorage<Item>(remote, { conflictResolution: "merge" })).toThrow("mergeFn");
  });
});
