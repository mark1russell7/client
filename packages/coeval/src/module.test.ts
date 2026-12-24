/**
 * The tests of the procedures of `@procedures/coeval`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/coeval";
import * as layers from "@mark1russell7/coeval/layers";
import * as query from "@mark1russell7/coeval/query";
import * as versions from "@mark1russell7/coeval/versions";
import { STD_SYNTAX } from "@mark1russell7/coeval";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { coevalManifest, coevalLayersManifest, coevalQueryManifest, coevalVersionsManifest, coevalModule } from "./module.js";

const registry = createRegistry(coevalModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["coeval", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`coeval: ${name}`), numRuns });

describe("the generated procedures of coeval", () => {
  it("reads a text and prints it back, as the home does, for generated formulas", async () => {
    const atom = fc.oneof(fc.integer({ min: 0, max: 99 }).map(String), fc.constantFrom("price", "rate", "count"));
    const formula = fc.array(fc.tuple(atom, fc.constantFrom(" + ", " - ", " * ", " / ")), { minLength: 1, maxLength: 6 }).map((parts) => `${parts.map(([one, op]) => one + op).join("")}1`);
    await fc.assert(
      fc.asyncProperty(formula, async (text) => {
        const parsed = await call<{ ok: true; doc: unknown }>("parse", { profile: STD_SYNTAX, text });
        expect(parsed).toEqual(json(home.parse(STD_SYNTAX, text)));
        const printed = await call<{ ok: true; value: string }>("print", { profile: STD_SYNTAX, doc: parsed.doc });
        expect(await call("parse", { profile: STD_SYNTAX, text: printed.value })).toEqual(parsed);
      }),
      params("parse and print", 60),
    );
  });

  it("gives the type of generated samples as the home does", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.record({ id: fc.integer(), name: fc.string() }, { requiredKeys: ["id"] }), { minLength: 1, maxLength: 5 }), async (values) => {
        const type = await call("typeFromSamples", { values });
        expect(type).toEqual(json(home.typeFromSamples(values)));
        expect(await call("typeText", { type })).toBe(home.typeText(home.typeFromSamples(values)));
      }),
      params("typeFromSamples", 60),
    );
  });

  it("reads a SQL text and writes it in two forms", async () => {
    const text = "SELECT o.name FROM orders o WHERE o.price > 3 LIMIT 5";
    const parsed = await call<{ ok: true; query: unknown }>("query.parseSql", { text });
    const expected = query.parseSql(text);
    if (!expected.ok) throw new Error("The home refuses the text of the test");
    expect(parsed.query).toEqual(json(expected.query));
    expect(await call("query.printSql", { query: parsed.query })).toBe(query.printSql(expected.query));
    expect(await call("query.printPipeline", { query: parsed.query })).toBe(query.printPipeline(expected.query));
  });

  it("reads a Cypher text and writes it back, and names the table that a wrong name is near to", async () => {
    const text = "MATCH (o:orders) WHERE o.price > 3 RETURN o.name LIMIT 5";
    const expected = query.parseCypher(text);
    if (!expected.ok) throw new Error("The home refuses the text of the test");
    expect(await call("query.parseCypher", { text })).toEqual(json({ ...expected, places: [...expected.places] }));
    const printed = await call<string>("query.printCypher", { query: expected.query });
    expect(printed).toBe(query.printCypher(expected.query));
    expect(await call("query.parseCypher", { text: printed })).toMatchObject({ ok: true, query: json(expected.query) });
    expect(await call("query.parseNamedQuery", { value: json(expected.query) })).toEqual(json(query.parseNamedQuery(expected.query)));
    expect(await call("query.parseNamedQuery", { value: { format: "none" } })).toMatchObject({ ok: false });
    expect(await call("query.nearNames", { name: "ordrs", known: ["orders", "people"] })).toEqual(["orders"]);
    const catalog = {
      tables: [{ id: "t", name: "orders" }],
      columns: [{ id: "c1", table: "t", name: "price", type: "number" }, { id: "c2", table: "t", name: "name", type: "text" }],
      links: [],
    };
    for (const one of [text, text.replace("orders", "ordrs")]) {
      const checked = query.checkCypher(one, catalog);
      expect(checked.ok).toBe(one === text);
      expect(await call("query.checkCypher", { text: one, catalog })).toEqual(json(checked.ok ? { ...checked, places: [...checked.places] } : checked));
    }
  });

  it("keeps the history of an edit", async () => {
    const start = await call("versions.historyOf", { doc: { a: 1 } });
    const edited = await call("versions.recordEdit", { history: start, next: { a: 2 } });
    expect(edited).toEqual(json(versions.recordEdit(versions.historyOf({ a: 1 }), { a: 2 })));
    expect(await call("versions.canUndo", { history: edited })).toBe(true);
    expect(await call("versions.undo", { history: edited })).toMatchObject({ present: { a: 1 }, future: [{ a: 2 }] });
    expect(await call("versions.versionId", { subject: "doc", version: 3 })).toBe(versions.versionId("doc", 3));
  });

  it("tells the name of a layer", async () => {
    for (const name of ["spend/1", "spend", "a b/1"]) expect(await call("layers.isLayerName", { text: name })).toBe(layers.isLayerName(name));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("versions.versionId", { subject: "doc", version: "3" })).rejects.toThrow();
    await expect(call("query.parseSql", { text: 7 })).rejects.toThrow();
  });
});

describe("coeval.formula.evaluate", () => {
  it("evaluates a text and its document to the same value", async () => {
    const names = { price: 4, rate: 0.5 };
    const byText = await call<{ doc: unknown }>("formula.evaluate", { text: "price * (1 + rate)", names });
    expect(byText).toMatchObject({ ok: true, value: 6 });
    expect(await call("formula.evaluate", { doc: byText.doc, names })).toEqual(byText);
  });

  it("agrees with the arithmetic of numbers for generated values", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: -1000, max: 1000 }), async (a, b) => {
        expect(await call("formula.evaluate", { text: 'if(a > b, a - b, a * b + 1)', names: { a, b } })).toMatchObject({ ok: true, value: a > b ? a - b : a * b + 1 });
      }),
      params("evaluate", 60),
    );
  });

  it("gives the issues of a text, with their places", async () => {
    expect(await call("formula.evaluate", { text: "price * (" })).toMatchObject({ ok: false, issues: [{ offset: 9, length: 0 }] });
  });

  it("gives the error of an evaluation as data", async () => {
    expect(await call("formula.evaluate", { text: "missing + 1" })).toMatchObject({ ok: false, error: { code: "#NAME?", place: [0] } });
    expect(await call("formula.evaluate", { text: "1 / 0" })).toMatchObject({ ok: false, error: { code: "#NUM!" } });
    expect(await call("formula.evaluate", { text: "(x) => x" })).toMatchObject({ ok: false, error: { code: "#VALUE!" } });
  });

  it("needs one form of the formula", async () => {
    await expect(call("formula.evaluate", {})).rejects.toThrow();
    await expect(call("formula.evaluate", { text: "1", doc: 1 })).rejects.toThrow();
  });
});

describe("coeval.formula.check", () => {
  it("gives the names that a formula reads, each one time", async () => {
    expect(await call("formula.check", { text: "price * rate + price" })).toMatchObject({ ok: true, problems: [], reads: ["price", "rate"] });
  });

  it("gives no name for a formula that reads the names as one record", async () => {
    expect(await call("formula.check", { doc: { type: "ref", value: ["names"] } })).toMatchObject({ ok: true, reads: [] });
  });

  it("finds a name that the host does not give, and an operation that is not in the language", async () => {
    expect(await call("formula.check", { text: "price + other", names: ["price"] })).toMatchObject({ ok: false, problems: [{ code: "#NAME?", place: [1] }] });
    expect(await call("formula.check", { text: "date(3)" })).toMatchObject({ ok: false, problems: [{ code: "#NAME?" }] });
  });

  it("gives the issues of a text", async () => {
    expect(await call("formula.check", { text: "1 +" })).toMatchObject({ ok: false, problems: [], reads: [], issues: [{ offset: 3 }] });
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[coevalManifest, home], [coevalLayersManifest, layers], [coevalQueryManifest, query], [coevalVersionsManifest, versions]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["coeval", "formula", "evaluate"];
  const NAME = PATH.join(".");
  const INPUT = { text: "word", names: { word: SECRET } };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual({ ok: true, value: SECRET, doc: { type: "ref", value: ["names", "word"] } });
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
