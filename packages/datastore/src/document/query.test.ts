/** The query over documents: its names, its problems, the flat rows of the reference, and the query of the tables of a mapping. */

import { describe, expect, it } from "vitest";
import { CORE_ROWS } from "../contract/capabilities.js";
import { DOCS, documentCatalog, fieldRecord, NESTED } from "../../test/documents.js";
import { documentMapping, withMappedTables, type DocumentMapping, type MappingChoice } from "./mapping.js";
import { finishDocuments, flatRows, mappedQuery, MAX_LIST_STEPS, prepareDocumentQuery, stepsOfPlan, type DocumentPlan } from "./query.js";

const CATALOG = documentCatalog({
  fields: [
    ...NESTED.fields,
    fieldRecord("parts", { type: "array", items: { type: "object" } }, { parent: "fld-lines00000" }),
    fieldRecord("part", { type: "string" }, { parent: "fld-parts00000", name: "part" }),
    fieldRecord("grid", { type: "array", items: { type: "array", items: { type: "string" } } }),
    fieldRecord("old", { type: "string" }, { dropped: true }),
    fieldRecord("dotted", { type: "string" }, { name: "buyer.mail" }),
    fieldRecord("point", { type: "string" }, { name: "a.b" }),
    fieldRecord("bag", { type: "object" }),
  ],
});
const SELECT = [{ column: "doc.title", as: "title" }];

/** This function gives the answer for a query with some parts. */
const prepared = (parts: object, catalog = CATALOG) => prepareDocumentQuery({ format: "document-query/1", select: SELECT, ...parts }, catalog, DOCS);
const planOf = (parts: object): DocumentPlan => {
  const plan = prepared(parts);
  if (!plan.ok) throw new Error(JSON.stringify(plan.problems));
  return plan;
};
const problemsOf = (parts: object): (readonly [string, string])[] => {
  const plan = prepared(parts);
  return plan.ok ? [] : plan.problems.map(({ path, problem }) => [path, problem]);
};
const selected = (column: string): string | undefined => problemsOf({ select: [{ column }] })[0]?.[1];

describe("prepareDocumentQuery", () => {
  it("gives a plan with the stored names, so a rename after it changes nothing", () => {
    const plan = planOf({ as: "order", lists: [{ path: "order.lines", as: "line" }, { path: "line.parts", as: "part", kind: "left" }], select: [{ column: "order._id" }, { column: "part.part" }, { column: "part._place", as: "place" }] });
    expect(plan.lists).toEqual([
      { field: "fld-lines00000", source: 0, path: ["lines"], kind: "inner" },
      { field: "fld-parts00000", source: 1, path: ["parts"], kind: "left" },
    ]);
    expect(plan.cells).toEqual([
      { reference: "order._id", source: 0, holds: "id", path: [], type: "text" },
      { reference: "part.part", source: 2, holds: "value", field: "fld-part000000", path: ["part"], type: "text" },
      { reference: "part._place", source: 2, holds: "place", path: [], type: "number" },
    ]);
    expect(plan.columns).toEqual([{ name: "order._id", type: "text" }, { name: "part.part", type: "text" }, { name: "place", type: "number" }]);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });

  it("refuses the parts of query/1 that a query over documents does not have", () => {
    expect(problemsOf({ distinct: true })).toEqual([["/distinct", "a document-query/1 document has no such field here. Remove it."]]);
    expect(problemsOf({ sets: [{ op: "union", query: { from: { table: "a" } } }] })).toEqual([["/sets", "a document-query/1 document has no such field here. Remove it."]]);
    expect(problemsOf({ lists: [{ path: "doc.lines", as: "line", kind: "right" }] }).map(([path]) => path)).toContain("/lists/0/kind");
  });

  it("finds a field whose name has a dot", () => {
    expect(planOf({ select: [{ column: "doc.a.b" }] }).cells[0]).toMatchObject({ field: "fld-point00000", path: ["point"] });
  });

  it.each([
    ["title", `"title" is not a column. The columns are:`],
    ["other.title", `"other.title" is not a place of the query. Start it with one of: doc.`],
    ["doc.none", `"doc.none" is not a live field of the container.`],
    ["doc.old", `"doc.old" is not a live field of the container.`],
    ["doc._place", `"doc._place" is not a live field of the container.`],
    ["doc._value", `"doc._value" is not a live field of the container.`],
    ["doc.lines", `"doc.lines" is a list. Open it with a step in "lists".`],
    ["doc.lines.sku", `"doc.lines.sku" goes through the list "lines". Open the list with a step in "lists".`],
    ["doc.title.x", `"doc.title.x" goes into the field "title", and this field has no nested field in the catalog.`],
    ["doc.bag.x", `"doc.bag.x" goes into the field "bag", and this field has no nested field in the catalog.`],
    ["doc.buyer", `"doc.buyer" is an object. Name one of its fields.`],
    ["doc.free", `"doc.free" has no type of one value in the catalog, so no query reads it.`],
    ["doc.buyer.mail", `"doc.buyer.mail" is the name of 2 fields. Rename one of them.`],
  ])("tells the problem of the column %s", (column, problem) => {
    // The check of `query/1` words the problem of a column with no short name.
    if (column === "title") expect(selected(column)).toMatch(/title/);
    else expect(selected(column)).toBe(problem);
  });

  it("tells the problem of a step over a list with its place, and only one time", () => {
    const listed = (...lists: object[]) => problemsOf({ lists, select: [{ column: "line.sku" }] });
    expect(listed({ path: "doc.none", as: "line" })).toEqual([["/lists/0/path", `"doc.none" is not a live field of the container.`]]);
    expect(listed({ path: "doc.title", as: "line" })).toEqual([["/lists/0/path", `"doc.title" is not a list.`]]);
    expect(listed({ path: "doc.grid", as: "line" })).toEqual([["/lists/0/path", `The items of "doc.grid" have no fields in the catalog, so no query opens the list.`]]);
    expect(listed({ path: "lines", as: "line" })).toEqual([["/lists/0/path", `"lines" is not a place of the query. Start it with one of: doc.`]]);
    // The second step uses the bad first one, and the first problem tells the cause.
    expect(listed({ path: "doc.none", as: "line" }, { path: "line.parts", as: "part" })).toHaveLength(1);
    expect(listed({ path: "doc.lines", as: "line" }, { path: "doc.lines", as: "line" })).toEqual([["/lists/1/as", `the query has the name "line" two times. Give each list its own name.`]]);
    expect(listed({ path: "doc.lines", as: "doc" }, { path: "doc.lines", as: "line" })[0]).toEqual(["/lists/0/as", `the query has the name "doc" two times. Give each list its own name.`]);
  });

  it("refuses a document of a wrong form with the place of each problem", () => {
    expect(problemsOf({ format: "query/1" })[0]![0]).toBe("/format");
    expect(problemsOf({ from: { table: "docs" } })).toEqual([[expect.any(String), "a document-query/1 document has no such field here. Remove it."]]);
    expect(problemsOf({ lists: [] })[0]![0]).toBe("/lists");
    expect(problemsOf({ lists: Array.from({ length: MAX_LIST_STEPS + 1 }, (_none, index) => ({ path: "doc.lines", as: `i${index}` })) })[0]![0]).toBe("/lists");
    expect(problemsOf({ limit: 0 })[0]![0]).toMatch(/limit/);
    expect(prepareDocumentQuery(undefined, CATALOG, DOCS)).toMatchObject({ ok: false });
    expect(prepareDocumentQuery({}, CATALOG, "ctr-other00000")).toEqual({ ok: false, problems: [{ path: "", problem: "the catalog has no live container of documents ctr-other00000" }] });
  });

  it("gives a problem, and no error, for each later step of a wrong form", () => {
    for (const where of [null, 1, [], { $and: 1 }, { $and: [1] }, { $other: [] }, { "doc.title": { $other: 1 } }]) expect(problemsOf({ where }).length).toBeGreaterThan(0);
    for (const value of [null, 1, {}, { op: "add" }, { op: "add", args: 1 }, { op: "add", args: [1] }]) expect(problemsOf({ compute: [{ as: "k", value }] }).length).toBeGreaterThan(0);
  });

  it("gives the words of the person in a problem of a later step", () => {
    const [[path, problem] = []] = problemsOf({ lists: [{ path: "doc.lines", as: "line" }], group: { totals: [{ as: "sum", fn: "sum", column: "line.sku" }] }, select: [{ column: "sum" }] });
    expect(path).toMatch(/group/);
    expect(problem).toContain("line.sku");
    expect(problem).not.toContain("of-store");
  });

  it("gives the steps of a plan", () => {
    expect(stepsOfPlan(planOf({}), "core")).toEqual([{ step: "from", by: "core" }, { step: "select", by: "core" }]);
    expect(stepsOfPlan(planOf({ lists: [{ path: "doc.lines", as: "line" }], where: { "line.n": 1 }, limit: 1 }), "store").map(({ step, by }) => `${step} ${by}`)).toEqual(["from store", "joins store", "where store", "limit store", "select store"]);
  });
});

const DOCUMENTS = [
  { id: "a", value: { title: "one", lines: [{ sku: "s", n: 2, parts: [{ part: "p" }, { part: "q" }] }, { sku: "t", n: "wrong" }], tags: ["x", 5, "y"] } },
  { id: "b", value: { title: 7, lines: "none", tags: [] } },
  { id: "c", value: { buyer: [{ active: true }], lines: [{ n: -0 }] } },
];

describe("the reference", () => {
  const rowsOf = (parts: object) => {
    const answer = finishDocuments(planOf(parts), DOCUMENTS);
    return answer.ok ? answer.rows.map((row) => Object.values(row)) : answer.problems;
  };

  it("gives a row for each item, and an empty cell for a value of a different type", () => {
    const select = ["doc._id", "doc.title", "line._place", "line.n"].map((column) => ({ column }));
    expect(rowsOf({ lists: [{ path: "doc.lines", as: "line" }], select })).toEqual([["a", "one", 0, 2], ["a", "one", 1, null], ["c", null, 0, 0]]);
    expect(rowsOf({ lists: [{ path: "doc.lines", as: "line", kind: "left" }], select })).toContainEqual(["b", null, null, null]);
    expect(rowsOf({ select: [{ column: "doc.buyer.active" }] })).toEqual([[null], [null], [null]]);
  });

  it("opens a list in a list, a list of values, and two lists that do not know each other", () => {
    const parts = { lists: [{ path: "doc.lines", as: "line" }, { path: "line.parts", as: "part" }], select: [{ column: "line.sku" }, { column: "part.part" }] };
    expect(rowsOf(parts)).toEqual([["s", "p"], ["s", "q"]]);
    expect(rowsOf({ lists: [{ path: "doc.tags", as: "tag" }], select: [{ column: "tag._value" }, { column: "tag._place" }] })).toEqual([["x", 0], [null, 1], ["y", 2]]);
    expect(rowsOf({ lists: [{ path: "doc.tags", as: "tag" }, { path: "doc.lines", as: "line" }], group: { totals: [{ as: "n", fn: "count" }] }, select: [{ column: "n" }] })).toEqual([[6]]);
  });

  it("counts the rows of a query that reads no field, and has one row for a group over no rows", () => {
    const count = { group: { totals: [{ as: "n", fn: "count" }] }, select: [{ column: "n" }] };
    expect(planOf(count).cells).toEqual([]);
    expect(rowsOf(count)).toEqual([[3]]);
    expect(rowsOf({ ...count, where: { "doc._id": "none" } })).toEqual([[0]]);
  });

  it("uses the first place of a column that is in the order two times", () => {
    expect(rowsOf({ order: [{ column: "doc._id", direction: "desc" }, { column: "doc._id" }], select: [{ column: "doc._id" }] })).toEqual([["c"], ["b"], ["a"]]);
  });

  it("gives flat rows one by one, so a large product of lists stops early", () => {
    const items = Array.from({ length: 1000 }, () => "x");
    const plan = planOf({ lists: ["a", "b", "c"].map((as) => ({ path: "doc.tags", as })), select: [{ column: "a._value" }] });
    expect(flatRows(plan, "d", { tags: items }).next().value).toEqual({ c0: "x" });
    expect(finishDocuments(plan, [{ id: "d", value: { tags: items } }])).toMatchObject({ ok: false, stopped: "rows" });
  });

  it("stops at more documents than the core reads, also when they give no row", () => {
    const plan = planOf({ lists: [{ path: "doc.tags", as: "tag" }], group: { totals: [{ as: "n", fn: "count" }] }, select: [{ column: "n" }] });
    const documents = (count: number) => Array.from({ length: count }, (_none, index) => ({ id: String(index), value: {} }));
    expect(finishDocuments(plan, documents(CORE_ROWS))).toMatchObject({ ok: true, rows: [{ n: 0 }] });
    expect(finishDocuments(plan, documents(CORE_ROWS + 1))).toEqual({ ok: false, problems: [{ path: "", problem: `the core reads ${CORE_ROWS} rows at most, and the container has more documents` }], stopped: "rows" });
  });
});

describe("mappedQuery", () => {
  const mapped = (parts: object, choices: Readonly<Record<string, MappingChoice>> = {}, change: (mapping: DocumentMapping) => object = () => ({})) => {
    const answer = documentMapping(CATALOG, DOCS, choices);
    if (!answer.ok) throw new Error(answer.problems.join(". "));
    const catalog = withMappedTables(CATALOG, answer.mapping);
    return mappedQuery(planOf(parts), answer.mapping, { ...catalog, ...change(answer.mapping) });
  };
  const parts = {
    lists: [{ path: "doc.lines", as: "line" }, { path: "line.parts", as: "part", kind: "left" }],
    where: { "line.n": { $gt: 1 } },
    group: { by: ["doc._id"], totals: [{ as: "n", fn: "count", column: "part.part" }] },
    order: [{ column: "n" }],
    select: [{ column: "doc._id" }, { column: "n" }],
  };

  it("gives a join for each list, and the names of the tables", () => {
    expect(mapped(parts)).toEqual({
      ok: true,
      query: {
        format: "query/1",
        from: { table: "docs-rows", as: "of-0" },
        joins: [
          { table: "docs-rows-lines", as: "of-1", kind: "inner", on: [{ left: "of-0._id", right: "of-1.document" }] },
          { table: "docs-rows-lines-parts", as: "of-2", kind: "left", on: [{ left: "of-1._id", right: "of-2.parent" }] },
        ],
        where: { "of-1.n": { $gt: 1 } },
        group: { by: ["of-0._id"], totals: [{ as: "n", fn: "count", column: "of-2.part" }] },
        order: [{ column: "n" }],
        select: [{ column: "of-0._id", as: "r0" }, { column: "n", as: "r1" }],
      },
      result: ["r0", "r1"],
    });
  });

  it("uses the current names of the tables and the columns", () => {
    const answer = mapped({}, {}, ({ tables }) => ({ tables: tables.map(({ id }) => ({ id, name: "moved", title: "Moved", kind: "table", stored: "x" })) }));
    expect(answer).toMatchObject({ ok: true, query: { from: { table: "moved" } } });
  });

  it("gives the reason when a JSON cell keeps the list or the value", () => {
    const reason = (field: string) => ({ ok: false, reason: `The mapping has no typed column and no table for the field ${field}, so a query of the tables does not read it.` });
    expect(mapped(parts, { "fld-lines00000": "json" })).toEqual(reason("fld-lines00000"));
    expect(mapped({}, { "fld-title00000": "json" })).toEqual(reason("fld-title00000"));
    expect(mapped({ select: [{ column: "doc.buyer.active" }] }, { "fld-buyer00000": "json" })).toEqual(reason("fld-active0000"));
  });
});
