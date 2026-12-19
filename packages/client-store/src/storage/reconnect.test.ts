/**
 * A write-through `HybridStorage` sends its queue at once when a remote read succeeds after a
 * failure. The read is a pull, a resubscribe of the feed or a get. Before, the queue waited for
 * the drain timer, up to the longest backoff. The clock of these tests does not move, so only the
 * read can start the send.
 */

import { describe, expect, it, vi } from "vitest";
import { fakeClock } from "@mark1russell7/service/testing";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { HybridStorage, PendingWriteError } from "./hybrid.js";
import type { RemoteChangeFeed, RemoteChangeListener } from "./feed.js";

type Item = { n: number };

const downError = (): Error => Object.assign(new Error("the remote is down"), { retryable: true });

/** A remote in memory. Its reads fail while `down`, and its writes fail while `down` or `writesDown`. */
class Remote implements CollectionStorage<Item> {
  readonly data = new InMemoryStorage<Item>();
  readonly calls: string[] = [];
  down = false;
  writesDown = false;

  private read<R>(name: string, run: () => Promise<R>): Promise<R> {
    this.calls.push(name);
    return this.down ? Promise.reject(downError()) : run();
  }

  private write<R>(name: string, run: () => Promise<R>): Promise<R> {
    this.calls.push(name);
    return this.down || this.writesDown ? Promise.reject(downError()) : run();
  }

  get = (id: string) => this.read("get", () => this.data.get(id));
  getAll = () => this.read("getAll", () => this.data.getAll());
  getEntries = () => this.read("entries", () => this.data.getEntries());
  getChangesSince = (since?: string) => this.read("changes", () => this.data.getChangesSince(since));
  find = (predicate: (item: Item) => boolean) => this.read("find", () => this.data.find(predicate));
  has = (id: string) => this.read("has", () => this.data.has(id));
  size = () => this.read("size", () => this.data.size());
  getBatch = (ids: string[]) => this.read("getBatch", () => this.data.getBatch(ids));
  set = (id: string, value: Item) => this.write("set", () => this.data.set(id, value));
  delete = (id: string) => this.write("delete", () => this.data.delete(id));
  clear = () => this.write("clear", () => this.data.clear());
  setBatch = (items: Array<[string, Item]>) => this.write("setBatch", () => this.data.setBatch(items));
  deleteBatch = (ids: string[]) => this.write("deleteBatch", () => this.data.deleteBatch(ids));
  close = async () => undefined;
}

/** A feed that keeps its listener, so the test can send a gap. */
class TestFeed implements RemoteChangeFeed<Item> {
  listener: RemoteChangeListener<Item> | undefined;
  subscribe(listener: RemoteChangeListener<Item>): () => void {
    this.listener = listener;
    return () => {
      this.listener = undefined;
    };
  }
}

const count = (calls: string[], name: string): number => calls.filter((call) => call === name).length;

/** A write-through storage with one write in its queue, after a failure of the remote. */
async function queuedAfterOutage(feed?: TestFeed) {
  const clock = fakeClock();
  const remote = new Remote();
  const hybrid = new HybridStorage<Item>(remote, {
    syncOnInit: false,
    syncInterval: ms(40),
    backoff: { jitter: 0 },
    clock,
    ...(feed ? { feed } : {}),
  });
  remote.down = true;
  await expect(hybrid.set("a", { n: 1 })).rejects.toBeInstanceOf(PendingWriteError);
  expect(hybrid.getStatus()).toMatchObject({ connected: false, pendingChanges: 1 });
  // The drain timer waits
  expect(clock.pending).toBe(1);
  return { clock, remote, hybrid };
}

describe("HybridStorage sends its queue when the remote comes back", () => {
  it("a pull that succeeds sends the queue at once, with no wait for the drain timer", async () => {
    const { clock, remote, hybrid } = await queuedAfterOutage();
    remote.down = false;
    await hybrid.syncFromRemote();
    await vi.waitFor(() => expect(hybrid.getPendingOpsCount()).toBe(0));
    expect(await remote.data.get("a")).toEqual({ n: 1 });
    expect(clock.now()).toBe(0);
    // The queue is empty: the drain timer stops
    expect(clock.pending).toBe(0);
    expect(hybrid.getStatus()).toMatchObject({ connected: true, pendingChanges: 0 });
    await hybrid.close();
  });

  it("a gap of the feed (a resubscribe) pulls, and the pull sends the queue at once", async () => {
    const feed = new TestFeed();
    const { clock, remote, hybrid } = await queuedAfterOutage(feed);
    expect(feed.listener).toBeDefined();
    remote.down = false;
    feed.listener!.onGap();
    await vi.waitFor(() => expect(hybrid.getPendingOpsCount()).toBe(0));
    expect(await remote.data.get("a")).toEqual({ n: 1 });
    expect(clock.now()).toBe(0);
    expect(clock.pending).toBe(0);
    await hybrid.close();
  });

  it("a get of the remote that succeeds sends the queue at once", async () => {
    const { clock, remote, hybrid } = await queuedAfterOutage();
    remote.down = false;
    await remote.data.set("b", { n: 2 });
    // A miss of the local copy reads the remote
    expect(await hybrid.get("b")).toEqual({ n: 2 });
    await vi.waitFor(() => expect(hybrid.getPendingOpsCount()).toBe(0));
    expect(await remote.data.get("a")).toEqual({ n: 1 });
    expect(clock.now()).toBe(0);
    expect(clock.pending).toBe(0);
    await hybrid.close();
  });

  it("a send that fails again keeps the queue and the backoff", async () => {
    const { clock, remote, hybrid } = await queuedAfterOutage();
    expect(count(remote.calls, "set")).toBe(1);
    // The first send of the drain timer fails: the next send waits 40 × 2
    await clock.advance(40);
    await vi.waitFor(() => expect(count(remote.calls, "set")).toBe(2));
    // The reads come back, but the remote still refuses the writes
    remote.down = false;
    remote.writesDown = true;
    await hybrid.syncFromRemote();
    await vi.waitFor(() => expect(count(remote.calls, "set")).toBe(3));
    await vi.waitFor(() => expect(hybrid.getStatus()).toMatchObject({ connected: false, pendingChanges: 1, syncing: false }));
    expect(clock.pending).toBe(1);
    // A second read that succeeds does not send again: one early send for each backoff period
    await hybrid.syncFromRemote();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(count(remote.calls, "set")).toBe(3);
    expect(clock.pending).toBe(1);
    // The backoff grows from the two failures before: 40 × 4, not the interval 40.
    // The second read did not cancel it.
    await clock.advance(159);
    expect(count(remote.calls, "set")).toBe(3);
    await clock.advance(1);
    await vi.waitFor(() => expect(count(remote.calls, "set")).toBe(4));
    expect(hybrid.getPendingOpsCount()).toBe(1);
    // The next send waits 40 × 8, and the remote takes it
    remote.writesDown = false;
    await clock.advance(320);
    await vi.waitFor(() => expect(hybrid.getPendingOpsCount()).toBe(0));
    expect(await remote.data.get("a")).toEqual({ n: 1 });
    await hybrid.close();
  });
});
