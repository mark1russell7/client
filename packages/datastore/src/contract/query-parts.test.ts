/** The closed list of the parts that a store gets. A part of a newer version of the language is for the core. */

import type { QueryDocument } from "@mark1russell7/coeval/query";
import { describe, expect, it } from "vitest";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { conditionsOf } from "./conditions.js";
import { prepareQuery, type PreparedQuery } from "./planner.js";
import { canNarrow, storeKnows } from "./query-parts.js";
import { schemaOf } from "./schema.js";

const PEOPLE = { format: "query/1", from: { table: "people" } } as const;
const TASKS = { table: "tasks", on: [{ left: "people._id", right: "tasks.owner" }] };

/** This function gives a query with parts that the types of this version do not have. */
const withParts = (parts: object): QueryDocument => ({ ...PEOPLE, ...parts });

describe("storeKnows", () => {
  it.each([
    ["no part", {}],
    ["each part of a store", { joins: [TASKS, { ...TASKS, as: "more", kind: "left" }, { ...TASKS, as: "last", kind: "inner" }], compute: [{ as: "a", value: { op: "add", args: [{ column: "people.age" }, { value: 1 }] } }], where: { "people.age": 1 }, group: { by: ["people.name"], totals: ["count", "sum", "min", "max", "mean"].map((fn) => ({ as: fn, fn, column: "people.age" })), having: { sum: 1 } }, order: [{ column: "sum" }], limit: 1, select: [{ column: "sum" }] }],
    ["a part with no value, and a mark that is off", { distinct: false, sets: undefined }],
  ])("is true for a query with %s", (_what, parts) => expect(storeKnows(withParts(parts))).toBe(true));

  it.each([
    ["distinct", { distinct: true }],
    ["sets", { sets: [{ op: "union", query: { from: { table: "people" } } }] }],
    ["a right join", { joins: [{ ...TASKS, kind: "right" }] }],
    ["a full join", { joins: [TASKS, { ...TASKS, as: "more", kind: "full" }] }],
    ["a median", { group: { totals: [{ as: "m", fn: "median", column: "people.age" }] } }],
    ["a percentile", { group: { totals: [{ as: "n", fn: "count" }, { as: "p", fn: "percentile", percent: 5, column: "people.age" }] } }],
    ["a new part of the document", { offset: 5 }],
    ["a new part of a join", { joins: [{ ...TASKS, lateral: true }] }],
    ["a new part of a group", { group: { rollup: true } }],
    ["a new part of a total", { group: { totals: [{ as: "n", fn: "count", column: "people.age", distinct: true }] } }],
    ["a new operation", { compute: [{ as: "a", value: { op: "add", args: [{ value: 1 }, { op: "modulo", args: [] }] } }] }],
    ["a new operation over a group", { group: { compute: [{ as: "a", value: { op: "modulo", args: [] } }] } }],
  ])("is false for a query with %s", (_what, parts) => expect(storeKnows(withParts(parts))).toBe(false));
});

describe("the conditions of a query for a read of fewer rows", () => {
  /** This function gives the columns with a condition for each table. */
  const conditions = (parts: object, unknown: object = {}): object => {
    const prepared = prepareQuery(withParts(parts), schemaOf(CONTRACT_CATALOG));
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.problems));
    const later: PreparedQuery = { ...prepared, query: { ...prepared.query, ...unknown } };
    return Object.fromEntries([...conditionsOf(later)].map(([table, found]) => [table, found.map(({ column }) => column)]));
  };
  const select = [{ column: "people.name" }];
  const where = { "people.age": 24 };
  const ofTasks = { op: "union", query: { from: { table: "tasks" }, where: { "tasks.points": { $gt: 1 } }, select: [{ column: "tasks.title" }] } };

  it("come from the filter of the query that reads the table", () => {
    expect(conditions({ where, select, sets: [ofTasks] })).toEqual({ people: ["age"], tasks: ["points"] });
    expect(conditions({ where, select, distinct: true })).toEqual({ people: ["age"] });
  });

  it("are not there for a table that two queries read, because the second query needs its other rows", () => {
    expect(conditions({ where, select, sets: [{ op: "except", query: { from: { table: "people" }, select } }] })).toEqual({});
  });

  it("are not there for a query with a part that this version does not know", () => {
    expect(conditions({ where, select })).toEqual({ people: ["age"] });
    expect(conditions({ where, select }, { windows: [1] })).toEqual({});
    expect(canNarrow(withParts({ sets: [{ op: "union", query: { from: { table: "people" }, windows: [1] } }] }))).toBe(false);
  });
});
