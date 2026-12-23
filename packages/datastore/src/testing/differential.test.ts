/**
 * The differential test of the stores that need no server: the memory adapter and a fake MongoDB with documents, and SQLite, the
 * memory adapter and the graph adapter with the tables of a mapping. The stores with a server have the same test in the file of
 * their contract tests.
 */

import { describe, expect, it } from "vitest";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import { graphAdapter, sqliteGraph } from "../graph/index.js";
import { memoryAdapter } from "../memory/index.js";
import { mongoAdapter } from "../mongo/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { differentialCase, documentContender, rowsDifference, runDifferential, shownDifferences, tableContender, type Contender, type ContenderStore } from "./index.js";

const SEEDS = Array.from({ length: 60 }, (_none, index) => index);

const memory = documentContender("memory", () => memoryAdapter());
const CONTENDERS: readonly Contender[] = [
  memory,
  documentContender("fake MongoDB", (catalog) => mongoAdapter({ client: fakeClient(new FakeServer(), { replicaSet: true }), database: "fake", catalog })),
  tableContender("SQLite", (catalog) => sqliteAdapter({ catalog })),
  tableContender("memory tables", () => memoryAdapter()),
  tableContender("nodes and edges", (catalog) => graphAdapter({ catalog, store: sqliteGraph() })),
];

describe("the differential test", () => {
  it.each(CONTENDERS)("finds no difference between $name and the reference", { timeout: 120_000 }, async (contender) => {
    const { queries, rows, findings } = await runDifferential([contender], { seeds: SEEDS });
    expect(findings.slice(0, 3)).toEqual([]);
    expect(queries).toBe(SEEDS.length * 8);
    // A run with queries that give no rows shows nothing.
    expect(rows).toBeGreaterThan(queries);
  });

  it("makes the same case from the same seed, and a different one from a different seed", () => {
    expect(differentialCase(7)).toEqual(differentialCase(7));
    expect(differentialCase(7)).not.toEqual(differentialCase(8));
  });
});

describe("a case with a problem", () => {
  it("stops the run, because it is a fault of the case and not of a store", async () => {
    const definitions = { ...differentialCase(7), container: "ctr-other00000" };
    await expect((async () => tableContender("memory tables", () => memoryAdapter()).open(definitions))()).rejects.toThrow("The mapping of a case has a problem");
  });
});

/** This function makes a memory store with one planted fault. */
const planted = (change: (store: ContenderStore) => Partial<ContenderStore>): Contender => ({
  name: "planted",
  open: async (definitions) => {
    const store = await memory.open(definitions);
    return { ...store, ...change(store) };
  },
});
const findingsOf = async (contender: Contender) => (await runDifferential([contender], { seeds: SEEDS })).findings;

describe("a planted fault", () => {
  it("is found when a store puts the empty values at the wrong end of an order", async () => {
    const findings = await findingsOf(
      planted((store) => ({
        query: async (query) => {
          const answer = await store.query(query);
          const [first] = query.order ?? [];
          const name = query.select.find(({ column }) => column === first?.column)?.as;
          if (!answer.ok || first === undefined || name === undefined) return answer;
          const isEmpty = (row: (typeof answer.rows)[number]): boolean => row[name] === null;
          const [empty, full] = [answer.rows.filter(isEmpty), answer.rows.filter((row) => !isEmpty(row))];
          return { ...answer, rows: first.direction === "desc" ? [...empty, ...full] : [...full, ...empty] };
        },
      })),
    );
    expect(findings.length).toBeGreaterThan(10);
    expect(findings.every(({ query, problem }) => query?.order !== undefined && problem.startsWith("the order is different at the row"))).toBe(true);
  });

  it("is found when a store loses a row or changes a cell", async () => {
    const lost = await findingsOf(planted(({ query }) => ({ query: async (one) => query(one).then((answer) => (answer.ok ? { ...answer, rows: answer.rows.slice(1) } : answer)) })));
    expect(lost[0]!.problem).toMatch(/^the reference gives \d+ rows, and the store gives \d+$/);
    const changed = await findingsOf(planted(({ query }) => ({ query: async (one) => query(one).then((answer) => (answer.ok ? { ...answer, rows: answer.rows.map((row) => ({ ...row, s0: "other" })) } : answer)) })));
    expect(changed[0]!.problem).toMatch(/^the reference gives the row \[.*\], and the store gives \["other"/);
  });

  it("is found when a store gives a different document, gives problems, or stops with an error", async () => {
    const other = await findingsOf(planted(() => ({ get: async (id) => ({ id, value: {} }) })));
    expect(other[0]).toMatchObject({ contender: "planted", problem: expect.stringMatching(/^the store gives the document .* back as \{\}$/) });
    expect(other[0]).not.toHaveProperty("query");
    expect((await findingsOf(planted(() => ({ query: async () => ({ ok: false, problems: [] }) }))))[0]!.problem).toBe("the store gives problems: []");
    const stopped = await findingsOf(planted(() => ({ query: () => Promise.reject(new Error("no answer")) })));
    expect(stopped[0]).toMatchObject({ seed: 0, query: differentialCase(0).queries[0], problem: "the store refuses the call: Error: no answer" });
    const closed = await findingsOf(planted(() => ({ set: () => Promise.reject(new Error("no write")) })));
    expect(closed[0]).toEqual({ contender: "planted", seed: expect.any(Number), problem: "the store refuses the call: Error: no write" });
  });
});

describe("rowsDifference", () => {
  const select = [{ column: "doc.a", as: "a" }, { column: "doc.b" }];
  const rows = [{ "a": 1, "doc.b": null }, { "a": 1, "doc.b": 0 }];

  it("permits each order of rows with equal cells of the order, and reads -0 as 0", () => {
    expect(rowsDifference({ select, order: [{ column: "doc.a" }] }, rows, [{ "a": 1, "doc.b": -0 }, { a: 1 }])).toBeUndefined();
    expect(rowsDifference({ select }, rows, rows.toReversed())).toBeUndefined();
  });

  it("compares the order up to the first column that the result does not have", () => {
    const order = [{ column: "doc.a" }, { column: "doc.b" }];
    expect(rowsDifference({ select, order }, rows, rows.toReversed())).toBe("the order is different at the row 1: the reference gives [1,null], and the store gives [1,0]");
    expect(rowsDifference({ select, order: [{ column: "doc.c" }, ...order] }, rows, rows.toReversed())).toBeUndefined();
  });
});

describe("the known differences", () => {
  it.each(CONTENDERS.filter(({ name }) => name !== "fake MongoDB"))("of $name are the ones of its capability list", async (contender) => {
    const { shown, named, findings } = await shownDifferences(contender);
    expect({ shown, findings }).toEqual({ shown: named, findings: [] });
    expect(shown).toEqual(contender.name === "SQLite" ? ["text-order", "sum-rounding"] : []);
  });

  it("are named by the lines of MongoDB, and the fake server does not show them", async () => {
    expect(await shownDifferences(CONTENDERS[1]!)).toEqual({ shown: [], named: ["text-order", "sum-rounding"], findings: [] });
  });

  it("have a finding for an answer that no line explains", async () => {
    const { shown, named, findings } = await shownDifferences(planted(() => ({ query: async () => ({ ok: true, columns: [], rows: [] }) })));
    expect({ shown, named }).toEqual({ shown: ["text-order", "sum-rounding"], named: [] });
    expect(findings.map(({ problem }) => problem)).toEqual(["the reference gives 2 rows, and the store gives 0", "the reference gives 1 rows, and the store gives 0"]);
  });
});
