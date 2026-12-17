/**
 * The tests of the procedures `datastore.*`. The answer of `datastore.catalog.check` is the answer of `checkCatalog`,
 * its input schema checks the form of the records, and its description is a JSON document. `datastore.capabilities`
 * gives the list of a store of the host.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, describeRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, ProcedureRegistry, PURE_EFFECTS } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BREAKS, catalogs, fullCatalogs } from "../test/arbitraries.js";
import { FULL_DOCUMENTS, WORKSPACE } from "../test/schema-documents.js";
import { CATALOG_OF_CATALOG, checkCatalog, type Catalog } from "./catalog/index.js";
import { openDatastore } from "./contract/index.js";
import * as root from "./index.js";
import { MEMORY_CAPABILITIES, memoryAdapter } from "./memory/index.js";
import { catalogOfSchemas, type CatalogOfSchemas } from "./move/index.js";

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
    const own = describeRegistry(registry).procedures.filter(({ path }) => path.join(".") === PATH.join("."));
    expect(own[0]?.effects).toMatchObject(PURE_EFFECTS);
    const text = JSON.stringify(own[0]);
    for (const word of ["datastore", "cardinality", "onDelete", "^tbl-[a-z0-9]{10}$"]) expect(text).toContain(word);
  });
});

describe("datastore.catalog.fromSchemas and datastore.catalog.toSchemas", () => {
  const call = async (name: string, input: unknown): Promise<unknown> => outputValue(await invokePath(["datastore", "catalog", name], input, { registry }));
  const broken = { ...FULL_DOCUMENTS[0], colour: "red" };

  it("gives the answer of catalogOfSchemas, and the same documents back, as JSON", async () => {
    const moved = (await call("fromSchemas", { workspace: WORKSPACE, documents: FULL_DOCUMENTS })) as CatalogOfSchemas;
    expect(moved).toEqual(catalogOfSchemas(WORKSPACE, FULL_DOCUMENTS));
    expect(moved.counts).toEqual({ documents: 2, tables: 2, columns: 7, links: 2, refusals: 0 });
    const catalog = JSON.parse(JSON.stringify(moved.catalog)) as Catalog;
    expect(await call("toSchemas", { catalog })).toEqual({ ok: true, counts: moved.counts, refusals: [], documents: FULL_DOCUMENTS });
  });

  it("gives a refusal as an answer, and refuses only an input that is not a list of documents", async () => {
    expect(await call("fromSchemas", { workspace: WORKSPACE, documents: [broken] })).toEqual(catalogOfSchemas(WORKSPACE, [broken]));
    expect(await call("toSchemas", { catalog: { ...CATALOG_OF_CATALOG } })).toMatchObject({ ok: false, counts: { documents: 0, tables: 3 } });
    await expect(call("fromSchemas", { workspace: WORKSPACE, documents: ["x"] })).rejects.toBeDefined();
    await expect(call("fromSchemas", { documents: [] })).rejects.toBeDefined();
  });

  it("is pure, so a call is a dry run", () => {
    const own = describeRegistry(registry).procedures.filter(({ path }) => path.at(-1)?.endsWith("Schemas"));
    expect(own).toHaveLength(2);
    for (const { effects } of own) expect(effects).toMatchObject(PURE_EFFECTS);
  });
});

describe("datastore.capabilities", () => {
  const store = openDatastore({ catalog: CATALOG_OF_CATALOG, adapter: memoryAdapter() });
  const seen: unknown[] = [];
  const host = createRegistry(
    root.createDatastoreModule({
      storeOf: async (id, context) => {
        seen.push(context.metadata);
        return id === "garden" ? store : undefined;
      },
    }),
  );
  const ask = async (input: unknown, from = host): Promise<unknown> => outputValue(await invokePath(["datastore", "capabilities"], input, { registry: from }));

  it("gives the list of the store as JSON", async () => {
    const answer = await ask({ store: "garden" });
    expect(answer).toEqual({ ok: true, system: "memory", capabilities: MEMORY_CAPABILITIES });
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    expect(seen).toHaveLength(1);
  });

  it("gives NOT_FOUND for a store that the host does not give, and for a host with no stores", async () => {
    expect(await ask({ store: "other" })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await ask({ store: "garden" }, registry)).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("refuses an input with no store", async () => {
    await expect(ask({})).rejects.toBeDefined();
    await expect(ask({ store: "" })).rejects.toBeDefined();
  });

  it("has the four procedures of the module in a description, and writes nothing", () => {
    const own = describeRegistry(host).procedures.filter(({ path }) => path[0] === "datastore");
    expect(own.map(({ path }) => path.join(".")).sort()).toEqual(["datastore.capabilities", "datastore.catalog.check", "datastore.catalog.fromSchemas", "datastore.catalog.toSchemas"]);
    expect(own.find(({ path }) => path[1] === "capabilities")?.effects).toMatchObject({ writes: [], idempotent: true, destructive: false });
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
