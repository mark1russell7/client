/**
 * The tests of the procedures of `@procedures/vex-compiler`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/vex-compiler/module";
import { app, lit, ref, toDocument, type Expr } from "@mark1russell7/vex";
import { domainsOf } from "@procedures/vex/domains";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vexCompilerManifest, vexCompilerModule } from "./module.js";

const registry = createRegistry(vexCompilerModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["vex", "compiler", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`vex-compiler: ${name}`), numRuns });

type Emitted = { ok: true; source: string } | { ok: false; reason: string };
const SCHEMA = { fields: { n: "number" } } as const;
const ADD_ONE = app("add", ref("n"), lit(1));
const domains = domainsOf();

/** This function loads the source of a module and gives its run. The source is an ES module with no import. */
const load = async (emitted: Emitted): Promise<(...args: unknown[]) => unknown> => {
  if (!emitted.ok) throw new Error(emitted.reason);
  const module = (await import(`data:text/javascript,${encodeURIComponent(emitted.source)}`)) as { run: (...args: unknown[]) => unknown };
  return module.run;
};

/** Formulas of the field n, to a small depth. */
const formulas: fc.Arbitrary<Expr> = fc.letrec<{ term: Expr }>((tie) => ({
  term: fc.oneof(
    { maxDepth: 3 },
    fc.constant(ref("n")),
    fc.integer({ min: -9, max: 9 }).map((value) => lit(value)),
    fc.tuple(fc.constantFrom("add", "subtract", "multiply", "none"), tie("term"), tie("term")).map(([op, a, b]) => app(op, a, b)),
  ),
})).term;

describe("vex.compiler.emitModule", () => {
  it("prints a module that runs with no library", async () => {
    const run = await load(await call<Emitted>("emitModule", { program: ADD_ONE, schema: SCHEMA }));
    expect(run([{ n: 2 }, { n: 5 }], {})).toEqual([3, 6]);
  });

  it("gives the source of the home for generated formulas, and the reason of a formula with none", async () => {
    let refused = 0;
    await fc.assert(
      fc.asyncProperty(formulas, async (program) => {
        const emitted = await call<Emitted>("emitModule", { program, schema: SCHEMA });
        if (!emitted.ok) refused++;
        expect(emitted).toEqual(home.emitModule(program, { domains, schema: SCHEMA }));
      }),
      params("emitModule", 40),
    );
    expect(refused).toBeGreaterThan(0);
    expect(refused).toBeLessThan(40);
  });

  it("takes a document and each option", async () => {
    const document = toDocument(ADD_ONE);
    if (!document.ok) throw new Error("no document");
    const options = { name: "total", space: "tree", maxStep: "C", fuse: false, lists: "plain", keys: true, faults: "throw" } as const;
    const emitted = await call<Emitted>("emitModule", { program: document.value, schema: SCHEMA, domains: ["Num"], ...options });
    expect(emitted).toEqual(home.emitModule(document.value, { domains: domainsOf(["Num"]), schema: SCHEMA, ...options }));
    expect(emitted).toMatchObject({ ok: true, source: expect.stringContaining("export function total(") as string });
  });
});

describe("vex.compiler.emitSheetModule", () => {
  it("prints the columns of a sheet, with the formula of one cell", async () => {
    const columns = { next: ADD_ONE, twice: app("multiply", ref("n"), lit(2)) };
    const cells = { twice: { "1": lit(0) } };
    const emitted = await call<Emitted>("emitSheetModule", { columns, cells, schema: SCHEMA, kinds: { next: "number" }, budget: 100 });
    expect(emitted).toEqual(
      home.emitSheetModule(new Map(Object.entries(columns)), { domains, schema: SCHEMA, cells: new Map([["twice", new Map([["1", lit(0)]])]]), kinds: { next: "number" }, budget: 100 }),
    );
    expect((await load(emitted))([{ n: 2 }, { n: 5 }], {})).toEqual({ next: [3, 6], twice: [4, 0] });
  });

  it("gives a reason for a field that is not in the schema", async () => {
    expect(await call("emitSheetModule", { columns: { a: ref("gone") }, schema: SCHEMA })).toMatchObject({ ok: false, reason: expect.stringContaining("gone") as string });
  });
});

describe("the coverage of the home", () => {
  it("has a procedure or an exemption for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[vexCompilerManifest, home]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["vex", "compiler", "emitModule"];
  const NAME = PATH.join(".");
  const INPUT = { program: ref(SECRET), schema: SCHEMA };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(json(home.emitModule(ref(SECRET), { domains, schema: SCHEMA })));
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
