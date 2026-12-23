/** The tests of the keys and the rules of a table: how a row and a change of the catalog follow them. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { ok } from "@mark1russell7/optional";
import { describe, expect, it } from "vitest";
import type { Catalog, KeyRecord, RuleRecord } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { openDatastore } from "./index.js";
import { ruleProblems, schemaOf, testOf } from "./schema.js";

const people = CONTRACT_CATALOG.tables[0]!;
const idOf = (name: string): string => CONTRACT_CATALOG.columns.find((column) => column.table === people.id && column.name === name)!.id;
const [name, age] = [idOf("name"), idOf("age")];
const key = (id: string, fields: readonly string[]): KeyRecord => ({ id: `key-${id.padEnd(10, "0")}`, container: people.id, name: id, fields });
const rule = (id: string, schema: RuleRecord["schema"], field?: string): RuleRecord => ({ id: `rul-${id.padEnd(10, "0")}`, container: people.id, name: id, schema, ...(field === undefined ? {} : { field }) });
const withParts = (keys: readonly KeyRecord[], rules: readonly RuleRecord[] = []): Catalog => ({ ...CONTRACT_CATALOG, keys, rules });

const PAIR = key("pair", [name, age]);
const ADULT = rule("adult", { type: "number", minimum: 18 }, age);
const NAMED = rule("named", { type: "object", required: [name] });

/** This function opens a store. The change of the test is the next catalog. */
const open = (catalog: Catalog) => openDatastore({ catalog, adapter: memoryAdapter(), changes: { apply: (_catalog, [next]: readonly Catalog[]) => ok(next!), problemText: String } });
const problemsOf = async (call: () => Promise<unknown>): Promise<unknown> => ((await rejects(call, "the write")) as { problems?: unknown }).problems;

describe("the test of a JSON Schema", () => {
  it("permits the values of the schema, and no value for a schema with a problem", () => {
    expect([1, "1"].map(testOf({ type: "number" }))).toEqual([true, false]);
    expect([1, "1"].map(testOf({ type: "no such type" }))).toEqual([false, false]);
  });
});

describe("the keys of a table", () => {
  it("are over the list of the columns: two rows can have one equal value, and not two", async () => {
    const table = open(withParts([PAIR])).collection("people");
    await table.set("p1", row("p1", { name: "Ada", age: 36 }));
    await table.set("p2", row("p2", { name: "Ada", age: 37 }));
    expect(await problemsOf(() => table.set("p3", row("p3", { name: "Ada", age: 36 })))).toEqual([expect.objectContaining({ capability: "unique", table: people.id, row: "p3" })]);
    // A key does not hold a row with an empty cell.
    await table.set("p4", row("p4", { name: "Ada" }));
    await table.set("p5", row("p5", { name: "Ada" }));
    expect(await table.getAll()).toHaveLength(4);
  });

  it("are one time in the schema when two keys have the same columns", () => {
    const view = schemaOf(withParts([PAIR, key("again", [name, age]), key("name", [name])])).byId.get(people.id)!;
    expect(view.unique.map((columns) => columns.map(({ id }) => id))).toEqual([[name, age], [name]]);
  });

  it("are not permitted when two rows of the table break the new key", async () => {
    const store = open(CONTRACT_CATALOG);
    for (const id of ["p1", "p2"]) await store.collection("people").set(id, row(id, { name: "Ada", age: 36 }));
    const refused = await store.change([withParts([PAIR])]);
    expect(refused).toMatchObject({ ok: false, rows: ["p1", "p2"].map((row) => ({ capability: "unique", row })) });
    expect(store.catalog).toBe(CONTRACT_CATALOG);
    await store.collection("people").delete("p2");
    expect(await store.change([withParts([PAIR])])).toMatchObject({ ok: true });
  });
});

describe("the rules of a table", () => {
  it("give the id of the rule and of its column, and an empty cell follows a rule of a column", () => {
    const view = schemaOf(withParts([], [ADULT, NAMED])).byId.get(people.id)!;
    expect(ruleProblems(view, { "s_name": "Ada", "s_age": 36 }).length + ruleProblems(view, { "s_name": "Ada", "s_age": null }).length).toBe(0);
    expect(ruleProblems(view, { "s_name": null, "s_age": 7 })).toEqual([
      { column: age, rule: ADULT.id, problem: "the value breaks a rule" },
      { rule: NAMED.id, problem: "the row breaks a rule" },
    ]);
  });

  it("refuse a row, and a new rule that a row breaks", async () => {
    const store = open(withParts([], [ADULT]));
    expect(await problemsOf(() => store.collection("people").set("p1", row("p1", { name: "Ada", age: 7 })))).toEqual([{ capability: "values", table: people.id, row: "p1", column: age, rule: ADULT.id, problem: "the value breaks a rule" }]);
    await store.collection("people").set("p1", row("p1", { name: "Ada", age: 36 }));
    const old = { ...ADULT, schema: { type: "number" as const, minimum: 40 } };
    const refused = await store.change([withParts([], [old])]);
    expect(refused).toMatchObject({ ok: false, rows: [{ row: "p1", rule: ADULT.id }] });
    // A person reads the name of the rule, and a signal has only the id.
    expect(refused.ok ? [] : refused.problems).toEqual([expect.stringContaining("adult")]);
  });

  it("read the rows again only for a new text of a rule", () => {
    const texts = (catalog: Catalog) => schemaOf(catalog).byId.get(people.id)!.rules.map(({ text }) => text);
    expect(texts(withParts([], [{ ...ADULT, name: "grown" }]))).toEqual(texts(withParts([], [ADULT])));
    expect(texts(withParts([], [{ ...ADULT, schema: { type: "number" } }]))).not.toEqual(texts(withParts([], [ADULT])));
    // A rule of the full row reads each column, so a new column gives a new text.
    const fewer = { ...withParts([], [NAMED]), columns: CONTRACT_CATALOG.columns.filter(({ id }) => id !== age) };
    expect(texts(fewer)).not.toEqual(texts(withParts([], [NAMED])));
  });
});
