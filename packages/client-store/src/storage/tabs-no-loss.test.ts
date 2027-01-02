/**
 * The tabs of a browser lose no write and no item without a sign. Each test makes one fault: a store
 * that fails or hangs, a leader that runs no code, a close at a bad time, a lost message. Then it
 * examines that the write reaches the remote and each copy, or that the application gets an error.
 */

import { describe, expect, it, vi } from "vitest";
import { InMemoryStorage, type CollectionStorage, type StorageChangeBatch, type StorageWriteOptions } from "@procedures/collections";
import { ms, type Clock } from "@procedures/client";
import { fakeClock } from "@mark1russell7/service/testing";
import type { HybridStorageOptions, LocalCopyStorage } from "./hybrid.js";
import { MemoryQueueStore, type QueuedOperation, type QueueStore } from "./queue.js";
import { MemorySyncStateStore } from "./sync-state.js";
import { TabCoordinator, TabGroup, type TabCollectionOptions } from "./tab-coordinator.js";
import type { SyncStatus } from "./types.js";
import { FakeBrowser, FakeTab } from "../../test/fake-browser.js";

type Item = { n: number };

/** A queue store that the tabs share, as an IndexedDB database. Its faults are switches. */
class FaultyQueueStore extends MemoryQueueStore {
  loads = 0;
  failLoads = 0;
  failWrites = false;
  /** While it has a value, each load waits for it */
  gate: Promise<void> | undefined;

  override async load(): Promise<QueuedOperation[]> {
    this.loads++;
    await this.gate;
    if (this.failLoads > 0) {
      this.failLoads--;
      throw new Error("The queue store is blocked");
    }
    return super.load();
  }
  override append(op: QueuedOperation): Promise<void> {
    return this.failWrites ? Promise.reject(new Error("The disk is full")) : super.append(op);
  }
  override replace(ops: QueuedOperation[]): Promise<void> {
    return this.failWrites ? Promise.reject(new Error("The disk is full")) : super.replace(ops);
  }
}

/** The ids of a copy, in the order of their names. */
async function keysOf(copy: unknown): Promise<string[]> {
  return (await (copy as InMemoryStorage<Item> | undefined)?.getIds())?.sort() ?? [];
}

/** A local copy that refuses its next `refuse` writes of the coordinator. */
class RefusingCopy extends InMemoryStorage<Item> {
  refuse = 0;
  private check(): void {
    if (this.refuse === 0) return;
    this.refuse--;
    throw new Error("The quota is full");
  }
  override async setBatch(items: Array<[string, Item]>, options?: StorageWriteOptions): Promise<void> {
    this.check();
    await super.setBatch(items, options);
  }
  override async clear(options?: StorageWriteOptions): Promise<void> {
    this.check();
    await super.clear(options);
  }
}

/** A promise that a test opens. */
function gateOf(): { readonly opened: Promise<void>; readonly open: () => void } {
  let open = (): void => undefined;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { opened, open };
}

const NEVER = new Promise<void>(() => undefined);

/** A view of the remote. Its `close()` leaves the data open, and each write waits for `gate`. */
function viewOf(data: InMemoryStorage<Item>, gate?: Promise<void>): CollectionStorage<Item> {
  return new Proxy(data, {
    get(target, property) {
      if (property === "close") return () => Promise.resolve();
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      if (gate && ["set", "setBatch", "delete", "deleteBatch"].includes(String(property))) {
        return async (...args: unknown[]) => {
          await gate;
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return value.bind(target);
    },
  });
}

interface Options {
  readonly name?: string;
  readonly local?: LocalCopyStorage<Item>;
  readonly queueStore?: QueueStore;
  readonly gate?: Promise<void>;
  readonly clock?: Clock;
  readonly single?: boolean;
  readonly snapshot?: boolean;
  readonly durableCopy?: boolean;
  readonly hybrid?: Omit<HybridStorageOptions, "local" | "capture">;
}

function openTab(browser: FakeBrowser, data: InMemoryStorage<Item>, options: Options = {}) {
  const tab = new FakeTab(browser);
  const local = options.local ?? new InMemoryStorage<Item>();
  const errors: unknown[] = [];
  const coordinator = new TabCoordinator<Item>({
    name: "notes",
    local,
    copy: "tab",
    remote: () => viewOf(data, options.gate),
    hybrid: { mode: "write-through", syncInterval: ms(0), ...(options.queueStore && { queueStore: options.queueStore }), ...options.hybrid },
    locks: options.single ? null : tab.locks,
    channel: tab.channel,
    ...(options.clock && { clock: options.clock }),
    ...(options.snapshot && { snapshot: true }),
    ...(options.durableCopy !== undefined && { durableCopy: options.durableCopy }),
    random: () => 0,
    onError: (error) => void errors.push(error),
  });
  const batches: StorageChangeBatch<Item>[] = [];
  const statuses: SyncStatus[] = [];
  coordinator.observe((batch) => void batches.push(batch));
  coordinator.onStatus((status) => void statuses.push(status));
  return { tab, local, coordinator, errors, batches, statuses };
}

/** Some tasks, so the messages and the grants that wait arrive. */
async function settle(): Promise<void> {
  for (let round = 0; round < 6; round++) await new Promise((resolve) => setTimeout(resolve, 3));
}

const leads = (tab: ReturnType<typeof openTab>) => vi.waitFor(() => expect(tab.coordinator.role).toBe("leader"));
const acksOf = (browser: FakeBrowser) => browser.sent.filter((message) => message.type === "ack");

describe("a write of a follower", () => {
  it("reaches the leader and the remote also when an observer writes inside the batch", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const a = openTab(browser, data);
    await leads(a);
    const b = openTab(browser, data);
    await settle();
    let logged = false;
    b.coordinator.observe(() => {
      if (logged) return;
      logged = true;
      void b.local.set("log", { n: 1 });
    });

    await b.local.set("x", { n: 1 });
    await settle();
    expect(browser.sent.filter((message) => message.type === "changes" && message.from === b.coordinator.id).map((message) => message.seq)).toEqual([1, 2]);
    expect(await a.local.get("x")).toEqual({ n: 1 });
    expect(await data.get("x")).toEqual({ n: 1 });
    expect(await data.get("log")).toEqual({ n: 1 });
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("stays in the follower while the queue store of the leader fails, and the next leader pushes it", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const broken = new FaultyQueueStore();
    const a = openTab(browser, data, { queueStore: broken, hybrid: { mode: "write-back" } });
    await leads(a);
    const b = openTab(browser, data, { queueStore: new MemoryQueueStore() });
    await settle();
    broken.failWrites = true;
    await b.local.set("x", { n: 1 });
    await settle();
    expect(acksOf(browser)).toEqual([]);
    expect(a.errors.map((error) => (error as { code?: string }).code)).toContain("QUEUE_STORE");

    a.tab.kill();
    await leads(b);
    await vi.waitFor(async () => expect(await data.get("x")).toEqual({ n: 1 }));
    await b.coordinator.close();
  });

  it("gets its acknowledgement after the backoff when the queue store of the leader works again", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const store = new FaultyQueueStore();
    const a = openTab(browser, data, { queueStore: store, clock, hybrid: { mode: "write-back" } });
    await leads(a);
    const b = openTab(browser, data);
    await settle();
    store.failWrites = true;
    await b.local.set("x", { n: 1 });
    await settle();
    expect(acksOf(browser)).toEqual([]);
    store.failWrites = false;
    await clock.advance(1000);
    await settle();
    expect(acksOf(browser).map((message) => message.seq)).toEqual([1]);
    expect(await store.load()).toHaveLength(1);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("is in the count of its status one time, before and after the leader has it", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    // No leader: the lock manager grants no lock
    browser.paused = true;
    const a = openTab(browser, data, { hybrid: { mode: "write-back" } });
    const b = openTab(browser, data, { hybrid: { mode: "write-back" } });
    expect(b.coordinator.getStatus()).toBeUndefined();
    await b.local.set("x", { n: 1 });
    await b.local.set("y", { n: 1 });
    expect(b.coordinator.getStatus()).toEqual({ connected: false, pendingChanges: 2, syncing: false });

    browser.resume();
    await leads(a);
    await vi.waitFor(() => expect(acksOf(browser)).not.toHaveLength(0));
    await settle();
    expect(b.coordinator.getStatus()).toMatchObject({ connected: true, pendingChanges: 2 });
    // No status counted a write two times
    expect(Math.max(...b.statuses.map((status) => status.pendingChanges))).toBe(2);
    await a.coordinator.syncStorage!.flush();
    await vi.waitFor(() => expect(b.coordinator.getStatus()?.pendingChanges).toBe(0));
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("gives one error and the status not connected when the leader holds the lock and does not answer", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const a = openTab(browser, data);
    await leads(a);
    const b = openTab(browser, data, { clock });
    await vi.waitFor(() => expect(b.coordinator.getStatus()?.connected).toBe(true));
    // The leader tab runs no code: it gets no message
    const channel = a.tab.channels[0]!;
    const handler = channel.onmessage;
    channel.onmessage = null;

    await b.local.set("x", { n: 1 });
    await clock.advance(29_999);
    expect(b.errors).toEqual([]);
    await clock.advance(1);
    expect(b.errors).toMatchObject([{ code: "LEADER_SILENT", message: expect.stringContaining('"notes"') }]);
    expect(b.coordinator.getStatus()).toMatchObject({ connected: false, pendingChanges: 1, error: { operation: "push", error: b.errors[0] } });
    await clock.advance(60_000);
    expect(b.errors).toHaveLength(1);

    // The leader runs again: the next hello of the follower has the write
    channel.onmessage = handler;
    await clock.advance(30_000);
    await vi.waitFor(async () => expect(await data.get("x")).toEqual({ n: 1 }));
    await vi.waitFor(() => expect(b.coordinator.getStatus()).toMatchObject({ connected: true, pendingChanges: 0 }));
    expect(b.coordinator.getStatus()?.error).toBeUndefined();
    expect(clock.pending).toBe(0);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });
});

describe("the setup and the close", () => {
  it("close() during the load of the queue keeps the lock until the queue is out", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const store = new FaultyQueueStore();
    await store.append({ type: "set", data: { id: "x", value: { n: 1 } }, timestamp: 1 });
    const load = gateOf();
    const push = gateOf();
    store.gate = load.opened;
    const a = openTab(browser, data, { queueStore: store, gate: push.opened });
    await vi.waitFor(() => expect(store.loads).toBe(1));
    const b = openTab(browser, data, { queueStore: store });
    const closed = a.coordinator.close();
    load.open();
    await settle();
    // A still pushes its queue: B does not lead
    expect(browser.holder(a.coordinator.lockName)).toBe(a.tab);
    expect(b.coordinator.role).toBe("follower");
    push.open();
    await closed;
    await leads(b);
    expect(await data.get("x")).toEqual({ n: 1 });
    expect(await store.load()).toEqual([]);
    await b.coordinator.close();
  });

  it("a failed load in the single mode gives the error, and the tab tries again after the backoff", async () => {
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const store = new FaultyQueueStore();
    store.failLoads = 1;
    const a = openTab(new FakeBrowser(), data, { queueStore: store, clock, single: true });
    await vi.waitFor(() => expect(a.errors).toMatchObject([{ code: "QUEUE_STORE" }]));
    expect(a.coordinator.isLeader).toBe(false);
    await a.local.set("x", { n: 1 });
    expect(a.coordinator.getStatus()).toMatchObject({ connected: false, pendingChanges: 1, error: { operation: "load" } });
    await clock.advance(1000);
    await vi.waitFor(() => expect(a.coordinator.role).toBe("single"));
    await vi.waitFor(async () => expect(await data.get("x")).toEqual({ n: 1 }));
    expect(a.coordinator.getStatus()?.error).toBeUndefined();
    await a.coordinator.close();
  });

  it("a load that hangs gives an error after setupTimeout and releases the lock", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const hung = new FaultyQueueStore();
    hung.gate = NEVER;
    const a = openTab(browser, data, { queueStore: hung, clock });
    await vi.waitFor(() => expect(hung.loads).toBe(1));
    const b = openTab(browser, data);
    await clock.advance(29_999);
    await settle();
    expect(a.errors).toEqual([]);
    expect(b.coordinator.role).toBe("follower");
    await clock.advance(1);
    await leads(b);
    expect(a.errors).toMatchObject([{ code: "SETUP_TIMEOUT" }]);
    expect(a.coordinator.role).toBe("follower");
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it.each(["load", "push"] as const)("close({ grace }) ends and releases the lock also when the %s hangs", async (hang) => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const store = new FaultyQueueStore();
    if (hang === "load") store.gate = NEVER;
    const a = openTab(browser, data, { queueStore: store, ...(hang === "push" && { gate: NEVER }) });
    await vi.waitFor(() => expect(store.loads).toBe(1));
    if (hang === "push") {
      await leads(a);
      await a.local.set("x", { n: 1 });
    }
    await settle();
    await a.coordinator.close({ grace: ms(20) });
    await vi.waitFor(() => expect(browser.holder(a.coordinator.lockName)).toBeUndefined());
    store.gate = undefined;
    // The queue store keeps the operation for the next leader
    expect(await store.load()).toHaveLength(hang === "push" ? 1 : 0);
    expect(() => a.coordinator.close({ grace: 20 as never })).toThrow(TypeError);
  });
});

describe("the local copy of a tab", () => {
  async function pair() {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const a = openTab(browser, data);
    await leads(a);
    const copy = new RefusingCopy();
    const b = openTab(browser, data, { local: copy, clock });
    await settle();
    return { a, b, copy, clock, close: () => Promise.all([a.coordinator.close(), b.coordinator.close()]) };
  }

  it("gets a batch that it refused one time after the backoff, and the observers get it then", async () => {
    const { a, b, copy, clock, close } = await pair();
    copy.refuse = 1;
    await a.local.set("a", { n: 1 });
    await settle();
    await a.local.set("b", { n: 1 });
    await settle();
    expect(await keysOf(copy)).toEqual(["b"]);
    expect(b.errors).toHaveLength(1);
    await clock.advance(1000);
    await vi.waitFor(async () => expect(await copy.get("a")).toEqual({ n: 1 }));
    await settle();
    expect(b.batches.flat().map((change) => (change.type === "clear" ? "clear" : change.id))).toEqual(["b", "a"]);
    expect(clock.pending).toBe(0);
    await close();
  });

  it("keeps a newer value when an older write that it refused waits", async () => {
    const { a, b, copy, clock, close } = await pair();
    copy.refuse = 1;
    await a.local.set("a", { n: 1 });
    await settle();
    await a.local.set("a", { n: 2 });
    await settle();
    await clock.advance(1000);
    await settle();
    expect(await copy.get("a")).toEqual({ n: 2 });
    expect(b.errors).toHaveLength(1);
    await close();
  });

  it("removes its items after a clear that it refused, and keeps the items that came after it", async () => {
    const { a, copy, clock, close } = await pair();
    await a.local.set("a", { n: 1 });
    await settle();
    copy.refuse = 1;
    await a.local.clear();
    await settle();
    await a.local.set("b", { n: 1 });
    await settle();
    await clock.advance(1000);
    await vi.waitFor(async () => expect(await keysOf(copy)).toEqual(["b"]));
    await close();
  });

  it("gets each item of the remote when its tab leads with the stored cursor of another tab", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const syncState = new MemorySyncStateStore();
    for (const id of ["a", "b", "c"]) await data.set(id, { n: 1 });
    const first = openTab(browser, data, { hybrid: { syncState } });
    await leads(first);
    await vi.waitFor(async () => expect((await syncState.load())?.cursor).toBeDefined());
    await first.coordinator.close();

    browser.paused = true;
    const second = openTab(browser, data, { hybrid: { syncState } });
    await second.local.set("z", { n: 1 });
    browser.resume();
    await leads(second);
    await vi.waitFor(async () => expect(await keysOf(second.local)).toEqual(["a", "b", "c", "z"]));
    await second.coordinator.close();
  });

  it("with durableCopy, the first pull asks only for the changes since the stored cursor", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const syncState = new MemorySyncStateStore();
    await data.set("a", { n: 1 });
    const local = new InMemoryStorage<Item>();
    const first = openTab(browser, data, { local, hybrid: { syncState } });
    await leads(first);
    await vi.waitFor(async () => expect((await syncState.load())?.cursor).toBeDefined());
    await first.coordinator.close();
    const cursor = (await syncState.load())!.cursor;

    const read = vi.spyOn(data, "getChangesSince");
    const second = openTab(browser, data, { local, durableCopy: true, hybrid: { syncState } });
    await leads(second);
    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    expect(read.mock.calls[0]![0]).toBe(cursor);
    await second.coordinator.close();
    expect(() => openTab(browser, data, { durableCopy: "yes" as never })).toThrow(TypeError);
  });

  it("gets the older items after a lost snapshot, and keeps the newer values", async () => {
    const browser = new FakeBrowser();
    const data = new InMemoryStorage<Item>();
    const clock = fakeClock();
    const a = openTab(browser, data, { snapshot: true });
    await leads(a);
    await a.local.set("old", { n: 1 });
    await a.local.set("x", { n: 1 });
    await settle();
    let lost = 0;
    browser.drop = (message) => message.type === "snapshot-request" && lost++ === 0;
    const b = openTab(browser, data, { snapshot: true, clock });
    await settle();
    expect(lost).toBe(1);
    await clock.advance(10_000);
    await settle();
    expect(b.errors).toHaveLength(1);
    await a.local.set("x", { n: 2 });
    await settle();
    expect(await keysOf(b.local)).toEqual(["x"]);

    // After the backoff, B says hello. The answer of the leader starts a new request.
    await clock.advance(1000);
    await vi.waitFor(async () => expect(await b.local.get("old")).toEqual({ n: 1 }));
    await settle();
    expect(await b.local.get("x")).toEqual({ n: 2 });
    expect(b.errors).toHaveLength(1);
    expect(clock.pending).toBe(0);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });
});

describe("TabGroup: one bad collection", () => {
  /** A tab with a group. `stores` gives the queue store of a collection. */
  function openGroup(browser: FakeBrowser, clock: Clock, options: { collections: string[]; stores?: Record<string, QueueStore>; open?: (name: string) => boolean }) {
    const tab = new FakeTab(browser);
    const errors: unknown[] = [];
    const remotes = new Map<string, InMemoryStorage<Item>>();
    const optionsOf = (name: string): TabCollectionOptions<Item> => {
      const data = remotes.get(name) ?? new InMemoryStorage<Item>();
      remotes.set(name, data);
      const queueStore = options.stores?.[name];
      return { local: new InMemoryStorage<Item>(), copy: "tab", remote: () => viewOf(data), hybrid: { mode: "write-through", syncInterval: ms(0), ...(queueStore && { queueStore }) } };
    };
    const { open } = options;
    const group = new TabGroup({
      name: "tenant",
      locks: tab.locks,
      channel: tab.channel,
      clock,
      random: () => 0,
      onError: (error) => void errors.push(error),
      ...(open && { open: (name) => (open(name) ? optionsOf(name) : undefined) }),
    });
    for (const name of options.collections) group.collection<Item>(name, optionsOf(name));
    return { group, errors, remotes, optionsOf };
  }

  it("a load that hangs does not stop the role of the group, the new try of another collection or open()", async () => {
    const browser = new FakeBrowser();
    const clock = fakeClock();
    const hung = new FaultyQueueStore();
    hung.gate = NEVER;
    const flaky = new FaultyQueueStore();
    flaky.failLoads = 1;
    const a = openGroup(browser, clock, { collections: ["good", "flaky", "hung"], stores: { flaky, hung }, open: () => true });
    await vi.waitFor(() => expect(a.group.role).toBe("leader"));
    expect(a.group.collection("hung").role).toBe("follower");
    await clock.advance(1000);
    await vi.waitFor(() => expect(a.group.collection("flaky").role).toBe("leader"));
    expect(flaky.loads).toBe(2);

    const b = openGroup(browser, clock, { collections: ["extra"] });
    await vi.waitFor(() => expect(a.group.collections).toContain("extra"));
    await vi.waitFor(() => expect(a.group.collection("extra").role).toBe("leader"));
    await Promise.all([a.group.close({ grace: ms(20) }), b.group.close()]);
  });

  it.each(["throws", "gives no options"] as const)("the leader tries open() again when it %s one time", async (fault) => {
    const browser = new FakeBrowser();
    const clock = fakeClock();
    let calls = 0;
    const a = openGroup(browser, clock, {
      collections: ["good"],
      open: () => {
        if (++calls > 1) return true;
        if (fault === "throws") throw new Error("The module still loads");
        return false;
      },
    });
    await vi.waitFor(() => expect(a.group.role).toBe("leader"));
    const b = openGroup(browser, clock, { collections: [] });
    const extra = b.optionsOf("extra");
    b.group.collection<Item>("extra", extra);
    await vi.waitFor(() => expect(calls).toBe(1));
    // A batch before the end of the backoff starts no new try
    await extra.local.set("x", { n: 1 });
    await settle();
    expect(calls).toBe(1);
    await clock.advance(1000);
    await extra.local.set("y", { n: 1 });
    await vi.waitFor(async () => expect(await keysOf(a.remotes.get("extra"))).toEqual(["x", "y"]));
    expect(a.errors).toHaveLength(fault === "throws" ? 1 : 0);
    await Promise.all([a.group.close(), b.group.close()]);
  });
});
