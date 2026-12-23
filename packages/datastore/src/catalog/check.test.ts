/**
 * The tests of the checks C1 to C9 and S1 to S6. A property test makes random valid catalogs, and each one has no problem. Then each
 * break of `BREAKS` breaks one rule, and the check of this rule is the only one that fails. The name of each test has
 * the rule. The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BREAKS as TABLE_BREAKS, catalogs, fullCatalogs } from "../../test/arbitraries.js";
import { fullShapeCatalogs, SHAPE_BREAKS, shapeCatalogs } from "../../test/shapes.js";
import { CATALOG_RULES, checkCatalog, type CatalogRule } from "./check.js";
import { isLive, type Catalog, type CatalogRecord } from "./records.js";
import { COLLECTION_NAMES, CONTAINER_SHAPES, FIELD_KINDS, recordsIn, type CollectionName } from "./shapes.js";

const BREAKS = [...TABLE_BREAKS, ...SHAPE_BREAKS];

const RUNS = 200;
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`datastore: ${name}`), numRuns: RUNS });

const RULES = Object.keys(CATALOG_RULES) as CatalogRule[];

/** The rules that a catalog breaks, each one time. */
const brokenRules = (catalog: Catalog): CatalogRule[] => [...new Set(checkCatalog(catalog).problems.map(({ rule }) => rule))];

const EMPTY: Catalog = { workspace: "w", tables: [], columns: [], links: [] };

describe("checkCatalog: valid catalogs", () => {
  it("accepts an empty catalog", () => {
    expect(checkCatalog(EMPTY)).toEqual({ ok: true, problems: [] });
  });

  it.each([
    ["catalogs with empty parts", catalogs],
    ["catalogs with each kind of record", fullCatalogs],
    ["catalogs with records of the shapes", shapeCatalogs],
    ["catalogs with each shape", fullShapeCatalogs],
  ])("accepts random %s", (name, arbitrary) => {
    fc.assert(
      fc.property(arbitrary, (catalog) => {
        expect(checkCatalog(catalog)).toEqual({ ok: true, problems: [] });
      }),
      params(name),
    );
  });

  it("makes catalogs with dropped records, self links, each cardinality and each kind of table", () => {
    const seen = new Set<string>();
    for (const { tables, columns, links } of fc.sample(catalogs, params("the spread of the catalogs"))) {
      for (const record of [...tables, ...columns, ...links] as CatalogRecord[]) seen.add(isLive(record) ? "live" : "dropped");
      for (const { kind } of tables) seen.add(kind);
      for (const { cardinality, left, right } of links) seen.add(cardinality).add(left.table === right.table ? "self link" : "link");
    }
    expect([...seen].sort()).toEqual(["dropped", "join", "kept-view", "link", "live", "many-to-many", "one-to-many", "one-to-one", "self link", "table", "view"]);
  });

  it("makes catalogs with a live record of each collection, each shape and each kind of field", () => {
    for (const catalog of fc.sample(fullShapeCatalogs, { ...params("the shapes of the catalogs"), numRuns: 20 })) {
      expect(COLLECTION_NAMES.filter((collection) => !recordsIn(catalog, collection).some((record) => isLive(record)))).toEqual([]);
      expect(CONTAINER_SHAPES.filter((shape) => !catalog.containers!.some((container) => container.shape === shape))).toEqual([]);
      expect(FIELD_KINDS.filter((kind) => !catalog.fields!.some((field) => field.kind === kind))).toEqual([]);
    }
  });
});

describe("checkCatalog: a catalog that breaks one rule", () => {
  it("has a break for each rule", () => {
    expect([...new Set(BREAKS.map(({ rule }) => rule))]).toEqual(RULES);
  });

  describe.each(RULES)("%s", (rule) => {
    it.each(BREAKS.filter((one) => one.rule === rule).map(({ name, change }) => [name, change] as const))(`${rule} fails (${CATALOG_RULES[rule]}): %s`, (name, change) => {
      fc.assert(
        fc.property(TABLE_BREAKS.some((one) => one.name === name) ? fullCatalogs : fullShapeCatalogs, fc.nat(), (valid, n) => {
          const { catalog, pointer } = change(valid, (items) => items[n % items.length] as (typeof items)[number]);
          const { ok, problems } = checkCatalog(catalog);
          expect(ok).toBe(false);
          expect(brokenRules(catalog), "the rules that fail").toEqual([rule]);
          expect(problems.map((problem) => problem.pointer)).toContain(pointer);
          for (const { path, record, message } of problems) {
            const [collection, index] = path as [CollectionName, number];
            expect(recordsIn(catalog, collection)[index]?.id).toBe(record);
            expect(message).toMatch(/^[A-Z].*\.$/);
          }
        }),
        params(`${rule} ${name}`),
      );
    });
  });

  it("gives the problems in the order of the rules, also for a catalog that breaks all rules", () => {
    const everything = fc.sample(fullShapeCatalogs, { seed: seedOf("datastore: each rule"), numRuns: 1 })[0] as Catalog;
    const broken = RULES.map((rule) => (BREAKS.find((one) => one.rule === rule) as (typeof BREAKS)[number]).change(everything, (items) => items[0] as (typeof items)[number]).catalog);
    // The records of all broken catalogs in one catalog also break C1, C2 and C3, because each record is there more than one time.
    const all = { workspace: "w", ...Object.fromEntries(COLLECTION_NAMES.map((collection) => [collection, broken.flatMap((catalog) => [...recordsIn(catalog, collection)] as CatalogRecord[])])) } as unknown as Catalog;
    const rules = checkCatalog(all).problems.map(({ rule }) => rule);
    expect(rules).toEqual([...rules].sort());
    expect(new Set(rules).size).toBeGreaterThan(5);
  });
});

describe("checkCatalog: relations", () => {
  const same = { param: fc.constant(null) };
  it("holds for a round trip through JSON, for records in the reverse order and for a different workspace", () => {
    checkRelations(
      (catalog: Catalog) => checkCatalog(catalog).problems.length,
      [
        invariant<Catalog, number, null>("a round trip through JSON", { ...same, change: (catalog) => JSON.parse(JSON.stringify(catalog)) as Catalog }),
        invariant<Catalog, number, null>("the records in the reverse order", {
          ...same,
          change: (catalog) => ({ ...catalog, ...Object.fromEntries(COLLECTION_NAMES.filter((collection) => catalog[collection] !== undefined).map((collection) => [collection, [...recordsIn(catalog, collection)].reverse()])) }),
        }),
        invariant<Catalog, number, null>("a different workspace", { ...same, change: (catalog) => ({ ...catalog, workspace: "other" }) }),
      ],
      fc.tuple(fullShapeCatalogs, fc.constantFrom(...BREAKS), fc.nat(), fc.boolean()).map(([valid, one, n, broken]) => (broken ? one.change(valid, (items) => items[n % items.length] as (typeof items)[number]).catalog : valid)),
      { numRuns: RUNS, parameters: { seed: seedOf("datastore: relations") } },
    );
  });
});
