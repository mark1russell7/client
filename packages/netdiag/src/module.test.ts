/**
 * The tests of the procedures of `@procedures/netdiag`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/netdiag";
import * as tools from "@mark1russell7/netdiag/tools";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { netdiagManifest, netdiagModule, netdiagToolsManifest } from "./module.js";

const registry = createRegistry(netdiagModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["netdiag", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`netdiag: ${name}`), numRuns });

describe("the generated procedures of netdiag", () => {
  it("tells if an address is in a range as the home tells it", async () => {
    const byte = fc.integer({ min: 0, max: 3 });
    const address = fc.tuple(byte, byte).map(([c, d]) => `10.0.${c}.${d}`);
    const answers = new Set<boolean>();
    await fc.assert(
      fc.asyncProperty(address, fc.integer({ min: 20, max: 32 }), address, async (base, bits, other) => {
        const range = home.parseCidr(`${base}/${bits}`);
        expect(await call("parseCidr", { text: `${base}/${bits}` })).toEqual(json(range));
        if (range.tag === "err") return;
        const found = await call<boolean>("cidrContains", { cidr: json(range.value), address: other });
        expect(found).toBe(home.cidrContains(range.value, other));
        answers.add(found);
      }),
      params("cidrContains"),
    );
    expect([...answers].toSorted()).toEqual([false, true]);
  });

  it("gives the delay and the time-out of samples as the home gives them", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 2, maxLength: 20 }), async (samples) => {
        expect(await call("delayMetrics", { delaysMs: samples })).toEqual(json(home.delayMetrics(samples)));
        expect(await call("rtoOf", { samplesMs: samples })).toEqual(json(home.rtoOf(samples)));
      }),
      params("delayMetrics"),
    );
  });

  it("diagnoses the evidence with the catalog that the caller gives", async () => {
    const { catalog: spec, actions, policy } = await call<{ catalog: home.CatalogSpec; actions: home.ActionRule[]; policy: home.ActionPolicy }>("standard", {});
    expect(spec).toEqual(json(home.STANDARD_CATALOG_SPEC));
    const catalog = { spec };
    const evidence = fc.constantFrom(...spec.features).chain((feature) => fc.constantFrom(...feature.values).map((value): home.Evidence => ({ feature: feature.id, value, primary: true, fact: "f1" }) as home.Evidence));
    const causes = new Set<string>();
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(evidence, { selector: ({ feature }) => feature, minLength: 1, maxLength: 4 }), async (items) => {
        const own = home.diagnose(home.STANDARD_CATALOG, items);
        const diagnosis = await call<home.Diagnosis>("diagnose", { catalog, evidence: items });
        expect(diagnosis).toEqual(json(own));
        causes.add(diagnosis.causes[0]!.id);
        expect(await call("chooseAction", { catalog, diagnosis, rules: actions, policy })).toEqual(json(home.chooseAction(home.STANDARD_CATALOG, own, home.STANDARD_ACTIONS)));
      }),
      params("diagnose", 20),
    );
    expect(causes.size).toBeGreaterThan(1);
  });

  it("refuses a catalog with a problem, and names the problem", async () => {
    const spec = { ...json(home.STANDARD_CATALOG_SPEC), features: [{ ...json(home.STANDARD_CATALOG_SPEC.features[0]!), values: ["one"] }] };
    await expect(call("diagnose", { catalog: { spec }, evidence: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining("must have two or more different values") });
  });

  it("gives the command of a tool and reads its output", async () => {
    expect(await call("tools.pingCommand", { platform: "linux", input: { address: "192.0.2.1", count: 3 } })).toEqual(json(tools.pingCommand("linux", { address: "192.0.2.1", count: 3 })));
    expect(await call("tools.toolLicense", { tool: "mtr" })).toEqual(json(tools.toolLicense("mtr")));
    await expect(call("tools.pingCommand", { platform: "linux" })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[netdiagManifest, home], [netdiagToolsManifest, tools]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["netdiag", "parseTarget"];
  const NAME = PATH.join(".");
  const INPUT = { text: SECRET };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(json(home.parseTarget(SECRET)));
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === NAME);
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe(NAME);
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
