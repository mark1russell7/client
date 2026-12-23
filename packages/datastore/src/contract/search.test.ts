/** The search of a table by the words of a text index or by the nearest vectors: its rank, its checks and its telemetry. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_CORE_ROWS } from "../telemetry.js";
import { CORE_ROWS, openDatastore, type DatastoreRow, type SearchRequest, type StoreAdapter } from "./index.js";

const TABLE = "tbl-plants0000";
const column = (name: string, type: string, order: number) => ({ id: `col-${name.padEnd(10, "0")}`, table: TABLE, name, stored: `s_${name}`, type, order });
const CATALOG: Catalog = {
  workspace: "test",
  tables: [{ id: TABLE, name: "plants", title: "Plants", kind: "table", stored: "plants" }],
  columns: [column("name", "text", 0), column("notes", "text", 1), column("place", "vector", 2)],
  links: [],
  indexes: [
    { id: "idx-words00000", container: TABLE, name: "words", fields: ["col-name000000", "col-notes00000"], kind: "text" },
    { id: "idx-near000000", container: TABLE, name: "near", fields: ["col-place00000"], kind: "vector", model: { name: "small-1", dimensions: 2 } },
    { id: "idx-value00000", container: TABLE, name: "by-name", fields: ["col-name000000"], kind: "value" },
    { id: "idx-gone000000", container: TABLE, name: "gone", fields: ["col-name000000"], kind: "text", dropped: true },
  ],
};
const plant = (id: string, cells: Readonly<Record<string, unknown>>): DatastoreRow => ({ id, values: Object.fromEntries(Object.entries(cells).map(([name, value]) => [`s_${name}`, value])) });

/** This function opens a store with its rows. The rows go to the adapter, so a test can give a row with a wrong cell. */
async function opened(rows: readonly DatastoreRow[], more: Partial<StoreAdapter> = {}) {
  const adapter = memoryAdapter();
  await adapter.write(rows.map((row) => ({ type: "set", collection: "plants", id: row.id, row })));
  const store = openDatastore({ catalog: CATALOG, adapter: { ...adapter, ...more } });
  return { store, search: async (request: Omit<SearchRequest, "table">) => (await store.search({ table: "plants", ...request })).rows };
}

const near = (values: readonly number[], model = "small-1") => ({ index: "near", vector: { model, values } });

describe("a search of a table", () => {
  it("ranks the words of each column of the index, and gives the cells by the name of each column", async () => {
    const { search } = await opened([plant("b", { name: "Rose", notes: "needs sun" }), plant("a", { name: "Fern", notes: "no sun, no ROSE near it" }), plant("c", { name: "Moss" }), plant("d", {})]);
    const rows = await search({ index: "words", words: "rose sun" });
    expect(rows.map(({ id, values }) => [id, values])).toEqual([
      ["b", { name: "Rose", notes: "needs sun", place: null }],
      ["a", { name: "Fern", notes: "no sun, no ROSE near it", place: null }],
    ]);
    expect(rows[0]!.score).toBeGreaterThan(rows[1]!.score);
    expect(await search({ index: "words", words: "" })).toEqual([]);
  });

  it("gives ten rows with no limit, and equal scores have the order of the ids", async () => {
    const { search } = await opened(Array.from({ length: 12 }, (_, n) => plant(String.fromCodePoint(108 - n), { name: "Rose", place: [1, 1] })));
    for (const request of [{ index: "words", words: "rose" }, near([2, 2])]) expect((await search(request)).map(({ id }) => id).join("")).toBe("abcdefghij");
    expect(await search({ index: "words", words: "rose", limit: 1000 })).toHaveLength(12);
  });

  it("gives the same rows for each order of the rows of a store", async () => {
    const words = fc.array(fc.constantFrom("rose", "fern", "moss", "sun"), { maxLength: 4 }).map((list) => list.join(" "));
    const row = fc.record({ name: words, place: fc.option(fc.constantFrom([1, 0], [1, 1], [-1, 2], [0, -3]), { nil: undefined }) });
    await fc.assert(
      fc.asyncProperty(fc.array(row, { minLength: 1, maxLength: 8 }).chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray([...list.keys()], { minLength: list.length }))), words, async ([list, order], text) => {
        const rows = list.map((cells, index) => plant(`p${index}`, { ...cells, place: cells.place ?? null }));
        const [first, second] = await Promise.all([opened(rows), opened(order.map((index) => rows[index]!))]);
        for (const request of [{ index: "words", words: text }, near([1, 2])]) {
          const [one, two] = await Promise.all([first.search(request), second.search(request)]);
          expect(two.map(({ id }) => id)).toEqual(one.map(({ id }) => id));
          for (const [index, { score }] of two.entries()) expect(score).toBeCloseTo(one[index]!.score, 9);
        }
      }),
      { seed: 17, numRuns: 100 },
    );
  });

  it("refuses a vector that is not from the model of the index", async () => {
    const { search } = await opened([plant("a", { place: [1, 0] })]);
    await expect(search(near([1, 0], "large-1"))).rejects.toMatchObject({ code: "WRONG_MODEL", message: "A vector of a different model gives a wrong rank: the index has the model small-1, and the vector has the model large-1" });
    await expect(search(near([1, 0, 0]))).rejects.toMatchObject({ code: "WRONG_MODEL", message: "A vector of a different model gives a wrong rank: the model small-1 gives 2 numbers, and the vector has 3" });
    const old = await opened([plant("a", { place: [1, 0] }), plant("b", { place: [1, 0, 0] })]);
    await expect(old.search(near([1, 0]))).rejects.toMatchObject({
      code: "BAD_ROWS",
      message: "A stored vector is not of the model of its index: 1 of 2 rows have a different length",
      problems: [{ capability: "values", table: TABLE, row: "b", column: "col-place00000", problem: "the vector is not of the length of the model" }],
    });
    expect(await (await opened([plant("a", {})])).search(near([1, 0]))).toEqual([]);
  });

  it("refuses a request that is not for the index", async () => {
    const { store, search } = await opened([]);
    for (const index of ["by-name", "gone", "other"]) await expect(search({ index, words: "a" })).rejects.toMatchObject({ code: "NO_TABLE" });
    await expect(store.search({ table: "pots", index: "words", words: "a" })).rejects.toMatchObject({ code: "NO_TABLE" });
    for (const request of [{ index: "words" }, { index: "words", words: "a", vector: near([1, 0]).vector }]) await expect(search(request)).rejects.toThrow("A search of an index of words has the field words, and no vector");
    for (const request of [{ index: "near" }, { ...near([1, 0]), words: "a" }]) await expect(search(request)).rejects.toThrow("A search of an index of vectors has the field vector, and no words");
    for (const limit of [0, 1001, 1.5]) await expect(search({ index: "words", words: "a", limit })).rejects.toThrow(RangeError);
  });

  it("refuses more rows than the core ranks, before a read", async () => {
    const adapter = memoryAdapter();
    const collection = { ...adapter.collection("plants"), size: async () => CORE_ROWS + 1, getAll: () => Promise.reject(new Error("a read")) };
    const { search } = await opened([], { collection: () => collection });
    await expect(search({ index: "words", words: "a" })).rejects.toMatchObject({ code: "TOO_MANY_ROWS", capability: "search" });
  });
});

describe("the telemetry of a search", () => {
  const capture = captureTelemetry();
  afterEach(async () => {
    await capture.reset();
  });

  it("gives the span of the search the count of its rows, and no word of the request", async () => {
    const unregister = capture.register();
    try {
      const { search } = await opened([plant("a", { name: "secret7f3a" })]);
      await search({ index: "words", words: "secret7f3a" });
      await expect(search(near([1, 0], "secret7f3a"))).rejects.toThrow();
      const spans = (await capture.spans()).filter(({ name }) => name === "datastore.search");
      expect(spans.map(({ attributes }) => [attributes[A.operation], attributes[A.outcome], attributes[A.rows], attributes[A.errorType]])).toEqual([["search", "ok", 1, undefined], ["search", "refused", undefined, "WRONG_MODEL"]]);
      expect((await capture.metricPoints()).map(({ name }) => name)).toContain(DATASTORE_CORE_ROWS);
      const text = JSON.stringify([(await capture.spans()).map(({ name, attributes, events, status }) => [name, attributes, events, status]), (await capture.logRecords()).map(({ body, attributes }) => [body, attributes])]);
      expect(text).toContain("datastore.search");
      expect(text).not.toContain("secret7f3a");
    } finally {
      unregister();
    }
  });
});
