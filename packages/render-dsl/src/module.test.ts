/**
 * The tests of the procedures of `@procedures/render-dsl`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/render-dsl";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderDslManifest, renderDslModule } from "./module.js";

const registry = createRegistry(renderDslModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["render", "dsl", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`render-dsl: ${name}`), numRuns });

const formula = fc
  .array(fc.tuple(fc.oneof(fc.integer({ min: 0, max: 99 }).map(String), fc.constantFrom("a", "b", "box.width")), fc.constantFrom(" + ", " - ", " * ")), { minLength: 1, maxLength: 6 })
  .map((parts) => `${parts.map(([one, op]) => one + op).join("")}1`);

describe("the generated procedures of render.dsl", () => {
  it("reads a text and prints it back, as the home does, for generated formulas", async () => {
    await fc.assert(
      fc.asyncProperty(formula, async (text) => {
        const parsed = await call<{ ok: true; expr: home.Expr }>("parseExpr", { text });
        expect(parsed).toEqual(json(home.parseExpr(text)));
        const printed = await call<string>("formatExpr", { e: parsed.expr });
        expect(printed).toBe(home.formatExpr(parsed.expr));
        expect(await call("parseExpr", { text: printed })).toEqual(parsed);
      }),
      params("parse and format", 60),
    );
  });

  it("gives the place of a problem in a text", async () => {
    expect(await call("parseExpr", { text: "1 +" })).toMatchObject({ ok: false, offset: 3 });
  });

  it("builds and checks a document", async () => {
    const width = await call("ref", { path: ["box", "width"] });
    const doc = await call("app", { op: "*", args: [width, await call("lit", { value: 2 })] });
    expect(doc).toEqual(json(home.app("*", home.ref("box", "width"), home.lit(2))));
    expect(await call("checkExpr", { doc })).toEqual([]);
    expect(await call("isExpr", { value: 7 })).toBe(false);
  });
});

describe("render.dsl.evaluate", () => {
  it("evaluates a text and its document to the same value", async () => {
    const world = { box: { width: 21 } };
    const byText = await call<{ expr: unknown }>("evaluate", { text: "box.width * 2", world });
    expect(byText).toMatchObject({ ok: true, value: 42, issues: [] });
    expect(await call("evaluate", { expr: byText.expr, world })).toEqual(byText);
  });

  it("agrees with the arithmetic of numbers for generated values", async () => {
    const number = fc.integer({ min: -1000, max: 1000 });
    await fc.assert(
      fc.asyncProperty(number, number, async (a, b) => {
        expect(await call("evaluate", { text: "if(gt(a, b), a - b, a * b + 1)", world: { a, b } })).toMatchObject({ ok: true, value: a > b ? a - b : a * b + 1 });
      }),
      params("evaluate", 60),
    );
  });

  it("gives each problem as data", async () => {
    expect(await call("evaluate", { text: "1 +" })).toMatchObject({ ok: false, issues: [{ code: "bad-text", offset: 3 }] });
    expect(await call("evaluate", { text: "box.width * 2" })).toMatchObject({ ok: false, issues: [{ code: "path-miss", path: ["box", "width"] }, { code: "arg-none", op: "*" }] });
    expect(await call("evaluate", { text: "nope(1)" })).toMatchObject({ ok: false, issues: [{ code: "unknown-op", op: "nope" }] });
    expect(await call("evaluate", { text: 'fn(["x"], x)' })).toMatchObject({ ok: false, issues: [{ code: "no-json" }] });
  });

  it("reads no value of the prototype", async () => {
    expect(await call("evaluate", { text: "constructor" })).toMatchObject({ ok: false, issues: [{ code: "path-miss" }] });
    expect(await call("evaluate", { text: "constructor(1)" })).toMatchObject({ ok: false, issues: [{ code: "unknown-op" }] });
  });

  it("needs one form of the formula", async () => {
    await expect(call("evaluate", {})).rejects.toThrow();
    await expect(call("evaluate", { text: "1", expr: { type: "lit", value: 1 } })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[renderDslManifest, home]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["render", "dsl", "evaluate"];
  const NAME = PATH.join(".");
  const INPUT = { text: "word", world: { word: SECRET } };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual({ ok: true, value: SECRET, issues: [], expr: { type: "ref", value: ["world", "word"] } });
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
