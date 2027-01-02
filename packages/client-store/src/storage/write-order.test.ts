/**
 * The newest write of an id wins: in the remote, in the queue, in the queue store and in the local copy. An older
 * answer, an older write that fails later, or a fault in the middle of a sync does not put an older value back.
 */

import { afterEach, describe, expect, it } from "vitest";
import { InMemoryStorage, type CollectionStorage, type StorageWriteOptions } from "@procedures/collections";
import { ms } from "@procedures/client";
import { ConflictError, HybridStorage, QueueStoreError, type DroppedWrite, type HybridStorageOptions } from "./hybrid.js";
import { MemoryQueueStore, type QueuedOperation, type QueueStore } from "./queue.js";
import { OpenWrites, SendLanes } from "./write-order.js";

type Item = { n: number };

const failure = (code: string, retryable = false): Error => Object.assign(new Error(code), { code, retryable });

/** A gate: `opened` ends when the test calls `open()`, and `reached` ends when a call waits at the gate. */
function gateOf(error?: Error) {
  let open!: () => void;
  let arrive!: () => void;
  const opened = new Promise<void>((resolve, reject) => (open = () => (error ? reject(error) : resolve())));
  const reached = new Promise<void>((resolve) => (arrive = resolve));
  opened.catch(() => undefined);
  return { open, opened, reached, arrive };
}
type Gate = ReturnType<typeof gateOf>;

/** A remote in memory. A gate holds one call: a write before its work, and a read after its work (an old answer). */
class Remote implements CollectionStorage<Item> {
  readonly data = new InMemoryStorage<Item>({ versionOf: (item) => String(item.n) });
  readonly calls: string[] = [];
  private readonly gates = new Map<string, Gate[]>();
  fail: (call: string) => Error | undefined = () => undefined;

  /** The next call with this name waits for the gate. With an error, the call fails when the gate opens. */
  hold(name: string, error?: Error): Gate {
    const gate = gateOf(error);
    this.gates.set(name, [...(this.gates.get(name) ?? []), gate]);
    return gate;
  }

  private async write<R>(name: string, label: string, run: () => Promise<R>): Promise<R> {
    this.calls.push(label);
    const gate = this.gates.get(name)?.shift();
    gate?.arrive();
    await gate?.opened;
    const error = this.fail(label);
    if (error) throw error;
    return run();
  }

  private async read<R>(name: string, run: () => Promise<R>): Promise<R> {
    this.calls.push(name);
    const gate = this.gates.get(name)?.shift();
    const error = this.fail(name);
    if (error) throw error;
    const answer = await run();
    gate?.arrive();
    await gate?.opened;
    return answer;
  }

  get = (id: string) => this.read("get", () => this.data.get(id));
  getAll = () => this.read("getAll", () => this.data.getAll());
  getEntries = () => this.read("entries", () => this.data.getEntries());
  getChangesSince = (since?: string) => this.read("changes", () => this.data.getChangesSince(since));
  find = (predicate: (item: Item) => boolean) => this.data.find(predicate);
  has = (id: string) => this.data.has(id);
  size = () => this.data.size();
  set = (id: string, value: Item, options?: StorageWriteOptions) => this.write("set", `set ${id}=${value.n}`, () => this.data.set(id, value, options));
  delete = (id: string, options?: StorageWriteOptions) => this.write("delete", `delete ${id}`, () => this.data.delete(id, options));
  clear = () => this.write("clear", "clear", () => this.data.clear());
  setBatch = (items: Array<[string, Item]>) => this.write("setBatch", `setBatch ${items.map(([id, item]) => `${id}=${item.n}`).join(",")}`, () => this.data.setBatch(items));
  deleteBatch = (ids: string[]) => this.write("deleteBatch", `deleteBatch ${ids.join(",")}`, () => this.data.deleteBatch(ids));
  getBatch = (ids: string[]) => this.read("getBatch", () => this.data.getBatch(ids));
  close = async () => undefined;
}

const versionOf = (item: Item): string => String(item.n);

const open: HybridStorage<Item>[] = [];
const storage = (remote: Remote, options: HybridStorageOptions = {}): HybridStorage<Item> => {
  const hybrid = new HybridStorage<Item>(remote, { mode: "write-through", syncOnInit: false, syncInterval: ms(0), pullInterval: ms(0), ...options });
  open.push(hybrid);
  return hybrid;
};
afterEach(async () => {
  for (const hybrid of open.splice(0)) await hybrid.close({ grace: ms(50) }).catch(() => undefined);
});

/** The name of the error of a promise, or "ok". */
const outcome = (promise: Promise<unknown>): Promise<string> => promise.then(() => "ok", (error: Error) => error.name);
const entriesOf = async (from: Pick<CollectionStorage<Item>, "getEntries">): Promise<Record<string, number>> =>
  Object.fromEntries((await from.getEntries!()).map(([id, item]) => [id, item.n]).sort());
/** The jobs that wait in the micro tasks run, and no timer is necessary. */
const quiet = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe("two direct writes of one id", () => {
  for (const mode of ["write-through", "remote-only"] as const) {
    it(`${mode}: the newer write starts after the older one ended, and another id does not wait`, async () => {
      const remote = new Remote();
      const hybrid = storage(remote, { mode });
      const first = remote.hold("set");
      const older = hybrid.set("a", { n: 1 });
      await first.reached;
      const newer = hybrid.set("a", { n: 2 });
      await hybrid.set("b", { n: 9 });
      expect(remote.calls.filter((call) => call.startsWith("set"))).toEqual(["set a=1", "set b=9"]);
      first.open();
      await Promise.all([older, newer]);
      expect(await entriesOf(remote.data)).toEqual({ a: 2, b: 9 });
      expect(await entriesOf(hybrid)).toEqual({ a: 2, b: 9 });
    });
  }

  it("a set, a delete, a batch and a clear of the same ids keep their order", async () => {
    const remote = new Remote();
    const hybrid = storage(remote);
    const first = remote.hold("set");
    const writes = [hybrid.set("a", { n: 1 }), hybrid.delete("a"), hybrid.setBatch([["a", { n: 2 }], ["b", { n: 2 }]]), hybrid.clear(), hybrid.set("b", { n: 3 })];
    await first.reached;
    await quiet();
    expect(remote.calls).toEqual(["set a=1"]);
    first.open();
    await Promise.all(writes);
    expect(remote.calls.filter((call) => !call.startsWith("get"))).toEqual(["set a=1", "delete a", "setBatch a=2,b=2", "clear", "set b=3"]);
    expect(await entriesOf(hybrid)).toEqual({ b: 3 });
    expect(await entriesOf(remote.data)).toEqual({ b: 3 });
  });

  it("the older write fails after the newer one started: the remote ends with the newer value", async () => {
    const remote = new Remote();
    const hybrid = storage(remote);
    const first = remote.hold("set", failure("TIMEOUT", true));
    const older = outcome(hybrid.set("a", { n: 1 }));
    await first.reached;
    const newer = hybrid.set("a", { n: 2 });
    await quiet();
    first.open();
    expect(await older).toBe("PendingWriteError");
    await newer;
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 2 });
    expect(await entriesOf(hybrid)).toEqual({ a: 2 });
  });

  it("a captured change reached the remote before the older direct write failed: the older write does not wait in the queue", async () => {
    const remote = new Remote();
    const local = new InMemoryStorage<Item>();
    const hybrid = storage(remote, { local, capture: "observe" });
    await hybrid.flush();
    const first = remote.hold("set", failure("TIMEOUT", true));
    const older = outcome(hybrid.set("a", { n: 1 }));
    await first.reached;
    await local.set("a", { n: 2 });
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 2 });
    first.open();
    expect(await older).toBe("ok");
    expect(hybrid.getStatus().pendingChanges).toBe(0);
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 2 });
  });

  it("both writes fail: the queue keeps the newest value only", async () => {
    const remote = new Remote();
    const hybrid = storage(remote);
    remote.fail = () => failure("NETWORK_ERROR", true);
    const results = await Promise.all([outcome(hybrid.set("a", { n: 1 })), outcome(hybrid.set("a", { n: 2 }))]);
    expect(results).toEqual(["PendingWriteError", "PendingWriteError"]);
    expect(hybrid.getStatus().pendingChanges).toBe(1);
    remote.fail = () => undefined;
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 2 });
  });

  it("a captured change waits in the queue when the older direct write fails: it stays in the queue", async () => {
    const remote = new Remote();
    const local = new InMemoryStorage<Item>();
    const hybrid = storage(remote, { local, capture: "observe" });
    await hybrid.flush();
    const first = remote.hold("set", failure("TIMEOUT", true));
    const older = outcome(hybrid.set("a", { n: 1 }));
    await first.reached;
    remote.fail = () => failure("NETWORK_ERROR", true);
    await local.set("a", { n: 2 });
    await outcome(hybrid.flush());
    first.open();
    expect(await older).toBe("ok");
    remote.fail = () => undefined;
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 2 });
  });
});

describe("the undo of a refused write", () => {
  const refused = async (write: (hybrid: HybridStorage<Item>) => Promise<unknown>): Promise<Record<string, number>> => {
    const remote = new Remote();
    await remote.data.setBatch([["a", { n: 0 }], ["b", { n: 0 }]]);
    const hybrid = storage(remote);
    await hybrid.syncFromRemote();
    remote.fail = (call) => (/^(set|delete|clear)/.test(call) ? failure("FORBIDDEN") : undefined);
    await write(hybrid);
    return entriesOf(hybrid);
  };

  it("a batch with one id two times is undone", async () => {
    expect(await refused((hybrid) => outcome(hybrid.setBatch([["a", { n: 1 }], ["a", { n: 2 }]])))).toEqual({ a: 0, b: 0 });
    expect(await refused((hybrid) => outcome(hybrid.deleteBatch(["b", "b"])))).toEqual({ a: 0, b: 0 });
  });

  it("a batch of more ids and a clear are undone in full", async () => {
    expect(await refused((hybrid) => outcome(hybrid.setBatch([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]])))).toEqual({ a: 0, b: 0 });
    expect(await refused((hybrid) => outcome(hybrid.clear()))).toEqual({ a: 0, b: 0 });
  });

  it("two refused writes of one id give back the value before both", async () => {
    expect(await refused((hybrid) => Promise.all([outcome(hybrid.set("a", { n: 1 })), outcome(hybrid.set("a", { n: 2 }))]))).toEqual({ a: 0, b: 0 });
    expect(await refused((hybrid) => Promise.all([outcome(hybrid.clear()), outcome(hybrid.set("a", { n: 2 })), outcome(hybrid.delete("b"))]))).toEqual({ a: 0, b: 0 });
  });

  it("the older write is good and the newer one is refused: the value of the older one stays", async () => {
    const remote = new Remote();
    const hybrid = storage(remote);
    remote.fail = (call) => (call === "set a=2" ? failure("FORBIDDEN") : undefined);
    expect(await Promise.all([outcome(hybrid.set("a", { n: 1 })), outcome(hybrid.set("a", { n: 2 }))])).toEqual(["ok", "Error"]);
    expect(await entriesOf(hybrid)).toEqual({ a: 1 });
    expect(await entriesOf(remote.data)).toEqual({ a: 1 });
  });

  it("a pull that runs during a refused write does not lose the change of the remote", async () => {
    const remote = new Remote();
    await remote.data.set("a", { n: 1 });
    const hybrid = storage(remote);
    await hybrid.syncFromRemote();
    await remote.data.set("a", { n: 5 });
    const answer = remote.hold("changes");
    const pull = hybrid.syncFromRemote();
    await answer.reached;
    remote.fail = (call) => (call === "set a=2" ? failure("FORBIDDEN") : undefined);
    expect(await outcome(hybrid.set("a", { n: 2 }))).toBe("Error");
    answer.open();
    await pull;
    expect(await entriesOf(hybrid)).toEqual({ a: 5 });
  });
});

describe("an answer of the remote that is older than a change", () => {
  it("a batch with one id two times does not stop the pulls of that id", async () => {
    const remote = new Remote();
    const hybrid = storage(remote);
    await hybrid.setBatch([["a", { n: 1 }], ["a", { n: 2 }]]);
    await remote.data.set("a", { n: 50 });
    await hybrid.syncFromRemote();
    expect(await entriesOf(hybrid)).toEqual({ a: 50 });
  });

  it("the answer of get() does not replace a newer pulled value, and it does not bring a deleted item back", async () => {
    const remote = new Remote();
    await remote.data.setBatch([["a", { n: 1 }], ["d", { n: 1 }]]);
    const hybrid = storage(remote);
    const answers = [remote.hold("get"), remote.hold("get")];
    const reads = [hybrid.get("a"), hybrid.get("d")];
    await Promise.all(answers.map((answer) => answer.reached));
    await remote.data.set("a", { n: 2 });
    await remote.data.delete("d");
    await hybrid.syncFromRemote();
    for (const answer of answers) answer.open();
    await Promise.all(reads);
    expect(await entriesOf(hybrid)).toEqual({ a: 2 });
    await hybrid.syncFromRemote();
    expect(await entriesOf(hybrid)).toEqual({ a: 2 });
  });

  for (const versions of [true, false]) {
    it(`a pull that answers after a direct write ended keeps the written value (${versions ? "versions" : "no versions"})`, async () => {
      const remote = new Remote();
      await remote.data.set("a", { n: 1 });
      const hybrid = storage(remote, versions ? { versionOf } : {});
      await hybrid.syncFromRemote();
      const sends = [remote.hold("set"), remote.hold("set")];
      const writes = [hybrid.set("a", { n: 2 }), hybrid.set("new", { n: 7 })];
      await Promise.all(sends.map((send) => send.reached));
      await remote.data.set("a", { n: 1 });
      // A full read, as after a feed with a gap: the answer has the state before the two writes
      (hybrid as unknown as { cursor: undefined }).cursor = undefined;
      const answer = remote.hold("changes");
      const pull = hybrid.syncFromRemote();
      await answer.reached;
      for (const send of sends) send.open();
      await Promise.all(writes);
      const seen: unknown[] = [];
      hybrid.observe((batch) => void seen.push(...batch));
      answer.open();
      await pull;
      expect(seen).toEqual([]);
      expect(await entriesOf(hybrid)).toEqual({ a: 2, new: 7 });
    });
  }

  it("the remote value after a refused queued write does not replace a write that ended during the read", async () => {
    const remote = new Remote();
    await remote.data.set("a", { n: 1 });
    const hybrid = storage(remote);
    await hybrid.syncFromRemote();
    remote.fail = () => failure("NETWORK_ERROR", true);
    expect(await outcome(hybrid.set("a", { n: 2 }))).toBe("PendingWriteError");
    remote.fail = (call) => (call === "set a=2" ? failure("FORBIDDEN") : undefined);
    const answer = remote.hold("getBatch");
    const flush = outcome(hybrid.flush());
    await answer.reached;
    await hybrid.set("a", { n: 3 });
    answer.open();
    await flush;
    expect(await entriesOf(hybrid)).toEqual({ a: 3 });
    expect(await entriesOf(remote.data)).toEqual({ a: 3 });
  });
});

describe("the queue and its store", () => {
  it("close() before the end of the load sends the captured changes, and the store keeps them when the remote is down", async () => {
    for (const down of [false, true]) {
      const inner = new MemoryQueueStore();
      const load = gateOf();
      const queueStore: QueueStore = {
        load: () => load.opened.then(() => inner.load()),
        append: (operation) => inner.append(operation),
        replace: (operations) => inner.replace(operations),
        clear: () => inner.clear(),
      };
      const local = new InMemoryStorage<Item>();
      const remote = new Remote();
      if (down) remote.fail = () => failure("NETWORK_ERROR", true);
      const hybrid = storage(remote, { local, capture: "observe", queueStore });
      await local.set("a", { n: 1 });
      const closed = hybrid.close();
      load.open();
      await closed;
      await hybrid.whenStored();
      expect(await entriesOf(remote.data)).toEqual(down ? {} : { a: 1 });
      expect((await inner.load()).map((op) => op.data)).toEqual(down ? [{ id: "a", value: { n: 1 } }] : []);
    }
  });

  it("deleteBatch() keeps its own copy of the ids", async () => {
    const remote = new Remote();
    await remote.data.setBatch([["a", { n: 1 }], ["b", { n: 1 }], ["c", { n: 1 }]]);
    const hybrid = storage(remote, { mode: "write-back" });
    const ids = ["a", "b"];
    await hybrid.deleteBatch(ids);
    ids.splice(0, 2, "c");
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ c: 1 });
  });

  it("a queued deleteBatch is a conflict for an item that another writer changed, as a delete is", async () => {
    for (const write of [(hybrid: HybridStorage<Item>) => hybrid.deleteBatch(["a", "b"]), async (hybrid: HybridStorage<Item>) => void (await hybrid.delete("a"), await hybrid.delete("b"))]) {
      const remote = new Remote();
      await remote.data.setBatch([["a", { n: 1 }], ["b", { n: 1 }]]);
      const dropped: DroppedWrite[] = [];
      const hybrid = storage(remote, { mode: "write-back", versionOf, conflictResolution: "remote", onDropped: (drop) => void dropped.push(drop) });
      await hybrid.syncFromRemote();
      await write(hybrid);
      await remote.data.set("a", { n: 9 });
      await hybrid.flush();
      expect(await entriesOf(remote.data)).toEqual({ a: 9 });
      expect(await entriesOf(hybrid)).toEqual({ a: 9 });
      expect(dropped.map(({ id, reason }) => [id, reason])).toEqual([["a", "conflict"]]);
      expect(hybrid.getStatus().pendingChanges).toBe(0);
    }
  });

  it("a queued deleteBatch stays one call for the ids without a base version, and with sendBaseVersions: false", async () => {
    const calls = async (options: HybridStorageOptions, known: boolean): Promise<string[]> => {
      const remote = new Remote();
      await remote.data.setBatch([["a", { n: 1 }], ["b", { n: 1 }]]);
      const hybrid = storage(remote, { mode: "write-back", versionOf, ...options });
      if (known) await hybrid.syncFromRemote();
      await hybrid.deleteBatch(["a", "b", "x", "y"]);
      await hybrid.flush();
      return remote.calls.filter((call) => call.startsWith("delete"));
    };
    expect(await calls({}, false)).toEqual(["deleteBatch a,b,x,y"]);
    expect(await calls({ sendBaseVersions: false }, true)).toEqual(["deleteBatch a,b,x,y"]);
    expect(await calls({}, true)).toEqual(["deleteBatch x,y", "delete a", "delete b"]);
  });

  /** A queue store whose next \`replace\` waits for a gate. */
  const gatedStore = (): { store: QueueStore; inner: MemoryQueueStore; holdReplace(): Gate; full: { value: boolean } } => {
    const inner = new MemoryQueueStore();
    const full = { value: false };
    let gate: Gate | undefined;
    const check = (): void => {
      if (full.value) throw new Error("the disk is full");
    };
    const store: QueueStore = {
      load: () => inner.load(),
      append: async (operation) => {
        check();
        await inner.append(operation);
      },
      replace: async (operations: QueuedOperation[]) => {
        check();
        const held = gate;
        gate = undefined;
        held?.arrive();
        await held?.opened;
        await inner.replace(operations);
      },
      clear: () => inner.clear(),
    };
    return { store, inner, full, holdReplace: () => (gate = gateOf()) };
  };

  it("an operation that the remote took during a write of the store leaves the store too", async () => {
    const remote = new Remote();
    const { store, inner, holdReplace } = gatedStore();
    const hybrid = storage(remote, { mode: "write-back", queueStore: store });
    await hybrid.set("a", { n: 1 });
    await hybrid.set("b", { n: 1 });
    const replace = holdReplace();
    const write = hybrid.set("b", { n: 2 });
    await replace.reached;
    remote.fail = (call) => (call.includes("b=") ? failure("NETWORK_ERROR", true) : undefined);
    const flush = outcome(hybrid.flush());
    // The remote takes the first operation, and the store still writes the queue with it
    while (hybrid.getStatus().pendingChanges > 1) await quiet();
    replace.open();
    await write;
    await flush;
    await hybrid.whenStored();
    expect((await inner.load()).map((op) => op.data)).toEqual([{ id: "b", value: { n: 2 } }]);
  });

  it("the queue store refuses two writes of one id: neither of them stays in the queue", async () => {
    const remote = new Remote();
    const { store, full } = gatedStore();
    const hybrid = storage(remote, { mode: "write-back", queueStore: store });
    await hybrid.set("b", { n: 1 });
    full.value = true;
    expect(await Promise.all([outcome(hybrid.set("a", { n: 1 })), outcome(hybrid.set("a", { n: 2 }))])).toEqual(["QueueStoreError", "QueueStoreError"]);
    full.value = false;
    expect(hybrid.getStatus().pendingChanges).toBe(1);
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ b: 1 });
    expect(await entriesOf(hybrid)).toEqual({ b: 1 });
  });

  it("the store refuses the newer of two writes: the queue keeps the older one that it has", async () => {
    const remote = new Remote();
    const { store, full } = gatedStore();
    const hybrid = storage(remote, { mode: "write-back", queueStore: store });
    await hybrid.set("a", { n: 1 });
    full.value = true;
    await expect(hybrid.set("a", { n: 2 })).rejects.toBeInstanceOf(QueueStoreError);
    full.value = false;
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 1 });
    expect(await entriesOf(hybrid)).toEqual({ a: 1 });
  });

  it("a throw of mergeFn is a conflict of its id: the other ids go on, and the store has the merged write", async () => {
    const remote = new Remote();
    await remote.data.setBatch([["a", { n: 1 }], ["b", { n: 1 }], ["c", { n: 1 }]]);
    const queueStore = new MemoryQueueStore();
    const cause = new Error("no merge");
    let broken = true;
    const hybrid = storage(remote, {
      mode: "write-back", versionOf, conflictResolution: "merge", queueStore,
      mergeFn: ((local: Item, other: Item) => {
        if (broken && other.n === 20) throw cause;
        return { n: local.n + other.n };
      }) as unknown as NonNullable<HybridStorageOptions["mergeFn"]>,
    });
    await hybrid.syncFromRemote();
    await hybrid.setBatch([["a", { n: 2 }], ["b", { n: 2 }]]);
    await remote.data.setBatch([["a", { n: 10 }], ["b", { n: 20 }], ["c", { n: 30 }]]);
    const error = await hybrid.syncFromRemote().then(() => undefined, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(ConflictError);
    expect(error).toMatchObject({ ids: ["b"], cause });
    expect(await entriesOf(hybrid)).toEqual({ a: 12, b: 2, c: 30 });
    expect(JSON.stringify((await queueStore.load()).map((op) => op.data))).toBe(JSON.stringify([{ items: [["b", { n: 2 }]] }, { id: "a", value: { n: 12 } }]));
    broken = false;
    await hybrid.syncFromRemote();
    await hybrid.flush();
    expect(await entriesOf(remote.data)).toEqual({ a: 12, b: 22, c: 30 });
  });
});

describe("the parts of the write order", () => {
  it("SendLanes: a clear waits for each lane, and each later write waits for it", async () => {
    const lanes = new SendLanes();
    const a = lanes.enter(["a"]);
    const b = lanes.enter(["b"]);
    const all = lanes.enter("*");
    const later = lanes.enter(["c"]);
    expect([a.ready, b.ready]).toEqual([undefined, undefined]);
    const order: string[] = [];
    void all.ready?.then(() => order.push("clear"));
    void later.ready?.then(() => order.push("later"));
    a.leave();
    await quiet();
    expect(order).toEqual([]);
    b.leave();
    await quiet();
    expect(order).toEqual(["clear"]);
    all.leave();
    await quiet();
    expect(order).toEqual(["clear", "later"]);
    later.leave();
    expect(lanes.enter("*").ready).toBeUndefined();
  });

  it("OpenWrites: a sync value is the value that an undo gives back", () => {
    const writes = new OpenWrites<number>();
    writes.hold(["a"]);
    writes.start(1, "a", 10, 0);
    writes.note("a", 5);
    expect(writes.fail(1, "a", 1)).toEqual({ value: 5 });
    writes.release(["a"]);
    expect(writes.empty).toBe(true);
  });
});
