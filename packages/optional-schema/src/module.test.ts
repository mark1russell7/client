/**
 * The tests of `@procedures/optional-schema`. Each procedure gives the value of the function of the
 * home. The property test compares the two on each path. The seeds come from `rigor-generators`,
 * so each run checks the same cases. The telemetry test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/optional/schema";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { optionalModule } from "@procedures/optional";
import { optionalSchemaManifest, optionalSchemaModule } from "./module.js";

const registry = createRegistry(optionalModule, optionalSchemaModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["optional", "schema", name], input, { registry }), ["optional", "schema", name])) as T;

describe("@procedures/optional-schema", () => {
  it("gives the JSON Pointer of a path", async () => {
    expect(await call("pointerText", { path: [] })).toBe("");
    expect(await call("pointerText", { path: ["items", 0, "a/b~c"] })).toBe("/items/0/a~1b~0c");
  });

  it("gives the pointer of the home for each path", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.oneof(fc.string(), fc.nat())), async (path) => {
        expect(await call("pointerText", { path })).toBe(home.pointerText(path));
      }),
      { seed: seedOf("optional-schema: pointerText"), numRuns: 100 },
    );
  });

  it("checks a value against a schema in one call", async () => {
    const schema = { type: "object", properties: { id: { type: "string" } }, required: ["id"] };
    for (const [document, value] of [[schema, { id: "a" }], [schema, { id: 4 }], [schema, {}], [{ type: "colour" }, 1], [{ $ref: "https://example.com/id" }, "a"]] as const) {
      expect(await call("checkSchema", { schema: document, value })).toEqual(home.checkSchema(document, value));
    }
    const schemas = { "https://example.com/id": { type: "string" } };
    expect(await call("checkSchema", { schema: { $ref: "https://example.com/id" }, value: 4, options: { schemas } })).toMatchObject({ tag: "err", error: { tag: "value" } });
  });

  it("refuses a pattern with no linear time, when the option patterns is linear", async () => {
    const slow = { type: "string", pattern: "^(a+)+$" };
    expect(await call("checkSchema", { schema: slow, value: "aaa" })).toEqual({ tag: "ok", value: "aaa" });
    const refused = await call("checkSchema", { schema: slow, value: "aaa", options: { patterns: "linear" } });
    expect(refused).toMatchObject({ tag: "err", error: { tag: "schema", problems: [{ pointer: "/pattern", keyword: "pattern" }] } });
    expect(await call("checkSchema", { schema: { type: "string", pattern: "^a+$" }, value: "aaa", options: { patterns: "linear" } })).toEqual({ tag: "ok", value: "aaa" });
  });

  it.each([
    ["maxDepth", { items: { $ref: "#" } }, [[[[[1]]]]], 4],
    ["maxSteps", { items: { type: "string" } }, [1, 2, 3, 4], 2],
    ["maxErrors", { items: { type: "string" } }, [1, 2, 3, 4], 2],
  ])("stops at the limit %s, and its last error names the limit", async (limit, schema, value, most) => {
    const options = { [limit]: most };
    const out = await call<{ tag: string; error: { tag: string; errors: { keyword: string }[] } }>("checkSchema", { schema, value, options });
    expect(out).toEqual(home.checkSchema(schema, value, options));
    expect(out.error.errors.at(-1)?.keyword).toBe(limit);
    expect(JSON.stringify(await call("checkSchema", { schema, value }))).not.toContain(limit);
  });

  it("gives only the first error, when the option errors is first", async () => {
    const check = { schema: { items: { type: "string" } }, value: [1, 2, 3] };
    const pointers = async (options: unknown): Promise<string[]> =>
      (await call<{ error: { errors: { pointer: string }[] } }>("checkSchema", { ...check, options })).error.errors.map(({ pointer }) => pointer);
    expect(await pointers({})).toEqual(["/0", "/1", "/2"]);
    expect(await pointers({ errors: "first" })).toEqual(["/0"]);
  });

  it("refuses an option with a wrong value", async () => {
    await expect(call("checkSchema", { schema: true, value: 1, options: { errors: "some" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("makes a decoder from a checker that is a sub-program, and decodes the value", async () => {
    const accepts = { $proc: ["optional", "ok"], input: { value: { $ref: "value" } }, $when: "$never" };
    expect(await call("schemaDecoder", { checker: accepts, value: { id: "a" } })).toEqual({ tag: "ok", value: { id: "a" } });

    const error = { path: ["id"], pointer: "/id", keyword: "type", schemaPointer: "/properties/id/type", expected: "string", found: "number" };
    const refuses = { $proc: ["optional", "err"], input: { error: [error] }, $when: "$never" };
    expect(await call("schemaDecoder", { checker: refuses, value: { id: 4 } })).toEqual({ tag: "err", error: { path: ["id"], expected: "string", found: "number" } });
  });

  it("has no procedure for the function that gives a checker", () => {
    expect(optionalSchemaManifest.exempt.map((e) => e.name)).toEqual(["schemaChecker"]);
  });

  it("has procedures with no effect", () => {
    expect(optionalSchemaManifest.entry).toBe("./schema");
    expect(optionalSchemaManifest.procedures.map((p) => p.name)).toEqual(["checkSchema", "pointerText", "schemaDecoder"]);
    for (const procedure of optionalSchemaManifest.procedures) {
      expect(procedure.path.slice(0, 2)).toEqual(["optional", "schema"]);
      expect(procedure.effects).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span may hold it. */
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
    const out = await client.call<unknown, unknown>(pathToMethod(["optional", "schema", "pointerText"]), { path: [SECRET] });
    expect(out).toBe(`/${SECRET}`);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === "optional.schema.pointerText" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("optional.schema.pointerText");
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "optional.schema.checkSchema with its options",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["optional", "schema", "checkSchema"], input: { schema: { type: "string", pattern: "^s" }, value: "secret-value", options: { patterns: "linear", maxDepth: 8, maxSteps: 100, maxErrors: 1, errors: "first" } }, secret: "secret-value" },
      { path: ["optional", "schema", "checkSchema"], input: { schema: true, value: 1, options: { patterns: "secret-value" } }, error: "VALIDATION_ERROR", secret: "secret-value" },
    ],
  },
);
