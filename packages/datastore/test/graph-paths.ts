/**
 * The comparison of a path in a graph with the rows of the SQLite adapter. The property test of `sqliteGraph` and the contract
 * tests on a graph server use it, so each graph store gives the same proof.
 */

import { expect } from "vitest";
import fc from "fast-check";
import { openDatastore, type Datastore, type DatastoreRow } from "../src/contract/index.js";
import { graphAdapter, type GraphPathQuery, type GraphStore } from "../src/graph/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";
import { CONTRACT_CATALOG, row } from "../src/testing/fixtures.js";

/** Five steps over each kind of a link: one row to many rows, back to one row, and a link from many to many in the two directions. */
const FIVE: GraphPathQuery["steps"] = [
  { link: "lnk-owned00000", toward: "right" },
  { link: "lnk-helped0000", toward: "left" },
  { link: "lnk-teams00000", toward: "right" },
  { link: "lnk-teams00000", toward: "left" },
  { link: "lnk-notes00000", toward: "right" },
];

/** The same five steps as a query. A step over the link from many to many is two joins, because its data is in a join table. */
const FIVE_JOINS = {
  format: "query/1",
  from: { table: "people", as: "a" },
  joins: [
    { table: "tasks", as: "b", on: [{ left: "a._id", right: "b.owner" }] },
    { table: "people", as: "c", on: [{ left: "b.helper", right: "c._id" }] },
    { table: "members", as: "m", on: [{ left: "c._id", right: "m.left" }] },
    { table: "teams", as: "d", on: [{ left: "m.right", right: "d._id" }] },
    { table: "members", as: "n", on: [{ left: "d._id", right: "n.right" }] },
    { table: "people", as: "e", on: [{ left: "n.left", right: "e._id" }] },
    { table: "notes", as: "f", on: [{ left: "e._id", right: "f.person" }] },
  ],
  select: ["a", "b", "c", "m", "d", "n", "e", "f"].map((name) => ({ column: `${name}._id`, as: name })),
};

const PEOPLE = ["p0", "p1", "p2", "p3"];
const TEAMS = ["g0", "g1", "g2"];
const person = fc.constantFrom(...PEOPLE);
type PathRows = typeof pathRows extends fc.Arbitrary<infer Rows> ? Rows : never;

/** The random rows of the tables of the five steps. */
export const pathRows = fc.record({
  tasks: fc.array(fc.record({ owner: fc.option(person, { nil: undefined, freq: 8 }), helper: fc.option(person, { nil: undefined, freq: 8 }) }), { maxLength: 6 }),
  pairs: fc.uniqueArray(fc.tuple(person, fc.constantFrom(...TEAMS)), { maxLength: 7, selector: String }),
  notes: fc.array(person, { maxLength: 5 }),
});

/** This function writes the rows of tables in one batch. */
export const fill = (store: Datastore, tables: Readonly<Record<string, readonly DatastoreRow[]>>): Promise<unknown> =>
  store.write(Object.entries(tables).flatMap(([table, rows]) => rows.map((one) => ({ type: "set" as const, table, id: one.id, row: one }))));

/** This function gives the cells that have a value. */
const cells = (values: Readonly<Record<string, string | undefined>>) => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
/** This function gives rows in one order. */
export const sorted = (rows: readonly (readonly string[])[]): string[] => rows.map((one) => JSON.stringify(one)).sort();

/**
 * This function writes rows to a graph store and to the SQLite adapter, and compares the path of five steps with the query. It closes
 * the two stores.
 *
 * @returns the count of the paths
 */
export async function comparePaths(graph: GraphStore, { tasks, pairs, notes }: PathRows): Promise<number> {
  const adapter = await graphAdapter({ catalog: CONTRACT_CATALOG, store: graph });
  const stores = [openDatastore({ catalog: CONTRACT_CATALOG, adapter }), openDatastore({ catalog: CONTRACT_CATALOG, adapter: sqliteAdapter({ catalog: CONTRACT_CATALOG }) })];
  try {
    for (const store of stores) {
      await fill(store, {
        // The tasks go first: the store checks the ends of the edges at the commit.
        tasks: tasks.map((one, index) => row(`t${index}`, cells(one))),
        people: PEOPLE.map((id) => row(id, { name: id })),
        teams: TEAMS.map((id) => row(id, {})),
        members: pairs.map(([left, right], index) => row(`m${index}`, { left, right })),
        notes: notes.map((id, index) => row(`n${index}`, { person: id })),
      });
    }
    const [query, sqlite] = await Promise.all(stores.map(async (store) => {
      const result = await store.query(FIVE_JOINS);
      if (!result.ok) throw new Error(JSON.stringify(result));
      return result.rows.map((one) => Object.values(one) as string[]);
    }));
    const found = await adapter.path({ steps: FIVE });
    // The edge of a step over the join table is the row of the join table.
    const rows = found.map(({ nodes, edges }) => [nodes[0]!, nodes[1]!, nodes[2]!, edges[2]!.id, nodes[3]!, edges[3]!.id, nodes[4]!, nodes[5]!]);
    expect(sorted(rows)).toEqual(sorted(sqlite!));
    expect(sorted(query!)).toEqual(sorted(sqlite!));
    return found.length;
  } finally {
    await Promise.all(stores.map((store) => store.close()));
  }
}
