/**
 * The tests of the generated procedures of `@procedures/stack-setup`. Each procedure gives the value
 * of the function of the home. The property test compares the two on seeded layers. The telemetry
 * tests hold the client span and the server span of a call.
 */

import * as home from "@mark1russell7/stack-setup";
import * as homeSchema from "@mark1russell7/stack-setup/schema";
import { SAMPLE_STACK } from "@mark1russell7/system-stack";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { stackSetupManifest, stackSetupModule, stackSetupSchemaManifest } from "./module.js";

const registry = createRegistry(stackSetupModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["stack", "setup", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

const LAYER = home.SAMPLE_SETUP;
const STACK = SAMPLE_STACK;
const HOST = "cloud-host";

/** The sample layer with the faults of a generated case: some steps are not there, the order is different, and a part can have a wrong name. */
const layers = fc.record({ reverse: fc.boolean(), steps: fc.tuple(fc.nat(4), fc.nat(3)), wrongPart: fc.boolean() }).map(({ reverse, steps, wrongPart }): home.SetupLayer => {
  const profiles = LAYER.profiles.map((profile, index) => ({
    ...profile,
    part: wrongPart && index === 0 ? "no-part" : profile.part,
    steps: profile.steps.slice(0, steps[index]),
  }));
  return { ...LAYER, profiles: reverse ? profiles.reverse() : profiles };
});

describe("the generated procedures of @mark1russell7/stack-setup", () => {
  it("gives the script, the faults and the order of the home", async () => {
    const script = await call<home.SetupScript>("setupScript", { layer: LAYER, stack: STACK, host: HOST });
    expect(script.ok).toBe(true);
    expect(script).toEqual(home.setupScript(LAYER, STACK, HOST));
    expect(await call("checkSetup", { layer: LAYER, stack: STACK })).toEqual(home.checkSetup(LAYER, STACK));
    // The layer has the program first, and the program needs its host
    const order = await call<{ profiles: { name: string }[] }>("profileOrder", { layer: LAYER, stack: STACK, host: HOST });
    expect(order.profiles.map(({ name }) => name)).toEqual(["base", "program"]);
  });

  it("gives the faults of the gate and no script for a layer with an error", async () => {
    const wrong = { ...LAYER, profiles: LAYER.profiles.map((profile) => ({ ...profile, part: "no-part" })) };
    const script = await call<home.SetupScript>("setupScript", { layer: wrong, stack: STACK, host: HOST });
    expect(script.ok).toBe(false);
    const faults = await call<home.SetupFault[]>("checkSetup", { layer: wrong, stack: STACK });
    expect(faults.map(({ code }) => code)).toContain("setup-part");
    expect(await call("hasSetupError", { faults })).toBe(true);
  });

  it("gives the value of the home for generated layers", async () => {
    let scripts = 0;
    await fc.assert(
      fc.asyncProperty(layers, async (layer) => {
        const script = await call<home.SetupScript>("setupScript", { layer, stack: STACK, host: HOST });
        if (script.ok) scripts++;
        expect(script).toEqual(home.setupScript(layer, STACK, HOST));
        expect(await call("checkSetup", { layer, stack: STACK })).toEqual(home.checkSetup(layer, STACK));
        expect(await call("profileOrder", { layer, stack: STACK, host: HOST })).toEqual(home.profileOrder(layer, STACK, HOST));
      }),
      { seed: seedOf("stack-setup: generated layers"), numRuns: 60 },
    );
    // The cases have layers with a script and layers with faults
    expect(scripts).toBeGreaterThan(5);
    expect(scripts).toBeLessThan(55);
  });

  it("reads a record that came from outside, and names each fault of its form", async () => {
    expect(await call("schema.parseSetup", { input: JSON.parse(JSON.stringify(LAYER)) })).toEqual({ ok: true, layer: LAYER });
    const wrong = { ...LAYER, profiles: [{ ...LAYER.profiles[0], steps: [{ kind: "nothing", id: "a" }] }] };
    const parse = await call<{ ok: boolean; errors: string[] }>("schema.parseSetup", { input: wrong });
    expect(parse).toEqual(homeSchema.parseSetup(wrong));
    expect(parse.errors.join("\n")).toContain("profiles.0.steps.0");
  });

  it("refuses an input that does not match the schema", async () => {
    await expect(call("setupScript", { layer: LAYER, stack: STACK })).rejects.toThrow();
    await expect(call("checkSetup", { layer: { schema: "setup/2", profiles: [] }, stack: STACK })).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" ? [name] : [])).sort();
    for (const [manifest, entry] of [[stackSetupManifest, home], [stackSetupSchemaManifest, homeSchema]] as const) {
      expect(manifest.procedures.map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      expect(manifest.exempt).toEqual([]);
      for (const procedure of manifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    }
    expect(stackSetupModule.procedures).toHaveLength(29);
  });
});

describe("the telemetry of a call", () => {
  /** The value of a sensitive variable in the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["stack", "setup", "installAnswer"];
  const NAME = PATH.join(".");
  const INPUT = { layer: LAYER, host: HOST, values: { ALERTS_TOKEN: SECRET } };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(home.installAnswer(LAYER, HOST, INPUT.values));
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
