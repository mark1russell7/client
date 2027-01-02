/**
 * Faults of the tabs of a browser.
 *
 * - A listener closes the coordinator, or another page takes the lock.
 * - A read of the local copy fails, or a value does not clone.
 * - Two tabs write one id at the same time, or a tab writes more ids than it remembers.
 */

import { describe, it, expect, vi } from "vitest";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms, type Clock } from "@procedures/client";
import { fakeClock } from "@mark1russell7/service/testing";
import type { HybridMode, LocalCopyStorage } from "./hybrid.js";
import { MemoryQueueStore } from "./queue.js";
import { TabCoordinator, TabGroup, type TabLockManagerLike, type TabRole } from "./tab-coordinator.js";
import { FakeBrowser, FakeChannel, FakeTab } from "../../test/fake-browser.js";

const NAME = "notes";
const CHANNEL = `@procedures/store/tab:${NAME}`;

/** A remote in memory whose close leaves the data open. Its writes wait for `gate`. */
function remoteOf() {
  const data = new InMemoryStorage<unknown>();
  const state: { gate: Promise<void>; waiting: number } = { gate: Promise.resolve(), waiting: 0 };
  const open = (): CollectionStorage<unknown> =>
    new Proxy(data, {
      get(target, property) {
        if (property === "close") return () => Promise.resolve();
        const value: unknown = Reflect.get(target, property, target);
        if (typeof value !== "function") return value;
        if (property !== "set" && property !== "setBatch") return (value as (...args: unknown[]) => unknown).bind(target);
        return async (...args: unknown[]) => {
          state.waiting++;
          await state.gate;
          state.waiting--;
          return (value as (...given: unknown[]) => unknown).apply(target, args);
        };
      },
    });
  return { data, state, open };
}

type Remote = ReturnType<typeof remoteOf>;

interface TabOptions {
  readonly local?: LocalCopyStorage<unknown>;
  readonly locks?: (tab: FakeTab) => TabLockManagerLike;
  readonly mode?: HybridMode;
  readonly now?: () => number;
  readonly clock?: Clock;
  readonly rememberedWrites?: number;
  readonly queueStore?: MemoryQueueStore;
}

/** A tab with its own local copy, and its errors. */
function openTab(browser: FakeBrowser, remote: Remote, options: TabOptions = {}) {
  const tab = new FakeTab(browser);
  const local = options.local ?? new InMemoryStorage<unknown>();
  const errors: unknown[] = [];
  const coordinator = new TabCoordinator<unknown>({
    name: NAME,
    local,
    copy: "tab",
    remote: remote.open,
    hybrid: {
      mode: options.mode ?? "write-back",
      syncInterval: ms(0),
      queueStore: options.queueStore ?? new MemoryQueueStore(),
      ...(options.now && { wallClock: { now: options.now } }),
    },
    locks: options.locks?.(tab) ?? tab.locks,
    channel: tab.channel,
    retry: { delay: ms(5) },
    random: () => 0,
    ...(options.clock && { clock: options.clock }),
    ...(options.rememberedWrites !== undefined && { rememberedWrites: options.rememberedWrites }),
    onError: (error) => void errors.push(error),
  });
  return { tab, local, coordinator, errors };
}

/** Some tasks, so the messages and the grants that wait arrive. */
async function settle(): Promise<void> {
  for (let round = 0; round < 5; round++) await new Promise((resolve) => setTimeout(resolve, 2));
}

/** A leader and a follower that know each other. */
async function pair(browser: FakeBrowser, remote: Remote, leader: TabOptions = {}, follower: TabOptions = {}) {
  const a = openTab(browser, remote, leader);
  await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
  await a.coordinator.syncStorage!.sync();
  const b = openTab(browser, remote, follower);
  await vi.waitFor(() => expect(b.coordinator.getStatus()).toBeDefined());
  await settle();
  return { a, b };
}

/** The batches that the hellos of a tab told, the last hello last. */
const pendingOf = (browser: FakeBrowser, from: string): Array<Array<{ seq: number; changes: Array<{ type: string; id?: string; value?: unknown }> }>> =>
  browser.sent.filter((message) => message.type === "hello" && message.from === from).map((message) => (message as { pending?: never }).pending!);

describe("the close of a leader", () => {
  it("holds the lock until its push ended, also when a role listener calls close() again", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const { a, b } = await pair(browser, remote);
    const again: Array<Promise<void>> = [];
    a.coordinator.onRole((role) => void (role === "closed" && again.push(a.coordinator.close())));
    let open!: () => void;
    remote.state.gate = new Promise<void>((resolve) => (open = resolve));
    await a.local.set("x", 1);

    const closing = a.coordinator.close();
    await vi.waitFor(() => expect(remote.state.waiting).toBe(1));
    await settle();
    expect(again).toEqual([closing]);
    expect(browser.holder(a.coordinator.lockName)).toBe(a.tab);
    expect(b.coordinator.role).toBe("follower");

    open();
    await closing;
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    expect(await remote.data.get("x")).toBe(1);
    await b.coordinator.close();
    expect([...a.errors, ...b.errors]).toEqual([]);
  });

  it("in the role listener of its start ends with no error", async () => {
    const browser = new FakeBrowser();
    const tab = new FakeTab(browser);
    const errors: unknown[] = [];
    const group = new TabGroup({ name: NAME, locks: tab.locks, channel: tab.channel, onError: (error) => void errors.push(error) });
    await vi.waitFor(() => expect(group.role).toBe("leader"));
    const remote = remoteOf();
    const notes = group.collection<unknown>("notes", {
      local: new InMemoryStorage<unknown>(),
      copy: "tab",
      remote: remote.open,
      hybrid: { syncInterval: ms(0), queueStore: new MemoryQueueStore() },
    });
    const roles: TabRole[] = [];
    notes.onRole((role) => {
      roles.push(role);
      void group.close();
    });
    await vi.waitFor(() => expect(group.role).toBe("closed"));
    await group.close();
    await settle();
    expect(roles).toEqual(["leader", "closed"]);
    expect(errors).toEqual([]);
    // No message of a new leader goes out after the close
    expect(browser.sent.filter((message) => message.type === "leader" && message.collection === "notes")).toEqual([]);
  });
});

describe("a lock that another page takes", () => {
  /** The locks of a tab, and `take`: another page takes the lock that the tab holds. */
  function stealable() {
    const steal: { take: (error: unknown) => void } = { take: () => undefined };
    const locks = (tab: FakeTab): TabLockManagerLike => ({
      request: (name, options, callback) =>
        new Promise((resolve, reject) => {
          steal.take = reject;
          tab.locks.request(name, options, callback).then(resolve, reject);
        }),
    });
    return { steal, locks };
  }

  it("during the load of the queue leaves the tab a follower, and the next tab leads", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const { steal, locks } = stealable();
    const queueStore = new MemoryQueueStore();
    let load!: () => void;
    const gate = new Promise<void>((resolve) => (load = resolve));
    const loads = vi.spyOn(queueStore, "load").mockImplementationOnce(() => gate.then(() => []));
    const a = openTab(browser, remote, { locks, queueStore });
    await vi.waitFor(() => expect(loads).toHaveBeenCalled());
    const b = openTab(browser, remote);
    const roles: TabRole[] = [];
    a.coordinator.onRole((role) => void roles.push(role));

    steal.take(new DOMException("The lock was stolen", "AbortError"));
    load();
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    await settle();
    expect(a.coordinator.role).toBe("follower");
    expect(roles).toEqual([]);
    await Promise.all([b.coordinator.close(), a.coordinator.close()]);
  });

  it("makes the old leader a follower, and the next tab leads and pushes its writes", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const { steal, locks } = stealable();
    const { a, b } = await pair(browser, remote, { locks });
    const roles: TabRole[] = [];
    a.coordinator.onRole((role) => void roles.push(role));
    const stolen = new DOMException("The lock was stolen", "AbortError");

    steal.take(stolen);
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    expect(a.coordinator.role).toBe("follower");
    expect(a.coordinator.syncStorage).toBeUndefined();
    expect(roles).toEqual(["follower"]);
    expect(a.errors).toEqual([stolen]);

    // A write in each tab reaches the other copy and the remote
    await a.local.set("x", 1);
    await b.local.set("y", 2);
    await vi.waitFor(async () => {
      await b.coordinator.syncStorage!.flush();
      expect(await remote.data.getEntries()).toEqual(expect.arrayContaining([["x", 1], ["y", 2]]));
    });
    await vi.waitFor(async () => expect(await a.local.get("y")).toBe(2));
    expect(await b.local.get("x")).toBe(1);

    // The old leader asked for the lock again: it leads after the close of the other tab
    await b.coordinator.close();
    await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
    await a.coordinator.close();
    expect(b.errors).toEqual([]);
  });
});

describe("a new leader that leads before the old leader knows it", () => {
  it("gets the writes of the old leader", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    let take!: (error: unknown) => void;
    const request = vi
      .fn<TabLockManagerLike["request"]>()
      .mockImplementationOnce((name, _options, callback) => new Promise((resolve, reject) => ((take = reject), void Promise.resolve(callback({ name })).then(resolve, reject))))
      .mockImplementation(() => new Promise(() => undefined)); // the other page keeps the lock
    const a = openTab(browser, remote, { locks: () => ({ request }) });
    await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
    const b = openTab(browser, remote, { locks: () => new FakeTab(new FakeBrowser()).locks });
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    await settle();

    take(new DOMException("The lock was stolen", "AbortError"));
    await vi.waitFor(() => expect(a.coordinator.role).toBe("follower"));
    await a.local.set("x", 1);
    await settle();
    await b.coordinator.syncStorage!.flush();
    expect(await remote.data.get("x")).toBe(1);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });
});

describe("two writes of one id at the same time", () => {
  /** Two tabs write the id before a message of the other tab comes. The time of the writes is equal. */
  async function contest(a: ReturnType<typeof openTab>, b: ReturnType<typeof openTab>, browser: FakeBrowser, values: readonly [unknown, unknown]): Promise<void> {
    browser.held = [];
    await a.local.set("x", values[0]);
    await b.local.set("x", values[1]);
    await settle();
    browser.deliverHeld();
  }

  it("end with one value when the leader cannot read its copy the first time", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const now = (): number => 1000;
    const { a, b } = await pair(browser, remote, { now }, { now });
    const broken = new Error("The read failed");
    vi.spyOn(a.local, "getBatch").mockRejectedValueOnce(broken);
    await contest(a, b, browser, ["of a", "of b"]);
    await vi.waitFor(async () => expect(await b.local.get("x")).toBe(await a.local.get("x")));
    await settle();
    expect(await b.local.get("x")).toBe(await a.local.get("x"));
    expect(a.errors).toEqual([broken]);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it.each([
    ["maps", new Map([["n", 1]]), new Map([["n", 2]])],
    ["sets", new Set([1]), new Set([2])],
    ["numbers that JSON does not have", Number.NaN, Number.POSITIVE_INFINITY],
  ])("end with one value for two %s", async (_kind, left, right) => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const now = (): number => 1000;
    const { a, b } = await pair(browser, remote, { now }, { now });
    await contest(a, b, browser, [left, right]);
    await vi.waitFor(async () => expect(await b.local.get("x")).toEqual(await a.local.get("x")));
    expect([...a.errors, ...b.errors]).toEqual([]);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("end with the value of a write that comes while the leader reads its copy", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const now = (): number => 1000;
    const { a, b } = await pair(browser, remote, { now }, { now });
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const read = a.local.getBatch.bind(a.local);
    const reads = vi.spyOn(a.local, "getBatch").mockImplementationOnce(async (ids) => {
      const values = await read(ids);
      await gate;
      return values;
    });
    await contest(a, b, browser, ["of a", "of b"]);
    await vi.waitFor(() => expect(reads).toHaveBeenCalled());
    await a.local.set("x", "last");
    await settle();
    open();
    await settle();
    expect([await a.local.get("x"), await b.local.get("x")]).toEqual(["last", "last"]);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it.each([
    { rememberedWrites: 4, value: "new" },
    { rememberedWrites: 2, value: "old" },
  ])("go in their order while the tab remembers the id: $rememberedWrites ids", async ({ rememberedWrites, value }) => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const a = openTab(browser, remote, { now: () => 1000, rememberedWrites });
    await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
    await a.local.set("x", "new");
    await a.local.set("y", 1);
    await a.local.set("z", 1);
    // The message of an older write comes late
    const late = new FakeChannel(CHANNEL, new FakeTab(browser));
    late.postMessage({ v: 1, type: "changes", from: "late", seq: 1, applied: [], at: 500, changes: [{ type: "set", id: "x", value: "old" }, { type: "set", id: "w", value: 1 }] });
    await vi.waitFor(async () => expect(await a.local.get("w")).toBe(1));
    expect(await a.local.get("x")).toBe(value);
    await a.coordinator.close();
  });

  it("refuses a limit that is not a whole number of 1 or more", () => {
    for (const rememberedWrites of [0, 1.5, Number.NaN]) {
      expect(() => openTab(new FakeBrowser(), remoteOf(), { rememberedWrites })).toThrow(/rememberedWrites/);
    }
  });

  it("have the time of the wall clock of the storage", async () => {
    const browser = new FakeBrowser();
    const a = openTab(browser, remoteOf(), { now: () => 1234 });
    await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
    await a.local.set("x", 1);
    expect(browser.sent.filter((message) => message.type === "changes")).toMatchObject([{ at: 1234 }]);
    await a.coordinator.close();
  });
});

describe("a message that comes late or two times", () => {
  /** A leader with the writes that wait in its queue, and a channel of a tab that the test plays. */
  async function leaderAnd(...tabs: readonly string[]) {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const a = openTab(browser, remote, { now: () => 1000 });
    await vi.waitFor(() => expect(a.coordinator.role).toBe("leader"));
    const channel = new FakeChannel(CHANNEL, new FakeTab(browser));
    const batch = (seq: number, at: number, changes: unknown[], applied: unknown[] = []) => ({ seq, at, applied, changes });
    const hello = (from: string, seq = 0, pending: unknown[] = []) => void channel.postMessage({ v: 1, type: "hello", from, seq, pending });
    const write = (from: string, sent: ReturnType<typeof batch>) => void channel.postMessage({ v: 1, type: "changes", from, ...sent });
    for (const tab of tabs) hello(tab);
    await settle();
    const push = async () => {
      await a.coordinator.syncStorage!.flush();
      return new Map(await remote.data.getEntries());
    };
    return { a, batch, hello, write, push };
  }
  const set = (id: string, value: unknown) => ({ type: "set", id, value });

  it("loses no write when a batch comes before the hello of its tab", async () => {
    const { a, batch, hello, write, push } = await leaderAnd();
    const [first, second] = [batch(1, 1000, [set("x", 1)]), batch(2, 1000, [set("y", 2)])];
    write("late", second);
    await settle();
    hello("late", 2, [first, second]);
    await settle();
    expect(await push()).toEqual(new Map([["x", 1], ["y", 2]]));
    await a.coordinator.close();
  });

  it("queues a batch one time when the hello of its tab tells it again", async () => {
    const { a, batch, hello, write } = await leaderAnd("late");
    const first = batch(1, 1000, [set("x", 1)]);
    write("late", first);
    await settle();
    await a.coordinator.syncStorage!.flush();
    hello("late", 1, [first]);
    await settle();
    expect(a.coordinator.syncStorage!.getPendingOpsCount()).toBe(0);
    await a.coordinator.close();
  });

  it("keeps a write whose tab had the older one, also when the clock of its tab went back", async () => {
    const { a, batch, write, push } = await leaderAnd("first", "second");
    write("second", batch(1, 100, [set("x", "new")], [["first", 1]]));
    write("first", batch(1, 900, [set("x", "old")]));
    await settle();
    expect(await push()).toEqual(new Map([["x", "new"]]));
    await a.coordinator.close();
  });

  it("keeps a write in the copy when an older clear comes late", async () => {
    const { a, batch, write, push } = await leaderAnd("late");
    await a.local.set("x", "new");
    write("late", batch(1, 500, [{ type: "clear" }]));
    await settle();
    expect(await a.local.get("x")).toBe("new");
    expect(await push()).toEqual(new Map([["x", "new"]]));
    await a.coordinator.close();
  });
});

describe("the writes of a follower", () => {
  it("wait for a leader with one write of each id, the last one", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const { a, b } = await pair(browser, remote);
    const c = openTab(browser, remote);
    await settle();
    browser.paused = true;
    a.tab.kill();
    await c.local.setBatch([["x", 1], ["y", 1]]);
    await c.local.set("x", 2);
    await c.local.set("z", 1);
    await c.local.set("x", 3);
    await settle();
    browser.resume();
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    await vi.waitFor(() => expect(browser.sent.some((message) => message.type === "ack" && message.to === c.coordinator.id)).toBe(true));
    expect(pendingOf(browser, c.coordinator.id).at(-1)).toMatchObject([
      { seq: 1, changes: [{ id: "y", value: 1 }] },
      { seq: 3, changes: [{ id: "z", value: 1 }] },
      { seq: 4, changes: [{ id: "x", value: 3 }] },
    ]);
    await b.coordinator.syncStorage!.flush();
    expect(new Map(await remote.data.getEntries())).toEqual(new Map([["x", 3], ["y", 1], ["z", 1]]));
    await settle();

    // The leader acknowledged them, and a clear makes the writes before it unnecessary
    browser.paused = true;
    b.tab.kill();
    await c.local.set("x", 4);
    await c.local.clear();
    await c.local.set("y", 5);
    const d = openTab(browser, remote);
    await settle();
    expect(pendingOf(browser, d.coordinator.id)).toEqual([[]]);
    browser.resume();
    await vi.waitFor(() => expect(c.coordinator.role).toBe("leader"));
    await c.coordinator.syncStorage!.flush();
    expect(await remote.data.getEntries()).toEqual([["y", 5]]);
    await Promise.all([c.coordinator.close(), d.coordinator.close()]);
  });

  it("reach the remote when another value of their batch does not clone, and the error has the id of that value", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    // A local copy of an application that keeps the objects themselves
    const { a, b } = await pair(browser, remote, {}, { local: new InMemoryStorage<unknown>({ copies: false }) });
    await b.local.setBatch([["good", 1], ["bad", () => 1], ["fine", 2]]);
    await vi.waitFor(() => expect(a.coordinator.syncStorage!.getPendingOpsCount()).toBeGreaterThan(0));
    await a.coordinator.syncStorage!.flush();
    expect(new Map(await remote.data.getEntries())).toEqual(new Map([["good", 1], ["fine", 2]]));
    expect(b.errors.map(String)).toEqual([expect.stringMatching(/clone/), expect.stringMatching(/do not get "bad"/)]);
    await b.local.set("worse", () => 1);
    await settle();
    expect(b.errors).toHaveLength(4);
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("get an acknowledgement only when the queue store of the leader holds them", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const queueStore = new MemoryQueueStore();
    const { a, b } = await pair(browser, remote, { queueStore });
    let store!: () => void;
    const gate = new Promise<void>((resolve) => (store = resolve));
    const append = vi.spyOn(queueStore, "append").mockImplementation(() => gate);
    const acks = () => browser.sent.filter((message) => message.type === "ack");

    await b.local.set("x", 1);
    await vi.waitFor(() => expect(append).toHaveBeenCalledTimes(1));
    await settle();
    expect(acks()).toEqual([]); // a leader that dies now loses the write: the follower must keep it

    store();
    await vi.waitFor(() => expect(acks()).toEqual([expect.objectContaining({ to: b.coordinator.id, seq: 1 })]));
    append.mockRestore();
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });

  it("keep a value that does not clone in a tab that has no other tabs", async () => {
    const remote = remoteOf();
    const errors: unknown[] = [];
    const local = new InMemoryStorage<unknown>({ copies: false });
    const coordinator = new TabCoordinator<unknown>({
      name: NAME,
      local,
      copy: "tab",
      remote: remote.open,
      hybrid: { mode: "write-back", syncInterval: ms(0), queueStore: new MemoryQueueStore() },
      locks: null,
      onError: (error) => void errors.push(error),
    });
    expect(coordinator.role).toBe("single");
    await local.set("x", () => 1);
    await settle();
    expect(errors).toEqual([]);
    await coordinator.close();
  });

  it("wait for the next leader when the channel fails", async () => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const { a, b } = await pair(browser, remote);
    const broken = new Error("The channel failed");
    vi.spyOn(b.tab.channels[0]!, "postMessage").mockImplementationOnce(() => {
      throw broken;
    });
    await b.local.set("x", 1);
    expect(b.errors).toEqual([broken]);
    await a.coordinator.close();
    await vi.waitFor(() => expect(b.coordinator.role).toBe("leader"));
    await b.coordinator.syncStorage!.flush();
    expect(await remote.data.get("x")).toBe(1);
    await b.coordinator.close();
  });
});

describe("the status of the leader", () => {
  it.each(["local-only", "write-through", "write-back", "remote-only", "read-only"] as const)("reaches a follower in the mode %s", async (mode) => {
    const browser = new FakeBrowser();
    const remote = remoteOf();
    const a = openTab(browser, remote, { mode });
    const b = openTab(browser, remote, { mode });
    await vi.waitFor(() => expect(b.coordinator.getStatus()).toMatchObject({ mode }));
    expect(b.coordinator.getStatus()).toEqual(a.coordinator.getStatus());
    await Promise.all([a.coordinator.close(), b.coordinator.close()]);
  });
});

describe("a collection that the function open of the leader refuses", () => {
  const optionsOf = (remote: Remote) => ({
    local: new InMemoryStorage<unknown>(),
    copy: "tab" as const,
    remote: remote.open,
    hybrid: { mode: "write-back" as const, syncInterval: ms(0), queueStore: new MemoryQueueStore() },
  });

  it.each([
    ["gives no options", () => undefined],
    [
      "throws",
      () => {
        throw new Error("No such collection");
      },
    ],
  ])("has no leader until the application adds it: open %s", async (_how, refuse) => {
    const browser = new FakeBrowser();
    const [first, second] = [new FakeTab(browser), new FakeTab(browser)];
    const remote = remoteOf();
    const errors: unknown[] = [];
    const open = vi.fn(refuse);
    const settings = { name: NAME, clock: fakeClock(), onError: (error: unknown) => void errors.push(error) };
    const a = new TabGroup({ ...settings, locks: first.locks, channel: first.channel, open });
    await vi.waitFor(() => expect(a.role).toBe("leader"));
    const b = new TabGroup({ ...settings, locks: second.locks, channel: second.channel });
    const mine = optionsOf(remote);
    b.collection("secret", mine);
    await settle();
    await mine.local.set("x", 1);
    await mine.local.set("y", 2);
    await settle();

    // The leader asks the function one time, and it keeps the other collections and its lock
    expect(open.mock.calls).toEqual([["secret"]]); // the clock of the test does not move
    expect(a.collections).toEqual([]);
    expect(a.role).toBe("leader");
    if (open.mock.results[0]!.type === "throw") expect(errors.map(String)).toContain("Error: No such collection");

    // The application adds the collection: the writes that waited reach the remote
    const secret = a.collection<unknown>("secret", optionsOf(remote));
    await vi.waitFor(() => expect(secret.role).toBe("leader"));
    await vi.waitFor(() => expect(secret.syncStorage!.getPendingOpsCount()).toBe(2));
    await secret.syncStorage!.flush();
    expect(new Map(await remote.data.getEntries())).toEqual(new Map([["x", 1], ["y", 2]]));
    await Promise.all([a.close(), b.close()]);
  });
});
