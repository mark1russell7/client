// The retention sweep and the redaction: a model of the log with prunes and redactions, and the cases of the design.
import { step, runModel, type Step } from "@mark1russell7/rigor-testkit/model";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeCursor, followStep, type Log } from "./index.js";
import { DAY_MS, SHORT_ENTRY, SITE, doc, idsOf, testLog } from "../test/logs.js";

/** One event of the model: its number, its position, the time of its append and its state. */
interface Row {
  readonly n: number;
  readonly seq: number;
  readonly at: number;
  state: "live" | "redacted" | "removed";
}

interface Model {
  readonly rows: Row[];
}

type System = ReturnType<typeof testLog>;

const present = (model: Model): Row[] => model.rows.filter((row) => row.state !== "removed");
const headOf = (log: Log): number => decodeCursor(log.head())!.position;

const append: fc.Arbitrary<Step<System, Model>> = fc.constant(
  step("append a new event", ({ log, clock }: System, model: Model) => {
    const n = model.rows.length + 1;
    const [result] = log.append([doc(n, { time: clock.now })], SITE);
    expect(result).toMatchObject({ kind: "added", sequence: String(n).padStart(16, "0") });
    model.rows.push({ n, seq: n, at: clock.now, state: "live" });
  }),
);

const later: fc.Arbitrary<Step<System, Model>> = fc.integer({ min: 1, max: 3 }).map((days) =>
  step(`wait ${String(days)} days`, ({ clock }: System) => {
    clock.now += days * DAY_MS;
  }),
);

const sweep: fc.Arbitrary<Step<System, Model>> = fc.option(fc.integer({ min: 1, max: 3 }), { nil: undefined }).map((limit) =>
  step(`sweep with the limit ${String(limit)}`, ({ log, clock }: System, model: Model) => {
    const head = model.rows.length;
    const old = present(model).filter((row) => row.at <= clock.now - DAY_MS && row.seq < head);
    const { records } = log.sweep({ limit });
    for (const row of old.slice(0, limit)) row.state = "removed";
    expect(records.reduce((sum, record) => sum + record.count, 0)).toBe(Math.min(old.length, limit ?? old.length));
  }),
);

const redact: fc.Arbitrary<Step<System, Model>> = fc.nat().map((pick) =>
  step(`redact the event ${String(pick)}`, ({ log, clock }: System, model: Model) => {
    const rows = present(model);
    const row = rows[pick % Math.max(rows.length, 1)];
    if (row === undefined) return;
    const event = doc(row.n, { time: row.at });
    expect(log.redact(event.id, "a test")?.seq).toBe(row.seq);
    row.state = "redacted";
    expect(log.get(event.id)).toBeUndefined();
    expect(log.append([event], SITE)[0]).toMatchObject({ kind: "redacted", sequence: String(row.seq).padStart(16, "0") });
    expect(clock.now).toBeGreaterThanOrEqual(row.at);
  }),
);

const lateCopy: fc.Arbitrary<Step<System, Model>> = fc.nat().map((pick) =>
  step(`append the removed event ${String(pick)} again`, ({ log }: System, model: Model) => {
    const removed = model.rows.filter((row) => row.state === "removed");
    const row = removed[pick % Math.max(removed.length, 1)];
    if (row === undefined) return;
    expect(log.append([doc(row.n, { time: row.at })], SITE)[0]).toMatchObject({ kind: "refused", code: "PRUNED_RANGE" });
  }),
);

describe("the model of the log with prunes and redactions", () => {
  it("keeps the head, gives no position two times and gives no removed event", () => {
    runModel<System, Model>({
      create: () => ({ sut: testLog({ catalog: [SHORT_ENTRY] }), model: { rows: [] } }),
      steps: fc.oneof(append, append, append, later, sweep, redact, lateCopy),
      check: ({ log }, model) => {
        expect(headOf(log)).toBe(model.rows.length);
        expect(idsOf(log)).toEqual(model.rows.filter((row) => row.state === "live").map((row) => doc(row.n, { time: row.at }).id));
      },
      dispose: ({ db }) => db.close(),
      maxSteps: 30,
      numRuns: 60,
    });
  });
});

describe("the retention sweep", () => {
  it("prunes the last rows, then appends after the head", () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    log.append([doc(1), doc(2), doc(3)], SITE);
    clock.now += 2 * DAY_MS;
    expect(log.sweep().records).toMatchObject([{ count: 2, head: 3 }]);
    expect(log.append([doc(4, { time: clock.now })], SITE)[0]).toMatchObject({ kind: "added", sequence: "0000000000000004" });
  });

  it("keeps a type with keep, and keeps no record when nothing is old", () => {
    const kept = testLog();
    kept.log.append([doc(1), doc(2)], SITE);
    kept.clock.now += 1000 * DAY_MS;
    expect(kept.log.sweep().records).toEqual([]);
    const fresh = testLog({ catalog: [SHORT_ENTRY] });
    fresh.log.append([doc(1), doc(2)], SITE);
    fresh.log.sweep();
    expect(fresh.log.prunes()).toEqual([]);
  });

  it("gives the pruned range to a read from before it, and a reset to a live query", () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    const start = log.head();
    log.append([doc(1), doc(2)], SITE);
    clock.now += 2 * DAY_MS;
    log.sweep();
    const request = { topic: { types: ["document.*"] }, cursor: start, readable: "all" as const };
    const page = log.read(request);
    expect(page.tag === "ok" ? page.value.pruned : page.error).toEqual([{ type: "document.changed", through: new Date(clock.now - DAY_MS).toISOString() }]);
    expect(followStep(log, request)).toMatchObject({ kind: "reset", reason: "CURSOR_PRUNED" });
    expect(followStep(log, { ...request, cursor: log.head() })).toMatchObject({ kind: "events" });
    expect(followStep(log, { ...request, topic: { types: ["note.*"] } })).toMatchObject({ kind: "events" });
  });
});

describe("the dead letters of a producer", () => {
  it("keeps the reason of a conflict and of a refusal with no body, and none for the budget", () => {
    const { log } = testLog();
    log.append([doc(1)], SITE);
    log.append([doc(1, { title: "secret text" })], SITE);
    log.append([doc(2)], SITE);
    log.append([{ ...doc(3), type: "no.type" }], SITE);
    const letters = log.deadLetters.list({ kind: "producer" });
    expect(letters.map((letter) => [letter.actor, letter.error.split(":")[0]])).toEqual([
      ["site", "CONFLICT"],
      ["site", "TYPE_UNKNOWN"],
    ]);
    expect(JSON.stringify(letters)).not.toContain("secret text");
    const small = testLog({ dailyBytes: () => 1 });
    expect(small.log.append([doc(1)], SITE)[0]).toMatchObject({ code: "BUDGET" });
    expect(small.log.deadLetters.list()).toEqual([]);
  });
});
