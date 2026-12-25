import { nameProgram, type QueryCatalog } from "@mark1russell7/coeval/query";
import { pointerText } from "@mark1russell7/optional/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { programReads, queryReads } from "./reads.js";

/** This function gives each read as one text: its collection, its id and its path. */
const words = (reads: Iterable<{ kind: string; id: string; path: readonly (string | number)[] }>): string[] => Array.from(reads, ({ kind, id, path }) => `${kind} ${id} ${path.join("/")}`);

describe("queryReads", () => {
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
    expect(words(queryReads(query))).toEqual([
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
      expect(words(queryReads({ from: bad, joins: bad, compute: bad, where: typeof bad === "string" ? bad : [bad], group: typeof bad === "string" ? bad : { by: [1], totals: bad, compute: bad, having: 1 }, order: bad, select: bad }))).toEqual([]);
    }
    expect(words(queryReads({ joins: [{ on: [1, {}] }], compute: [{ value: 1 }] }))).toEqual([]);
  });
});

describe("programReads", () => {
  it("gives each ref of a program with its path, and it does not read a literal", () => {
    const program = { tag: "call", op: "add", args: [{ tag: "ref", path: ["C1", "x"] }, { tag: "lit", value: { tag: "ref", path: ["C2"] } }, { tag: "let", body: { tag: "ref", path: ["C3"] } }] };
    expect(words(programReads(program))).toEqual(["columns C1 args/0/path/0", "columns C3 args/2/body/path/0"]);
  });

  it("gives no read for a ref of a wrong form", () => {
    for (const bad of [null, 1, "C1", { tag: "ref" }, { tag: "ref", path: "C1" }, { tag: "ref", path: [] }, { tag: "ref", path: [1] }]) expect(words(programReads(bad))).toEqual([]);
  });

  it("gives the same reads as the names of a formula in coeval, for generated programs", () => {
    const leaf = fc.oneof(
      fc.record({ tag: fc.constant("ref"), path: fc.array(fc.constantFrom("C1", "C2", 1), { maxLength: 3 }) }),
      fc.record({ tag: fc.constant("ref"), path: fc.constantFrom("C1", null, 1) }),
      fc.record({ tag: fc.constant("lit"), value: fc.constantFrom<unknown>(1, { tag: "ref", path: ["C9"] }) }),
      fc.constantFrom<unknown>(null, 1, "C1"),
    );
    const program = fc.letrec<{ node: unknown }>((tie) => ({
      node: fc.oneof({ maxDepth: 4 }, leaf, fc.record({ tag: fc.constantFrom("call", "let"), args: fc.array(tie("node"), { maxLength: 3 }), body: tie("node") }), fc.array(tie("node"), { maxLength: 3 })),
    })).node;
    // The table has no column, so coeval gives a problem with a path for each column that it reads.
    const empty = { tables: [{ id: "T1", name: "t" }], columns: [], links: [] } as unknown as QueryCatalog;
    let reads = 0;
    fc.assert(
      fc.property(program, (one) => {
        const named = nameProgram(one, "T1", empty);
        const found = Array.from(programReads(one), ({ path }) => pointerText(path));
        reads += found.length;
        expect(found.sort()).toEqual(named.ok ? [] : named.problems.map(({ path }) => path).sort());
      }),
    );
    expect(reads).toBeGreaterThan(0);
  });
});
