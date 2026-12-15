/**
 * The tests of the procedure `datastore.catalog.check`: its answer is the answer of `checkCatalog`, its input schema
 * checks the form of the records, and its description is a JSON document.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, describeRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, ProcedureRegistry, PURE_EFFECTS } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BREAKS, catalogs, fullCatalogs } from "../test/arbitraries.js";
import { CATALOG_OF_CATALOG, checkCatalog, type Catalog } from "./catalog/index.js";
import * as root from "./index.js";

const PATH = ["datastore", "catalog", "check"];
const registry = createRegistry(root.datastoreModule);
const check = async (catalog: unknown): Promise<unknown> => outputValue(await invokePath(PATH, { catalog }, { registry }));

describe("datastore.catalog.check", () => {
  it("gives the answer of checkCatalog for valid and broken catalogs", async () => {
    await fc.assert(
      fc.asyncProperty(catalogs, fullCatalogs, fc.constantFrom(...BREAKS), async (valid, full, { change }) => {
        expect(await check(valid)).toEqual({ ok: true, problems: [] });
        const { catalog } = change(full, (items) => items[0] as (typeof items)[number]);
        // The schema refuses the one break that gives a column the id of a table.
        if (catalog.columns.every(({ id }) => id.startsWith("col-"))) expect(await check(catalog)).toEqual(checkCatalog(catalog));
      }),
      { seed: seedOf("datastore: the procedure"), numRuns: 100 },
    );
  });

  it("accepts the catalog of the catalog", async () => {
    expect(await check(CATALOG_OF_CATALOG)).toEqual({ ok: true, problems: [] });
  });

  const [table] = CATALOG_OF_CATALOG.tables;
  it.each<[string, Partial<Record<keyof Catalog, unknown>>]>([
    ["an id of a wrong form", { tables: [{ ...table, id: "tables" }] }],
    ["an unknown field", { tables: [{ ...table, colour: "red" }] }],
    ["an empty name", { tables: [{ ...table, name: "" }] }],
    ["an unknown kind", { tables: [{ ...table, kind: "sheet" }] }],
    ["a record with the field dropped as false", { tables: [{ ...table, dropped: false }] }],
    ["a catalog with no links", { links: undefined }],
  ])("refuses %s", async (_name, fields) => {
    await expect(check({ ...CATALOG_OF_CATALOG, ...fields })).rejects.toBeDefined();
  });

  it("has a description with the JSON Schema of its input, and it is pure", () => {
    const own = describeRegistry(registry).procedures.filter(({ path }) => path[0] === "datastore");
    expect(own.map(({ path }) => path)).toEqual([PATH]);
    expect(own[0]?.effects).toMatchObject(PURE_EFFECTS);
    const text = JSON.stringify(own[0]);
    for (const word of ["datastore", "cardinality", "onDelete", "^tbl-[a-z0-9]{10}$"]) expect(text).toContain(word);
  });
});

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedure on an import of ./register", async () => {
    expect(PROCEDURE_REGISTRY.get(PATH)).toBeUndefined();
    const own = new ProcedureRegistry();
    root.registerDatastoreProcedures(own);
    expect(own.get(PATH)).toBeDefined();
    await import("./register.js");
    expect(PROCEDURE_REGISTRY.get(PATH)).toBeDefined();
  });
});
