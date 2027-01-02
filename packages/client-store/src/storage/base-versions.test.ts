/**
 * The known remote versions of a `HybridStorage`, its bases. A base that moves over a change that no write saw
 * makes the push replace that change with no conflict. Each test holds one call at the point where the base moved,
 * or where the storage forgot a remote value.
 */

import { describe, it, expect } from "vitest";
import { InMemoryStorage, VersionConflictError, type StorageBatchWriteOptions, type StorageItemWriteOptions } from "@procedures/collections";
import { ms } from "@procedures/client";
import { HybridStorage, ModeSwitchError, PendingWriteError, type DroppedWrite, type HybridStorageOptions, type QueueRefusal } from "./hybrid.js";
import { MemoryQueueStore } from "./queue.js";
import { MemorySyncStateStore } from "./sync-state.js";

type Item = { n: number; rev: string };
const versionOf = (item: Item): string => item.rev;
const item = (n: number, rev: string): Item => ({ n, rev });
const coded = (code: string, retryable: boolean): Error => Object.assign(new Error(code), { code, retryable });

/** A point of a call where the test holds it. */
class Gate {
  private open: (() => void) | undefined;
  private held: Promise<void> | undefined;
  private arrive: (() => void) | undefined;
  /** This method holds the next call. The result resolves when the call is at the gate. */
  hold(): Promise<void> {
    this.held = new Promise((resolve) => {
      this.open = resolve;
    });
    return new Promise((resolve) => {
      this.arrive = resolve;
    });
  }
  release(): void {
    this.open?.();
  }
  async pass(): Promise<void> {
    const held = this.held;
    this.held = undefined;
    if (!held) return;
    this.arrive?.();
    await held;
  }
}

/** A remote with versions. The answer of a pull is the state at its call, and the gates hold the answers. */
class Remote extends InMemoryStorage<Item> {
  readonly pulls = new Gate();
  readonly sends = new Gate();
  down = false;
  refuse = false;
  /** The reads of single ids fail, as after a connection that stops behind a refusal. */
  noBatch = false;
  constructor(versions = true) {
    super(versions ? { versionOf } : {});
  }
  private check(): void {
    if (this.down) throw coded("UNAVAILABLE", true);
  }
  override async getChangesSince(since?: string) {
    this.check();
    const answer = await super.getChangesSince(since);
    await this.pulls.pass();
    return answer;
  }
  override async getBatch(ids: string[]) {
    this.check();
    if (this.noBatch) throw coded("UNAVAILABLE", true);
    return super.getBatch(ids);
  }
  override async set(id: string, value: Item, options?: StorageItemWriteOptions) {
    this.check();
    await this.sends.pass();
    if (this.refuse) throw coded("FORBIDDEN", false);
    return super.set(id, value, options);
  }
  override async setBatch(items: Array<[string, Item]>, options?: StorageBatchWriteOptions) {
    this.check();
    await this.sends.pass();
    if (this.refuse) throw coded("FORBIDDEN", false);
    return super.setBatch(items, options);
  }
  /** A write of another client. */
  other(id: string, value: Item): Promise<void> {
    return super.set(id, value);
  }
  override async close(): Promise<void> {}
}

/** A local copy whose set can wait, as IndexedDB does. It stays after a close. */
class SlowLocal extends InMemoryStorage<Item> {
  readonly sets = new Gate();
  constructor() {
    super({ versionOf });
  }
  override async set(id: string, value: Item, options?: StorageItemWriteOptions) {
    await this.sets.pass();
    return super.set(id, value, options);
  }
  override async close(): Promise<void> {}
}

const quiet: HybridStorageOptions = { syncOnInit: false, syncInterval: ms(0) };

describe("a pull that skips an id reads it again", () => {
  it.each([true, false])("a refused write behind a running pull does not hide the remote change, versions: %s", async (versions) => {
    const remote = new Remote(versions);
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-through", ...(versions && { versionOf }) });
    await hybrid.syncFromRemote();
    await remote.other("a", item(9, "r9"));
    const atPull = remote.pulls.hold();
    const pull = hybrid.syncFromRemote();
    await atPull;
    remote.refuse = true;
    const atSend = remote.sends.hold();
    const write = hybrid.set("a", item(2, "L2")).catch((error: unknown) => error);
    await atSend;
    remote.pulls.release();
    await pull;
    remote.sends.release();
    expect(await write).toMatchObject({ code: versions ? expect.any(String) : "FORBIDDEN" });
    remote.refuse = false;
    await hybrid.syncFromRemote();
    expect(await hybrid.get("a")).toEqual(item(9, "r9"));
    await hybrid.close();
  });

  it("a write that the remote refused before the answer of the pull does not hide the remote change", async () => {
    const remote = new Remote();
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-through", versionOf });
    await hybrid.syncFromRemote();
    await remote.other("a", item(9, "r9"));
    const atPull = remote.pulls.hold();
    const pull = hybrid.syncFromRemote();
    await atPull;
    remote.refuse = true;
    await expect(hybrid.set("a", item(2, "L2"))).rejects.toThrow();
    remote.pulls.release();
    await pull;
    await hybrid.syncFromRemote();
    expect(await hybrid.get("a")).toEqual(item(9, "r9"));
    await hybrid.close();
  });

  it("a refused queued write leaves the local copy at the next pull, when the read behind the refusal failed", async () => {
    const remote = new Remote();
    await remote.other("a", item(1, "r1"));
    const refusals: QueueRefusal[] = [];
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", versionOf, onRefused: (refusal) => void refusals.push(refusal) });
    await hybrid.syncFromRemote();
    await hybrid.set("a", item(2, "L2"));
    remote.refuse = true;
    remote.noBatch = true;
    await hybrid.syncToRemote();
    expect(refusals).toMatchObject([{ restored: false }]);
    expect(await hybrid.get("a")).toEqual(item(2, "L2"));
    remote.noBatch = false;
    await hybrid.syncFromRemote();
    expect(await hybrid.get("a")).toEqual(item(1, "r1"));
    await hybrid.close();
  });
});

describe("the base of a write that did not see a remote change stays", () => {
  it("the policy remote: a write during the local write of the remote item meets the conflict", async () => {
    const remote = new Remote();
    const local = new SlowLocal();
    const drops: DroppedWrite[] = [];
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", local, versionOf, conflictResolution: "remote", onDropped: (drop) => void drops.push(drop) });
    await hybrid.syncFromRemote();
    await hybrid.set("a", item(2, "L2"));
    await remote.other("a", item(9, "r9"));
    const atLocal = local.sets.hold();
    const pull = hybrid.syncFromRemote();
    await atLocal;
    // The pull writes the remote item to the slow local copy. The write of the application comes now
    const write = hybrid.set("a", item(3, "L3"));
    await write;
    local.sets.release();
    await pull;
    await hybrid.syncToRemote();
    expect(await remote.get("a")).toEqual(item(9, "r9"));
    expect(drops.map((drop) => (drop.value as Item).n).sort()).toEqual([2, 3]);
    await hybrid.close();
  });

  it("a remote change during a slow local write of a queued write meets the conflict", async () => {
    const remote = new Remote();
    const local = new SlowLocal();
    const drops: DroppedWrite[] = [];
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", local, versionOf, conflictResolution: "remote", onDropped: (drop) => void drops.push(drop) });
    await hybrid.syncFromRemote();
    const atLocal = local.sets.hold();
    const write = hybrid.set("a", item(2, "L2"));
    await atLocal;
    await remote.other("a", item(9, "r9"));
    await hybrid.syncFromRemote();
    local.sets.release();
    await write;
    await hybrid.syncToRemote();
    await hybrid.syncFromRemote();
    expect(await remote.get("a")).toEqual(item(9, "r9"));
    expect(await hybrid.get("a")).toEqual(item(9, "r9"));
    expect(drops).toMatchObject([{ value: { n: 2 }, reason: "conflict" }]);
    await hybrid.close();
  });

  it("a precondition of a write that waits in the queue goes with its send", async () => {
    for (const expectedVersion of [null, "r1"]) {
      const remote = new Remote();
      if (expectedVersion !== null) await remote.other("a", item(1, "r1"));
      const drops: DroppedWrite[] = [];
      const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-through", versionOf, conflictResolution: "remote", onDropped: (drop) => void drops.push(drop) });
      if (expectedVersion !== null) await hybrid.syncFromRemote();
      remote.down = true;
      await expect(hybrid.set("a", item(2, "L2"), { expectedVersion })).rejects.toBeInstanceOf(PendingWriteError);
      remote.down = false;
      await remote.other("a", item(9, "r9"));
      await hybrid.syncToRemote();
      expect(await remote.get("a")).toEqual(item(9, "r9"));
      expect(drops).toMatchObject([{ value: { n: 2 }, reason: "conflict" }]);
      await hybrid.close();
    }
  });

  it("a write with a precondition does not wait when the push sends no base versions", async () => {
    const remote = new Remote();
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-through", versionOf, sendBaseVersions: false });
    remote.down = true;
    await expect(hybrid.set("a", item(2, "L2"), { expectedVersion: null })).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(hybrid.getPendingOpsCount()).toBe(0);
    expect(await hybrid.get("a")).toBeUndefined();
    await expect(hybrid.set("a", item(3, "L3"))).rejects.toBeInstanceOf(PendingWriteError);
    await hybrid.close();
  });

  it("a write that the precondition refuses on the local copy changes no base", async () => {
    const remote = new Remote();
    await remote.other("a", item(1, "r1"));
    const drops: DroppedWrite[] = [];
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", versionOf, conflictResolution: "remote", onDropped: (drop) => void drops.push(drop) });
    await hybrid.syncFromRemote();
    await expect(hybrid.set("a", item(2, "L2"), { expectedVersion: "r0" })).rejects.toBeInstanceOf(VersionConflictError);
    await hybrid.set("a", item(3, "L3"));
    await hybrid.syncToRemote();
    expect(await remote.get("a")).toEqual(item(3, "L3"));
    expect(drops).toEqual([]);
    await hybrid.close();
  });
});

describe("an older write never replaces a newer write", () => {
  it("the undo of a refused write keeps a newer write that the remote took", async () => {
    const remote = new Remote();
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-through" });
    await hybrid.syncFromRemote();
    const atSend = remote.sends.hold();
    const older = hybrid.set("a", item(2, "L2"));
    await atSend;
    await hybrid.set("a", item(3, "L3"));
    remote.refuse = true;
    remote.sends.release();
    await expect(older).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await hybrid.get("a")).toEqual(item(3, "L3"));
    expect(await remote.get("a")).toEqual(item(3, "L3"));
    await hybrid.close();
  });

  it("after a restart, a sent operation that the queue store could not remove does not replace a direct write", async () => {
    const remote = new Remote();
    const queueStore = new MemoryQueueStore();
    const options = { ...quiet, mode: "write-through" as const, queueStore };
    const first = new HybridStorage<Item>(remote, options);
    remote.down = true;
    await expect(first.set("a", item(2, "L2"))).rejects.toBeInstanceOf(PendingWriteError);
    remote.down = false;
    // The store cannot remove the sent operation one time
    const clear = queueStore.clear.bind(queueStore);
    let failures = 1;
    queueStore.clear = () => (failures-- > 0 ? Promise.reject(new Error("the disk is full")) : clear());
    await first.flush().catch(() => undefined);
    expect(await remote.get("a")).toEqual(item(2, "L2"));
    expect(await queueStore.load()).toHaveLength(1);
    await first.set("a", item(3, "L3"));
    // The process stops without a close, and the next process sends the queue that the store holds
    const second = new HybridStorage<Item>(remote, options);
    await second.flush();
    expect(await remote.get("a")).toEqual(item(3, "L3"));
    await second.close();
    await first.close();
  });
});

describe("the state after a restart and a switch", () => {
  it("a queued write does not make the storage trust the cursor of an emptied local copy", async () => {
    const remote = new Remote();
    await remote.other("x", item(1, "x1"));
    await remote.other("y", item(2, "y1"));
    const options = { ...quiet, mode: "write-back" as const, versionOf, syncState: new MemorySyncStateStore(), queueStore: new MemoryQueueStore() };
    const first = new HybridStorage<Item>(remote, { ...options, local: new SlowLocal() });
    await first.syncFromRemote();
    remote.down = true;
    await first.set("a", item(5, "L5"));
    await first.close();
    remote.down = false;
    expect(await options.queueStore.load()).toHaveLength(1);
    expect((await options.syncState.load())?.cursor).toBeDefined();
    // The browser cleared the local copy. The sync state and the queue stay
    const second = new HybridStorage<Item>(remote, { ...options, local: new SlowLocal() });
    await second.syncFromRemote();
    expect((await second.getIds!()).sort()).toEqual(["a", "x", "y"]);
    await second.close();
  });

  it("without the remote, a switch from remote-only to local-only goes on, and the next remote mode reads all items", async () => {
    const remote = new Remote();
    await remote.other("a", item(1, "r1"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "remote-only", versionOf });
    expect(await hybrid.get("a")).toEqual(item(1, "r1"));
    remote.down = true;
    await hybrid.setMode("local-only");
    expect(hybrid.getMode()).toBe("local-only");
    await hybrid.set("b", item(2, "L2"));
    await expect(hybrid.setMode("write-back")).rejects.toBeInstanceOf(ModeSwitchError);
    remote.down = false;
    await hybrid.setMode("write-back");
    expect(Object.fromEntries(await hybrid.getEntries())).toEqual({ a: item(1, "r1"), b: item(2, "L2") });
    expect(await remote.get("b")).toEqual(item(2, "L2"));
    await hybrid.close();
  });

  it("an error that is not an outage still keeps the mode remote-only", async () => {
    const remote = new Remote();
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "remote-only", versionOf });
    remote.getChangesSince = () => Promise.reject(coded("FORBIDDEN", false));
    await expect(hybrid.setMode("local-only")).rejects.toBeInstanceOf(ModeSwitchError);
    expect(hybrid.getMode()).toBe("remote-only");
    await hybrid.close();
  });
});

describe("the policy merge without versionOf", () => {
  const sum = <T>(local: T, remote: T): T => ({ n: (local as Item).n + (remote as Item).n, rev: "-" }) as T;

  it("sends the merged value, so the next pulls do not merge again", async () => {
    const remote = new Remote(false);
    await remote.other("a", item(1, "-"));
    const local = new InMemoryStorage<Item>();
    await local.set("a", item(10, "-"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "write-back", local, conflictResolution: "merge", mergeFn: sum });
    for (let pull = 0; pull < 5; pull++) await hybrid.sync();
    expect(await hybrid.get("a")).toEqual(item(11, "-"));
    expect(await remote.get("a")).toEqual(item(11, "-"));
    expect(hybrid.getPendingOpsCount()).toBe(0);
    await hybrid.close();
  });

  it("in the mode read-only, takes the remote item and queues nothing", async () => {
    const remote = new Remote(false);
    await remote.other("a", item(1, "-"));
    const local = new InMemoryStorage<Item>();
    await local.set("a", item(10, "-"));
    const hybrid = new HybridStorage<Item>(remote, { ...quiet, mode: "read-only", local, conflictResolution: "merge", mergeFn: sum });
    for (let pull = 0; pull < 3; pull++) await hybrid.syncFromRemote();
    expect(await hybrid.get("a")).toEqual(item(1, "-"));
    expect(hybrid.getPendingOpsCount()).toBe(0);
    await hybrid.close();
  });
});
