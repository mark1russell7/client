/**
 * No fault of the remote, of a hook or of the feed stops the sync for good: the queue moves, the reads give an
 * answer, `close()` and a mode switch end, and the status tells the error.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeClock } from "@mark1russell7/service/testing";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms, seconds } from "@procedures/client";
import type { RemoteChangeFeed, RemoteChangeListener } from "./feed.js";
import { ArtifactDbError, artifactDbSegment } from "./artifact-db.js";
import { HybridStorage, PendingWriteError, type DroppedWrite, type HybridStorageOptions, type QueueRefusal } from "./hybrid.js";
import { MemoryQueueStore } from "./queue.js";

type Item = { v: number; text?: string };

const failure = (code: string, retryable = false): Error => Object.assign(new Error(code), { code, retryable });

/** A remote in memory. `fail` gives the error of a call, and `hang` names the calls that give no answer. */
class Remote implements CollectionStorage<Item> {
  readonly data = new InMemoryStorage<Item>({ versionOf: (item) => String(item.v) });
  readonly calls: string[] = [];
  readonly hang = new Set<string>();
  fail: (call: string, argument: unknown) => Error | undefined = () => undefined;

  private call<R>(name: string, argument: unknown, run: () => Promise<R>): Promise<R> {
    this.calls.push(name);
    if (this.hang.has(name)) return new Promise<R>(() => undefined);
    const error = this.fail(name, argument);
    return error ? Promise.reject(error) : run();
  }

  count = (name: string): number => this.calls.filter((call) => call === name).length;
  get = (id: string) => this.call("get", id, () => this.data.get(id));
  getAll = () => this.call("getAll", undefined, () => this.data.getAll());
  getEntries = () => this.call("entries", undefined, () => this.data.getEntries());
  getChangesSince = (since?: string) => this.call("changes", since, () => this.data.getChangesSince(since));
  find = (predicate: (item: Item) => boolean) => this.call("find", undefined, () => this.data.find(predicate));
  has = (id: string) => this.call("has", id, () => this.data.has(id));
  size = () => this.call("size", undefined, () => this.data.size());
  set = (id: string, value: Item) => this.call("set", id, () => this.data.set(id, value));
  delete = (id: string) => this.call("delete", id, () => this.data.delete(id));
  clear = () => this.call("clear", undefined, () => this.data.clear());
  setBatch = (items: Array<[string, Item]>) => this.call("setBatch", items, () => this.data.setBatch(items));
  deleteBatch = (ids: string[]) => this.call("deleteBatch", ids, () => this.data.deleteBatch(ids));
  getBatch = (ids: string[]) => this.call("getBatch", ids, () => this.data.getBatch(ids));
  close = async () => undefined;
}

/** A feed that the test drives: each subscription is in `subscriptions`. */
class Feed implements RemoteChangeFeed<Item> {
  readonly subscriptions: Array<RemoteChangeListener<Item> & { stopped: boolean }> = [];
  refuse = false;
  subscribe(handlers: RemoteChangeListener<Item>): () => void {
    if (this.refuse) throw new Error("no feed");
    const subscription = { ...handlers, stopped: false };
    this.subscriptions.push(subscription);
    return () => {
      subscription.stopped = true;
    };
  }
}

/** The result of a promise, or "hangs" when it does not settle soon. */
const settled = async <R>(promise: Promise<R>): Promise<R | "hangs"> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"hangs">((resolve) => (timer = setTimeout(() => resolve("hangs"), 300)));
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
};

const open: HybridStorage<Item>[] = [];
const storage = (remote: Remote, options: HybridStorageOptions): HybridStorage<Item> => {
  const hybrid = new HybridStorage<Item>(remote, options);
  open.push(hybrid);
  return hybrid;
};
afterEach(async () => {
  for (const hybrid of open.splice(0)) await settled(hybrid.close({ grace: ms(50) }));
});

const versionOf = (item: Item): string => String(item.v);

describe("a hook that uses the storage", () => {
  it("onRefused writes again in write-through, and the write that came after the refused one ends", async () => {
    const remote = new Remote();
    const refusals: QueueRefusal[] = [];
    const hybrid = storage(remote, {
      mode: "write-through",
      syncOnInit: false,
      queueStore: new MemoryQueueStore(),
      onRefused: async (refusal: QueueRefusal) => {
        refusals.push(refusal);
        await hybrid.set("again", { v: 2 });
      },
    });
    remote.fail = () => failure("UNAVAILABLE", true);
    await expect(hybrid.set("a", { v: 1 })).rejects.toBeInstanceOf(PendingWriteError);
    remote.fail = (call, id) => (call === "set" && id === "a" ? failure("FORBIDDEN") : undefined);
    expect(await settled(hybrid.set("b", { v: 1 }))).toBeUndefined();
    await vi.waitFor(async () => expect(await remote.data.get("again")).toEqual({ v: 2 }));
    expect(refusals).toHaveLength(1);
    expect(await settled(hybrid.setMode("local-only"))).toBeUndefined();
  });

  it("onDropped writes during the first sync, and the reads go on", async () => {
    const remote = new Remote();
    const store = new MemoryQueueStore();
    await store.append({ type: "set", data: { id: "a", value: { v: 1 } }, timestamp: 1 });
    remote.fail = (call, id) => (call === "set" && id === "a" ? failure("FORBIDDEN") : undefined);
    const drops: DroppedWrite[] = [];
    const hybrid = storage(remote, {
      mode: "write-back",
      queueStore: store,
      syncInterval: ms(0),
      onDropped: async (drop: DroppedWrite) => {
        drops.push(drop);
        await hybrid.set("again", { v: 2 });
        await hybrid.flush();
      },
    });
    expect(await settled(hybrid.size())).not.toBe("hangs");
    await vi.waitFor(async () => expect(await remote.data.get("again")).toEqual({ v: 2 }));
    expect(drops).toHaveLength(1);
  });

  it("a flush waits for the hooks of its own sync", async () => {
    const remote = new Remote();
    let ended = false;
    const hybrid = storage(remote, {
      mode: "write-back",
      syncOnInit: false,
      syncInterval: ms(0),
      onDropped: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        ended = true;
      },
    });
    remote.fail = (call) => (call === "set" ? failure("FORBIDDEN") : undefined);
    await hybrid.set("a", { v: 1 });
    await hybrid.flush();
    expect(ended).toBe(true);
  });
});

describe("a queued write that the remote does not take", () => {
  const blocked = async (code: string) => {
    const remote = new Remote();
    const hybrid = storage(remote, { mode: "write-through", syncOnInit: false, queueStore: new MemoryQueueStore(), syncInterval: ms(0) });
    remote.fail = () => failure("UNAVAILABLE", true);
    await expect(hybrid.set("bad", { v: 1 })).rejects.toBeInstanceOf(PendingWriteError);
    remote.fail = (call, id) => (call === "set" && id === "bad" ? failure(code) : undefined);
    return { remote, hybrid };
  };

  it("a write of another id waits behind it, and it is not undone", async () => {
    const { remote, hybrid } = await blocked("INTERNAL");
    await expect(hybrid.set("good", { v: 1 })).rejects.toBeInstanceOf(PendingWriteError);
    expect(await hybrid.get("good")).toEqual({ v: 1 });
    expect(hybrid.getStatus().pendingChanges).toBe(2);
    remote.fail = () => undefined;
    await hybrid.flush();
    expect(await remote.data.get("good")).toEqual({ v: 1 });
  });

  it("dropPending() takes it out of the queue, and the local copy gets the remote value", async () => {
    const { remote, hybrid } = await blocked("INTERNAL");
    await remote.data.set("bad", { v: 9 });
    await expect(hybrid.set("good", { v: 1 })).rejects.toBeInstanceOf(PendingWriteError);
    expect(await hybrid.dropPending("bad")).toBe(true);
    expect(await hybrid.dropPending("bad")).toBe(false);
    expect(await hybrid.get("bad")).toEqual({ v: 9 });
    await hybrid.flush();
    expect(await remote.data.get("good")).toEqual({ v: 1 });
    expect(hybrid.getStatus().pendingChanges).toBe(0);
  });

  it("dropPending(\"*\") takes a queued clear out of the queue", async () => {
    const remote = new Remote();
    await remote.data.set("a", { v: 1 });
    const hybrid = storage(remote, { mode: "write-back", syncInterval: ms(0) });
    expect(await hybrid.get("a")).toEqual({ v: 1 });
    await hybrid.clear();
    expect(await hybrid.dropPending("*")).toBe(true);
    await vi.waitFor(async () => expect(await hybrid.get("a")).toEqual({ v: 1 }));
    await hybrid.flush();
    expect(await remote.data.get("a")).toEqual({ v: 1 });
  });
});

describe("a pull that fails", () => {
  const timing = { syncInterval: ms(100), backoff: { factor: 2, maxDelay: ms(400), jitter: 0 } };

  it("a hint whose pull failed gets a second pull", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    const feed = new Feed();
    const hybrid = storage(remote, { mode: "write-through", feed, clock, ...timing });
    await hybrid.size();
    await remote.data.set("a", { v: 1 });
    remote.fail = (call) => (call === "changes" ? failure("UNAVAILABLE", true) : undefined);
    feed.subscriptions[0]!.onHint!({ changed: ["a"], deleted: [] });
    await vi.waitFor(() => expect(hybrid.getStatus().error).toMatchObject({ operation: "pull" }));
    remote.fail = () => undefined;
    await vi.waitFor(async () => {
      await clock.advance(100);
      expect(await hybrid.has("a")).toBe(true);
    });
    expect(hybrid.getStatus().error).toBeUndefined();
  });

  it("the first sync that failed runs again until it succeeds", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    await remote.data.set("a", { v: 1 });
    remote.fail = (call) => (call === "changes" ? failure("UNAVAILABLE", true) : undefined);
    const hybrid = storage(remote, { mode: "write-through", clock, ...timing });
    expect(await hybrid.size()).toBe(0);
    await clock.advance(100);
    await vi.waitFor(() => expect(remote.count("changes")).toBe(2));
    remote.fail = () => undefined;
    await vi.waitFor(async () => {
      await clock.advance(200);
      expect(await hybrid.size()).toBe(1);
    });
    const pulls = remote.count("changes");
    await clock.advance(5000);
    expect(remote.count("changes")).toBe(pulls);
  });

  it("one NOT_FOUND of getChangesSince does not turn the delta pulls off for good", async () => {
    const remote = new Remote();
    const hybrid = storage(remote, { mode: "write-through", syncOnInit: false });
    remote.fail = (call) => (call === "changes" ? failure("NOT_FOUND") : undefined);
    await hybrid.syncFromRemote();
    remote.fail = () => undefined;
    for (let i = 0; i < 25; i++) await hybrid.syncFromRemote();
    expect(remote.count("changes")).toBeGreaterThan(1);
    expect(remote.count("entries")).toBeGreaterThan(5);
  });

  it("an item whose version fails does not stop the pull of the other items", async () => {
    const remote = new Remote();
    await remote.data.set("a", { v: 1 });
    await remote.data.set("bad", { v: -1 });
    await remote.data.set("z", { v: 3 });
    const hybrid = storage(remote, {
      mode: "write-through",
      versionOf: (item: Item) => {
        if (item.v < 0) throw new Error("no version");
        return String(item.v);
      },
    });
    expect(await hybrid.getAll()).toHaveLength(3);
    expect(hybrid.getStatus().error).toMatchObject({ operation: "version", error: { code: "ITEM_VERSION", ids: ["bad"] } });
    await remote.data.set("bad", { v: 2 });
    await hybrid.syncFromRemote();
    expect(await hybrid.get("bad")).toEqual({ v: 2 });
    expect(hybrid.getStatus().error).toBeUndefined();
  });

  it("a read that the remote refuses gives its error to the status and keeps the connection", async () => {
    const remote = new Remote();
    const hybrid = storage(remote, { mode: "write-through", syncOnInit: false });
    remote.fail = (call) => (call === "get" ? failure("FORBIDDEN") : undefined);
    expect(await hybrid.get("a")).toBeUndefined();
    expect(hybrid.getStatus()).toMatchObject({ connected: true, error: { operation: "read", error: { code: "FORBIDDEN" } } });
    remote.fail = () => undefined;
    await hybrid.get("a");
    expect(hybrid.getStatus().error).toBeUndefined();
    remote.fail = () => failure("UNAVAILABLE", true);
    await hybrid.get("a");
    expect(hybrid.getStatus().connected).toBe(false);
  });
});

describe("a cap that one large write lowered", () => {
  it("rises again after some good sends", async () => {
    const remote = new Remote();
    remote.fail = (call, items) =>
      call === "setBatch" && (items as Array<[string, Item]>).some(([, item]) => item.text === "large") ? failure("PAYLOAD_TOO_LARGE") : undefined;
    const sizes: number[] = [];
    const hybrid = storage(remote, { mode: "write-back", syncOnInit: false, syncInterval: ms(0), pushBatch: { maxItems: 8 } });
    await hybrid.set("large", { v: 0, text: "large" });
    for (let i = 0; i < 7; i++) await hybrid.set(`a${i}`, { v: i });
    await hybrid.flush();
    const setBatch = remote.setBatch;
    remote.setBatch = (items) => {
      sizes.push(items.length);
      return setBatch(items);
    };
    for (let i = 0; i < 200; i++) await hybrid.set(`b${i}`, { v: i });
    await hybrid.flush();
    expect(Math.max(...sizes)).toBe(8);
    expect(await remote.data.size()).toBe(208);
  });
});

describe("a remote that gives no answer", () => {
  it("firstSyncWait: the reads give the local copy after the time", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    remote.hang.add("changes");
    const hybrid = storage(remote, { mode: "write-through", firstSyncWait: seconds(1), clock });
    const read = hybrid.size();
    await vi.waitFor(() => expect(remote.count("changes")).toBe(1));
    await clock.advance(1000);
    expect(await settled(read)).toBe(0);
  });

  it("close() stops a pull at once", async () => {
    const remote = new Remote();
    remote.hang.add("changes");
    const hybrid = storage(remote, { mode: "write-through" });
    await vi.waitFor(() => expect(remote.count("changes")).toBe(1));
    expect(await settled(hybrid.close())).toBeUndefined();
  });

  it("a switch to local-only stops the first sync and a push, and the write stays in the queue", async () => {
    const remote = new Remote();
    remote.hang.add("changes").add("set");
    const hybrid = storage(remote, { mode: "write-back", syncInterval: ms(0) });
    await vi.waitFor(() => expect(remote.count("changes")).toBe(1));
    await hybrid.set("a", { v: 1 });
    const flush = hybrid.flush();
    flush.catch(() => undefined);
    expect(await settled(hybrid.setMode("local-only"))).toBeUndefined();
    await expect(flush).rejects.toMatchObject({ code: "SYNC_STOPPED" });
    expect(await hybrid.get("a")).toEqual({ v: 1 });
    expect(hybrid.getStatus()).toMatchObject({ pendingChanges: 1, mode: "local-only" });
    expect(hybrid.getStatus().error).toBeUndefined();
    // The next remote mode sends the queue
    remote.hang.clear();
    await hybrid.setMode("write-back");
    expect(await remote.data.get("a")).toEqual({ v: 1 });
  });

  it("close({ grace }) ends after the time when a push gives no answer, and the queue store keeps the write", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    remote.hang.add("set");
    const store = new MemoryQueueStore();
    const hybrid = storage(remote, { mode: "write-back", syncOnInit: false, queueStore: store, clock });
    await hybrid.set("a", { v: 1 });
    const close = hybrid.close({ grace: seconds(2) });
    await vi.waitFor(() => expect(remote.count("set")).toBe(1));
    await clock.advance(2000);
    expect(await settled(close)).toBeUndefined();
    expect(await store.load()).toHaveLength(1);
  });
});

describe("a feed that ends", () => {
  const timing = { syncInterval: ms(100), backoff: { factor: 2, maxDelay: ms(400), jitter: 0 } };

  it("its error stays in the status over good pulls, and a new subscription clears it at its first event", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    const feed = new Feed();
    const hybrid = storage(remote, { mode: "write-through", feed, clock, ...timing });
    await hybrid.size();
    feed.subscriptions[0]!.onError!(failure("FORBIDDEN"));
    expect(feed.subscriptions[0]!.stopped).toBe(true);
    await hybrid.syncFromRemote();
    expect(hybrid.getStatus().error).toMatchObject({ operation: "feed", error: { code: "FORBIDDEN" } });
    await clock.advance(100);
    expect(feed.subscriptions).toHaveLength(2);
    await remote.data.set("a", { v: 1 });
    feed.subscriptions[1]!.onHint!({ changed: ["a"], deleted: [] });
    expect(hybrid.getStatus().error).toBeUndefined();
    await vi.waitFor(async () => expect(await hybrid.has("a")).toBe(true));
  });

  it("a subscribe() that throws runs again with a growing delay", async () => {
    const clock = fakeClock();
    const remote = new Remote();
    const feed = new Feed();
    feed.refuse = true;
    const hybrid = storage(remote, { mode: "write-through", feed, clock, ...timing });
    await hybrid.size();
    const subscribe = vi.spyOn(feed, "subscribe");
    await clock.advance(100);
    expect(subscribe).toHaveBeenCalledTimes(1);
    await clock.advance(100);
    expect(subscribe).toHaveBeenCalledTimes(1);
    feed.refuse = false;
    await clock.advance(100);
    expect(feed.subscriptions).toHaveLength(1);
    await hybrid.setMode("local-only");
    expect(feed.subscriptions[0]!.stopped).toBe(true);
    expect(hybrid.getStatus().error).toBeUndefined();
  });
});

describe("the errors of the db of an artifact page", () => {
  it("an id that is too long and a refused permission have the codes of a refusal", () => {
    let error: unknown;
    try {
      artifactDbSegment("x".repeat(201));
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toMatchObject({ code: "VALIDATION_ERROR", retryable: false });
    expect(new ArtifactDbError("permission_denied", "no", undefined).code).toBe("FORBIDDEN");
  });

  it("the queue goes on after a write that the db refuses for good", async () => {
    for (const refusal of [new ArtifactDbError("permission_denied", "no", undefined), failure("VALIDATION_ERROR")]) {
      const remote = new Remote();
      const hybrid = storage(remote, { mode: "write-back", syncOnInit: false, syncInterval: ms(0) });
      remote.fail = (call, id) => (call === "set" && id === "bad" ? refusal : undefined);
      await hybrid.set("bad", { v: 1 });
      await hybrid.set("good", { v: 1 });
      await hybrid.flush();
      expect(await remote.data.get("good")).toEqual({ v: 1 });
    }
  });
});

describe("a write with a base version", () => {
  it("a version that fails in the base of a write does not stop the queue", async () => {
    const remote = new Remote();
    await remote.data.set("a", { v: 1 });
    let broken = false;
    const hybrid = storage(remote, {
      mode: "write-back",
      syncInterval: ms(0),
      versionOf: (item: Item) => {
        if (broken) throw new Error("no version");
        return versionOf(item);
      },
    });
    await hybrid.size();
    broken = true;
    await hybrid.set("a", { v: 2 });
    await hybrid.flush();
    expect(await remote.data.get("a")).toEqual({ v: 2 });
  });
});
