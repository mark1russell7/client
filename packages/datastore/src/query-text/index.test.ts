/** The tests of the plan of a query in words. */

import fc from "fast-check";
import type { QueryDocument } from "@mark1russell7/coeval/query";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { explainQuery, type CapabilityList, type PlanStep } from "../contract/index.js";
import { MEMORY_CAPABILITIES } from "../memory/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { catalogs } from "../../test/arbitraries.js";
import { tablesOf } from "../../test/cases.js";
import { queryNumbers, queryOf } from "../../test/queries.js";
import { isOpenQuery, planText, wholeTables, type PlanTextOptions } from "./index.js";

const query = (more: object = {}): QueryDocument => ({ format: "query/1", from: { table: "parts" }, ...more }) as QueryDocument;

/** A list whose lines tell their level and their id, so a test sees which line gives a reason. */
const listOfLevel = (level: "store" | "core"): CapabilityList => Object.fromEntries(Object.keys(MEMORY_CAPABILITIES).map((id) => [id, { level, how: `${level} ${id}`, evidence: "contract" }])) as unknown as CapabilityList;
const STORE = listOfLevel("store");

const step = (name: PlanStep["step"], by: PlanStep["by"] = "store", capability?: PlanStep["capability"]): PlanStep => ({ step: name, by, ...(capability && { capability }) });
const words = (one: QueryDocument, steps: readonly PlanStep[], options?: PlanTextOptions): string[] => planText(one, steps, STORE, options).lines.map((line) => line.words);

describe("planText", () => {
  it("gives each step its words, with the names of the query", () => {
    const whole = query({
      joins: [{ table: "bins", as: "box", on: [] }, { table: "shelves", kind: "full", on: [] }],
      compute: [{ as: "cost" }, { as: "tax" }],
      where: { "parts.count": 4 },
      group: { by: ["parts.name", "box.name"] },
      distinct: true,
      order: [{ column: "n" }, { column: "cost" }, { column: "tax" }],
      limit: 1,
      select: [{ column: "n" }],
    });
    const steps = [step("from"), step("joins", "store", "full-join"), step("compute", "store", "filter"), step("where", "store", "filter"), step("group", "store", "totals"), step("distinct", "store", "totals"), step("order", "store", "filter"), step("limit", "store", "filter"), step("select")];
    const { lines } = planText(whole, steps, STORE);
    expect(lines.map((line) => [line.words, line.capability, line.how])).toEqual([
      ["Read the rows of parts", "index", "store index"],
      ["Read the rows of bins", "index", "store index"],
      ["Link box", "link", "store link"],
      ["Read the rows of shelves", "index", "store index"],
      ["Link shelves", "full-join", "store full-join"],
      ["Calculate cost and tax", "filter", "store filter"],
      ["Keep the rows that match the filter", "filter", "store filter"],
      ["Make a group for each parts.name and box.name", "totals", "store totals"],
      ["Keep one of each group of equal rows", "totals", "store totals"],
      ["Put the rows in the order of n, cost and tax", "filter", "store filter"],
      ["Keep the first 1 row", "filter", "store filter"],
      ["Give 1 column", undefined, "The store gives the columns."],
    ]);
  });

  it("gives the words of one total, of each column and of each set", () => {
    const sets = (["union", "union-all", "intersect", "except"] as const).map((op) => ({ op, query: { from: { table: "seeds" }, joins: [{ table: "bags", on: [] }] } }));
    expect(words(query({ group: { totals: [] }, sets }), [step("group", "store", "totals"), step("sets", "store", "sets"), step("select", "core")])).toEqual([
      "Make one total of all the rows",
      ...["Add the rows of", "Add each row, also an equal one, of", "Keep only the rows that are also in", "Remove the rows that are in"].flatMap((one) => ["Read the rows of seeds", "Read the rows of bags", `${one} the query of seeds`]),
      "Give each column",
    ]);
  });

  it("tells that the core does a step that the store can do, and does not give the reason of the store", () => {
    const [, where] = planText(query({ where: { a: 1 } }), [step("from", "core"), step("where", "core", "filter")], STORE).lines;
    expect(where).toMatchObject({ by: "core", how: "The core does this step on the rows that the store gives." });
    expect(planText(query({ where: { a: 1 } }), [step("where", "core", "filter")], listOfLevel("core")).lines[0]!.how).toBe("core filter");
  });

  it("counts the rows of each table, and gives no sum when one count is not known", () => {
    const joined = query({ joins: [{ table: "bins", on: [] }] });
    const steps = [step("from"), step("joins", "store", "link")];
    const known = planText(joined, steps, STORE, { rowsOf: (table) => (table === "parts" ? 1_200 : 1), reads: "event-rows" });
    expect(known).toMatchObject({ read: 1_201, whole: [], lines: [{ words: "Read 1,200 rows of parts", rows: 1_200, how: "store event-rows" }, { words: "Read 1 row of bins", rows: 1 }, {}] });
    const unknown = planText(joined, steps, STORE, { rowsOf: (table) => (table === "parts" ? 0 : undefined) });
    expect(unknown).not.toHaveProperty("read");
    expect(unknown.lines[0]).toMatchObject({ rows: 0 });
    expect(unknown.lines[1]).not.toHaveProperty("rows");
  });

  it("has a line for each step of each plan of the planner, in the order of the work, and no empty word", () => {
    let core = 0;
    fc.assert(
      fc.property(catalogs, queryNumbers, (catalog, numbers) => {
        if (tablesOf(catalog).length === 0) return;
        const document = queryOf(catalog, numbers);
        if (document === undefined) return;
        const plan = explainQuery(document, catalog, MEMORY_CAPABILITIES);
        if (!plan.ok) return;
        const { lines, whole } = planText(document as QueryDocument, plan.steps, MEMORY_CAPABILITIES);
        expect([...new Set(lines.map((line) => line.step))]).toEqual(plan.steps.map((one) => one.step));
        for (const line of lines) {
          expect(line.how).not.toBe("");
          expect(line.words).not.toMatch(/undefined|\s$|\s{2}/);
        }
        if (lines.some(({ by }) => by === "core")) core += 1;
        for (const table of whole) expect(lines.some((line) => line.words === `Read the rows of ${table}`)).toBe(true);
      }),
      { seed: seedOf("datastore: the words of a plan"), numRuns: 200 },
    );
    expect(core).toBeGreaterThan(20);
  });
});

describe("wholeTables", () => {
  it("gives a table with no filter and no link", () => {
    expect(wholeTables(query())).toEqual(["parts"]);
    expect(wholeTables(query({ where: {}, joins: [], limit: 1 }))).toEqual(["parts"]);
    expect(wholeTables(query({ where: { a: 1 } }))).toEqual([]);
    expect(wholeTables(query({ joins: [{ table: "bins", on: [] }] }))).toEqual([]);
    expect(isOpenQuery({ where: { a: 1 } })).toBe(false);
  });

  it("reads the queries of a union, and gives no table when a set takes rows away", () => {
    const set = (op: string, more: object = {}) => ({ op, query: { from: { table: "seeds" }, ...more } });
    expect(wholeTables(query({ sets: [set("union"), set("union-all")] }))).toEqual(["parts", "seeds"]);
    expect(wholeTables(query({ where: { a: 1 }, sets: [set("union")] }))).toEqual(["seeds"]);
    expect(wholeTables(query({ sets: [set("union", { where: { a: 1 } })] }))).toEqual(["parts"]);
    expect(wholeTables(query({ sets: [set("union"), set("except")] }))).toEqual([]);
  });
});

it("fits the plan of the contract catalog", () => {
  const plan = explainQuery(query({ from: { table: "people" } }), CONTRACT_CATALOG, MEMORY_CAPABILITIES);
  if (!plan.ok) throw new Error("no plan");
  expect(planText(query({ from: { table: "people" } }), plan.steps, MEMORY_CAPABILITIES).lines.map((line) => line.words)).toEqual(["Read the rows of people", "Give each column"]);
});
