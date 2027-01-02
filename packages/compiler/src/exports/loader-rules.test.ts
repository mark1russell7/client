/**
 * The rules of the loader for one call: the codecs of an input, the JSON form of an output, the handles,
 * the abort of a call and the telemetry. Each manifest is written by hand, so no test starts TypeScript.
 */

import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { SpanStatusCode, context, trace } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { HandleScope, handleSchema, invokeProcedure, isHandleRef, type HandleRef, type InvokeOptions } from "@procedures/client/browser";
import { PACKAGE, clientOf, manifestOfProcedures } from "../../test/exports/package.js";
import { BIGINT_PATTERN, codecDecoder } from "./codecs.js";
import { jsonValue } from "./json.js";
import { LOADER_ATTRIBUTES, LOAD_SPAN, exportsModule, type ExportsFunctionsSource } from "./load.js";
import { CODEC_KEYWORD, PROGRAM_KEYWORD, type ExportProcedure, type ExportsJsonSchema, type ExportsManifest } from "./types.js";

/** The type library of this package has no class of the DOM, and each platform of the loader has this one. */
declare const AbortController: new () => { readonly signal: NonNullable<InvokeOptions["signal"]>; abort(reason: unknown): void };

const BIGINT = { type: "string", pattern: BIGINT_PATTERN, [CODEC_KEYWORD]: "bigint" };
const DATE = { type: "string", format: "date-time", [CODEC_KEYWORD]: "date" };
const KIND = `${PACKAGE}#Box`;

const objectOf = (properties: Record<string, ExportsJsonSchema>, required = Object.keys(properties)): ExportsJsonSchema => ({ type: "object", properties, required });

/** One call of a procedure of a manifest with one procedure, in process, with its context. */
async function callOf(procedure: Partial<ExportProcedure> & { readonly name: string }, functions: ExportsFunctionsSource, input: unknown = {}, ctx: InvokeOptions = {}, $defs: ExportsManifest["$defs"] = {}): Promise<unknown> {
  const [made] = exportsModule(manifestOfProcedures([procedure], $defs), functions).procedures;
  return ((await invokeProcedure(made!, input, ctx)) as { readonly value: unknown }).value;
}

describe("the codecs of an input", () => {
  it("decodes the codec at each position: an entry of a map, a place of a tuple, an optional field and a rest item", () => {
    const at = "2026-01-02T03:04:05.000Z";
    const entry = { type: "array", prefixItems: [{ type: "string" }, DATE], minItems: 2, maxItems: 2 };
    const schema = objectOf(
      {
        map: { type: "array", items: entry, [CODEC_KEYWORD]: "map" },
        pair: { type: "array", prefixItems: [{ type: "string" }, BIGINT], minItems: 2, maxItems: 2 },
        rest: { type: "array", prefixItems: [{ type: "string" }], items: BIGINT, minItems: 1 },
        set: { type: "array", items: BIGINT, [CODEC_KEYWORD]: "set" },
        maybe: BIGINT,
      },
      ["map", "pair", "rest", "set"],
    );
    const decode = codecDecoder(schema, {})!;
    const input = { map: [["a", at]], pair: ["1", "2"], rest: ["3", "4", "5"], set: ["6"] };
    expect(decode(input)).toEqual({ map: new Map([["a", new Date(at)]]), pair: ["1", 2n], rest: ["3", 4n, 5n], set: new Set([6n]) });
    expect(decode({ ...input, maybe: "7" })).toMatchObject({ maybe: 7n });
    // The JSON form of the decoded value is the input again
    expect(jsonValue(decode(input))).toEqual(input);
  });

  it("reads a deep value of a recursive union a constant number of times, because a constant field tells its member", () => {
    const defs = {
      Node: {
        anyOf: [
          objectOf({ kind: { const: "leaf" }, value: BIGINT }),
          objectOf({ kind: { const: "pair" }, left: { $ref: "#/$defs/Node" }, right: { $ref: "#/$defs/Node" } }),
        ],
      },
    };
    const decode = codecDecoder({ $ref: "#/$defs/Node" }, defs)!;
    const readsAt = (depth: number): number => {
      let reads = 0;
      const leaf = { kind: "leaf", get value() { reads += 1; return "1"; } };
      let root: unknown = leaf;
      for (let level = 0; level < depth; level++) root = { kind: "pair", left: root, right: { kind: "leaf", value: "2" } };
      let found = decode(root) as { left?: unknown; value?: unknown };
      while (found.left !== undefined) found = found.left as typeof found;
      expect(found.value).toBe(1n);
      return reads;
    };
    expect(readsAt(20)).toBe(readsAt(2));
  });

  it("refuses a value of a rest parameter that is not a list, also when the schema takes any value", async () => {
    const procedure = { name: "count", params: [], rest: "values", input: objectOf({ values: {} }) };
    const count = (...values: unknown[]): number => values.length;
    expect(await callOf(procedure, { count }, { values: [1, 2] })).toBe(2);
    await expect(callOf(procedure, { count }, { values: "ab" })).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining("is not a list") as string });
  });
});

describe("the JSON form of an output", () => {
  it("keeps the shape of a cause that is not an error, with no value of an object", () => {
    const formOf = (cause: unknown): unknown => (jsonValue(new Error("x", { cause })) as { cause?: unknown }).cause;
    expect(formOf({ status: 500, token: "s3cr3t" })).toBe("[object] with the keys status, token");
    expect(formOf({})).toBe("[object]");
    expect(formOf(["s3cr3t"])).toBe("[array] with 1 items");
    expect(formOf(12n)).toBe("12");
    expect(formOf(Number.NaN)).toBe("NaN");
    expect(formOf(() => 1)).toBe("[function]");
    expect(formOf(null)).toBeUndefined();
  });

  it("has the errors of an AggregateError, and a text with the count of the errors past the limit", () => {
    const some = jsonValue(new AggregateError([new TypeError("a"), "b"], "all")) as { errors: unknown[] };
    expect(some).toEqual({ name: "AggregateError", message: "all", errors: [{ name: "TypeError", message: "a" }, "b"] });
    const many = jsonValue(new AggregateError(Array.from({ length: 40 }, () => new Error("e")), "all")) as { errors: unknown[] };
    expect(many.errors).toHaveLength(16);
    expect(many.errors.at(-1)).toBe("[25 more errors]");
  });

  it("is an error with the path to an object that holds itself, and with the procedure", async () => {
    const root: { children: unknown[] } = { children: [] };
    root.children.push({ parent: root });
    await expect(callOf({ name: "tree" }, { tree: () => root })).rejects.toMatchObject({
      code: "OUTPUT_VALIDATION_ERROR",
      message: "The output of tree holds itself at children.0.parent, so it has no JSON form",
      path: [PACKAGE, "tree"],
    });
    // One object at two places is no cycle
    const shared = { a: 1n };
    expect(jsonValue([shared, shared])).toEqual([{ a: "1" }, { a: "1" }]);
  });

  it("is an error for a value that is too deep", () => {
    let deep: unknown = 1;
    for (let level = 0; level < 5_000; level++) deep = [deep];
    expect(() => jsonValue(deep)).toThrow("A value of the package is deeper than 1000 levels, so it has no JSON form");
  });
});

describe("the sub-program of an input", () => {
  it("is refused with its place when its data is too deep", async () => {
    const check = { type: "object", [PROGRAM_KEYWORD]: { params: ["value"], inputs: [{}], output: {} } };
    const procedure = { name: "run", params: ["fn"], input: objectOf({ fn: check }) };
    let input: unknown = { $ref: "value" };
    for (let level = 0; level < 1_200; level++) input = { a: input };
    const manifest = manifestOfProcedures([procedure, { name: "same", params: ["value"], input: objectOf({ value: {} }) }]);
    const client = clientOf(manifest, { run: (fn: (value: unknown) => unknown) => fn(1), same: (value: unknown) => value });
    const withInput = (value: unknown) => ({ fn: { $proc: [PACKAGE, "same"], input: { value }, $when: "$never" } });
    expect(await client.exec([PACKAGE, "run"], withInput({ a: { $ref: "value" } }))).toEqual({ a: 1 });
    await expect(client.exec([PACKAGE, "run"], withInput(input))).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringMatching(/fn has more than 1000 levels of nesting, at input\.value\.a\.a/) as string });
  });
});

describe("an operator of a sub-program", () => {
  it("is no procedure with a handle input that has no form of a list", async () => {
    const fn = { type: "object", [PROGRAM_KEYWORD]: { params: ["value"], inputs: [{}], output: {} } };
    const inline = { type: "object", properties: { size: { type: "number" } }, required: ["size"] };
    const sizeOf = { name: "sizeOf", params: ["box"], effects: { reads: ["handles"], writes: [] }, input: objectOf({ box: { anyOf: [handleSchema(KIND), inline] } }) };
    const manifest = manifestOfProcedures([{ name: "run", params: ["fn"], input: objectOf({ fn }) }, sizeOf]);
    const client = clientOf(manifest, { run: (given: (value: unknown) => unknown) => given(1), sizeOf: (box: { size: number }) => box.size });
    expect(await client.exec([PACKAGE, "sizeOf"], { box: { size: 2 } })).toBe(2);
    await expect(client.exec([PACKAGE, "run"], { fn: { $proc: [PACKAGE, "sizeOf"], input: { box: { size: 2 } }, $when: "$never" } })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: expect.stringMatching(/which is not an operator/) as string,
    });
  });
});

describe("the handle of an output", () => {
  const OPEN = { name: "open", output: handleSchema(KIND) };
  const SAME = { name: "same", params: ["box"], input: objectOf({ box: handleSchema(KIND) }), output: handleSchema(KIND) };

  it("is the handle of the input when the function gives the same object, so the object has one owner", async () => {
    const handles = new HandleScope();
    const box = { closed: 0, close() { this.closed += 1; } };
    const ref = (await callOf(OPEN, { open: () => box }, {}, { handles })) as HandleRef;
    expect(isHandleRef(ref)).toBe(true);
    expect(await callOf(SAME, { same: (value: unknown) => value }, { box: ref }, { handles })).toEqual(ref);
    expect(handles.size).toBe(1);
    await handles.close(ref);
    expect(box.closed).toBe(1);
  });

  it("closes the object and gives the reason when the caller aborts the call before its end", async () => {
    const handles = new HandleScope();
    const abort = new AbortController();
    const reason = new Error("The caller stopped");
    let closed = 0;
    const open = async (): Promise<unknown> => {
      abort.abort(reason);
      return { close: () => void (closed += 1) };
    };
    await expect(callOf(OPEN, { open }, {}, { handles, signal: abort.signal })).rejects.toBe(reason);
    expect([closed, handles.size]).toEqual([1, 0]);
  });
});

describe("the items of a lazy sequence", () => {
  it("come until the caller aborts the call, and the sequence closes", async () => {
    const abort = new AbortController();
    let given = 0;
    let closed = false;
    async function* ticks(): AsyncGenerator<number> {
      try {
        // With no abort, the sequence ends here, so a loader with no check gives a list and no hang
        for (; given < 1_000; given++) {
          if (given === 3) abort.abort(new Error("enough"));
          yield given;
        }
      } finally {
        closed = true;
      }
    }
    const procedure = { name: "ticks", async: true as const, output: { type: "array", items: {}, maxItems: 2_000, [CODEC_KEYWORD]: "iterated" } };
    await expect(callOf(procedure, { ticks }, {}, { signal: abort.signal })).rejects.toThrow("enough");
    expect([given, closed]).toEqual([3, true]);
  });
});

describe("the telemetry of the loader", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("has one span for each load of the package, and a failed load has the status of an error", async () => {
    let loads = 0;
    const load = async () => {
      loads += 1;
      if (loads === 1) throw new TypeError("no module");
      return { one: () => 1 };
    };
    const [procedure] = exportsModule(manifestOfProcedures([{ name: "one" }]), load).procedures;
    await expect(invokeProcedure(procedure!, {})).rejects.toThrow("no module");
    for (let call = 0; call < 2; call++) expect(await invokeProcedure(procedure!, {})).toMatchObject({ value: 1 });
    const spans = (await capture.spans()).filter((span) => span.name === LOAD_SPAN);
    expect(spans.map((span) => [span.status.code, span.attributes])).toEqual([
      [SpanStatusCode.ERROR, { [LOADER_ATTRIBUTES.package]: PACKAGE, "error.type": "TypeError" }],
      [SpanStatusCode.UNSET, { [LOADER_ATTRIBUTES.package]: PACKAGE }],
    ]);
  });

  it("has the count of the items of a lazy sequence on the span of the call", async () => {
    const procedure = { name: "three", output: { type: "array", items: {}, [CODEC_KEYWORD]: "iterated" } };
    await trace.getTracer("test").startActiveSpan("call", async (span) => {
      await callOf(procedure, { three: () => [1, 2, 3].values() });
      span.end();
    });
    const spans = (await capture.spans()).filter((span) => LOADER_ATTRIBUTES.items in span.attributes);
    expect(spans.map((span) => span.attributes[LOADER_ATTRIBUTES.items])).toEqual([3]);
  });

  it("keeps the reason of a refused handle when the close of the object fails, and records the error of the close", async () => {
    const handles = new HandleScope();
    await handles.end();
    const box = { close: () => Promise.reject(new Error("the close failed")) };
    await trace.getTracer("test").startActiveSpan("call", async (span) => {
      await expect(callOf({ name: "open", output: handleSchema(KIND) }, { open: () => box }, {}, { handles })).rejects.not.toThrow("the close failed");
      span.end();
    });
    const events = (await capture.spans()).flatMap((span) => span.events);
    expect(events.map((event) => event.attributes?.["exception.message"])).toContain("the close failed");
  });
});
