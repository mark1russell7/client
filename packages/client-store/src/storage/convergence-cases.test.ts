/**
 * The cases that the convergence law found, one by one and with no fault of a network. In each case, a local copy or a
 * hook had an old value, and no later sync corrected it.
 */

import { describe, expect, it } from "vitest";
import { ms } from "@procedures/client";
import { InMemoryStorage, type StorageChangeBatch, type StorageObserver } from "@procedures/collections";
import { FakeBrowser, FakeTab } from "../../test/fake-browser.js";
import { IndexedDbQueueStore, IndexedDbStorage } from "../indexeddb.js";
import { HybridStorage, type DroppedWrite, type HybridStorageOptions } from "./hybrid.js";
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

async function lateSync(options: HybridStorageOptions = {}) {
  const server = new InMemoryStorage<Item>({ versionOf });
  await server.set("a", item("a", "s1"));
  const local = new LateCopy();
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

describe("the tabs of one browser", () => {
  type Copy = "shared" | "tab";

  function openTab(browser: FakeBrowser, remote: InMemoryStorage<Item>, copy: Copy) {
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
      hybrid: { mode: "write-back", syncInterval: ms(0), versionOf: versionOf as NonNullable<HybridStorageOptions["versionOf"]>, queueStore: new IndexedDbQueueStore("notes-queue", { indexedDB: browser.indexedDB }) },
      locks: tab.locks,
      channel: tab.channel,
    });
    coordinator.observe((batch) => void batches.push(batch));
    return { tab, local, coordinator, batches };
  }

  async function threeTabs(copy: Copy = "tab") {
    const browser = new FakeBrowser();
    const remote = new InMemoryStorage<Item>({ versionOf });
    const tabs = [openTab(browser, remote, copy), openTab(browser, remote, copy), openTab(browser, remote, copy)] as const;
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
