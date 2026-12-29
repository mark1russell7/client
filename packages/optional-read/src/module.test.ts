/**
 * The tests of `@procedures/optional-read`. Each procedure gives the value of the function of the
 * home. The property tests compare the two on JSON values. The seeds come from `rigor-generators`,
 * so each run checks the same cases. The telemetry test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/optional/read";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { optionalReadManifest, optionalReadModule } from "./module.js";

const registry = createRegistry(optionalReadModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["optional", "read", name], input, { registry }), ["optional", "read", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`optional-read: ${name}`), numRuns: RUNS });

describe("@procedures/optional-read", () => {
  it("gives the same value as the function of the home", async () => {
    const record = { id: " a1 ", size: 3, done: true, at: "2026-11-18T10:30:00Z", seen: "Wed, 18 Nov 2026 10:30:00 GMT" };
    expect(await call("textOf", { value: record, key: "id" })).toBe(home.textOf(record, "id"));
    expect(await call("numberOf", { value: record, key: "size" })).toBe(3);
    expect(await call("booleanOf", { value: record, key: "done" })).toBe(true);
    expect(await call("timeOf", { value: record, key: "at" })).toBe(home.timeOf(record, "at"));
    expect(await call("httpTimeOf", { value: record, key: "seen" })).toBe(home.httpTimeOf(record, "seen"));
    expect(await call("isRecord", { value: record })).toBe(true);
    expect(await call("isRecord", { value: [record] })).toBe(false);
    expect(await call("kindOf", { value: null })).toBe("null");
    expect(await call("pathText", { path: ["items", 0, "id"] })).toBe(home.pathText(["items", 0, "id"]));
  });

  it("gives null for a value of a different type, as JSON gives undefined", async () => {
    expect(await call("textOf", { value: { id: 7 }, key: "id" })).toBeNull();
    expect(await call("readTime", { value: "18 Nov 2026" })).toBeNull();
  });

  it("gives the Result of a decoder: the value, or the path of the bad field", async () => {
    expect(await call("decodeText", { value: " a " })).toEqual(home.decodeText(" a "));
    expect(await call("decodeNumber", { value: "3" })).toEqual({ tag: "err", error: { path: [], expected: "number", found: "string" } });
  });

  it("gives a reader parameter as a sub-program: one call of a procedure", async () => {
    const item = { $proc: ["optional", "read", "readText"], input: { value: { $ref: "value" } }, $when: "$never" };
    for (const value of [[" a ", "b"], [" a ", 7], "a"]) {
      expect(await call("readArray", { value, item })).toEqual(asJson(home.readArray(value, home.readText)));
    }
    const record = { tags: ["x", "y"] };
    expect(await call("arrayOf", { value: record, key: "tags", item })).toEqual(home.arrayOf(record, "tags", home.readText));
  });

  it("gives the value of the home for each JSON value", async () => {
    const readers = ["isRecord", "isPlainObject", "readText", "readNumber", "readBoolean", "readRecord", "kindOf"] as const;
    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), async (value) => {
        for (const name of readers) expect(await call(name, { value })).toEqual(asJson(home[name](value)));
        expect(await call("decodeText", { value })).toEqual(asJson(home.decodeText(value)));
      }),
      params("readers"),
    );
  });

  it("calls the decoder that a function makes, with the inputs of the two calls", async () => {
    const text = { $proc: ["optional", "read", "decodeText"], input: { value: { $ref: "value" } }, $when: "$never" };
    const reader = { $proc: ["optional", "read", "readText"], input: { value: { $ref: "value" } }, $when: "$never" };
    for (const value of [[" a ", "b"], [" a ", 7], "a"]) {
      expect(await call("decodeArray", { item: text, value })).toEqual(asJson(home.decodeArray(home.decodeText)(value)));
    }
    for (const value of [null, " a ", 7]) {
      expect(await call("decodeOptional", { decoder: text, value })).toEqual(asJson(home.decodeOptional(home.decodeText)(value)));
      expect(await call("decoderOf", { reader, expected: "text", value })).toEqual(asJson(home.decoderOf(home.readText, "text")(value)));
    }
    for (const value of ["red", "blue", 7]) {
      expect(await call("decodeOneOf", { values: ["red", "green"], expected: "color", value })).toEqual(
        asJson(home.decodeOneOf(["red", "green"], "color")(value)),
      );
    }
    for (const value of [{ id: " a1 ", size: 3 }, { id: 7 }, "a"]) {
      expect(await call("decodeFields", { shape: { id: text }, value })).toEqual(asJson(home.decodeFields({ id: home.decodeText })(value)));
      expect(await call("decodeFields", { shape: { id: text }, options: { unknown: "refuse" }, value })).toEqual(
        asJson(home.decodeFields({ id: home.decodeText }, { unknown: "refuse" })(value)),
      );
    }
  });

  it("reads and writes a JSON Pointer as the home does", async () => {
    const document = { items: [{ "a/b~c": 7 }] };
    const path = ["items", "0", "a/b~c"];
    const pointer = await call<string>("formatPointer", { path });
    expect(pointer).toBe("/items/0/a~1b~0c");
    expect(await call("parsePointer", { pointer })).toEqual(asJson(home.parsePointer(pointer)));
    expect(await call("readPointer", { document, pointer })).toBe(7);
    expect(await call("readStep", { value: document.items, step: "0" })).toEqual({ "a/b~c": 7 });
    expect(await call("readStep", { value: document.items, step: "00" })).toBeNull();
    expect(await call("isUnsafeKey", { value: "__proto__" })).toBe(true);
  });

  it("gives the result of the decoders of JSON values, times, patterns and lists", async () => {
    const text = { $proc: ["optional", "read", "decodeText"], input: { value: { $ref: "value" } }, $when: "$never" };
    const same = { $proc: ["optional", "read", "readText"], input: { value: { $ref: "item" } }, $when: "$never" };
    for (const value of ["2026-11-18T10:30:00Z", "yesterday", 7]) expect(await call("decodeTime", { value })).toEqual(asJson(home.decodeTime(value)));
    for (const value of [{ a: [1, null] }, "a"]) {
      expect(await call("decodeJson", { value })).toEqual(asJson(home.decodeJson(value)));
      expect(await call("jsonDecoder", { options: { maxDepth: 1 }, value })).toEqual(asJson(home.jsonDecoder({ maxDepth: 1 })(value)));
    }
    for (const value of ["ab", "7"]) expect(await call("decodePattern", { pattern: "^[a-z]+$", expected: "a word", value })).toEqual(asJson(home.decodePattern("^[a-z]+$", "a word")(value)));
    for (const value of [["a", "b"], ["a", "a"], []]) {
      expect(await call("decodeUniqueList", { item: text, expected: "a name", keyOf: same, value })).toEqual(asJson(home.decodeUniqueList(home.decodeText, "a name", (item) => item)(value)));
    }
    for (const value of ["a", null]) expect(await call("decodeAbsentOr", { decoder: text, value })).toEqual(asJson(home.decodeAbsentOr(home.decodeText)(value)));
    for (const value of [{ id: "a" }, { id: 7, size: 1 }]) {
      expect(await call("checkFields", { shape: { id: text }, options: { unknown: "refuse" }, value })).toEqual(asJson(home.checkFields({ id: home.decodeText }, { unknown: "refuse" })(value)));
    }
    expect(await call("decodeError", { path: ["id"], expected: "text", value: 7 })).toEqual(asJson(home.decodeError(["id"], "text", 7)));
  });

  it("has the name of its package, so an error of the module names it", () => {
    expect(optionalReadModule.name).toBe("@procedures/optional-read");
  });

  it("has no function with no procedure", () => {
    expect(optionalReadManifest.exempt).toEqual([]);
  });

  it("has a procedure with no effect for each function of the entry", () => {
    expect(optionalReadManifest.entry).toBe("./read");
    expect(optionalReadManifest.procedures).toHaveLength(42);
    for (const procedure of optionalReadManifest.procedures) {
      expect(procedure.path.slice(0, 2)).toEqual(["optional", "read"]);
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
    const out = await client.call<unknown, unknown>(pathToMethod(["optional", "read", "textOf"]), { value: { id: SECRET }, key: "id" });
    expect(out).toBe(SECRET);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const reads = spans.filter((span) => span.name === "optional.read.textOf" && span.kind === SpanKind.CLIENT);
    expect(reads).toHaveLength(1);
    expect(reads[0]?.attributes["rpc.method"]).toBe("optional.read.textOf");
    expect(reads[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
