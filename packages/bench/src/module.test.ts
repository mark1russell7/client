/**
 * The tests of `@procedures/bench`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/rigor-bench";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { benchManifest, benchModule } from "./module.js";

const registry = createRegistry(benchModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["bench", name], input, { registry }), ["bench", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-bench-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/bench", () => {
  /** Paired times of `cases` cases with six rounds each: the candidate takes `factor` times the time of the baseline. */
  const pairs = (cases: number, factor: number, step = 0.01): home.PairedTime[] =>
    Array.from({ length: cases * 6 }, (_, index) => {
      const round = index % 6;
      const a = 10 + index * step;
      return { case: `case-${Math.floor(index / 6)}`, round, first: round % 2 === 0 ? "a" : "b", a, b: a * factor };
    });

  it("gives the same value as the function of the home", async () => {
    const [candidate, aa] = [pairs(6, 1.3), pairs(6, 1.001)];
    const verdict = home.timeVerdict(candidate, aa);
    expect(verdict.outcome).toBe("slower");
    expect(await call("timeVerdict", { candidate, aa })).toEqual(asJson(verdict));
    const cases = [{ case: "one", outcome: "beyond" }, { case: "two", outcome: "within" }] satisfies home.GateCaseOutcome[];
    expect(home.gateOf(cases).blocks).toEqual(["one"]);
    expect(await call("gateOf", { cases })).toEqual(asJson(home.gateOf(cases)));
    expect(await call("isNoRead", { outcome: "cannot decide" })).toBe(home.isNoRead("cannot decide"));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 8 }), fc.double({ min: 0.5, max: 2, noNaN: true }), fc.double({ min: 0, max: 0.1, noNaN: true }), async (cases, factor, step) => {
        const records = pairs(cases, factor, step);
        expect(await call("balanceOrders", { records })).toEqual(asJson(home.balanceOrders(records)));
        expect(await call("caseRatios", { records })).toEqual(asJson(home.caseRatios(records)));
      }),
      { seed: seedOf("bench: generated inputs"), numRuns: 100 },
    );
  });

  it("writes the record of a gate, and reads the accepted holds of a folder", async () => {
    const input = { gate: "speed", at: "2026-01-02T03:04:05.000Z", cases: [{ case: "one", outcome: "within", value: 1, limit: 1.1 }] } satisfies home.GateRecordInput;
    const record = await call<home.GateRecord>("gateRecord", { input });
    expect(record).toEqual(asJson(home.gateRecord(input)));
    const file = await call<string>("writeGateRecord", { record, dir: folder });
    expect(file).toBe(join(folder, home.gateRecordFile("speed")));
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(record);
    writeFileSync(join(folder, "broken.json"), "{");
    expect(await call("readHoldAcceptances", { dir: folder })).toEqual(asJson(home.readHoldAcceptances(folder)));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = benchModule.procedures.filter(({ path }) => path.length === 2).filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual(["writeGateLine"]);
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["gateOf", { cases: [{ case: "one" }] }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(benchManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...benchManifest.procedures, ...benchManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 105 procedures, 3 exemptions", () => {
    expect(benchManifest.procedures).toHaveLength(105);
    expect(benchManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "controlFactor",
      "gateLineCli",
      "pairedChild",
    ]);
    for (const procedure of benchManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["bench"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { gate: SECRET };
  const PATH = ["bench", "gateRecordFile"];
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await client.call<unknown, unknown>(pathToMethod(PATH), INPUT);
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "bench.gateRecordFile");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("bench.gateRecordFile");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
