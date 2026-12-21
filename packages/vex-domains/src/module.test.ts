/**
 * The tests of the generated procedures of `@procedures/vex-domains`: the root entry of
 * `@mark1russell7/vex-domains`. The procedure gives the value of the function of the home. The
 * property test compares the two on generated documents. Its seed comes from `rigor-generators`, so
 * each run checks the same cases. The telemetry test holds the span of a call.
 */

import * as home from "@mark1russell7/vex-domains";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vexDomainsManifest, vexDomainsModule } from "./module.js";

const registry = createRegistry(vexDomainsModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["vex", "domains", name], input, { registry }), ["vex", "domains", name])) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`vex-domains: ${name}`), numRuns: 100 });

/** The documents of the examples: two objects with a field of two kinds, a null field and a document that is not an object. */
const DOCS = [{ id: 1, name: "a", tags: ["x"] }, { id: "2", name: null, size: { w: 3 } }, 7];

describe("the generated procedures of @mark1russell7/vex-domains", () => {
  it("gives the same schema as the function of the home", async () => {
    const schema = await call<home.JsonFieldSchema[]>("schemaOf", { docs: DOCS });
    expect(schema).toEqual(home.schemaOf(DOCS));
    expect(schema.find((field) => field.path === "id")).toEqual({ path: "id", kinds: ["number", "string"], count: 2 });
  });

  it("gives the same schema as the home for generated documents", async () => {
    // The keys come from a fixed list: the procedure input drops the key __proto__, and the home keeps it
    const leaf = fc.oneof(fc.integer(), fc.string({ maxLength: 6 }), fc.boolean(), fc.constant(null));
    const value = fc.oneof(leaf, fc.array(leaf, { maxLength: 3 }), fc.dictionary(fc.constantFrom("w", "h", "x"), leaf, { maxKeys: 2 }));
    const doc = fc.oneof(fc.dictionary(fc.constantFrom("id", "name", "size", "tags"), value, { maxKeys: 4 }), fc.integer());
    await fc.assert(
      fc.asyncProperty(fc.array(doc, { maxLength: 8 }), async (docs) => {
        expect(await call("schemaOf", { docs })).toEqual(home.schemaOf(docs));
      }),
      params("schema"),
    );
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("schemaOf", { docs: "not a list" })).rejects.toThrow();
    await expect(call("schemaOf", {})).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the root entry", () => {
    expect(vexDomainsManifest.procedures.map((procedure) => procedure.name)).toEqual(["schemaOf"]);
    for (const procedure of vexDomainsManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    expect(vexDomainsManifest.exempt).toEqual([]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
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

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["vex", "domains", "schemaOf"]), { docs: [{ note: SECRET }] });
    expect(out).toEqual([{ path: "note", kinds: ["string"], count: 1 }]);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === "vex.domains.schemaOf" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("vex.domains.schemaOf");
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
