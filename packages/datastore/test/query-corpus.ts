/**
 * Queries that use each part of the query document, and rows with the cells that stores disagree about: an empty cell, a zero, a space
 * at the end, a different case and a text out of the first plane of Unicode. The tests compare the result of a store with the result of
 * the memory adapter, which uses the reference evaluator.
 *
 * The corpus has no text from U+E000 to U+FFFF. An SQL store sorts texts by their code points, and the evaluator sorts them by their
 * UTF-16 code units. The two orders differ only there.
 */

import type { Datastore, DatastoreRow, DatastoreWrite } from "../src/contract/index.js";
import { row } from "../src/testing/fixtures.js";

const people: readonly DatastoreRow[] = [
  row("p1", { name: "Ada", age: 36, born: "1990-12-10", active: true, page: "https://example.com/ada" }),
  row("p2", { name: "ada", age: 0, active: false }),
  row("p3", { name: "ada ", age: 0, born: "2000-02-29", active: true }),
  row("p4", { name: "Élan", age: -2.5 }),
  row("p5", { name: "\u{1F33B} sun", age: 1e15, active: false }),
  row("p6", { name: "\u00E9lan", age: 0.1 }),
  row("p7", { name: "it's `a` \"b\" \\ %_", age: 36, active: true }),
  row("p8", { name: "", age: 24 }),
  row("p9", { name: "No age" }),
];
const tasks: readonly DatastoreRow[] = [
  row("t1", { title: "Dig", points: 5, owner: "p1" }),
  row("t2", { title: "Water", points: 2, owner: "p1", helper: "p2" }),
  row("t3", { title: "Plant", points: 3, owner: "p4", helper: "p4" }),
  row("t4", { title: "Rest" }),
  row("t5", { points: 0, owner: "p2" }),
];

/** The writes that fill a store with the catalog of the contract tests for the queries. */
export const CORPUS_ROWS: readonly DatastoreWrite[] = [
  ...people.map((one): DatastoreWrite => ({ type: "set", table: "people", id: one.id, row: one })),
  ...tasks.map((one): DatastoreWrite => ({ type: "set", table: "tasks", id: one.id, row: one })),
];

const BY_ID = [{ column: "people._id" }] as const;
const some = (column: string, condition: unknown): object => ({ format: "query/1", from: { table: "people" }, where: { [column]: condition }, order: BY_ID, select: [{ column: "people._id", as: "id" }] });
const op = (name: string, ...args: readonly unknown[]): object => ({ op: name, args });
const col = (column: string): object => ({ column });
const computed = (value: object): object => ({ format: "query/1", from: { table: "people" }, compute: [{ as: "value", value }], order: BY_ID, select: [{ column: "people._id", as: "id" }, { column: "value", as: "value" }] });

/** The queries by a name. */
export const CORPUS: Readonly<Record<string, object>> = {
  "each column": { format: "query/1", from: { table: "people" }, order: BY_ID },
  "an equal text": some("people.name", "ada"),
  "an equal number": some("people.age", 0),
  "an equal yes-no": some("people.active", false),
  "an equal empty cell": some("people.active", null),
  "$eq of a text with quotes": some("people.name", { $eq: "it's `a` \"b\" \\ %_" }),
  "$ne of a text": some("people.name", { $ne: "Ada" }),
  "$ne of a cell that can be empty": some("people.active", { $ne: true }),
  "$in": some("people.age", { $in: [36, 0.1, 24] }),
  "$in with no value": some("people.age", { $in: [] }),
  "$in with a null": some("people.age", { $in: [36, null] }),
  "$in with only a null": some("people.age", { $in: [null] }),
  "$in of texts": some("people.name", { $in: ["Ada", "ada", null] }),
  "$nin": some("people.age", { $nin: [36, 24] }),
  "$nin with no value": some("people.age", { $nin: [] }),
  "$nin with a null": some("people.age", { $nin: [36, null] }),
  "$exists": some("people.born", { $exists: true }),
  "$exists of an empty cell": some("people.born", { $exists: false }),
  "$gt and $lte of a number": some("people.age", { $gt: 0, $lte: 36 }),
  "$gte of a text": some("people.name", { $gte: "a" }),
  "$lt of a text": some("people.name", { $lt: "\u{1F33B}" }),
  "$lt of a date": some("people.born", { $lt: "2000-01-01" }),
  "$not": some("people.age", { $not: { $gte: 1 } }),
  "$not of $in": some("people.age", { $not: { $in: [36] } }),
  "$not of $in with a null": some("people.age", { $not: { $in: [36, null] } }),
  "$nor of an $or with $in and $gt": {
    format: "query/1",
    from: { table: "people" },
    where: { $nor: [{ $or: [{ "people.age": { $in: [0] } }, { "people.age": { $gt: 24 } }] }] },
    order: BY_ID,
    select: [{ column: "people._id", as: "id" }],
  },
  "$and, $or and $nor": {
    format: "query/1",
    from: { table: "people" },
    where: { $and: [{ "people.name": { $ne: "Ada" } }, { $or: [{ "people.age": { $gt: 20 } }, { "people.active": true }] }], $nor: [{ "people.age": 24 }] },
    order: BY_ID,
    select: [{ column: "people._id", as: "id" }],
  },
  "a filter with no condition": { format: "query/1", from: { table: "people" }, where: {}, order: BY_ID },
  "the order of texts": { format: "query/1", from: { table: "people" }, order: [{ column: "people.name" }], select: [{ column: "people.name", as: "name" }] },
  "the order of texts from the end, with a limit": { format: "query/1", from: { table: "people" }, order: [{ column: "people.name", direction: "desc" }], limit: 3, select: [{ column: "people.name", as: "name" }] },
  "the order of empty cells": { format: "query/1", from: { table: "people" }, order: [{ column: "people.age" }, { column: "people._id" }], select: [{ column: "people._id", as: "id" }] },
  "the order of empty cells from the end": { format: "query/1", from: { table: "people" }, order: [{ column: "people.age", direction: "desc" }, { column: "people._id" }], select: [{ column: "people._id", as: "id" }] },
  "an addition": computed(op("add", col("people.age"), { value: 0.2 })),
  "a subtraction": computed(op("subtract", col("people.age"), col("people.age"))),
  "a multiplication": computed(op("multiply", col("people.age"), { value: -3 })),
  "a division": computed(op("divide", { value: 1 }, { value: 3 })),
  "a division by a cell that can be zero": computed(op("divide", { value: 12 }, col("people.age"))),
  "a joined text": computed(op("concat", col("people.name"), { value: " / " }, col("people.born"))),
  "a value of each type": { format: "query/1", from: { table: "people" }, compute: [{ as: "text", value: { value: "x" } }, { as: "number", value: { value: 1.5 } }, { as: "yes", value: { value: true } }], order: BY_ID, limit: 1, select: [{ column: "text", as: "text" }, { column: "number", as: "number" }, { column: "yes", as: "yes" }] },
  "totals of all rows": {
    format: "query/1",
    from: { table: "people" },
    group: {
      totals: [
        { as: "rows", fn: "count" },
        { as: "sum", fn: "sum", column: "people.age" },
        { as: "least", fn: "min", column: "people.name" },
        { as: "most", fn: "max", column: "people.name" },
        { as: "first", fn: "min", column: "people.born" },
      ],
    },
  },
  "totals of no row": { format: "query/1", from: { table: "people" }, where: { "people.name": "nobody" }, group: { totals: [{ as: "rows", fn: "count" }, { as: "sum", fn: "sum", column: "people.age" }, { as: "mean", fn: "mean", column: "people.age" }] } },
  "groups with a computed column and a condition": {
    format: "query/1",
    from: { table: "people" },
    group: { by: ["people.active"], totals: [{ as: "rows", fn: "count" }, { as: "mean", fn: "mean", column: "people.age" }], compute: [{ as: "twice", value: op("multiply", col("rows"), { value: 2 }) }], having: { rows: { $gt: 1 } } },
    order: [{ column: "people.active" }],
  },
  "groups of texts": { format: "query/1", from: { table: "people" }, group: { by: ["people.name"], totals: [{ as: "rows", fn: "count" }] }, order: [{ column: "people.name" }] },
  "an inner link": {
    format: "query/1",
    from: { table: "tasks" },
    joins: [{ table: "people", on: [{ left: "tasks.owner", right: "people._id" }], kind: "inner" }],
    order: [{ column: "tasks._id" }],
    select: [{ column: "tasks._id", as: "task" }, { column: "people.name", as: "owner" }],
  },
  "a left link of one table two times": {
    format: "query/1",
    from: { table: "tasks" },
    joins: [
      { table: "people", as: "owner", on: [{ left: "tasks.owner", right: "owner._id" }], kind: "left" },
      { table: "people", as: "helper", on: [{ left: "tasks.helper", right: "helper._id" }], kind: "left" },
    ],
    where: { "helper.active": { $ne: true } },
    order: [{ column: "tasks._id" }],
    select: [{ column: "tasks._id", as: "task" }, { column: "owner.name", as: "owner" }, { column: "helper.age", as: "age" }],
  },
};

/** This function gives the result of each query of the corpus in a store, by its name. A query with a problem gives its problem. */
export async function corpusResults(store: Datastore): Promise<Record<string, unknown>> {
  const results: Record<string, unknown> = {};
  for (const [name, query] of Object.entries(CORPUS)) {
    const result = await store.query(query);
    results[name] = result.ok ? result.rows : result;
  }
  return results;
}
