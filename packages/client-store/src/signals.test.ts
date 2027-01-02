/**
 * The telemetry of the sync engine, of the tab coordinator and of the IndexedDB stores. Each test reads the spans, the
 * points and the log records that the package gives to an SDK. No signal holds an id, a value or the message of an error.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { context, metrics, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { assertSpansEnded, captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { ms } from "@procedures/client";
import { fakeClock } from "@mark1russell7/service/testing";
import { IndexedDbQueueStore, IndexedDbStorage, type IdbFactoryLike } from "./indexeddb.js";
import { HybridStorage, type HybridStorageOptions } from "./storage/hybrid.js";
import { MemoryQueueStore } from "./storage/queue.js";
import { MemorySyncStateStore } from "./storage/sync-state.js";
import { TabCoordinator, type TabCoordinatorOptions } from "./storage/tab-coordinator.js";
import { FakeBrowser, FakeTab } from "../test/fake-browser.js";

/** A text of the caller that no signal can hold. Each id, each name and each error of the tests has it. */
const SECRET = "zq-private";

interface Item {
  readonly n: number;
  readonly v: string;
  readonly text: string;
}
const item = (n: number, v: string): Item => ({ n, v, text: SECRET });
const versionOf = (value: unknown): string | undefined => (value as Item).v;
const base: HybridStorageOptions = { mode: "write-back", syncInterval: ms(0), syncOnInit: false, versionOf };
const A = `${SECRET}-a`;
const B = `${SECRET}-b`;

const capture = captureTelemetry();
let unregister: () => void;
/** The sum of each series since the start of the test. The reader of the capture gives only the change since its last read. */
const totals = new Map<string, number>();
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
beforeEach(async () => {
  await capture.reset();
  totals.clear();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});
afterEach(async () => {
  await readMetrics();
  const spans = await capture.spans();
  const signals = [
    ...spans.map((span) => [span.name, span.attributes, span.status, span.events]),
    ...totals.keys(),
    ...(await capture.logRecords()).map((record) => [record.body, record.attributes]),
  ];
  expect(JSON.stringify(signals)).not.toContain(SECRET);
  assertSpansEnded(capture);
});

/** The spans with the start of a name. */
const spansOf = async (start: string) => (await capture.spans()).filter((span) => span.name.startsWith(start));
async function readMetrics(): Promise<void> {
  const add = (key: string, value: number): void => void totals.set(key, (totals.get(key) ?? 0) + value);
  for (const { name, attributes, value } of await capture.metricPoints()) {
    const key = [name, ...Object.values(attributes)].join(" ");
    add(key, typeof value === "number" ? value : value.count);
    if (typeof value !== "number") add(`${key} seconds`, value.sum ?? 0);
  }
}
/** The value of each counter and gauge, or the count of each histogram, by its name and by the values of its attributes. */
async function metricsOf(start: string): Promise<Record<string, number>> {
  await readMetrics();
  return Object.fromEntries([...totals].flatMap(([key, value]) => (key.startsWith(start) && !key.endsWith(" seconds") ? [[key.slice(start.length), value]] : [])));
}
/** The sum of the seconds of one series of a histogram. */
async function secondsOf(series: string): Promise<number | undefined> {
  await readMetrics();
  return totals.get(`${series} seconds`);
}
const logsOf = async () => (await capture.logRecords()).map((record) => [record.severityText, record.body, record.attributes]);

/** A remote that stays open after the close of a storage, and that can be down. */
function remoteOf(data: InMemoryStorage<Item>, down: { value: boolean; code?: string } = { value: false }): CollectionStorage<Item> {
  return new Proxy(data, {
    get(target, property) {
      if (property === "close") return () => Promise.resolve();
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) =>
        down.value ? Promise.reject(Object.assign(new Error(`${SECRET} is down`), { code: down.code ?? "TIMEOUT", retryable: true })) : (value as (...a: unknown[]) => unknown).apply(target, args);
    },
  });
}

describe("the telemetry of the sync engine", () => {
  it("gives a span and a duration for each push, pull and apply, and the apply is a child of its pull", async () => {
    const data = new InMemoryStorage<Item>();
    await data.set(A, item(1, "1"));
    const hybrid = new HybridStorage<Item>(remoteOf(data), base);
    await hybrid.set(B, item(2, "L"));
    await hybrid.sync();
    await hybrid.close();

    const spans = await spansOf("store.sync.");
    expect(spans.map((span) => span.name)).toEqual(["store.sync.push", "store.sync.apply", "store.sync.pull"]);
    const [push, apply, pull] = spans;
    expect(push).toMatchObject({ kind: SpanKind.INTERNAL, attributes: { "procedure.store.sync.operation": "push", "procedure.store.sync.sent": 1 } });
    expect(apply?.attributes).toMatchObject({ "procedure.store.sync.changed": 2, "procedure.store.sync.deleted": 0 });
    expect(apply?.parentSpanContext?.spanId).toBe(pull?.spanContext().spanId);
    expect(await metricsOf("procedure.store.sync.duration")).toEqual({ " push": 1, " apply": 1, " pull": 1 });
  });

  it("an empty queue gives no span at its timer", async () => {
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>()), base);
    await hybrid.syncToRemote();
    await hybrid.close();
    expect(await capture.spans()).toEqual([]);
  });

  it("a remote that stays away gives a failed span for each try, and one log record", async () => {
    const down = { value: true };
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>(), down), base);
    for (let at = 0; at < 3; at++) await expect(hybrid.syncFromRemote()).rejects.toThrow("down");
    const failed = ["WARN", "The sync of a storage failed, and it tries again", { "procedure.store.sync.operation": "pull", "error.type": "TIMEOUT" }];
    expect(await logsOf()).toEqual([failed]);
    const pulls = await spansOf("store.sync.pull");
    expect(pulls).toHaveLength(3);
    for (const pull of pulls) {
      expect(pull.status).toEqual({ code: SpanStatusCode.ERROR });
      expect(pull.attributes["error.type"]).toBe("TIMEOUT");
    }
    // A failure after a success is a new failure
    down.value = false;
    await hybrid.syncFromRemote();
    down.value = true;
    await expect(hybrid.syncFromRemote()).rejects.toThrow("down");
    expect(await logsOf()).toEqual([failed, failed]);
    await hybrid.close();
  });

  it("two types of error that come in turn give one log record each", async () => {
    const down = { value: true, code: "TIMEOUT" };
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>(), down), base);
    for (let at = 0; at < 6; at++) {
      down.code = at % 2 === 0 ? "TIMEOUT" : "UNAVAILABLE";
      await expect(hybrid.syncFromRemote()).rejects.toThrow("down");
    }
    expect((await capture.logRecords()).map((record) => record.attributes["error.type"])).toEqual(["TIMEOUT", "UNAVAILABLE"]);
    await hybrid.close();
  });

  it("a meter provider that comes after the last change of the queue gets the depth at the next sync", async () => {
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>(), { value: true }), base);
    await hybrid.set(A, item(1, "1"));
    const late = captureTelemetry();
    metrics.disable();
    metrics.setGlobalMeterProvider(late.meterProvider);
    try {
      await hybrid.syncToRemote().catch(() => undefined);
      const points = await late.metricPoints();
      expect(points.filter((point) => point.name === "procedure.store.queue.depth").map((point) => point.value)).toEqual([1]);
      expect(points.map((point) => point.name)).toContain("procedure.store.tab.outbox.depth");
    } finally {
      metrics.disable();
      metrics.setGlobalMeterProvider(capture.meterProvider);
      await late.shutdown();
    }
    await hybrid.close();
  });

  it("a failed load of the queue is a log record of severity ERROR", async () => {
    const queueStore = new MemoryQueueStore();
    queueStore.load = () => Promise.reject(new Error(SECRET));
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>()), { ...base, queueStore });
    await expect(hybrid.whenQueued()).rejects.toThrow();
    const [record] = await capture.logRecords();
    expect(record).toMatchObject({ severityText: "ERROR", attributes: { "procedure.store.sync.operation": "load" } });
    await hybrid.close();
  });

  it("counts the conflicts and the dropped writes, and a dropped write is a log record with its reason", async () => {
    const data = new InMemoryStorage<Item>();
    await data.set(A, item(1, "1"));
    const hybrid = new HybridStorage<Item>(remoteOf(data), { ...base, conflictResolution: "remote" });
    await hybrid.syncFromRemote();
    await hybrid.set(A, item(2, "L"));
    await data.set(A, item(3, "2"));
    await hybrid.syncFromRemote();
    const metrics = await metricsOf("procedure.store.sync.");
    expect(metrics).toMatchObject({ conflicts: 1, "dropped conflict pull": 1 });
    expect(await logsOf()).toEqual([["WARN", "The sync dropped a local write", { "procedure.store.sync.reason": "conflict", "procedure.store.sync.operation": "pull" }]]);
    await hybrid.close();
  });

  it("a write that the remote refuses is not a sent write", async () => {
    const data = new InMemoryStorage<Item>();
    const remote = remoteOf(data);
    const refusing = new Proxy(remote, {
      get: (target, property) =>
        property === "set" ? (id: string, value: Item) => (id === A ? Promise.reject(Object.assign(new Error(SECRET), { code: "VALIDATION_ERROR" })) : data.set(id, value)) : (Reflect.get(target, property) as unknown),
    });
    const hybrid = new HybridStorage<Item>(refusing, { ...base, isRefusal: () => true });
    await hybrid.set(A, item(1, "1"));
    await hybrid.set(B, item(2, "1"));
    await hybrid.syncToRemote();
    expect(await data.getIds()).toEqual([B]);
    expect((await spansOf("store.sync.push"))[0]?.attributes).toMatchObject({ "procedure.store.sync.sent": 1, "procedure.store.sync.refused": 1 });
    await hybrid.close();
  });

  it("the gauge has the depth of a loaded queue before the first operation", async () => {
    const queueStore = new MemoryQueueStore();
    const first = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>()), { ...base, mode: "local-only", queueStore });
    await first.set(A, item(1, "1"));
    await first.close();
    const second = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>()), { ...base, mode: "local-only", queueStore });
    await second.whenQueued();
    expect(await metricsOf("procedure.store.queue.")).toEqual({ depth: 1 });
    await second.close();
  });

  it("a sync state store that stays broken gives one log record, also when the queue store works", async () => {
    const syncState = new MemorySyncStateStore();
    syncState.write = () => Promise.reject(new Error(SECRET));
    const hybrid = new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>()), { ...base, syncState });
    for (let at = 0; at < 4; at++) {
      await hybrid.set(`${A}-${at}`, item(at, "1"));
      await hybrid.sync();
    }
    await hybrid.close();
    expect((await capture.logRecords()).map((record) => record.attributes["procedure.store.sync.operation"])).toEqual(["state"]);
  });

  it("counts the overlaps of a merge", async () => {
    const data = new InMemoryStorage<Item>();
    await data.set(A, item(1, "1"));
    const hybrid = new HybridStorage<Item>(remoteOf(data), {
      ...base,
      conflictResolution: "merge",
      mergeFn: (local, _remote, _base, { overlap }) => {
        overlap(["n"]);
        return local;
      },
    });
    await hybrid.syncFromRemote();
    await hybrid.set(A, item(2, "L"));
    await data.set(A, item(3, "2"));
    await hybrid.syncFromRemote();
    expect(await metricsOf("procedure.store.sync.")).toMatchObject({ conflicts: 1, overlaps: 1 });
    await hybrid.close();
  });

  it("the gauge of the queue is the sum over the open storages", async () => {
    const down = { value: true };
    const open = (): HybridStorage<Item> => new HybridStorage<Item>(remoteOf(new InMemoryStorage<Item>(), down), { ...base, mode: "local-only" });
    const first = open();
    const second = open();
    await first.set(A, item(1, "1"));
    await first.set(B, item(1, "1"));
    await second.set(A, item(1, "1"));
    const depth = async (): Promise<number | undefined> => (await metricsOf("procedure.store.queue."))["depth"];
    expect(await depth()).toBe(3);
    await first.close();
    expect(await depth()).toBe(1);
    await second.close();
    expect(await depth()).toBe(0);
  });
});

/** A tab of an app with its own copy. */
function openTab(browser: FakeBrowser, options: Partial<TabCoordinatorOptions<Item>> = {}) {
  const tab = new FakeTab(browser);
  const local = new InMemoryStorage<Item>();
  const errors: unknown[] = [];
  const coordinator = new TabCoordinator<Item>({
    name: SECRET,
    local,
    copy: "tab",
    remote: () => remoteOf(new InMemoryStorage<Item>()),
    hybrid: { mode: "write-back", syncInterval: ms(0) },
    locks: tab.locks,
    channel: tab.channel,
    random: () => 0,
    onError: (error) => void errors.push(error),
    ...options,
  });
  return { tab, local, coordinator, errors };
}

describe("the telemetry of the tab coordinator", () => {
  it("counts the elections, and gives the time without a leader in the leader and in a follower", async () => {
    const clock = fakeClock();
    const browser = new FakeBrowser();
    browser.paused = true;
    const first = openTab(browser, { clock });
    const second = openTab(browser, { clock });
    await clock.advance(4000);
    browser.resume();
    await vi.waitFor(() => expect(first.coordinator.role).toBe("leader"));
    await vi.waitFor(async () => expect(await metricsOf("procedure.store.tab.")).toEqual(expect.objectContaining({ "elections leader": 1, "leaderless.duration leader": 1, "leaderless.duration follower": 1 })));
    expect(await secondsOf("procedure.store.tab.leaderless.duration leader")).toBe(4);
    expect(await secondsOf("procedure.store.tab.leaderless.duration follower")).toBe(4);

    // The leader dies, and the follower takes its place
    browser.kill(first.tab);
    await vi.waitFor(() => expect(second.coordinator.role).toBe("leader"));
    expect(await metricsOf("procedure.store.tab.")).toMatchObject({ "elections leader": 2, "leaderless.duration leader": 2 });
    expect(await logsOf()).toEqual(Array.from({ length: 2 }, () => ["INFO", "The tab runs the sync", { "procedure.store.tab.role": "leader" }]));
    await second.coordinator.close();
    await first.coordinator.close();
  });

  it("counts a failed setup, logs its error, and measures the time until the next try leads", async () => {
    const clock = fakeClock();
    let failures = 1;
    const { coordinator, errors } = openTab(new FakeBrowser(), {
      clock,
      remote: () => {
        if (failures-- > 0) throw Object.assign(new Error(SECRET), { code: "NO_REMOTE" });
        return remoteOf(new InMemoryStorage<Item>());
      },
    });
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    expect(await metricsOf("procedure.store.tab.failed")).toEqual({ "_setups NO_REMOTE": 1 });
    expect(await logsOf()).toEqual([["WARN", "The coordinator of the tabs had an error", { "error.type": "NO_REMOTE" }]]);
    await vi.waitFor(async () => {
      await clock.advance(60_000);
      expect(coordinator.role).toBe("leader");
    });
    expect(await secondsOf("procedure.store.tab.leaderless.duration leader")).toBeGreaterThan(0);
    await coordinator.close();
  });

  it("the single mode is an election too", async () => {
    const { coordinator } = openTab(new FakeBrowser(), { locks: null });
    expect(await metricsOf("procedure.store.tab.elections")).toEqual({ " single": 1 });
    await coordinator.close();
  });

  it("a single mode whose setup fails is an election only when its sync starts", async () => {
    const clock = fakeClock();
    let failures = 1;
    const { coordinator } = openTab(new FakeBrowser(), {
      locks: null,
      clock,
      remote: () => {
        if (failures-- > 0) throw new Error(SECRET);
        return remoteOf(new InMemoryStorage<Item>());
      },
    });
    expect(Object.keys(await metricsOf("procedure.store.tab.")).sort()).toEqual(["failed_setups Error", "outbox.depth"]);
    await vi.waitFor(async () => {
      await clock.advance(1000);
      expect(coordinator.role).toBe("single");
    });
    expect(await metricsOf("procedure.store.tab.")).toMatchObject({ "elections single": 1, "leaderless.duration single": 1 });
    expect(await secondsOf("procedure.store.tab.leaderless.duration single")).toBeGreaterThan(0);
    await coordinator.close();
  });

  it("the gauge of the outbox has the batches that no leader acknowledged", async () => {
    const browser = new FakeBrowser();
    browser.paused = true;
    const first = openTab(browser);
    const second = openTab(browser);
    await first.local.set(A, item(1, "1"));
    await second.local.set(B, item(1, "1"));
    const depth = async (): Promise<number | undefined> => (await metricsOf("procedure.store.tab.outbox."))["depth"];
    expect(await depth()).toBe(2);
    browser.resume();
    await vi.waitFor(async () => expect(await depth()).toBe(0));
    await second.coordinator.close();
    await first.coordinator.close();
  });

  it("counts a late change of another tab that a newer write replaced", async () => {
    const browser = new FakeBrowser();
    browser.paused = true;
    const first = openTab(browser);
    const second = openTab(browser);
    browser.held = [];
    const time = vi.spyOn(Date, "now");
    time.mockReturnValue(1000);
    await first.local.set(A, item(1, "1"));
    time.mockReturnValue(2000);
    await second.local.set(A, item(2, "2"));
    time.mockRestore();
    browser.deliverHeld();
    await vi.waitFor(async () => expect(await metricsOf("procedure.store.tab.older")).toEqual({ _changes: 1 }));
    expect(await logsOf()).toContainEqual(["INFO", "The tab dropped late changes of another tab: a newer write replaces them", { "procedure.store.tab.changes": 1 }]);
    await second.coordinator.close();
    await first.coordinator.close();
  });
});

/** A factory of fake databases that gives each open database to the test. */
function openedDatabases(): { factory: IdbFactoryLike; databases: Array<{ onclose?: ((event: unknown) => void) | null; close(): void }> } {
  const indexedDB = new IDBFactory();
  const databases: Array<{ onclose?: ((event: unknown) => void) | null; close(): void }> = [];
  const factory = {
    open(name: string, version?: number) {
      const request = indexedDB.open(name, version);
      request.addEventListener("success", () => void databases.push(request.result as never));
      return request;
    },
  } as unknown as IdbFactoryLike;
  return { factory, databases };
}

describe("the telemetry of the IndexedDB stores", () => {
  it("gives a client span and a duration for each transaction", async () => {
    const storage = new IndexedDbStorage<Item>(SECRET, { indexedDB: new IDBFactory() as unknown as IdbFactoryLike });
    await storage.set(A, item(1, "1"));
    await storage.get(A);
    await storage.close();
    const spans = await spansOf("indexeddb");
    expect(spans.map((span) => [span.name, span.kind, span.attributes])).toEqual([
      ["indexeddb readwrite", SpanKind.CLIENT, { "db.system.name": "indexeddb", "db.operation.name": "readwrite" }],
      ["indexeddb readonly", SpanKind.CLIENT, { "db.system.name": "indexeddb", "db.operation.name": "readonly" }],
    ]);
    expect(await metricsOf("db.client.operation.duration")).toEqual({ " indexeddb readwrite": 1, " indexeddb readonly": 1 });
    expect(await logsOf()).toEqual([]);
  });

  it("a precondition that refuses is a failed span, and not a failure of the database in the log", async () => {
    const storage = new IndexedDbStorage<Item>(SECRET, { indexedDB: new IDBFactory() as unknown as IdbFactoryLike, versionOf });
    await storage.set(A, item(1, "1"));
    await expect(storage.set(A, item(2, "2"), { expectedVersion: null })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await storage.close();
    expect((await spansOf("indexeddb")).at(-1)?.attributes["error.type"]).toBe("VERSION_CONFLICT");
    expect(await logsOf()).toEqual([]);
  });

  it("a database that does not open is one log record", async () => {
    const broken = { open: () => { throw new Error(SECRET); } } as unknown as IdbFactoryLike;
    const store = new IndexedDbQueueStore(SECRET, { indexedDB: broken });
    await expect(store.load()).rejects.toThrow();
    expect(await logsOf()).toEqual([["WARN", "IndexedDB could not open a database", { "error.type": "Error" }]]);
    await store.close();
  });

  it("a connection that the browser closes is a log record, and the next operation opens the database again", async () => {
    const { factory, databases } = openedDatabases();
    const storage = new IndexedDbStorage<Item>(SECRET, { indexedDB: factory });
    await storage.set(A, item(1, "1"));
    databases[0]!.close();
    databases[0]!.onclose?.({});
    expect(await storage.get(A)).toEqual(item(1, "1"));
    expect(databases).toHaveLength(2);
    expect(await logsOf()).toEqual([["WARN", "The connection to an IndexedDB database closed: the next operation opens it again", { "procedure.store.indexeddb.reason": "browser" }]]);
    await storage.close();
  });

  it("a connection that closes for the upgrade of another tab is a log record", async () => {
    const indexedDB = new IDBFactory();
    const storage = new IndexedDbStorage<Item>(SECRET, { indexedDB: indexedDB as unknown as IdbFactoryLike });
    await storage.set(A, item(1, "1"));
    await new Promise<void>((resolve, reject) => {
      const upgrade = indexedDB.open(SECRET, 99);
      upgrade.onerror = () => reject(new Error("no upgrade"));
      upgrade.onsuccess = () => {
        upgrade.result.close();
        resolve();
      };
    });
    expect(await logsOf()).toEqual([["WARN", "The connection to an IndexedDB database closed: the next operation opens it again", { "procedure.store.indexeddb.reason": "version-change" }]]);
    await storage.close();
  });

  it("a transaction that the database refuses is a log record", async () => {
    const { factory, databases } = openedDatabases();
    const storage = new IndexedDbStorage<Item>(SECRET, { indexedDB: factory });
    await storage.set(A, item(1, "1"));
    databases[0]!.close();
    await expect(storage.get(A)).rejects.toThrow();
    expect(await logsOf()).toEqual([["WARN", "An IndexedDB transaction failed", { "error.type": "InvalidStateError" }]]);
    await storage.close();
  });
});
