/**
 * The saved copy of a live query: `liveQueryRemote` with the `HybridStorage` of `@procedures/store/browser`, its rows and
 * its position in IndexedDB. A page opens offline with the rows of its last run. Back online, it gets only the changes
 * after its position. A seeded run with the fault plans of rigor-chaos ends with the rows of the query.
 */

import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { IDBFactory } from "fake-indexeddb";
import { faultPlan, faultPlanOf } from "@mark1russell7/rigor-chaos";
import { frameLinkOf } from "@mark1russell7/rigor-proxy";
import { Client, createRegistry, LocalTransport, realClock } from "@procedures/client";
import { HybridStorage, IndexedDbStorage, IndexedDbSyncStateStore } from "@procedures/store/browser";
import { liveQueryProcedures } from "./procedures.js";
import { longPollStrategy, pollStrategy, streamStrategy, type LiveStrategy } from "./reader.js";
import { liveQueryRemote, LiveRemoteError, type LiveQueryRemote, type LiveRemoteChanges } from "./remote.js";
import { liveSession, memoryLiveSource, type LiveSource, type LiveSourceWrite, type MemoryLiveSource } from "./source.js";
import type { LiveMessage, LiveRow } from "./format.js";

const PATH = ["test", "live"];
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The storages that a test opened. */
const open = new Set<{ close(): Promise<void> }>();
afterEach(async () => {
  for (const storage of open) await storage.close();
  open.clear();
});

/** This function waits until `read` gives `true`, for 5 s at most. */
async function until(read: () => boolean | Promise<boolean>): Promise<void> {
  const end = Date.now() + 5_000;
  while (!(await read())) {
    if (Date.now() > end) throw new Error("The time is over");
    await sleep(5);
  }
}

/** A connection of a page: it can be off, and it keeps each session and each message that the page got. */
class Network {
  online = true;
  readonly sessions: Array<{ readonly since: number | undefined; readonly messages: LiveMessage[] }> = [];
  private readonly cuts = new Set<() => void>();

  /** This method cuts each open session, and refuses each new one. */
  cut(): void {
    this.online = false;
    for (const cut of this.cuts) cut();
    this.cuts.clear();
  }

  /** This method gives a strategy through this connection. */
  over(strategy: LiveStrategy): LiveStrategy {
    return {
      name: strategy.name,
      open: (since, signal) => this.session(strategy, since, signal),
    };
  }

  private async *session(strategy: LiveStrategy, since: number | undefined, signal: Parameters<LiveStrategy["open"]>[1]): AsyncGenerator<LiveMessage> {
    if (!this.online) throw new Error("The page is offline");
    const messages: LiveMessage[] = [];
    this.sessions.push({ since, messages });
    const iterator = strategy.open(since, signal)[Symbol.asyncIterator]();
    let cut!: () => void;
    const lost = new Promise<never>((_, reject) => (cut = () => reject(new Error("The connection is gone"))));
    lost.catch(() => undefined);
    this.cuts.add(cut);
    try {
      while (true) {
        const next = await Promise.race([iterator.next(), lost]);
        if (next.done === true) return;
        messages.push(next.value);
        yield next.value;
      }
    } finally {
      void iterator.return?.();
    }
  }

  /** The ids of the rows and the outs that came over this connection. */
  ids(): string[] {
    return this.sessions.flatMap(({ messages }) => messages.flatMap((message) => ("rows" in message ? [...message.rows.map(({ id }) => id), ...("out" in message ? message.out.map(({ id }) => id) : [])] : [])));
  }
}

/** This function gives a client in process with the procedures of a live query. */
function clientOf(source: LiveSource | (() => LiveSource)): Client {
  const registry = createRegistry();
  for (const procedure of liveQueryProcedures({ path: PATH, sourceOf: () => (typeof source === "function" ? source() : source), beatMs: 30 })) registry.register(procedure);
  return new Client(new LocalTransport({ registry }));
}

/** This function opens the page: the copy of the live query in the IndexedDB of its browser. */
function openPage(remote: LiveQueryRemote, indexedDB: IDBFactory, name = "asks"): HybridStorage<LiveRow> {
  const copy = new HybridStorage<LiveRow>(remote, {
    mode: "read-only",
    syncOnInit: false,
    feed: remote,
    local: new IndexedDbStorage<LiveRow>(`${name}-rows`, { indexedDB }),
    syncState: new IndexedDbSyncStateStore(`${name}-position`, { indexedDB }),
  });
  open.add(copy);
  return copy;
}

const set = (id: string, n: number, status = "open"): LiveSourceWrite => ({ type: "set", id, values: { n, status } });
const byId = (rows: readonly LiveRow[]): LiveRow[] => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
const rowsOf = async (copy: HybridStorage<LiveRow>): Promise<LiveRow[]> => byId(await copy.getAll());
const holds = (copy: HybridStorage<LiveRow>, source: MemoryLiveSource) => async (): Promise<boolean> => JSON.stringify(await rowsOf(copy)) === JSON.stringify(source.rows());

/**
 * This function waits until the saved position of a page is the head of the source, for 5 s at most. The same rows do not
 * tell the end: a page that is behind can have the rows of the head for a moment, and then show a row that left later.
 */
async function untilHead(indexedDB: IDBFactory, source: MemoryLiveSource, name = "asks"): Promise<void> {
  const position = new IndexedDbSyncStateStore(`${name}-position`, { indexedDB });
  try {
    await until(async () => (await position.load())?.cursor === String(source.head()));
  } finally {
    await position.close();
  }
}

const STRATEGIES: ReadonlyArray<readonly [string, (client: Client) => LiveStrategy]> = [
  ["a stream", (client) => streamStrategy(client, PATH, "local")],
  ["a long poll", (client) => longPollStrategy(client, PATH, 30)],
  ["a poll", (client) => pollStrategy(client, PATH, 5)],
];

describe("the saved copy of a live query", () => {
  it.each(STRATEGIES)("over %s: a page opens offline with its last rows, and gets only the changes after its position", async (_, strategyOf) => {
    const source = memoryLiveSource({ admits: (values) => values["status"] === "open" });
    for (const id of ["a", "b", "c", "d"]) source.write(set(id, 1));
    const client = clientOf(source);
    const indexedDB = new IDBFactory();

    const first = new Network();
    const page = openPage(liveQueryRemote(first.over(strategyOf(client))), indexedDB);
    await until(holds(page, source));
    source.write(set("a", 2));
    await until(holds(page, source));
    const last = await rowsOf(page);
    await page.close();
    open.delete(page);

    // The page is closed. The query changes: one row changes, one row leaves, one row comes in.
    source.write(set("b", 2));
    source.write(set("c", 1, "done"));
    source.write(set("e", 1));

    const second = new Network();
    second.online = false;
    const again = openPage(liveQueryRemote(second.over(strategyOf(client)), { retryMs: 5 }), indexedDB);
    expect(await rowsOf(again)).toEqual(last);
    expect(second.sessions).toEqual([]);

    second.online = true;
    await until(holds(again, source));
    expect(second.sessions[0]!.since).toBe(5);
    expect(new Set(second.ids())).toEqual(new Set(["b", "c", "e"]));
    expect(second.sessions.flatMap(({ messages }) => messages.map(({ type }) => type))).not.toContain("snapshot");
  });

  it("control: a page with no saved position reads each row again", async () => {
    const source = memoryLiveSource();
    for (const id of ["a", "b"]) source.write(set(id, 1));
    const client = clientOf(source);
    const network = new Network();
    const page = openPage(liveQueryRemote(network.over(streamStrategy(client, PATH, "local"))), new IDBFactory());
    await until(holds(page, source));
    expect(network.sessions[0]!.since).toBeUndefined();
    expect(network.ids()).toEqual(["a", "b"]);
  });

  it("a cut of an open page: the page keeps its rows, and the next session starts at its position", async () => {
    const source = memoryLiveSource();
    source.write(set("a", 1));
    const network = new Network();
    const page = openPage(liveQueryRemote(network.over(streamStrategy(clientOf(source), PATH, "local")), { retryMs: 5, maxRetryMs: 20 }), new IDBFactory());
    await until(holds(page, source));
    const opened = network.sessions.length;
    network.cut();
    source.write(set("b", 1));
    await sleep(40);
    expect((await rowsOf(page)).map(({ id }) => id)).toEqual(["a"]);
    expect(page.getStatus()).toMatchObject({ connected: false, error: { operation: "pull" } });
    network.online = true;
    await until(holds(page, source));
    expect(network.sessions.slice(opened).map(({ since }) => since)).toEqual([1]);
    expect(page.getStatus().connected).toBe(true);
  });

  it("a server that does not keep the changes, or that started again, gives each row, and a row that is gone leaves the copy", async () => {
    let source = memoryLiveSource({ keep: 2 });
    for (const id of ["a", "b", "c"]) source.write(set(id, 1));
    const client = clientOf(() => source);
    const indexedDB = new IDBFactory();
    const page = openPage(liveQueryRemote(streamStrategy(client, PATH, "local")), indexedDB);
    await until(holds(page, source));
    await page.close();
    open.delete(page);

    // Too old: the source keeps two changes.
    source.write({ type: "delete", id: "a" });
    for (const n of [2, 3, 4]) source.write(set("b", n));
    const old = openPage(liveQueryRemote(streamStrategy(client, PATH, "local")), indexedDB);
    await until(holds(old, source));
    expect((await rowsOf(old)).map(({ id }) => id)).toEqual(["b", "c"]);
    await old.close();
    open.delete(old);

    // Ahead: a new source starts its positions again.
    source = memoryLiveSource();
    source.write(set("z", 9));
    const ahead = openPage(liveQueryRemote(streamStrategy(client, PATH, "local")), indexedDB);
    await until(holds(ahead, source));
  });

  it("a write outside the query does not open a new session", async () => {
    const source = memoryLiveSource({ admits: (values) => values["status"] === "open" });
    source.write(set("a", 1));
    const network = new Network();
    const page = openPage(liveQueryRemote(network.over(streamStrategy(clientOf(source), PATH, "local"))), new IDBFactory());
    await until(holds(page, source));
    source.write(set("x", 1, "done"));
    await sleep(100);
    source.write(set("a", 2));
    await until(holds(page, source));
    expect(network.sessions).toHaveLength(1);
  });

  it("a running session that resets makes the copy read each row again", async () => {
    const row = (id: string, version: number): LiveRow => ({ id, version, values: {} });
    const asked: Array<number | undefined> = [];
    const strategy: LiveStrategy = {
      name: "local",
      async *open(since) {
        asked.push(since);
        if (asked.length === 1) {
          yield { type: "snapshot", position: 4, rows: [row("a", 1), row("b", 4)] };
          yield { type: "caught-up", position: 4 };
          await sleep(20);
          yield { type: "reset", reason: "query-changed" };
          return;
        }
        yield { type: "snapshot", position: 4, rows: [row("b", 4)] };
        yield { type: "caught-up", position: 4 };
        await sleep(10_000);
      },
    };
    const page = openPage(liveQueryRemote(strategy), new IDBFactory());
    await until(async () => (await page.size()) === 2);
    await until(async () => (await page.size()) === 1);
    expect(asked).toEqual([undefined, undefined]);
  });

  it("a reset whose new read fails stays: the next read gives each row again", async () => {
    const row = (id: string, version: number): LiveRow => ({ id, version, values: {} });
    const asked: Array<number | undefined> = [];
    const strategy: LiveStrategy = {
      name: "local",
      async *open(since) {
        asked.push(since);
        if (asked.length === 1) {
          yield { type: "snapshot", position: 4, rows: [row("a", 1), row("b", 4)] };
          yield { type: "caught-up", position: 4 };
          await sleep(20);
          yield { type: "reset", reason: "query-changed" };
          return;
        }
        if (asked.length === 2) throw new Error("The connection is gone");
        if (since === undefined) yield { type: "snapshot", position: 4, rows: [row("b", 4)] };
        yield { type: "caught-up", position: 4 };
        await sleep(10_000);
      },
    };
    const page = openPage(liveQueryRemote(strategy, { retryMs: 5 }), new IDBFactory());
    await until(async () => (await page.size()) === 2);
    await until(() => asked.length === 3);
    await sleep(20);
    expect((await rowsOf(page)).map(({ id }) => id)).toEqual(["b"]);
    expect(asked).toEqual([undefined, undefined, undefined]);
  });

  it("a page that is behind can have the rows of the head for a moment, and only its position tells the end", async () => {
    const source = memoryLiveSource({ admits: (values) => values["status"] === "open" });
    source.write(set("b", 1));
    source.write(set("b", 1, "done"));
    const steps = [0, 1].map(() => {
      let go!: () => void;
      return { done: new Promise<void>((resolve) => (go = resolve)), go };
    });
    const strategy: LiveStrategy = {
      name: "local",
      async *open() {
        yield { type: "snapshot", position: 0, rows: [] };
        yield { type: "caught-up", position: 0 };
        await steps[0]!.done;
        yield { type: "changes", from: 0, position: 1, rows: [{ id: "b", version: 1, values: { n: 1, status: "open" } }], out: [] };
        await steps[1]!.done;
        yield { type: "changes", from: 1, position: 2, rows: [], out: [{ id: "b", version: 2 }] };
        await sleep(10_000);
      },
    };
    const indexedDB = new IDBFactory();
    const page = openPage(liveQueryRemote(strategy), indexedDB);
    let ended = false;
    const end = untilHead(indexedDB, source).then(() => (ended = true));
    await until(() => page.getStatus().lastSync !== undefined);
    expect(await holds(page, source)()).toBe(true);
    await sleep(20);
    expect(ended).toBe(false);
    steps[0]!.go();
    await until(async () => (await page.size()) === 1);
    expect(ended).toBe(false);
    steps[1]!.go();
    await end;
    expect(await rowsOf(page)).toEqual(source.rows());
  });

  it("keeps the name of the log with the position", async () => {
    const asked: unknown[] = [];
    const strategy = {
      name: "local",
      async *open(since: number | undefined, _signal: unknown, log?: string): AsyncGenerator<LiveMessage> {
        asked.push([since, log]);
        yield { type: "snapshot", position: 3, log: "log@1", rows: [] } as LiveMessage;
        yield { type: "caught-up", position: 3 };
      },
    };
    const remote = liveQueryRemote(strategy);
    const { version } = await remote.getChangesSince();
    expect(version).toBe("3@log@1");
    await remote.getChangesSince(version);
    expect(asked).toEqual([[undefined, undefined], [3, "log@1"]]);
  });
});

/** This function gives a remote over fixed sessions, and the count of the sessions. */
function fixed(...sessions: LiveMessage[][]): { readonly remote: LiveQueryRemote; readonly asked: Array<number | undefined> } {
  const asked: Array<number | undefined> = [];
  const strategy: LiveStrategy = {
    name: "local",
    async *open(since) {
      const messages = sessions[Math.min(asked.length, sessions.length - 1)]!;
      asked.push(since);
      yield* messages;
    },
  };
  return { remote: liveQueryRemote(strategy, { retryMs: 100_000 }), asked };
}

describe("the remote of a live query", () => {
  const row = (id: string, version: number): LiveRow => ({ id, version, values: { id } });

  it("reads a snapshot for a read of its own, and reads at the same time share it", async () => {
    const { remote, asked } = fixed([{ type: "snapshot", position: 2, rows: [row("a", 1), row("b", 2)] }, { type: "caught-up", position: 2 }]);
    const [all, ids, one, none, count, some, batch, entries] = await Promise.all([
      remote.getAll(),
      remote.getIds(),
      remote.get("a"),
      remote.has("z"),
      remote.size(),
      remote.find(({ version }) => version > 1),
      remote.getBatch(["b", "z"]),
      remote.getEntries(),
    ]);
    expect(all.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(ids).toEqual(["a", "b"]);
    expect(one).toEqual(row("a", 1));
    expect(none).toBe(false);
    expect(count).toBe(2);
    expect(some).toEqual([row("b", 2)]);
    expect([...batch]).toEqual([["b", row("b", 2)]]);
    expect(entries.map(([id]) => id)).toEqual(["a", "b"]);
    expect(asked).toEqual([undefined]);
  });

  it("gives the changes after a position, with the ids that left", async () => {
    const { remote, asked } = fixed([
      { type: "changes", from: 3, position: 6, rows: [row("a", 5)], out: [{ id: "b", version: 6 }] },
      { type: "caught-up", position: 6 },
    ]);
    expect(await remote.getChangesSince("3")).toEqual({ version: "6", full: false, changed: [["a", row("a", 5)]], deleted: ["b"] });
    expect(asked).toEqual([3]);
  });

  it("reads each row when the server skipped changes, and for a cursor that it cannot read", async () => {
    const snapshot: LiveMessage[] = [{ type: "snapshot", position: 9, rows: [row("a", 9)] }, { type: "caught-up", position: 9 }];
    const skipped = fixed([{ type: "changes", from: 5, position: 9, rows: [row("a", 9)], out: [] }, { type: "caught-up", position: 9 }], snapshot);
    expect(await skipped.remote.getChangesSince("3")).toMatchObject({ version: "9", full: true });
    expect(skipped.asked).toEqual([3, undefined]);
    const unread = fixed(snapshot);
    expect(await unread.remote.getChangesSince("a cursor of another storage")).toMatchObject({ full: true });
    expect(unread.asked).toEqual([undefined]);
  });

  it("refuses each write, and each call after the close", async () => {
    const { remote } = fixed([{ type: "snapshot", position: 0, rows: [] }, { type: "caught-up", position: 0 }]);
    for (const write of [() => remote.set("a", row("a", 1)), () => remote.delete("a"), () => remote.clear(), () => remote.setBatch([]), () => remote.deleteBatch([])]) {
      await expect(write()).rejects.toMatchObject({ code: "LIVE_READ_ONLY", retryable: false });
    }
    await remote.close();
    for (const read of [() => remote.getAll(), () => remote.getChangesSince()]) await expect(read()).rejects.toMatchObject({ code: "LIVE_CLOSED" });
    expect(() => remote.subscribe({ onChanges: () => undefined, onGap: () => undefined })).toThrow(LiveRemoteError);
  });

  it("a session that ends before its caught-up is an error that a later call can cure", async () => {
    const { remote } = fixed([{ type: "snapshot", position: 1, rows: [row("a", 1)] }]);
    await expect(remote.getChangesSince()).rejects.toMatchObject({ code: "LIVE_UNAVAILABLE", retryable: true });
    await expect(remote.getAll()).rejects.toMatchObject({ code: "LIVE_UNAVAILABLE" });
  });

  it("a session with no message for the idle time ends", async () => {
    const strategy: LiveStrategy = { name: "local", open: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }) }) };
    await expect(liveQueryRemote(strategy, { idleMs: 10 }).getChangesSince()).rejects.toThrow("no message for the idle time");
  });

  it("the close ends a read that waits for the server", async () => {
    const signals: AbortSignal[] = [];
    const strategy: LiveStrategy = {
      name: "local",
      open: (_, signal) => {
        signals.push(signal as AbortSignal);
        return { [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("The call stopped")), { once: true })) }) };
      },
    };
    const remote = liveQueryRemote(strategy, { idleMs: 60_000 });
    const read = remote.getAll();
    await sleep(0);
    expect(signals.map(({ aborted }) => aborted)).toEqual([false]);
    await remote.close();
    await expect(read).rejects.toMatchObject({ code: "LIVE_CLOSED" });
    expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
  });

  it("a second stop of an old listener does not end the listener after it", async () => {
    const source = memoryLiveSource();
    source.write(set("a", 1));
    const remote = liveQueryRemote({ name: "local", open: (since, signal) => liveSession(source, { since, signal, beatMs: 1_000 }) });
    const stop = remote.subscribe({ onChanges: () => undefined, onGap: () => undefined });
    stop();
    const pushed: LiveRemoteChanges[] = [];
    remote.subscribe({ onChanges: (changes) => pushed.push(changes), onGap: () => undefined });
    await remote.getChangesSince();
    stop();
    source.write(set("b", 1));
    await until(() => pushed.length === 1);
    expect(pushed[0]!.changed.map(([id]) => id)).toEqual(["b"]);
    await remote.close();
  });

  it("the waits double up to the longest wait, and a listener that stops ends them", async () => {
    let now = 0;
    const waits: number[] = [];
    const timers: Array<() => void> = [];
    const clock = {
      now: () => now,
      after: (ms: number, run: () => void) => {
        if (ms < 1_000) {
          waits.push(ms);
          timers.push(run);
        }
        return () => undefined;
      },
    } as unknown as typeof realClock;
    const strategy: LiveStrategy = {
      name: "local",
      // eslint-disable-next-line require-yield
      async *open() {
        throw new Error("no server");
      },
    };
    const remote = liveQueryRemote(strategy, { retryMs: 100, maxRetryMs: 500, idleMs: 60_000, clock });
    const stop = remote.subscribe({ onChanges: () => undefined, onGap: () => void remote.getChangesSince("1").catch(() => undefined) });
    for (let run = 0; run < 5; run++) {
      await until(() => waits.length === run + 1);
      now += waits[run]!;
      timers[run]!();
    }
    expect(waits.slice(0, 5)).toEqual([100, 200, 400, 500, 500]);
    expect(() => remote.subscribe({ onChanges: () => undefined, onGap: () => undefined })).toThrow("one listener");
    stop();
    await sleep(10);
    const count = waits.length;
    await sleep(20);
    expect(waits).toHaveLength(count);
  });

  it("gives the later messages to the listener, and a second pull at its position opens no session", async () => {
    const source = memoryLiveSource();
    source.write(set("a", 1));
    let sessions = 0;
    const remote = liveQueryRemote({ name: "local", open: (since, signal) => (sessions++, liveSession(source, { since, signal, beatMs: 1_000 })) });
    const pushed: LiveRemoteChanges[] = [];
    remote.subscribe({ onChanges: (changes) => pushed.push(changes), onGap: () => undefined });
    const { version } = await remote.getChangesSince();
    source.write({ type: "delete", id: "a" });
    await until(() => pushed.length === 1);
    expect(pushed[0]).toEqual({ since: version, version: "2", full: false, changed: [], deleted: ["a"] });
    expect(await remote.getChangesSince("2")).toEqual({ version: "2", full: false, changed: [], deleted: [] });
    expect(sessions).toBe(1);
    await remote.close();
  });

  it("a beat after a position that the session did not reach asks for a new read", async () => {
    const strategy: LiveStrategy = {
      name: "local",
      async *open(since) {
        yield { type: "changes", from: since ?? 0, position: 3, rows: [], out: [] };
        yield { type: "caught-up", position: 3 };
        yield { type: "beat", position: 3 };
        yield { type: "beat", position: 5 };
        await sleep(10_000);
      },
    };
    const remote = liveQueryRemote(strategy);
    let gaps = 0;
    remote.subscribe({ onChanges: () => undefined, onGap: () => void gaps++ });
    expect((await remote.getChangesSince("2")).version).toBe("3");
    await sleep(20);
    // The first call comes with the subscription, and the second one with the late beat.
    expect(gaps).toBe(2);
    await remote.close();
  });
});

/** Few ids, so two changes of one id often come close together. */
const writeArb: fc.Arbitrary<LiveSourceWrite> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant("set" as const), id: fc.constantFrom("a", "b", "c"), values: fc.record({ status: fc.constantFrom("open", "done"), n: fc.nat(99) }) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("delete" as const), id: fc.constantFrom("a", "b", "c") }) },
);

/**
 * This function does the writes while a page reads through a link with the faults of the plan of `seed`. The page starts
 * again after half of the writes. At the head of the source, its copy has the rows of the query.
 */
async function endsWithTheRows(writes: readonly LiveSourceWrite[], seed: number, keep: number): Promise<void> {
  const source = memoryLiveSource({ admits: (values) => values["status"] === "open", keep });
  const plan = faultPlanOf(
    faultPlan({ connections: 200, perConnection: 4, kinds: { cut: 2, delay: 1, duplicate: 2, reorder: 3 }, within: { frame: 12 }, directions: ["down"], ranges: { delayMs: [1, 10], delayForMs: [5, 20], reorderCount: [2, 3], reorderHoldMs: [5, 20], duplicateCopies: [1, 2] } }, seed).faults,
  );
  let connection = 0;
  const strategy: LiveStrategy = {
    name: "local",
    async *open(since, signal) {
      const queue: LiveMessage[] = [];
      const link = frameLinkOf({ plan, connection: connection++, clock: realClock, deliver: { up: () => undefined, down: (frame) => queue.push(JSON.parse(new TextDecoder().decode(frame)) as LiveMessage) } });
      signal.addEventListener("abort", () => link.stop(), { once: true });
      void (async () => {
        for await (const message of liveSession(source, { since, signal, beatMs: 20 })) if (!link.send("down", new TextEncoder().encode(JSON.stringify(message)))) return;
      })();
      while (!signal.aborted) {
        const message = queue.shift();
        if (message !== undefined) yield message;
        else if (link.close !== undefined) throw new Error("The link closed");
        else await sleep(1);
      }
    },
  };
  const indexedDB = new IDBFactory();
  let page = openPage(liveQueryRemote(strategy, { retryMs: 2, maxRetryMs: 20, idleMs: 200 }), indexedDB);
  try {
    for (const [index, write] of writes.entries()) {
      source.write(write);
      await sleep(2);
      if (index !== Math.floor(writes.length / 2)) continue;
      await page.close();
      open.delete(page);
      page = openPage(liveQueryRemote(strategy, { retryMs: 2, maxRetryMs: 20, idleMs: 200 }), indexedDB);
    }
    await untilHead(indexedDB, source);
    expect(await rowsOf(page)).toEqual(source.rows());
  } finally {
    await page.close();
    open.delete(page);
  }
}

describe("the saved copy with faults", () => {
  it("ends with the rows of the query after cuts, repeats, a new order and a restart of the page", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(writeArb, { minLength: 8, maxLength: 30 }), fc.nat(), fc.integer({ min: 2, max: 12 }), endsWithTheRows),
      { numRuns: 15 },
    );
  });

  // The query has no row after the write 17 and after the last write. Between them, the row b is in the query.
  it("ends with no row when the last two writes put a row in the query and take it out", async () => {
    const writes: readonly LiveSourceWrite[] = [
      set("a", 48),
      set("a", 78),
      set("a", 31, "done"),
      set("c", 23, "done"),
      set("b", 72),
      set("a", 91),
      set("c", 67),
      set("b", 21),
      set("a", 66),
      { type: "delete", id: "a" },
      set("a", 95),
      { type: "delete", id: "c" },
      set("c", 57),
      set("a", 29, "done"),
      set("b", 36),
      { type: "delete", id: "b" },
      set("c", 51, "done"),
      set("b", 17),
      set("b", 87, "done"),
    ];
    await endsWithTheRows(writes, 130630944, 2);
  });
});
