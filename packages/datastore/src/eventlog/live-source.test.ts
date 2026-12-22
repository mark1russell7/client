/**
 * The tests of a live query over the durable log: the resume after a restart of the host, the resets, the access rule of
 * the reader, the waits and the telemetry.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, LocalTransport, pathToMethod, type Clock } from "@procedures/client";
import { buildEvent, createDoorbell, documentChangedEntry, documentChangedFact, openLog, type Doorbell, type JsonValue, type Log } from "@procedures/eventlog";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { applyLiveMessage, emptyLiveState, liveOpening, liveQueryProcedures, liveRows, liveSince, streamStrategy, type LiveMessage, type LiveState } from "../contract/live/index.js";
import { eventLogLiveSource, type EventLogLiveSourceOptions } from "./index.js";

const DAY_MS = 86_400_000;
const START = Date.parse("2026-12-19T09:00:00.000Z");
const ENTRY = documentChangedEntry({ producers: [{ id: "site", sources: ["/example/site"] }], started: "2026-12-19", retention: { maxAgeDays: 1 } });

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function makes a new folder for the file of a log. The test removes it at its end. */
function folder(): string {
  const path = mkdtempSync(join(tmpdir(), "datastore-eventlog-"));
  stops.push(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

/** One stored row: its table, its id, its workspace and its cells. */
interface Stored {
  readonly table: string;
  readonly id: string;
  readonly workspace: string;
  readonly values: Readonly<Record<string, JsonValue>>;
}

/** The rows of a store that stays when the host starts again. */
type Rows = Map<string, Stored>;

interface Host {
  readonly log: Log;
  readonly doorbell: Doorbell;
  readonly time: { now: number };
  /** This function writes a row, or removes it with `null`, and appends the event. */
  write(id: string, values: Readonly<Record<string, JsonValue>> | null, place?: { readonly table?: string; readonly workspace?: string }): void;
  source(options?: Partial<EventLogLiveSourceOptions>): ReturnType<typeof eventLogLiveSource>;
  close(): void;
}

/** This function starts a host over the file of a log and the rows of a store. */
function start(file = ":memory:", rows: Rows = new Map(), time = { now: START }, ring = true): Host {
  const db = openDatabase(file);
  const doorbell = createDoorbell();
  const log = openLog({ db, catalog: [ENTRY], now: () => time.now, ...(ring ? { onAppend: doorbell.ring } : {}) });
  let open = true;
  const close = (): void => {
    if (open) db.close();
    open = false;
  };
  stops.push(close);
  return {
    log,
    doorbell,
    time,
    write(id, values, { table = "asks", workspace = "alpha" } = {}) {
      time.now += 1000;
      const key = `${table}/${id}`;
      const before = rows.get(key)?.values;
      if (values === null) rows.delete(key);
      else rows.set(key, { table, id, workspace, values });
      const fact = documentChangedFact({ table, id, before, ...(values === null ? {} : { after: values }) }, { source: "/example/site", workspace, time: new Date(time.now).toISOString() });
      const event = buildEvent(ENTRY, fact);
      if (event.tag === "err") throw new Error(JSON.stringify(event.error));
      expect(log.append([event.value], { producer: "site", authtype: "service", authid: "site" }).map(({ kind }) => kind)).toEqual(["added"]);
    },
    source(options = {}) {
      const readable = options.readable ?? "all";
      const seen = (row: Stored | undefined): row is Stored => row !== undefined && row.table === "asks" && row.values["status"] === "open" && (readable === "all" || readable.includes(row.workspace));
      return eventLogLiveSource({
        log,
        doorbell,
        table: "asks",
        readable,
        rows: () => [...rows.values()].filter(seen).map((row) => [row.id, row.values] as const),
        row: (id) => {
          const row = rows.get(`asks/${id}`);
          return seen(row) ? row.values : undefined;
        },
        ...options,
      });
    },
    close,
  };
}

/** This function applies messages to a reader. */
function apply(state: LiveState, messages: readonly LiveMessage[]): LiveState {
  for (const message of messages) applyLiveMessage(state, message);
  return state;
}

const typesOf = (messages: readonly LiveMessage[]): string[] => messages.map(({ type }) => type);

describe("a live query over the durable log", () => {
  it("resumes after a restart of the host with only the second change, not a snapshot", async () => {
    const file = join(folder(), "events.db");
    const rows: Rows = new Map();
    let host = start(file, rows);
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => host.source() })) registry.register(procedure);
    const strategy = streamStrategy(new Client(new LocalTransport({ registry })), ["asks", "live"], "local");

    /** This function reads one session up to its `caught-up`. */
    const session = async (state: LiveState): Promise<LiveMessage[]> => {
      const messages: LiveMessage[] = [];
      const end = new AbortController();
      for await (const message of strategy.open(liveSince(state), end.signal, state.log)) {
        messages.push(message);
        if (message.type === "caught-up") break;
      }
      end.abort();
      apply(state, messages);
      return messages;
    };

    const reader = emptyLiveState();
    host.write("a1", { status: "open", title: "One" });
    expect(typesOf(await session(reader))).toEqual(["snapshot", "caught-up"]);

    host.close();
    host = start(file, rows, host.time);
    host.write("a2", { status: "open", title: "Two" });

    expect(await session(reader)).toEqual([
      { type: "changes", from: 1, position: 2, rows: [{ id: "a2", version: 2, values: { status: "open", title: "Two" } }], out: [] },
      { type: "caught-up", position: 2 },
    ]);
    expect(liveRows(reader).map(({ id }) => id)).toEqual(["a1", "a2"]);
  });

  it("gives a reset for a position of a lost log, also when the new log is longer", () => {
    const old = start();
    old.write("a1", { status: "open" });
    const reader = apply(emptyLiveState(), liveOpening(old.source(), undefined));

    const fresh = start();
    for (const id of ["b1", "b2", "b3"]) fresh.write(id, { status: "open" });
    const messages = liveOpening(fresh.source(), liveSince(reader), reader.log);
    expect(messages[0]).toEqual({ type: "reset", reason: "ahead" });
    expect(liveRows(apply(reader, messages)).map(({ id }) => id)).toEqual(["b1", "b2", "b3"]);
    expect(reader.log).toBe(fresh.log.id);
  });

  it("gives a reset for a position after the head, before a prune, and too many events back", () => {
    const host = start();
    host.write("a1", { status: "open" });
    host.write("a2", { status: "open" });
    host.write("a3", { status: "open" });
    expect(host.source().changesSince(9)).toEqual({ ok: false, reason: "ahead" });
    expect(host.source({ maxEvents: 2 }).changesSince(0)).toEqual({ ok: false, reason: "too-old" });
    expect(host.source({ maxEvents: 2 }).changesSince(1).ok).toBe(true);

    host.time.now += 2 * DAY_MS;
    host.log.sweep();
    expect(host.source().changesSince(0)).toEqual({ ok: false, reason: "too-old" });
    expect(host.source().changesSince(3)).toEqual({ ok: true, changes: { type: "changes", from: 3, position: 3, rows: [], out: [] } });
  });

  it("gives a guest no row and no id of another workspace", () => {
    const host = start();
    host.write("a1", { status: "open" });
    host.write("hidden-row", { status: "open", note: "private" }, { workspace: "beta" });
    const guest = host.source({ readable: ["alpha"] });
    expect(JSON.stringify([liveOpening(guest, undefined), liveOpening(guest, 0)])).not.toMatch(/hidden|private|beta/u);
    // The position moves over the event that the guest cannot read.
    expect(liveOpening(guest, 1)).toEqual([{ type: "changes", from: 1, position: 2, rows: [], out: [] }, { type: "caught-up", position: 2 }]);
    expect(liveOpening(host.source(), 1)[0]).toMatchObject({ rows: [{ id: "hidden-row" }] });
  });

  it("takes out a row that the query does not admit, and a removed row", () => {
    const host = start();
    host.write("a1", { status: "open" });
    host.write("a2", { status: "open" });
    host.write("a1", { status: "done" });
    host.write("a2", null);
    host.write("x1", { status: "open" }, { table: "asks-old" });
    expect(host.source().changesSince(2)).toEqual({
      ok: true,
      changes: { type: "changes", from: 2, position: 5, rows: [], out: [{ id: "a1", version: 3 }, { id: "a2", version: 4 }] },
    });
  });

  it("ends each reader with the rows of the query, for each order of writes, restarts and lost logs", () => {
    const step = fc.oneof(
      { weight: 5, arbitrary: fc.record({ kind: fc.constant("write" as const), id: fc.constantFrom("a", "b", "c"), status: fc.constantFrom("open", "done", null), n: fc.nat(9), table: fc.constantFrom("asks", "asks", "other") }) },
      { weight: 2, arbitrary: fc.constant({ kind: "session" as const }) },
      { weight: 1, arbitrary: fc.constant({ kind: "lose" as const }) },
    );
    fc.assert(
      fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
        const rows: Rows = new Map();
        let host = start(":memory:", rows);
        const reader = emptyLiveState();
        const session = (): void => void apply(reader, liveOpening(host.source(), liveSince(reader), reader.log));
        for (const one of steps) {
          if (one.kind === "session") session();
          else if (one.kind === "lose") {
            host.close();
            host = start(":memory:", rows, host.time);
          } else host.write(one.id, one.status === null ? null : { status: one.status, n: one.n }, { table: one.table });
        }
        session();
        const want = [...rows.values()].filter(({ table, values }) => table === "asks" && values["status"] === "open").map(({ id, values }) => [id, values]);
        expect(liveRows(reader).map(({ id, values }) => [id, values])).toEqual(want.sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
        host.close();
      }),
      { numRuns: 60, seed: 1222 },
    );
  });

  it("refuses a head that is not a cursor", () => {
    const host = start();
    expect(() => host.source({ log: { id: "x", head: () => "?", read: host.log.read } }).head()).toThrow("not a cursor");
  });
});

describe("the wait of a live query over the log", () => {
  const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  it("ends at the ring of an append, and at once for an earlier append", async () => {
    const host = start();
    const clock = fakeClock();
    const source = host.source({ clock: clock as Clock });
    const waiting = source.wait(0, 60_000);
    await turn();
    host.write("a1", { status: "open" });
    expect(await waiting).toBe(true);
    expect(await source.wait(0, 60_000)).toBe(true);
  });

  it("finds an append with no ring after the backstop time", async () => {
    const host = start(":memory:", new Map(), { now: START }, false);
    const clock = fakeClock();
    const waiting = host.source({ clock: clock as Clock, backstopMs: 100 }).wait(0, 60_000);
    await turn();
    host.write("a1", { status: "open" });
    await clock.advance(100);
    expect(await waiting).toBe(true);
  });

  it("ends with false at the time limit and at the abort", async () => {
    const host = start();
    const clock = fakeClock();
    const source = host.source({ clock: clock as Clock, backstopMs: 100 });
    const limited = source.wait(0, 150);
    await turn();
    await clock.advance(100);
    await turn();
    await clock.advance(50);
    expect(await limited).toBe(false);

    const end = new AbortController();
    const stopped = source.wait(0, 60_000, end.signal);
    await turn();
    end.abort();
    expect(await stopped).toBe(false);
  });
});

describe("the telemetry of a live query over the log", () => {
  it("puts the span of the log read under the span of the live read, with no id and no value", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      context.disable();
      await capture.shutdown();
    });
    const host = start();
    host.write("secret7f3a", { status: "open", note: "secret7f3a" });
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => host.source() })) registry.register(procedure);
    await new Client(new LocalTransport({ registry })).call(pathToMethod(["asks", "live", "read"]), { since: 0, log: host.log.id });

    const spans = await capture.spans();
    const follow = spans.find(({ name }) => name === "eventlog.follow");
    const read = spans.find((span) => span.spanContext().spanId === follow?.parentSpanContext?.spanId);
    expect(read?.name).toContain("asks.live.read");
    expect(JSON.stringify(spans.map(({ name, attributes, events }) => ({ name, attributes, events })))).not.toContain("secret7f3a");
  });
});
