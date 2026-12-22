/**
 * The property of a path. Five steps in the graph give the same rows as the same links in a query on the SQLite adapter.
 * The rows are random, and the seed comes from `rigor-generators`. A second test compares a repeated link with a plain walk in memory.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { openDatastore } from "../contract/index.js";
import { TREE_CATALOG } from "../../test/graph-catalogs.js";
import { comparePaths, fill, pathRows, sorted } from "../../test/graph-paths.js";
import { graphAdapter, sqliteGraph } from "./index.js";

describe("a path of the graph adapter", () => {
  it("of five steps gives the same rows as the SQLite adapter, and the query gives them on each store", async () => {
    let paths = 0;
    await fc.assert(
      fc.asyncProperty(pathRows, async (rows) => {
        paths += await comparePaths(sqliteGraph(), rows);
      }),
      { seed: seedOf("datastore: a path of five steps gives the rows of SQLite"), numRuns: 60 },
    );
    // A test with no path proves nothing.
    expect(paths).toBeGreaterThan(100);
  });

  it("over a repeated link gives each path from the least to the largest number of steps, also in a cycle", async () => {
    const links = fc.array(fc.option(fc.nat(4), { nil: undefined }), { minLength: 5, maxLength: 5 });
    await fc.assert(
      fc.asyncProperty(links, fc.integer({ min: 1, max: 5 }), fc.nat(3), fc.constantFrom("left" as const, "right" as const), async (parents, min, more, toward) => {
        const adapter = await graphAdapter({ catalog: TREE_CATALOG, store: sqliteGraph() });
        const store = openDatastore({ catalog: TREE_CATALOG, adapter });
        try {
          await fill(store, { nodes: parents.map((parent, index) => ({ id: `x${index}`, values: parent === undefined ? {} : { parent: `x${parent}` } })) });
          const next = (at: number): number[] => (toward === "left" ? [parents[at]].filter((one) => one !== undefined) : parents.flatMap((parent, index) => (parent === at ? [index] : [])));
          const expected: string[][] = [];
          let walks = parents.map((_parent, index) => [index]);
          for (let length = 1; length <= min + more; length += 1) {
            walks = walks.flatMap((walk) => next(walk.at(-1)!).map((one) => [...walk, one]));
            if (length >= min) expected.push(...walks.map((walk) => walk.map((one) => `x${one}`)));
          }
          const found = await adapter.path({ steps: [{ link: "lnk-parent0000", toward, min, max: min + more }] });
          expect(sorted(found.map(({ nodes }) => nodes))).toEqual(sorted(expected));
        } finally {
          await store.close();
        }
      }),
      { seed: seedOf("datastore: a repeated link gives each path"), numRuns: 60 },
    );
  });
});
