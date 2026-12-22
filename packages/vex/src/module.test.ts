/**
 * The tests of the procedures of `@procedures/vex`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/vex";
import * as query from "@mark1russell7/vex/query";
import { BoolDomain, NumDomain, TextDomain } from "@mark1russell7/vex-domains";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vexManifest, vexQueryManifest, vexModule } from "./module.js";

const registry = createRegistry(vexModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["vex", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`vex: ${name}`), numRuns });

const ROWS = [{ n: 2, k: "a" }, { n: 5, k: "b" }, { n: 1, k: "a" }];
const DOMAINS = [NumDomain, BoolDomain, TextDomain];
const ADD_ONE = home.app("add", home.ref("n"), home.lit(1));

/** The result of the home at each key of a space. */
const atEachKey = (program: home.Expr | home.Envelope, over: home.Space, vars?: Record<string, unknown>): unknown[] =>
  over.keys.map((key) => ({ key, result: home.evaluate(program, { space: over, origin: key, domains: DOMAINS, ...(vars === undefined ? {} : { vars }) }) }));

/** Formulas of numbers: a field, a literal, a sum, a product and a condition, to a small depth. */
const formulas: fc.Arbitrary<home.Expr> = fc.letrec<{ term: home.Expr }>((tie) => ({
  term: fc.oneof(
    { maxDepth: 4 },
    fc.constant(home.ref("n")),
    fc.integer({ min: -9, max: 9 }).map((value) => home.lit(value)),
    fc.tuple(fc.constantFrom("add", "subtract", "multiply", "max", "pow", "none"), tie("term"), tie("term")).map(([op, a, b]) => home.app(op, a, b)),
  ),
})).term;

describe("the generated procedures of @mark1russell7/vex", () => {
  it("builds a formula, writes its text and reads it back", async () => {
    const formula = await call("app", { op: "add", args: [await call("ref", { path: "n" }), await call("lit", { value: 1 })] });
    expect(formula).toEqual(ADD_ONE);
    const text = await call<{ ok: true; value: string }>("serialize", { e: formula });
    expect(text).toEqual(home.serialize(ADD_ONE));
    expect(await call("parse", { text: text.value })).toEqual({ ok: true, value: formula });
    // The thrown value of the home is an Error: the procedure gives its name and its message as data
    expect(await call("parse", { text: "{" })).toMatchObject({ ok: false, error: { code: "#VALUE!", kind: "bad-expression", thrown: { name: "SyntaxError" } } });
  });

  it("gives the document, the size and the reads of generated formulas, as the home does", async () => {
    await fc.assert(
      fc.asyncProperty(formulas, async (e) => {
        expect(await call("toDocument", { e })).toEqual(json(home.toDocument(e)));
        expect(await call("sizeOf", { e })).toBe(home.sizeOf(e));
        expect(await call("deps", { e })).toEqual(json(home.deps(e)));
        expect(await call("programStep", { e })).toEqual(json(home.programStep(e)));
      }),
      params("formulas"),
    );
  });

  it("compiles a view, and writes and reads its link", async () => {
    const view = { text: "pick", where: { state: ["open"] } };
    const link = await call<string>("query.viewToQuery", { view });
    expect(link).toBe("q=pick&state=open");
    expect(await call("query.isActive", { view })).toBe(query.isActive(view));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("sizeOf", { e: { tag: "nothing" } })).rejects.toThrow();
    await expect(call("parse", { text: 3 })).rejects.toThrow();
  });
});

describe("vex.evaluate", () => {
  it("gives the result of generated formulas at each key, as the home does", async () => {
    let errors = 0;
    await fc.assert(
      fc.asyncProperty(formulas, async (program) => {
        const { results } = await call<{ results: { result: { ok: boolean } }[] }>("evaluate", { program, space: { kind: "array", records: ROWS } });
        if (!results[0]!.result.ok) errors++;
        expect(results).toEqual(atEachKey(program, home.space.array(ROWS)));
      }),
      params("evaluate"),
    );
    // The cases have formulas with a value and formulas with an error
    expect(errors).toBeGreaterThan(5);
    expect(errors).toBeLessThan(95);
  });

  it("evaluates a document over each kind of space", async () => {
    const program = home.toDocument(ADD_ONE);
    if (!program.ok) throw new Error("no document");
    const byKey = { a: ROWS[0]!, b: ROWS[1]! };
    const spaces: [Record<string, unknown>, home.Space][] = [
      [{ kind: "array", records: ROWS }, home.space.array(ROWS)],
      [{ kind: "record", records: byKey }, home.space.record(byKey)],
      [{ kind: "grid", rows: [ROWS, ROWS] }, home.space.grid([ROWS, ROWS])],
      [{ kind: "tree", records: byKey, parents: { b: "a" } }, home.space.tree(byKey, { b: "a" })],
      [{ kind: "graph", records: byKey, edges: { a: ["b"] } }, home.space.graph(byKey, { a: ["b"] })],
    ];
    for (const [data, over] of spaces) {
      const { results } = await call<{ results: unknown[] }>("evaluate", { program: program.value, space: data });
      expect(results, String(data["kind"])).toEqual(atEachKey(program.value, over));
    }
  });

  it("starts at the named keys, and reads the variables", async () => {
    const program = home.app("add", home.ref("n"), home.v("bonus"));
    const input = { program, space: { kind: "array", records: ROWS }, keys: ["1", "9"], vars: { bonus: 10 }, maxStep: "A", domains: ["Num"] };
    const { results } = await call<{ results: { key: string; result: home.Result<unknown> }[] }>("evaluate", input);
    expect(results[0]).toEqual({ key: "1", result: { ok: true, value: 15 } });
    // A key that is not in the space gives an error, not an exception
    expect(results[1]!.result).toMatchObject({ ok: false, error: { kind: "unknown-key" } });
  });
});

describe("the query procedures with named domains", () => {
  const TASKS = [
    { id: "a", kind: "ask", state: "open", search: "pick a name", rank: 3 },
    { id: "b", kind: "ask", state: "done", search: "pick a color", rank: 1 },
    { id: "c", kind: "note", state: "open", search: "a dark mode", rank: 2 },
  ];

  it("gives the matches and the counts of a view, as the home does", async () => {
    const view = { text: "pick", where: { state: ["open"] } };
    const expected = query.matchView(view, TASKS, { domains: [TextDomain, BoolDomain, NumDomain] });
    const found = await call<{ matches: string[]; counts: Record<string, Record<string, number>> }>("query.matchView", { view, records: TASKS });
    expect(found.matches).toEqual(["a"]);
    expect(found).toEqual({ active: true, matches: expected.matches, counts: Object.fromEntries([...expected.counts].map(([field, values]) => [field, Object.fromEntries(values)])) });
    const facets = await call<{ counts: object }>("query.matchView", { view: { text: "dark" }, records: TASKS, facets: ["kind"], searchField: "search", domains: ["Text", "Bool"] });
    expect(facets).toEqual({ active: true, matches: ["c"], counts: { kind: { note: 1 } } });
  });

  it("sorts the ids by a field", async () => {
    const input = { ids: ["a", "b", "c"], records: TASKS, sort: { field: "rank", dir: "asc" } };
    expect(await call("query.sortIds", input)).toEqual({ ids: ["b", "c", "a"] });
    expect(await call("query.sortIds", { ...input, sort: { field: "rank", dir: "desc" } })).toEqual({ ids: ["a", "c", "b"] });
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[vexManifest, home], [vexQueryManifest, query]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["vex", "evaluate"];
  const NAME = PATH.join(".");
  const INPUT = { program: home.ref("n"), space: { kind: "array", records: [{ n: SECRET }] } };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual({ results: [{ key: "0", result: { ok: true, value: SECRET } }] });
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
