/**
 * The tests of the event type `telemetry.threshold.crossed`. They examine the rule, the line of a crossing, the state of the alerts,
 * the fact in a real log, and the procedures.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { openDatabase } from "@mark1russell7/sqlite";
import { createRegistry, defineModule, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildEvent, decodeCatalogEntry, openLog } from "./index.js";
import { thresholdProcedures } from "./procedures.js";
import {
  THRESHOLD_CROSSED,
  alertState,
  crossingLine,
  crossingLineOf,
  parseThresholdRule,
  thresholdCrossedEntry,
  thresholdCrossedFact,
  type AlertCrossing,
  type CrossingLine,
  type ThresholdRule,
} from "./threshold.js";
import { SITE } from "../test/logs.js";
import { valueOf } from "../test/samples.js";

const RULE: ThresholdRule = { enabled: true, procedure: "sink.slo", hysteresis: 0.1, workspace: "tools", workspaces: { shop: "sales" } };
const TRACE = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const TIME = "2026-12-25T08:00:00.000Z";
const SOURCE = "/example/site";
const ENTRY = thresholdCrossedEntry({ producers: [{ id: "site", sources: [SOURCE] }], started: "2026-12-25" });

const crossing = (over: Partial<AlertCrossing> = {}): AlertCrossing => ({
  query: { slo: "page-latency", service: "docs", alert: "fast" },
  direction: "up",
  timeMs: Date.parse(TIME),
  value: 15,
  threshold: 14.4,
  clearBelow: 12.96,
  long: { name: "1h", burn: 15 },
  short: { name: "5m", burn: 20 },
  sample: { objective: 0.99, spent: 0.4 },
  ...over,
});
const lineOf = (over: Partial<AlertCrossing> = {}): CrossingLine => crossingLine(crossing(over), RULE, TRACE);

describe("the rule", () => {
  it("passes with no problem, with a comment and with a stop", () => {
    expect(parseThresholdRule(RULE)).toEqual({ value: RULE, problems: [] });
    expect(parseThresholdRule({ ...RULE, $comment: "a text", enabled: false, hysteresis: 0 })).toEqual({ value: { ...RULE, enabled: false, hysteresis: 0 }, problems: [] });
  });

  it.each([
    [{ enabled: "yes" }, "enabled is not true or false"],
    [{ procedure: "sink.logs" }, "procedure is not sink.slo"],
    [{ hysteresis: 1 }, "hysteresis is not a number from 0 to less than 1"],
    [{ hysteresis: Number.NaN }, "hysteresis is not a number from 0 to less than 1"],
    [{ hysteresis: "0" }, "hysteresis is not a number from 0 to less than 1"],
    [{ workspace: "A Space" }, "workspace is not the id of a workspace"],
    [{ workspaces: { shop: 3 } }, "workspaces does not give the id of a workspace for each service"],
    [{ workspaces: ["sales"] }, "workspaces does not give the id of a workspace for each service"],
    [{ workspaces: null }, "workspaces does not give the id of a workspace for each service"],
    [{ threshold: 2 }, "the field threshold is unknown"],
  ])("refuses the change %j", (change, problem) => {
    expect(parseThresholdRule({ ...RULE, ...change })).toEqual({ value: null, problems: [problem] });
  });

  it("refuses a document that is not a record", () => {
    for (const document of [[], null, "x"]) expect(parseThresholdRule(document)).toEqual({ value: null, problems: ["the rule is not a record"] });
  });
});

describe("the line of a crossing", () => {
  it("holds its evidence, its workspace and the trace of the pass, and reads back as the same line", () => {
    const line = lineOf();
    expect(line).toEqual({
      at: TIME,
      query: "slo-page-latency",
      service: "docs",
      alert: "fast",
      state: "firing",
      value: 15,
      threshold: 14.4,
      clearBelow: 12.96,
      window: "1h",
      windowBurn: 15,
      shortWindow: "5m",
      shortBurn: 20,
      objective: 0.99,
      spent: 0.4,
      workspace: "tools",
      traceparent: TRACE,
    });
    expect(crossingLineOf(JSON.parse(JSON.stringify(line)))).toEqual(line);
  });

  it("takes the workspace of the service, but not the name of a member of each object", () => {
    expect(lineOf({ query: { slo: "a", service: "shop", alert: "slow" } }).workspace).toBe("sales");
    expect(lineOf({ query: { slo: "a", service: "constructor", alert: "slow" } }).workspace).toBe("tools");
  });

  it("refuses a value that is not a crossing", () => {
    for (const change of [{ at: "" }, { value: "15" }, { state: "on" }, { query: "page-latency" }, { threshold: null }, { spent: "all" }, { spent: undefined }]) {
      expect(crossingLineOf({ ...lineOf(), ...change }), JSON.stringify(change)).toBeNull();
    }
    for (const value of [null, [], "x"]) expect(crossingLineOf(value)).toBeNull();
  });
});

describe("the state of the alerts", () => {
  it("is the state of the last line of each alert, for any lines with a cut line between them", () => {
    const one = fc.record({ slo: fc.constantFrom("a", "b", "__proto__"), alert: fc.constantFrom("fast", "slow"), direction: fc.constantFrom("up" as const, "down" as const) });
    fc.assert(
      fc.property(fc.array(one, { maxLength: 12 }), fc.nat(12), (list, cut) => {
        const rows = list.map(({ slo, alert, direction }) => JSON.stringify(lineOf({ query: { slo, service: "s", alert }, direction })));
        rows.splice(Math.min(cut, rows.length), 0, '{"at":"2026');
        const last = new Map(list.map(({ slo, alert, direction }) => [`${slo}/${alert}`, direction === "up"]));
        expect(alertState(`${rows.join("\n")}\n`)).toEqual({ state: Object.fromEntries(last), bad: 1 });
      }),
      { seed: seedOf("eventlog/threshold/state"), numRuns: 100 },
    );
  });

  it("is empty for an empty log, and counts a line of JSON that is not a crossing", () => {
    expect(alertState("")).toEqual({ state: {}, bad: 0 });
    expect(alertState('{"state":"firing"}\n\n')).toEqual({ state: {}, bad: 1 });
  });
});

describe("the event of a crossing", () => {
  it("goes into a log that examines the data against the schema, one time for each state", async () => {
    expect(valueOf(decodeCatalogEntry(JSON.parse(JSON.stringify(ENTRY))))).toMatchObject({ type: THRESHOLD_CROSSED, owner: "observability", retention: "keep" });
    const log = openLog({ db: openDatabase(":memory:"), catalog: [ENTRY], now: () => Date.parse(TIME) });
    const events = (["up", "down", "up"] as const).map((direction) => valueOf(buildEvent(ENTRY, thresholdCrossedFact(lineOf({ direction }), { source: SOURCE })!)));
    const results = await log.append(events, SITE);
    expect(results.map((one) => one.kind)).toEqual(["added", "added", "duplicate"]);
    expect(events[0]).toMatchObject({ subject: "telemetry/slo-page-latency/fast", workspace: "tools", time: TIME, traceparent: TRACE, data: { state: "firing" } });
    for (const name of ["traceparent", "workspace", "at"]) expect(events[0]!.data).not.toHaveProperty(name);
  });

  it("holds no other field of a line, so a note in the log does not go into an event", () => {
    expect(thresholdCrossedFact({ ...lineOf(), note: "private" }, { source: SOURCE })!.data).not.toHaveProperty("note");
  });

  it("has no trace for a pass with no trace and for a context with a wrong form", () => {
    for (const traceparent of [null, "00-short"]) expect(thresholdCrossedFact({ ...lineOf(), traceparent }, { source: SOURCE })).not.toHaveProperty("traceparent");
    expect(thresholdCrossedFact({ ...lineOf(), at: "yesterday" }, { source: SOURCE })).toBeNull();
    expect(thresholdCrossedFact(undefined, { source: SOURCE })).toBeNull();
  });

  it("takes the owner, the scope and the retention of a host", () => {
    const entry = thresholdCrossedEntry({ producers: ENTRY.producers, started: "2026-12-25", owner: "ops", scope: { rule: "public" }, retention: { maxAgeDays: 30 } });
    expect(entry).toMatchObject({ owner: "ops", scope: { rule: "public" }, retention: { maxAgeDays: 30 } });
  });
});

describe("the procedures eventlog.threshold.*", () => {
  const registry = createRegistry(defineModule("@procedures/eventlog", thresholdProcedures()));
  const call = async <T>(name: string, input: unknown): Promise<T> =>
    outputValue((await invokePath(["eventlog", "threshold", name], input, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] })) as never) as Promise<T>;

  it("go from the crossings to the facts, each with a span that holds no evidence", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      expect(await call("check", { rule: { ...RULE, enabled: 1 } })).toEqual({ value: null, problems: ["enabled is not true or false"] });
      const { lines } = await call<{ lines: CrossingLine[] }>("lines", { rule: RULE, crossings: [crossing()], traceparent: TRACE });
      expect(lines).toEqual([lineOf()]);
      expect((await call<{ lines: CrossingLine[] }>("lines", { rule: RULE, crossings: [crossing()] })).lines[0]!.traceparent).toBeNull();
      expect(await call("state", { text: JSON.stringify(lines[0]) })).toEqual({ state: { "page-latency/fast": true }, bad: 0 });
      expect(await call("facts", { lines: [lines[0], "x"], source: SOURCE })).toEqual({ facts: [thresholdCrossedFact(lines[0], { source: SOURCE }), null] });
      const spans = await capture.spans();
      expect(new Set(spans.map((span) => span.name))).toEqual(new Set(["check", "lines", "state", "facts"].map((name) => `eventlog.threshold.${name}`)));
      expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain("page-latency");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("refuse the crossings with a bad rule", async () => {
    await expect(call("lines", { rule: {}, crossings: [] })).rejects.toThrow(/The rule has a problem: enabled is not true or false/u);
  });
});
