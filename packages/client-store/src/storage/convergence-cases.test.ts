/**
 * The cases that the convergence law found, one by one and with no fault of a network. In each case, a local copy or a
 * hook had an old value, and no later sync corrected it.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { ms } from "@procedures/client";
import { InMemoryStorage, type StorageChangeBatch, type StorageObserver, type StorageWriteOptions } from "@procedures/collections";
import { FakeBrowser, FakeTab } from "../../test/fake-browser.js";
import { IndexedDbQueueStore, IndexedDbStorage, IndexedDbSyncStateStore } from "../indexeddb.js";
import { HybridStorage, type DroppedWrite, type HybridStorageOptions } from "./hybrid.js";
import { MemoryQueueStore } from "./queue.js";
import { TabCoordinator } from "./tab-coordinator.js";

type Item = { id: string; rev: string };
const versionOf = (item: Item): string => item.rev;
const item = (id: string, rev: string): Item => ({ id, rev });

/** Some tasks, so the messages of the tabs arrive. */
async function settle(): Promise<void> {
  for (let round = 0; round < 6; round++) await new Promise((resolve) => setTimeout(resolve, 5));
}

/** A local copy whose observer gets the batches only after `release()`, as a tab gets the batches of another tab. */
class LateCopy extends InMemoryStorage<Item> {
  held: (() => void)[] | undefined;

  override observe(observer: StorageObserver<Item>): () => void {
    return super.observe((batch: StorageChangeBatch<Item>) => {
      if (this.held) this.held.push(() => void observer(batch));
      else void observer(batch);
    });
  }

  release(): void {
    for (const give of (this.held ?? []).splice(0)) give();
    this.held = undefined;
  }
}

/** A local copy in which the application writes one time while a sync writes an item, before the sync goes on. */
class BusyCopy extends LateCopy {
  /** The write of the application. It starts when the next write of a sync is in the copy. */
  during: (() => Promise<void>) | undefined;

  override async set(id: string, value: Item, options?: StorageWriteOptions): Promise<void> {
    await super.set(id, value, options);
    if (options?.origin === undefined) return;
    const write = this.during;
    this.during = undefined;
    await write?.();
  }
}

async function lateSync(options: HybridStorageOptions = {}, local: LateCopy = new LateCopy()) {
  const server = new InMemoryStorage<Item>({ versionOf });
  await server.set("a", item("a", "s1"));
  const storage = new HybridStorage<Item>(server, { mode: "write-back", syncOnInit: false, syncInterval: ms(0), versionOf, local, capture: "observe", ...options });
  await storage.syncFromRemote();
  return { server, local, storage };
}

describe("the cases of the convergence law", () => {
  it("a late copy of an older own write reaches the remote after an own delete: the next pull shows it", async () => {
    const { server, local, storage } = await lateSync();
    await storage.set("a", item("a", "w1"));
    await storage.flush();
    await storage.delete("a");
    await storage.flush();
    // The proxy held a first send of w1, and it gives it to the remote now
    await server.set("a", item("a", "w1"));
    await storage.syncFromRemote();
    // A get() of the storage reads the remote for an id that the copy does not have
    expect(await local.get("a")).toEqual(item("a", "w1"));
    await storage.close();
  });

  it("a stale echo with a newer write in the queue does not write over the local value", async () => {
    const { server, storage } = await lateSync();
    await storage.set("a", item("a", "w1"));
    await storage.flush();
    await storage.set("a", item("a", "w2"));
    await storage.syncFromRemote();
    expect(await storage.get("a")).toEqual(item("a", "w2"));
    await storage.sync();
    expect([await storage.get("a"), await server.get("a")]).toEqual([item("a", "w2"), item("a", "w2")]);
    await storage.close();
  });

  it("a pull deletes the item of a write before the capture gets the write: the copy has the write after the push and a pull", async () => {
    const { server, local, storage } = await lateSync();
    local.held = [];
    await local.set("a", item("a", "w1"));
    await server.delete("a");
    await storage.syncFromRemote();
    local.release();
    await storage.sync();
    expect(await server.get("a")).toEqual(item("a", "w1"));
    expect(await local.get("a")).toEqual(item("a", "w1"));
    await storage.close();
  });

  it("the hook onDropped gets the value of the queued write, not the item that a sync wrote over it", async () => {
    const drops: DroppedWrite[] = [];
    const { server, local, storage } = await lateSync({ onDropped: (drop) => void drops.push(drop) });
    local.held = [];
    await local.set("a", item("a", "w1"));
    await server.set("a", item("a", "s2"));
    await storage.syncFromRemote();
    local.release();
    await server.set("a", item("a", "s3"));
    await storage.sync();
    expect(drops).toMatchObject([{ id: "a", value: item("a", "w1"), reason: "conflict", remote: item("a", "s3") }]);
    expect(await local.get("a")).toEqual(item("a", "s3"));
    await storage.close();
  });
});

/** The merge function of the tests: the result names the two values. */
const merged = ((local: Item, remote: Item): Item => item(local.id, `${local.rev}+${remote.rev}`)) as unknown as NonNullable<HybridStorageOptions["mergeFn"]>;

describe("a write of the application while a merge writes the local copy", () => {
  it.each([
    { last: "write", expected: "new+other" },
    { last: "delete", expected: undefined },
  ])("the $last of the application is the last write of the queue, and the older merged value does not replace it", async ({ last, expected }) => {
    const local = new BusyCopy();
    const { server, storage } = await lateSync({ conflictResolution: "merge", mergeFn: merged }, local);
    await local.set("a", item("a", "old"));
    await server.set("a", item("a", "other"));
    // 1. The push of "old" gets the conflict with "other". 2. The merge writes the local copy. 3. The application writes
    // the id again. 4. The merge goes on.
    local.during = () => (last === "write" ? local.set("a", item("a", "new")) : local.delete("a").then(() => undefined));
    await storage.sync();
    await storage.sync();
    expect([(await server.get("a"))?.rev, (await local.get("a"))?.rev]).toEqual([expected, expected]);
    expect(storage.getPendingOpsCount()).toBe(0);
    await storage.close();
  });
});

describe("the queue store while a conflict writes the local copy", () => {
  it.each(["remote", "merge"] as const)("the policy %s: the store keeps the write until the local copy has the result, so a leader that stops there loses nothing", async (policy) => {
    const local = new BusyCopy();
    const queueStore = new MemoryQueueStore();
    const { server, storage } = await lateSync({ conflictResolution: policy, mergeFn: merged, queueStore }, local);
    await local.set("b", item("b", "b1"));
    await local.set("a", item("a", "own"));
    await server.set("a", item("a", "other"));
    // 1. The push sends "b". 2. The push of "a" gets a conflict, and the policy writes the local copy. 3. The application
    // writes "b", and the queue goes to the store. 4. The leader stops here: the next leader loads this queue.
    let next: unknown[] = [];
    local.during = async () => {
      await local.set("b", item("b", "b2"));
      await storage.whenQueued();
      next = (await queueStore.load()).map(({ data }) => data);
    };
    await storage.sync();
    expect(next).toContainEqual({ id: "a", value: item("a", "own") });
    expect(next).toContainEqual({ id: "b", value: item("b", "b2") });
    await storage.close();
  });
});

describe("the tabs of one browser", () => {
  type Copy = "shared" | "tab";

  function openTab(browser: FakeBrowser, remote: InMemoryStorage<Item>, copy: Copy, { cursor = false, snapshot = false } = {}) {
    const tab = new FakeTab(browser);
    const local = copy === "shared" ? new IndexedDbStorage<Item>("notes", { indexedDB: browser.indexedDB }) : new InMemoryStorage<Item>();
    const batches: StorageChangeBatch<Item>[] = [];
    const coordinator = new TabCoordinator<Item>({
      name: "notes",
      local,
      copy,
      remote: () => new Proxy(remote, {
        get(target, property) {
          if (property === "close") return () => Promise.resolve();
          const value: unknown = Reflect.get(target, property, target);
          return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
        },
      }),
      hybrid: {
        mode: "write-back",
        syncInterval: ms(0),
        versionOf: versionOf as NonNullable<HybridStorageOptions["versionOf"]>,
        queueStore: new IndexedDbQueueStore("notes-queue", { indexedDB: browser.indexedDB }),
        // The next leader then pulls only the changes after the last sync
        ...(cursor && { syncState: new IndexedDbSyncStateStore("notes-sync", { indexedDB: browser.indexedDB }) }),
      },
      locks: tab.locks,
      channel: tab.channel,
      ...(snapshot && { snapshot: true }),
    });
    coordinator.observe((batch) => void batches.push(batch));
    return { tab, local, coordinator, batches };
  }

  async function threeTabs(copy: Copy = "tab", options: { cursor?: boolean } = {}) {
    const browser = new FakeBrowser();
    const remote = new InMemoryStorage<Item>({ versionOf });
    const tabs = [openTab(browser, remote, copy, options), openTab(browser, remote, copy, options), openTab(browser, remote, copy, options)] as const;
    await expect.poll(() => tabs[0].coordinator.role).toBe("leader");
    await settle();
    return { browser, remote, tabs, valuesOf: () => Promise.all(tabs.map(({ local }) => local.get("a"))), close: () => Promise.all(tabs.map(({ coordinator }) => coordinator.close())) };
  }

  it("two tabs write one id at the same time: each copy ends with the value of the leader and of the remote", async () => {
    const { remote, tabs, valuesOf, close } = await threeTabs();
    await Promise.all([tabs[1].local.set("a", item("a", "b1")), tabs[2].local.set("a", item("a", "c1"))]);
    await settle();
    await tabs[0].coordinator.syncStorage!.sync();
    await settle();
    const value = await remote.get("a");
    expect(value).toBeDefined();
    expect(await valuesOf()).toEqual([value, value, value]);
    await close();
  });

  it("a write and a delete of one id at the same time also end with one value", async () => {
    const { remote, tabs, valuesOf, close } = await threeTabs();
    await tabs[0].local.set("a", item("a", "a1"));
    await settle();
    await Promise.all([tabs[1].local.set("a", item("a", "b1")), tabs[2].local.clear()]);
    await settle();
    await tabs[0].coordinator.syncStorage!.sync();
    await settle();
    const value = await remote.get("a");
    expect(await valuesOf()).toEqual([value, value, value]);
    await close();
  });

  it("the next leader sends its values when the old leader died before it sent them", async () => {
    const { browser, tabs, close } = await threeTabs();
    // The leader dies before it sends its values: no tab gets them
    browser.drop = (message) => "settles" in message && message.from === tabs[0].coordinator.id;
    await Promise.all([tabs[1].local.set("a", item("a", "b1")), tabs[2].local.set("a", item("a", "c1"))]);
    await settle();
    // The queue is empty at the change of the leader, so the next leader loads no write from it
    await tabs[0].coordinator.syncStorage!.sync();
    await settle();
    tabs[0].tab.kill();
    await expect.poll(() => tabs[1].coordinator.role).toBe("leader");
    await settle();
    expect(await tabs[2].local.get("a")).toEqual(await tabs[1].local.get("a"));
    await close();
  });

  /** The leader dies before its acknowledgements go out, so each other tab gives its writes to the next leader again. */
  async function nextLeader({ browser, tabs }: Awaited<ReturnType<typeof threeTabs>>, write: () => Promise<void>): Promise<void> {
    browser.drop = (message) => message.type === "ack";
    await write();
    await settle();
    tabs[0].tab.kill();
    await expect.poll(() => tabs[1].coordinator.role).toBe("leader");
    await settle();
    await tabs[1].coordinator.syncStorage!.sync();
    await settle();
  }

  it.each<{ copy: Copy; older: 1 | 2; newer: 1 | 2 }>([
    { copy: "tab", older: 2, newer: 1 },
    { copy: "tab", older: 1, newer: 2 },
    { copy: "shared", older: 2, newer: 1 },
    { copy: "shared", older: 1, newer: 2 },
  ])("the copy $copy: a write of tab $newer after a write of tab $older stays the last write when the next leader gets both again", async ({ copy, older, newer }) => {
    const opened = await threeTabs(copy);
    const { remote, tabs, valuesOf, close } = opened;
    await nextLeader(opened, async () => {
      await tabs[older].local.set("a", item("a", "old"));
      await settle();
      // This tab has the older write: the two writes are not at the same time
      await tabs[newer].local.set("a", item("a", "new"));
    });
    expect(await remote.get("a")).toEqual(item("a", "new"));
    expect((await valuesOf()).slice(1)).toEqual([item("a", "new"), item("a", "new")]);
    await close();
  });

  it("an older write that comes again does not bring back an id that another tab cleared", async () => {
    const opened = await threeTabs();
    const { remote, tabs, valuesOf, close } = opened;
    await nextLeader(opened, async () => {
      await tabs[2].local.set("a", item("a", "old"));
      await settle();
      await tabs[1].local.clear();
    });
    expect(await remote.get("a")).toBeUndefined();
    expect((await valuesOf()).slice(1)).toEqual([undefined, undefined]);
    await close();
  });

  it("an older clear that comes again keeps a newer write of another tab", async () => {
    const opened = await threeTabs();
    const { remote, tabs, valuesOf, close } = opened;
    await nextLeader(opened, async () => {
      await tabs[2].local.set("a", item("a", "old"));
      await settle();
      await tabs[2].local.clear();
      await settle();
      await tabs[1].local.set("a", item("a", "new"));
    });
    expect(await remote.get("a")).toEqual(item("a", "new"));
    expect((await valuesOf()).slice(1)).toEqual([item("a", "new"), item("a", "new")]);
    await close();
  });

  it.each([
    { last: "write", rev: "new" },
    { last: "clear", rev: undefined },
  ])("the next leader pushes the last $last of a dead tab in place of the older write that comes again", async ({ last, rev }) => {
    const { browser, remote, tabs, close } = await threeTabs();
    // No tab leads during the two writes, and the tab of the newer write dies before the next leader
    browser.paused = true;
    tabs[0].tab.kill();
    await tabs[2].local.set("a", item("a", "old"));
    await settle();
    if (last === "write") await tabs[1].local.set("a", item("a", "new"));
    else await tabs[1].local.clear();
    await settle();
    tabs[1].tab.kill();
    browser.resume();
    await expect.poll(() => tabs[2].coordinator.role).toBe("leader");
    await tabs[2].coordinator.syncStorage!.sync();
    await settle();
    expect([(await remote.get("a"))?.rev, (await tabs[2].local.get("a"))?.rev]).toEqual([rev, rev]);
    await close();
  });

  describe("a message that comes later than the writes after it", () => {
    afterEach(() => void vi.restoreAllMocks());

    /** The clock of the browser: each write has its own time, and no test waits for it. */
    function clock(): (time: number) => void {
      const now = vi.spyOn(Date, "now").mockReturnValue(1_000);
      return (time) => void now.mockReturnValue(time);
    }

    it.each<{ copy: Copy; older: 0 | 1 | 2; newer: 0 | 1 | 2 }>([
      { copy: "tab", older: 1, newer: 0 },
      { copy: "tab", older: 2, newer: 1 },
      { copy: "tab", older: 0, newer: 1 },
      { copy: "shared", older: 1, newer: 0 },
      { copy: "shared", older: 2, newer: 1 },
      { copy: "shared", older: 0, newer: 1 },
    ])("the copy $copy: the write of tab $newer stays the last write, and the write of tab $older before it does not replace it", async ({ copy, older, newer }) => {
      const at = clock();
      const { browser, remote, tabs, valuesOf, close } = await threeTabs(copy);
      // 1. The older write. Its message is on its way. 2. The newer write. 3. The messages arrive, the older one last.
      browser.held = [];
      at(2_000);
      await tabs[older].local.set("a", item("a", "old"));
      const late = browser.held.splice(0);
      at(2_001);
      await tabs[newer].local.set("a", item("a", "new"));
      browser.held.push(...late);
      browser.deliverHeld();
      await settle();
      await tabs[0].coordinator.syncStorage!.sync();
      await settle();
      expect(await remote.get("a")).toEqual(item("a", "new"));
      expect(await valuesOf()).toEqual([item("a", "new"), item("a", "new"), item("a", "new")]);
      // No observer ends with the older write: a view that reads only the batches shows the last write too
      for (const { batches } of tabs) expect(batches.flat().at(-1)).toMatchObject({ type: "set", value: item("a", "new") });
      await close();
    });

    it.each<Copy>(["tab", "shared"])("the copy %s: a clear that comes late keeps the newer write of another tab", async (copy) => {
      const at = clock();
      const { browser, remote, tabs, close } = await threeTabs(copy);
      await tabs[1].local.set("a", item("a", "first"));
      await settle();
      browser.held = [];
      at(2_000);
      await tabs[1].local.clear();
      at(2_001);
      await tabs[0].local.set("a", item("a", "new"));
      browser.deliverHeld();
      await settle();
      await tabs[0].coordinator.syncStorage!.sync();
      await settle();
      expect([await remote.get("a"), await tabs[0].local.get("a"), await tabs[2].local.get("a")]).toEqual([item("a", "new"), item("a", "new"), item("a", "new")]);
      await close();
    });

    it("a write after a step back of the clock wins, because its tab had the write before it", async () => {
      const at = clock();
      const { remote, tabs, valuesOf, close } = await threeTabs("shared");
      at(9_000);
      await tabs[0].local.set("a", item("a", "old"));
      await settle();
      at(2_000);
      await tabs[1].local.set("a", item("a", "new"));
      await settle();
      await tabs[0].coordinator.syncStorage!.sync();
      await settle();
      expect(await remote.get("a")).toEqual(item("a", "new"));
      expect(await valuesOf()).toEqual([item("a", "new"), item("a", "new"), item("a", "new")]);
      await close();
    });
  });

  it("a delete before the next leader loads the queue stays: the load does not bring the item back", async () => {
    const { browser, remote, tabs, valuesOf, close } = await threeTabs("shared", { cursor: true });
    await tabs[0].local.set("b", item("b", "b1"));
    await tabs[0].coordinator.syncStorage!.sync();
    await tabs[0].local.set("a", item("a", "old"));
    await settle();
    // The queue store has the write. The leader dies before its push, and no tab leads during the delete.
    browser.paused = true;
    tabs[0].tab.kill();
    await tabs[2].local.delete("a");
    await settle();
    // The first send of the next leader does not reach the remote, so the delete replaces the write in the queue
    const send = vi.spyOn(remote, "set").mockRejectedValue(new Error("The remote is down"));
    browser.resume();
    await expect.poll(() => tabs[1].coordinator.role).toBe("leader");
    await settle();
    send.mockRestore();
    for (let round = 0; round < 3; round++) await tabs[1].coordinator.syncStorage!.sync();
    await settle();
    expect(await remote.get("a")).toBeUndefined();
    expect((await valuesOf()).slice(1)).toEqual([undefined, undefined]);
    await close();
  });

  it("a new tab drops its own item when the snapshot of the leader is newer than the item and does not have it", async () => {
    const { browser, remote, tabs, close } = await threeTabs();
    browser.held = [];
    // 1. A new tab asks for the snapshot, and it writes an id. 2. The leader gets the write and deletes the id.
    const added = openTab(browser, remote, "tab", { snapshot: true });
    await settle();
    const asks = browser.held.splice(0);
    await added.local.set("a", item("a", "own"));
    for (const give of browser.held.splice(0)) give();
    await settle();
    expect(await tabs[0].local.get("a")).toEqual(item("a", "own"));
    await tabs[0].local.delete("a");
    // 3. The leader gets the request: its snapshot is after the delete
    for (const give of asks) give();
    await settle();
    browser.deliverHeld();
    await settle();
    await tabs[0].coordinator.syncStorage!.sync();
    await settle();
    expect([await remote.get("a"), await tabs[0].local.get("a"), await added.local.get("a")]).toEqual([undefined, undefined, undefined]);
    expect(added.batches.flat().at(-1)).toMatchObject({ type: "delete", id: "a" });
    await added.coordinator.close();
    await close();
  });

  it("writes one after the other send no settling batch, and each observer gets each write one time", async () => {
    const { browser, tabs, close } = await threeTabs();
    for (const [at, rev] of [[1, "b1"], [2, "c1"], [0, "a1"], [1, "b2"]] as const) {
      await tabs[at].local.set("a", item("a", rev));
      await settle();
    }
    expect(browser.sent.filter((message) => "settles" in message)).toEqual([]);
    for (const { batches } of tabs) expect(batches.flat().map((change) => (change.type === "set" ? change.value.rev : change.type))).toEqual(["b1", "c1", "a1", "b2"]);
    await close();
  });
});
