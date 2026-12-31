import { nameProgram, readsOfProgram, readsOfQuery, type QueryCatalog } from "@mark1russell7/coeval/query";
import { pointerText } from "@mark1russell7/optional/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { programReads, queryReads } from "../../test/old-reads.js";
import { unreadParts } from "./reads.js";

/** This function gives each read as one text: its collection, its id and its path. */
const words = (reads: Iterable<{ kind: string; id: string; path: readonly (string | number)[] }>): string[] => Array.from(reads, ({ kind, id, path }) => `${kind} ${id} ${path.join("/")}`);

/** A generated program: nodes, lists, literals and refs, also with a wrong form. */
const PROGRAM = fc.letrec<{ node: unknown }>((tie) => ({
  node: fc.oneof(
    { maxDepth: 4 },
    fc.oneof(
      fc.record({ tag: fc.constant("ref"), path: fc.array(fc.constantFrom("C1", "C2", 1), { maxLength: 3 }) }),
      fc.record({ tag: fc.constant("ref"), path: fc.constantFrom("C1", null, 1) }),
      fc.record({ tag: fc.constant("lit"), value: fc.constantFrom<unknown>(1, { tag: "ref", path: ["C9"] }) }),
      fc.constantFrom<unknown>(null, 1, "C1"),
    ),
    fc.record({ tag: fc.constantFrom("call", "let"), args: fc.array(tie("node"), { maxLength: 3 }), body: tie("node") }),
    fc.array(tie("node"), { maxLength: 3 }),
  ),
})).node;

/** A generated stored query. Each part can be missing or have a wrong form. */
const QUERY = fc.letrec<{ value: unknown; filter: unknown; query: Readonly<Record<string, unknown>> }>((tie) => {
  const column = fc.constantFrom<unknown>("a.C1", "b.C2", "a._id", "total", "", ".", "a.b.C3", 1, null);
  const key = fc.constantFrom("a.C1", "b.C4", "a._id", "total");
  const listOf = (one: fc.Arbitrary<unknown>): fc.Arbitrary<unknown> => fc.oneof({ weight: 6, arbitrary: fc.array(one, { maxLength: 3 }) }, { weight: 1, arbitrary: fc.constantFrom<unknown>(null, 1, "a.C5", {}) });
  const part = (shape: Record<string, fc.Arbitrary<unknown>>): fc.Arbitrary<unknown> => fc.oneof({ weight: 8, arbitrary: fc.record(shape, { requiredKeys: [] }) }, { weight: 1, arbitrary: fc.constantFrom<unknown>(null, 1, []) });
  const table = fc.constantFrom<unknown>("T1", "T2", 1);
  const compute = listOf(part({ as: fc.constant("x"), value: tie("value") }));
  return {
    value: fc.oneof({ maxDepth: 3 }, part({ column }), part({ op: fc.constant("add"), args: listOf(tie("value")) })),
    filter: fc.oneof({ maxDepth: 3 }, fc.dictionary(key, fc.constantFrom<unknown>(1, { $gt: 1 })), fc.dictionary(fc.constantFrom("$and", "$or", "$nor", "$not"), listOf(tie("filter")))),
    query: fc.record(
      {
        from: part({ table, as: fc.constant("a") }),
        joins: listOf(part({ table, via: fc.constantFrom<unknown>("L1", null), on: listOf(part({ left: column, right: column })) })),
        compute,
        where: tie("filter"),
        group: part({ by: listOf(column), totals: listOf(part({ column })), compute, having: tie("filter") }),
        order: listOf(part({ column })),
        select: listOf(part({ column })),
        sets: fc.oneof({ maxDepth: 2 }, fc.constantFrom<unknown>(null, [], [null]), fc.array(part({ op: fc.constant("union"), query: tie("query") }), { maxLength: 2 })),
      },
      { requiredKeys: [] },
    ),
  };
}).query;

describe("the reads of the home coeval and the reads here", () => {
  it("are the same reads in the same order, for generated programs", () => {
    let reads = 0;
    fc.assert(
      fc.property(PROGRAM, (one) => {
        const here = [...programReads(one)];
        reads += here.length;
        expect(here).toEqual(readsOfProgram(one));
      }),
      { numRuns: 1000 },
    );
    expect(reads).toBeGreaterThan(0);
  });

  it("are the same reads in the same order, for generated queries", () => {
    const seen = new Set<unknown>();
    fc.assert(
      fc.property(QUERY, (one) => {
        const here = [...queryReads(one)];
        for (const { path } of here) seen.add(path[0]);
        expect(here).toEqual(readsOfQuery(one));
      }),
      { numRuns: 1000 },
    );
    expect([...seen].sort()).toEqual(["compute", "from", "group", "joins", "order", "select", "sets", "where"]);
  });

  it("are the same reads for a program with 20,000 levels", () => {
    let program: unknown = { tag: "ref", path: ["C1"] };
    for (let level = 0; level < 20_000; level += 1) program = { tag: "not", of: program };
    expect(Array.from(programReads(program), ({ id }) => id)).toEqual(["C1"]);
    expect(readsOfProgram(program).map(({ id }) => id)).toEqual(["C1"]);
  });
});

describe("unreadParts", () => {
  const inner = { from: { table: "T9" } };

  it("gives no part for a query that the reader knows", () => {
    expect([...unreadParts({ format: "query/1", bound: true, from: { table: "T1" }, joins: [{ via: "L1" }], where: { "a.C1": { $in: ["x"], $not: { $nin: [1] } } }, distinct: true, limit: 1, sets: [{ op: "union", query: inner }], windows: undefined, later: false })]).toEqual([]);
  });

  it.each([
    ["a new part", { with: [{ as: "w", query: inner }], unwind: [] }, ["with", "unwind"]],
    ["a query in the place of a table", { from: { table: "p", query: inner }, joins: [{ table: "T1" }, { table: "q", query: inner }] }, ["from/query", "joins/1/query"]],
    ["a query in a filter", { where: { $or: [{ "a.C1": { $in: { query: inner } } }], "a.C2": { $not: { $nin: { query: inner } } } } }, ["where/$or/0/a.C1/$in/query", "where/a.C2/$not/$nin/query"]],
    ["a query in a filter of a group", { group: { having: { "a.C1": { $in: { query: inner } } } } }, ["group/having/a.C1/$in/query"]],
    ["a query in a part of a newer version of the language", { compute: [{ as: "x", value: { op: "any", args: [{ query: inner }] } }] }, ["compute/0/value/args/0/query"]],
    ["a new part in a set", { sets: [null, { op: "union", query: { windows: [{}] } }] }, ["sets/1/query/windows"]],
  ])("gives the path of %s", (_what, query, paths) => {
    expect(Array.from(unreadParts(query), (path) => path.join("/"))).toEqual(paths);
  });

  it("does not take a computed column with the name `query` for a query", () => {
    expect([...unreadParts({ compute: [{ as: "query", value: { column: "a.C1" } }], where: { query: { $gt: 1 } } })]).toEqual([]);
  });

  // When this test fails, coeval reads more parts. Then remove these parts from the refusal of C9.
  it("names the parts whose ids coeval does not read either", () => {
    const parts = { with: [{ as: "w", query: inner }], windows: [{ as: "n", fn: "sum", column: "a.C1" }], joins: [{ query: inner }], where: { total: { $in: { query: inner } } } };
    expect(Array.from(unreadParts(parts), ([part]) => part)).toEqual(["with", "windows", "joins", "where"]);
    expect(readsOfQuery(parts)).toEqual([]);
  });

  it("gives no part and no error for a wrong form", () => {
    for (const bad of [null, 1, "a", [], [null]]) expect([...unreadParts({ from: bad, joins: bad, where: bad, group: bad, sets: bad })]).toEqual([]);
  });
});

describe("readsOfQuery", () => {
  it("gives each id of each part of a query with its path", () => {
    const query = {
      from: { table: "T1", as: "a" },
      joins: [{ table: "T2", as: "b", via: "L1" }, { table: "T3", as: "c", on: [{ left: "a.C1", right: "c.C2" }] }],
      compute: [{ as: "twice", value: { op: "multiply", args: [{ column: "a.C3" }, { value: 2 }] } }],
      where: { "a.C4": { $gt: 1 }, $or: [{ "b.C5": 1 }, { $and: [{ "b.C6": 2 }] }], twice: 3 },
      group: { by: ["a.C7"], totals: [{ as: "n", fn: "sum", column: "b.C8" }], compute: [{ as: "x", value: { column: "a.C9" } }], having: { n: 1, "a.C10": 2 } },
      order: [{ column: "a.C11", direction: "asc" }, { column: "n" }],
      select: [{ column: "a.C12" }, { column: "a._id" }],
    };
    expect(words(readsOfQuery(query))).toEqual([
      "tables T1 from/table",
      "tables T2 joins/0/table",
      "links L1 joins/0/via",
      "tables T3 joins/1/table",
      "columns C1 joins/1/on/0/left",
      "columns C2 joins/1/on/0/right",
      "columns C3 compute/0/value/args/0/column",
      "columns C4 where/a.C4",
      "columns C5 where/$or/0/b.C5",
      "columns C6 where/$or/1/$and/0/b.C6",
      "columns C7 group/by/0",
      "columns C8 group/totals/0/column",
      "columns C9 group/compute/0/value/column",
      "columns C10 group/having/a.C10",
      "columns C11 order/0/column",
      "columns C12 select/0/column",
    ]);
  });

  it("gives no read and no error for parts of a wrong form", () => {
    for (const bad of [undefined, null, 1, "a.C1", [], {}, [null], [1], [{}]]) {
      expect(words(readsOfQuery({ from: bad, joins: bad, compute: bad, where: typeof bad === "string" ? bad : [bad], group: typeof bad === "string" ? bad : { by: [1], totals: bad, compute: bad, having: 1 }, order: bad, select: bad }))).toEqual([]);
    }
    expect(words(readsOfQuery({ joins: [{ on: [1, {}] }], compute: [{ value: 1 }] }))).toEqual([]);
  });
});

describe("readsOfProgram", () => {
  it("gives each ref of a program with its path, and it does not read a literal", () => {
    const program = { tag: "call", op: "add", args: [{ tag: "ref", path: ["C1", "x"] }, { tag: "lit", value: { tag: "ref", path: ["C2"] } }, { tag: "let", body: { tag: "ref", path: ["C3"] } }] };
    expect(words(readsOfProgram(program))).toEqual(["columns C1 args/0/path/0", "columns C3 args/2/body/path/0"]);
  });

  it("gives no read for a ref of a wrong form", () => {
    for (const bad of [null, 1, "C1", { tag: "ref" }, { tag: "ref", path: "C1" }, { tag: "ref", path: [] }, { tag: "ref", path: [1] }]) expect(words(readsOfProgram(bad))).toEqual([]);
  });

  it("gives the same reads as the names of a formula in coeval, for generated programs", () => {
    // The table has no column, so coeval gives a problem with a path for each column that it reads.
    const empty = { tables: [{ id: "T1", name: "t" }], columns: [], links: [] } as unknown as QueryCatalog;
    let reads = 0;
    fc.assert(
      fc.property(PROGRAM, (one) => {
        const named = nameProgram(one, "T1", empty);
        const found = Array.from(programReads(one), ({ path }) => pointerText(path));
        reads += found.length;
        expect(found.sort()).toEqual(named.ok ? [] : named.problems.map(({ path }) => path).sort());
      }),
    );
    expect(reads).toBeGreaterThan(0);
  });
});
