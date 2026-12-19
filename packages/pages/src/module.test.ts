/**
 * The tests of the procedures of the catalog. The procedures give what the entry `/catalog` of splay gives. Two seeded
 * properties hold the rules of the item: `components.rank` gives the same order for the same input, and
 * `components.validate` refuses each props value that the JSON Schema of the component refuses.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as catalog from "@mark1russell7/splay/catalog";
import { createRegistry, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { CATALOG, FIGURES, TABLE } from "../test/catalog.js";
import { CatalogError, createPagesModule, pagesModule, registerPagesProcedures } from "./module.js";
import type { ComponentsValidateOutput } from "./types.js";

/** The number of runs of each property. */
const RUNS = 100;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`pages procedures: ${name}`), numRuns: RUNS });

const registry = createRegistry(createPagesModule({ catalog: CATALOG }));
const callIn = async <T>(on: ProcedureRegistry, name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["components", name], input, { registry: on }))) as T;
const call = <T>(name: string, input: unknown): Promise<T> => callIn<T>(registry, name, input);

describe("the procedures give what the catalog of splay gives", () => {
  it("lists the records with a filter, in catalog order", async () => {
    expect(await call("list", {})).toEqual(catalog.list(CATALOG));
    expect((await call<{ id: string }[]>("list", { place: "reply" })).map((r) => r.id)).toEqual(["figures", "chart.time-series", "table"]);
    expect((await call<{ id: string }[]>("list", { shape: "table" })).map((r) => r.id)).toEqual(["table"]);
    expect((await call<{ id: string }[]>("list", { kind: "text" })).map((r) => r.id)).toEqual(["note"]);
  });

  it("describes a component, and gives null for an unknown id", async () => {
    expect(await call("describe", { id: "table" })).toEqual(catalog.describe(CATALOG, "table"));
    expect(await call("describe", { id: "nothing" })).toBeNull();
  });

  it("ranks the components for rows and words", async () => {
    const query = { rows: { figures: [{ label: "Cost", value: 3 }] }, words: ["glance"] };
    expect(await call("rank", query)).toEqual(catalog.rank(CATALOG, query));
    expect((await call<{ id: string }[]>("rank", { words: ["table"] }))[0]?.id).toBe("table");
  });

  it("validates props and rows, with the JSON Pointer of each problem", async () => {
    expect(await call("validate", { id: "figures", ...FIGURES.preview })).toEqual({ valid: true, problems: [] });
    const bad = await call<ComponentsValidateOutput>("validate", { id: "figures", props: { slots: 9 }, rows: { figures: [] } });
    expect(bad.valid).toBe(false);
    expect(bad.problems.map((p) => p.pointer)).toEqual(expect.arrayContaining(["/props/slots"]));
  });

  it("refuses rows above the row limit in validate and rank", async () => {
    const small = createRegistry(createPagesModule({ catalog: CATALOG, limits: { maxRows: 2 } }));
    const rows = { rows: [{ a: 1 }, { a: 2 }, { a: 3 }] };
    expect(await callIn(small, "validate", { id: "table", rows })).toEqual({ valid: false, problems: [{ pointer: "/rows", words: "expected 2 rows or fewer, found 3" }] });
    await expect(invokePath(["components", "rank"], { rows }, { registry: small })).rejects.toThrow(/row limit/);
  });

  it("refuses an input field that the schema does not name", async () => {
    await expect(invokePath(["components", "list"], { colour: "red" }, { registry })).rejects.toThrow();
  });
});

describe("the module of a host", () => {
  it("refuses a bad catalog at the start, with the pointer of each problem", () => {
    const bad = [TABLE, { ...TABLE }];
    expect(() => createPagesModule({ catalog: bad })).toThrow(CatalogError);
    try {
      createPagesModule({ catalog: [{ ...TABLE, module: { href: "https://example.com/x.js", export: "mount" } }] });
    } catch (error) {
      expect((error as CatalogError).problems.some((p) => p.pointer.startsWith("/0/module/href"))).toBe(true);
    }
  });

  it("has an empty catalog in the default module, and registers the procedures of the components and the charts", async () => {
    expect(await callIn(createRegistry(pagesModule), "list", {})).toEqual([]);
    const own = createRegistry();
    registerPagesProcedures(own);
    for (const name of ["list", "describe", "rank", "validate", "draw"]) expect(own.has(["components", name])).toBe(true);
    for (const name of ["check", "propose"]) expect(own.has(["charts", name])).toBe(true);
  });
});

describe("the properties of rank and validate (seeded)", () => {
  /** The words of the questions: the fit words of the records, and other text. */
  const words = fc.array(fc.oneof(fc.constantFrom("trend", "time", "table", "list", "glance", "total", "note", "TABLE"), fc.string({ maxLength: 8 })), { maxLength: 5 });
  /** The data: rows of some shapes of the records, and other values. */
  const rows = fc.oneof(
    fc.constant(undefined),
    fc.record({ figures: fc.array(fc.record({ label: fc.string({ maxLength: 4 }), value: fc.integer() }), { maxLength: 8 }) }),
    fc.record({ points: fc.array(fc.record({ time: fc.constantFrom("2026-12-01", "2026-12-02"), value: fc.integer() }), { maxLength: 4 }) }),
    fc.record({ rows: fc.array(fc.record({ name: fc.string({ maxLength: 4 }) }), { maxLength: 4 }) }),
    fc.jsonValue({ maxDepth: 2 }),
  );
  const place = fc.option(fc.constantFrom("reply", "page", "ask"), { nil: undefined });
  const query = fc.record({ rows, words, place }).map((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)));

  it("components.rank gives the same order for the same input, whatever the order of the catalog", async () => {
    await fc.assert(
      fc.asyncProperty(query, fc.shuffledSubarray([...CATALOG], { minLength: CATALOG.length }), async (input, shuffled) => {
        const first = await call<{ id: string; score: number }[]>("rank", input);
        const second = await call<{ id: string; score: number }[]>("rank", structuredClone(input));
        const other = await callIn<{ id: string; score: number }[]>(createRegistry(createPagesModule({ catalog: shuffled })), "rank", input);
        expect(second).toEqual(first);
        expect(other).toEqual(first);
        for (let i = 1; i < first.length; i++) expect(first[i - 1]!.score).toBeGreaterThanOrEqual(first[i]!.score);
      }),
      params("rank order"),
    );
  });

  /**
   * The oracle of the props schema of `figures`, written by hand: a record with no field other than `slots`, and
   * `slots` absent or an integer from 1 to 6.
   */
  const figuresAccepts = (props: unknown): boolean => {
    if (props === null || typeof props !== "object" || Array.isArray(props)) return false;
    const keys = Object.keys(props);
    if (keys.some((key) => key !== "slots")) return false;
    if (!keys.includes("slots")) return true;
    const slots = (props as { slots: unknown }).slots;
    return typeof slots === "number" && Number.isInteger(slots) && slots >= 1 && slots <= 6;
  };

  /** Props values: JSON values, and records with a `slots` field of each kind. */
  const props = fc.oneof(
    fc.jsonValue({ maxDepth: 2 }),
    fc.record(
      { slots: fc.oneof(fc.integer({ min: -3, max: 10 }), fc.double({ noNaN: true, noDefaultInfinity: true, min: -10, max: 10 }), fc.string({ maxLength: 3 }), fc.constant(null)) },
      { requiredKeys: [] },
    ),
    fc.record({ slots: fc.integer({ min: 1, max: 6 }), other: fc.jsonValue({ maxDepth: 1 }) }),
  );

  it("components.validate refuses the props that the JSON Schema of the component refuses, and only those", async () => {
    await fc.assert(
      fc.asyncProperty(props, async (value) => {
        const result = await call<ComponentsValidateOutput>("validate", { id: "figures", props: value, rows: FIGURES.preview.rows });
        const propProblems = result.problems.filter((p) => p.pointer === "/props" || p.pointer.startsWith("/props/"));
        expect(propProblems.length > 0).toBe(!figuresAccepts(value));
        expect(result.valid).toBe(figuresAccepts(value));
      }),
      params("validate props"),
    );
  });
});
