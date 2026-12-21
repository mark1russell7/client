// The log on two hosts at its edges: the fence, the copy after a cut, the state next to the rows, and a failover over
// HTTP with the fault plans of rigor-chaos. The conformance suite has the random runs.
import type { DatabaseSync } from "node:sqlite";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { openDatabase } from "@mark1russell7/sqlite";
import { Client, createRegistry, defineModule, invokePath, outputValue, pathToMethod } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { afterEach, describe, expect, it } from "vitest";
import {
  REPLICA_BATCH,
  ReplicaError,
  encodeCursor,
  openLog,
  openReplica,
  openReplicatedLog,
  replicaLoop,
  type EventBackend,
  type EventEnvelope,
  type EventTypeEntry,
  type Replica,
  type ReplicaAnswer,
  type ReplicaBatch,
  type ReplicatedLog,
} from "./index.js";
import { replicaPort, replicaProcedures } from "./procedures.js";
import { serve } from "../test/host.js";
import { DAY_MS, SITE, START, doc } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

const LOG = "the-log";
const WAITS: EventTypeEntry = { ...ENTRY, options: { durability: { option: "replica" } } as never };
const SHORT: EventTypeEntry = { ...ENTRY, options: { durability: { option: "replica" }, retention: { option: "age", params: { days: 1 } } } as never };
const ALL = { topic: { types: ["*"] }, readable: "all" as const, limit: 1000 };

const file = (): DatabaseSync => {
  const db = openDatabase(":memory:");
  stops.push(() => db.close());
  return db;
};

const ids = async (log: EventBackend): Promise<string[]> => {
  const page = await log.read(ALL);
  if (page.tag === "err") throw new Error("the log does not know the cursor");
  return page.value.events.map((event) => event.id);
};

interface Pair {
  readonly log: ReplicatedLog;
  readonly replica: Replica;
  readonly clock: { now: number };
  /** The next answers of the way to the replica: `true` loses the batch, and `"after"` loses only the answer. */
  readonly cuts: (boolean | "after")[];
  readonly dbs: { readonly primary: DatabaseSync; readonly replica: DatabaseSync };
  /** This function promotes the replica and opens it as the primary, with an empty replica of its own. */
  failover(): ReplicatedLog;
}

function pair(entry: EventTypeEntry = WAITS): Pair {
  const clock = { now: START };
  const shared = { catalog: [entry], now: () => clock.now };
  const dbs = { primary: file(), replica: file() };
  const replica = openReplica({ db: dbs.replica, ...shared }, LOG);
  const cuts: (boolean | "after")[] = [];
  const port = {
    apply: async (batch: ReplicaBatch): Promise<ReplicaAnswer> => {
      const cut = cuts.shift();
      if (cut === true) throw new Error("a cut");
      const answer = await replica.apply(structuredClone(batch));
      if (cut === "after") throw new Error("a cut");
      return answer;
    },
  };
  return {
    log: openReplicatedLog({ db: dbs.primary, ...shared, newLogId: () => LOG, replica: port }),
    replica,
    clock,
    cuts,
    dbs,
    failover() {
      replica.promote();
      return openReplicatedLog({ db: dbs.replica, ...shared, replica: openReplica({ db: file(), ...shared }, LOG) });
    },
  };
}

describe("an append with the durability replica", () => {
  it("answers only when the replica has the event, and gives a duplicate at the second send", async () => {
    const { log, replica, cuts } = pair();
    await log.append([doc(1)], SITE);
    expect(replica.position()).toBe(1);
    cuts.push(true);
    const error = await Promise.resolve(log.append([doc(2)], SITE)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ReplicaError);
    expect(error).toMatchObject({ code: "REPLICA_UNAVAILABLE", retryable: true, cause: { message: "a cut" } });
    expect(replica.position()).toBe(1);
    // The event is in the file of the primary, and no reader sees it.
    expect(await log.get(doc(2).id)).toBeDefined();
    cuts.push(true);
    expect(await ids(log)).toEqual([doc(1).id]);
    await expect(log.ship()).rejects.toThrow(/gave no answer/u);
    expect((await log.append([doc(2)], SITE))[0]).toMatchObject({ kind: "duplicate" });
    expect(replica.position()).toBe(2);
    expect(await ids(log)).toEqual([doc(1).id, doc(2).id]);
  });

  it("goes on after an answer that a cut lost", async () => {
    const { log, replica, cuts } = pair();
    await log.append([doc(1)], SITE);
    cuts.push("after");
    await expect(log.append([doc(2)], SITE)).rejects.toThrow(/gave no answer/u);
    expect(replica.position()).toBe(2);
    expect((await log.append([doc(2), doc(3)], SITE)).map((one) => one.kind)).toEqual(["duplicate", "added"]);
    expect(replica.position()).toBe(3);
  });

  it("ends when the replica has the last event and only its answer is lost", async () => {
    const { log, cuts } = pair();
    await log.append([doc(1)], SITE);
    cuts.push("after");
    await expect(log.append([doc(2)], SITE)).rejects.toMatchObject({ code: "REPLICA_UNAVAILABLE" });
    expect((await log.append([doc(2)], SITE))[0]).toMatchObject({ kind: "duplicate" });
    expect(log.shipped()).toBe(2);
    expect(await ids(log)).toEqual([doc(1).id, doc(2).id]);
  });

  it("does not wait for a type of a lower durability, and a loop sends its events after a cut", async () => {
    const { log, replica, cuts } = pair(ENTRY);
    const timer = fakeClock();
    const sender = replicaLoop(log, { clock: timer });
    cuts.push(true);
    expect((await log.append([doc(1)], SITE))[0]).toMatchObject({ kind: "added" });
    expect([replica.position(), log.shipped()]).toEqual([0, 0]);
    sender.start();
    await timer.advance(5_000);
    await sender.stop();
    expect(replica.position()).toBe(1);
    expect(log.shipped()).toBe(1);
  });

  it("sends a long log in batches of a limited count and size", async () => {
    const { log, replica, dbs } = pair(ENTRY);
    const text = "x".repeat(60_000);
    for (let n = 1; n <= 20; n += 1) await log.append([doc(n, { title: text })], SITE);
    for (let n = 21; n <= 620; n += 100) await log.append(Array.from({ length: 100 }, (_, index) => doc(n + index)), SITE);
    await log.ship();
    const copy = openReplica({ db: file(), catalog: [ENTRY], now: () => START }, LOG);
    const late: number[] = [];
    // The first batch of a new primary object asks for the position of an empty replica.
    const again = openReplicatedLog({ db: dbs.primary, catalog: [ENTRY], now: () => START, replica: { apply: (batch) => (late.push(batch.rows.length), copy.apply(batch)) } });
    await again.ship();
    expect(copy.position()).toBe(replica.position());
    expect(Math.max(...late)).toBe(REPLICA_BATCH);
    expect(late[1]).toBeLessThan(20);
  });
});

describe("the fence between two primaries", () => {
  it("refuses the old primary after a promote, before and after it learns of it", async () => {
    const { log, replica, failover } = pair();
    await log.append([doc(1)], SITE);
    expect([log.epoch, replica.epoch()]).toEqual([1, 1]);
    const next = failover();
    expect(next.epoch).toBe(2);
    expect((await next.append([doc(2)], SITE))[0]).toMatchObject({ kind: "added", sequence: "0000000000000002" });
    await expect(log.append([doc(3)], SITE)).rejects.toMatchObject({ code: "FENCED", retryable: false });
    await expect(log.append([doc(4)], SITE)).rejects.toMatchObject({ code: "FENCED" });
    expect(await ids(next)).toEqual([doc(1).id, doc(2).id]);
    expect(await log.get(doc(4).id)).toBeUndefined();
  });

  it("refuses a replica with other events, another log or fewer rows than the prune left", async () => {
    const { log, dbs } = pair();
    await log.append([doc(1), doc(2)], SITE);
    const shared = { catalog: [WAITS], now: () => START };
    const against = (replica: Replica): ReplicatedLog => openReplicatedLog({ db: dbs.primary, ...shared, replica });
    const other = pair();
    await other.log.append([doc(1), doc(9)], SITE);
    await expect(against(other.replica).ship()).rejects.toMatchObject({ code: "REPLICA_DIVERGED", retryable: false });
    await other.log.append([doc(10)], SITE);
    await expect(against(other.replica).ship()).rejects.toThrow(/up to the position 3/u);
    expect(() => openReplica({ db: dbs.replica, ...shared }, "another-log")).toThrow(/another log/u);
    const foreign = openReplica({ db: file(), ...shared }, "another-log");
    await expect(against(foreign).ship()).rejects.toMatchObject({ code: "REPLICA_DIVERGED" });

    const swept = pair(SHORT);
    await swept.log.append([doc(1), doc(2)], SITE);
    swept.clock.now += 2 * DAY_MS;
    await swept.log.sweep();
    const late = openReplicatedLog({ db: swept.dbs.primary, catalog: [SHORT], now: () => swept.clock.now, replica: openReplica({ db: file(), catalog: [SHORT], now: () => swept.clock.now }, LOG) });
    await expect(late.ship()).rejects.toThrow(/A prune removed the position 1/u);
  });

  it("throws for a row with an event that the replica has", async () => {
    const kept: ReplicaBatch[] = [];
    const replica = openReplica({ db: file(), catalog: [WAITS], now: () => START }, LOG);
    const log = openReplicatedLog({ db: file(), catalog: [WAITS], now: () => START, newLogId: () => LOG, replica: { apply: (batch) => (kept.push(batch), replica.apply(batch)) } });
    await log.append([doc(1)], SITE);
    const { rows, ...rest } = kept.find((batch) => batch.rows.length === 1)!;
    expect(() => replica.apply({ ...rest, after: 1, afterId: doc(1).id, rows: [{ ...rows[0]!, seq: 2 }] })).toThrow(/cannot keep the position 2: duplicate/u);
    expect(replica.position()).toBe(1);
  });

  it("throws for a row that does not fit its position", () => {
    const replica = openReplica({ db: file(), catalog: [WAITS], now: () => START }, LOG);
    const batch = (seq: number): ReplicaBatch => ({ log: LOG, epoch: 1, after: 0, rows: [{ seq, stub: { id: "e1-1", type: ENTRY.type, at: new Date(START).toISOString() } }], changes: [] });
    expect(() => replica.apply(batch(7))).toThrow(/cannot keep the position 7: added/u);
    expect(replica.position()).toBe(0);
    expect(replica.apply(batch(1))).toEqual({ kind: "applied", position: 1 });
    expect(() => replica.apply({ ...batch(2), after: 1, afterId: "e1-1" })).toThrow(/cannot keep the position 2: redacted/u);
    expect(replica.apply({ ...batch(1), after: 1, afterId: "e1-1", epoch: 4, rows: [] })).toEqual({ kind: "applied", position: 1 });
    expect(replica.epoch()).toBe(4);
  });
});

describe("the state next to the rows after a failover", () => {
  it("has the dead letters, the positions, the redactions and the drops of the primary", async () => {
    const { log, dbs, failover, clock } = pair({ ...ENTRY, options: { durability: { option: "replica" }, retention: { option: "archive", params: { days: 1 } } } as never });
    await log.append([doc(1), doc(2), doc(3), doc(4)], SITE);
    const cursor = encodeCursor({ log: LOG, position: 2 });
    expect(log.ack("indexer", encodeCursor({ log: LOG, position: 1 }))).toMatchObject({ tag: "ok" });
    expect(log.ack("indexer", cursor)).toMatchObject({ tag: "ok" });
    expect(log.ack("indexer", "x")).toMatchObject({ tag: "err" });
    for (const n of [1, 2, 3]) await log.deadLetters.add("consumer", "indexer", { id: doc(n).id, error: `failure ${String(n)}`, tries: n });
    expect(await log.deadLetters.requestRetry("indexer", doc(2).id)).toBe(true);
    expect(await log.deadLetters.requestRetry("indexer", "none")).toBe(false);
    expect(await log.deadLetters.remove("consumer", "indexer", doc(3).id)).toBe(true);
    expect(await log.redact(doc(4).id, "a test")).toMatchObject({ seq: 4 });
    expect(await log.redact("none", "a test")).toBeUndefined();
    const letters = await log.deadLetters.list();

    clock.now += 2 * DAY_MS;
    const [batch] = log.archivable();
    expect(batch!.events).toHaveLength(3);
    expect(await log.dropArchived(batch!)).toMatchObject({ count: 3 });

    const next = failover();
    const strip = (list: readonly object[]): object[] => list.map((one) => ({ ...one, firstAt: "", lastAt: "" }));
    expect(strip(await next.deadLetters.list())).toEqual(strip(letters));
    expect(letters.map((one) => [one.id, one.tries, one.retry])).toEqual([[doc(1).id, 1, false], [doc(2).id, 2, true]]);
    expect(await next.position("indexer")).toMatchObject({ position: 2 });
    expect(await next.positions()).toHaveLength(1);
    expect((dbs.replica.prepare("SELECT count(*) AS n FROM events").get() as { n: number }).n).toBe(1);
    expect(await next.get(doc(4).id)).toBeUndefined();
  });

  it("goes to a new replica too, so a second failover keeps it", async () => {
    const { log, failover, dbs } = pair();
    await log.append(Array.from({ length: 4 }, (_, index) => doc(index + 1)), SITE);
    // More dead letters than one batch of changes has.
    for (let n = 0; n < REPLICA_BATCH + 20; n += 1) await log.deadLetters.add("consumer", "indexer", { id: `e${String(n)}`, error: "x" });
    // An ack does not wait for the replica, so this call sends it.
    log.ack("indexer", encodeCursor({ log: LOG, position: 3 }));
    await log.ship();
    const second = failover();
    await second.ship();
    const third = file();
    const replica = openReplica({ db: third, catalog: [WAITS], now: () => START }, LOG);
    // The new replica has an old dead letter, which the primary removed before.
    openLog({ db: third, catalog: [ENTRY], now: () => START }).deadLetters.add("consumer", "indexer", { id: "old", error: "x" });
    await openReplicatedLog({ db: dbs.replica, catalog: [WAITS], now: () => START, replica }).ship();
    replica.promote();
    const last = openReplicatedLog({ db: third, catalog: [WAITS], now: () => START, replica: openReplica({ db: file(), catalog: [WAITS], now: () => START }, LOG) });
    const letters = await last.deadLetters.list({ limit: 5_000 });
    expect([letters.length, letters.some((one) => one.id === "old")]).toEqual([REPLICA_BATCH + 20, false]);
    expect(await last.position("indexer")).toMatchObject({ position: 3 });
  });

  it("gives the position of a consumer only when the replica has the rows", async () => {
    const { log, dbs } = pair(ENTRY);
    for (let n = 1; n <= 900; n += 100) await log.append(Array.from({ length: 100 }, (_, index) => doc(n + index)), SITE);
    log.ack("indexer", encodeCursor({ log: LOG, position: 890 }));
    const copy = file();
    const shared = { catalog: [ENTRY], now: () => START };
    await openReplicatedLog({ db: dbs.primary, ...shared, replica: openReplica({ db: copy, ...shared }, LOG) }).ship();
    expect(openLog({ db: copy, ...shared }).position("indexer")).toMatchObject({ position: 890 });
  });

  it("copies a redacted event with no body, and sends a change again after a cut", async () => {
    const { log, replica, cuts, dbs } = pair(ENTRY);
    cuts.push(true);
    await log.append([doc(1, { title: "secret text" })], SITE);
    cuts.push(true);
    await expect(log.redact(doc(1).id, "a test")).rejects.toMatchObject({ code: "REPLICA_UNAVAILABLE" });
    cuts.splice(0);
    await log.ship();
    expect(replica.position()).toBe(1);
    expect(JSON.stringify(dbs.replica.prepare("SELECT * FROM events").all())).not.toContain("secret text");
    expect(await ids(log)).toEqual([]);
  });

  it("gives the head that the replica has, and an error for an unknown cursor", async () => {
    const { log, replica } = pair(ENTRY);
    expect(await log.head()).toBe(encodeCursor({ log: LOG, position: 0 }));
    await log.append([doc(1)], SITE);
    await log.ship();
    expect(await log.head()).toBe(encodeCursor({ log: LOG, position: 1 }));
    expect((await log.read({ ...ALL, cursor: "x" })).tag).toBe("err");
    expect(replica.sweep().records).toEqual([]);
  });
});

describe("an answer that is not complete", () => {
  // A transport can give the text of a reply that a cut made too short.
  it.each([undefined, "", '{"kind":"app', {}, { kind: "applied" }, { kind: "applied", position: "1" }, { kind: "behind", position: -1 }, { kind: "fenced" }, { kind: "other", position: 1 }])(
    "%j is no answer, and the same events go again",
    async (broken) => {
      const shared = { catalog: [WAITS], now: () => START };
      const replica = openReplica({ db: file(), ...shared }, LOG);
      const answers: unknown[] = [broken];
      const log = openReplicatedLog({
        db: file(),
        ...shared,
        newLogId: () => LOG,
        replica: { apply: async (batch) => (answers.length > 0 ? (answers.pop() as ReplicaAnswer) : replica.apply(batch)) },
      });
      await expect(log.append([doc(1)], SITE)).rejects.toMatchObject({ code: "REPLICA_UNAVAILABLE", retryable: true });
      expect(await log.append([doc(1)], SITE)).toMatchObject([{ kind: "duplicate" }]);
      expect(replica.position()).toBe(1);
    },
  );
});

describe("the replica behind its procedures", () => {
  it("serves the replica only to an administrator", async () => {
    const replica = openReplica({ db: file(), catalog: [WAITS], now: () => START }, LOG);
    const registry = createRegistry(defineModule("@procedures/eventlog", replicaProcedures({ replica, callerOf: () => ({ readable: "all" }) })));
    for (const [name, input] of [["position", {}], ["promote", {}], ["apply", { log: LOG, epoch: 1, after: 0, rows: [], changes: [] }]] as const) {
      await expect(invokePath(["eventlog", "replica", name], input, { registry }).then((output) => outputValue(output as never)), name).rejects.toThrow(/cannot use the replica/u);
    }
  });

  it.each([1, 2, 3])("loses no accepted event in a failover, with cuts between the hosts (seed %i)", async (seed) => {
    const shared = { catalog: [WAITS], now: () => START };
    const copy = file();
    const replica = openReplica({ db: copy, ...shared }, LOG);
    const web = await serve(replicaProcedures({ replica, callerOf: () => ({ readable: "all", admin: true }) }));
    stops.push(() => web.stop());
    const plan = faultPlan({ connections: 60, perConnection: 2, kinds: { delay: 1, cut: 3, reset: 3, split: 2, duplicate: 1 }, within: { frame: 4 } }, seed);
    const proxy = await startFaultProxy({ target: { port: web.port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const clientOf = (port: number): Client => new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(port)}/api` }));
    const log = openReplicatedLog({ db: file(), ...shared, newLogId: () => LOG, replica: replicaPort(clientOf(proxy.port), { timeoutMs: 500 }) });

    const accepted: string[] = [];
    let failures = 0;
    const send = async (to: EventBackend, event: EventEnvelope): Promise<void> => {
      for (let tries = 0; tries < 100; tries += 1) {
        try {
          const [result] = await to.append([event], SITE);
          if (result!.kind === "added" || result!.kind === "duplicate") accepted.push(event.id);
          return;
        } catch (error) {
          if (!(error instanceof ReplicaError) || !error.retryable) throw error;
          failures += 1;
        }
      }
      throw new Error("the send did not end");
    };
    for (let n = 1; n <= 15; n += 1) await send(log, doc(n));
    expect(failures).toBeGreaterThan(0);

    const direct = clientOf(web.port);
    expect(await direct.call(pathToMethod(["eventlog", "replica", "position"]), {})).toEqual({ position: 15, epoch: 1 });
    expect(await direct.call(pathToMethod(["eventlog", "replica", "promote"]), {})).toEqual({ epoch: 2 });
    const next = openReplicatedLog({ db: copy, ...shared, replica: openReplica({ db: file(), ...shared }, LOG) });
    await send(next, doc(16));
    await expect(send(log, doc(17))).rejects.toMatchObject({ code: "FENCED" });
    expect(await ids(next)).toEqual(accepted);
    expect(accepted).toHaveLength(16);
  }, 30_000);
});
