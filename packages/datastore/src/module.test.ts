/**
 * The tests of the procedures `datastore.*`. The answer of `datastore.catalog.check` is the answer of `checkCatalog`,
 * its input schema checks the form of the records, and its description is a JSON document. `datastore.catalog.change`
 * gives the answer of `applyChanges` with the words and the undo of the changes. `datastore.capabilities`
 * gives the list of a store of the host.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, describeRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, ProcedureRegistry, PURE_EFFECTS } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { BREAKS, catalogs, fullCatalogs } from "../test/arbitraries.js";
import { OPS, steps, walk } from "../test/changes.js";
import { FULL_DOCUMENTS, WORKSPACE } from "../test/schema-documents.js";
import * as checks from "./catalog/check.js";
import { applyChanges, CATALOG_OF_CATALOG, catalogRows, changeText, checkCatalog, undoChanges, type Catalog, type SchemaChange } from "./catalog/index.js";
import { openDatastore } from "./contract/index.js";
import * as root from "./index.js";
import { MEMORY_CAPABILITIES, memoryAdapter } from "./memory/index.js";
import { catalogOfSchemas, type CatalogOfSchemas } from "./move/index.js";
import { CONTRACT_CATALOG } from "./testing/fixtures.js";

vi.mock("./catalog/check.js", { spy: true });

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

describe("datastore.catalog.change", () => {
  const CHANGE = ["datastore", "catalog", "change"];
  const change = async (catalog: unknown, changes: unknown): Promise<root.CatalogChangeOutput> => (await outputValue(await invokePath(CHANGE, { catalog, changes }, { registry }))) as root.CatalogChangeOutput;

  it("gives the new catalog, the words and the undo as JSON, for each walk of changes", async () => {
    await fc.assert(
      fc.asyncProperty(fullCatalogs, steps, async (catalog, list) => {
        const { changes, after, catalogs: steps } = walk(catalog, list);
        fc.pre(changes.length > 0);
        const answer = await change(catalog, changes);
        const undo = undoChanges(catalog, changes);
        const words = changes.map((one, index) => changeText(one, index === 0 ? catalog : steps[index - 1]!));
        expect(answer).toEqual({ ok: true, catalog: after, words, undo: undo.tag === "ok" && undo.value });
        expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
        if (!answer.ok) return;
        const back = applyChanges(after, undo.tag === "ok" ? undo.value : []);
        expect(await change(answer.catalog, answer.undo)).toMatchObject({ ok: true, catalog: back.tag === "ok" && back.value });
      }),
      { seed: seedOf("datastore: the change procedure"), numRuns: 40 },
    );
  });

  it("applies each change one time: the catalog, the words and the undo come from the same pass", async () => {
    const renames = ["a", "b", "c", "d"].map((name): SchemaChange => ({ op: "rename-table", table: "tbl-people0000", name }));
    vi.mocked(checks.checkCatalog).mockClear();
    expect(await change(CONTRACT_CATALOG, renames)).toMatchObject({ ok: true, undo: [{ name: "c" }, { name: "b" }, { name: "a" }, { name: "people" }] });
    // Each apply of a change checks the catalog after it. The other check is for the first catalog.
    expect(vi.mocked(checks.checkCatalog)).toHaveBeenCalledTimes(1 + renames.length);
  });

  it("gives the problems of a change that does not fit, with its place and its readers", async () => {
    const drop: SchemaChange = { op: "drop-table", table: CONTRACT_CATALOG.tables[0]!.id };
    const rename: SchemaChange = { op: "rename-column", column: "col-peopname00", name: "full name" };
    expect(await change(CONTRACT_CATALOG, [rename, drop])).toMatchObject({ ok: false, problems: [{ code: "HAS_LINKS", change: 1 }] });
    const view: SchemaChange = { op: "add-view", id: "tbl-view000000", name: "v", title: "V", query: { from: { table: drop.table, as: "a" }, select: [{ column: "a.col-peopname00", as: "x" }] } };
    expect(await change(CONTRACT_CATALOG, [view, { op: "drop-column", column: "col-peopname00" }])).toMatchObject({ ok: false, problems: [{ code: "HAS_READERS", readers: [{ id: "tbl-view000000", kind: "view" }] }] });
  });

  it("gives the broken rules of the first catalog with no place of a change", async () => {
    const answer = await change({ ...CONTRACT_CATALOG, links: [] }, [{ op: "rename-table", table: "tbl-people0000", name: "x" }]);
    expect(answer).toMatchObject({ ok: false, problems: expect.arrayContaining([expect.objectContaining({ code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C5" }) })]) });
    expect(answer.ok ? [] : answer.problems.filter((problem) => problem.change !== undefined)).toEqual([]);
  });

  it.each<[string, unknown]>([
    ["no changes", []],
    ["an unknown kind of change", [{ op: "purge-column", column: "col-peopname00" }]],
    ["an unknown field", [{ op: "drop-column", column: "col-peopname00", force: true }]],
  ])("refuses %s", async (_name, changes) => {
    await expect(change(CONTRACT_CATALOG, changes)).rejects.toBeDefined();
  });

  it("has a description with each kind of change, and it is pure", () => {
    const own = describeRegistry(registry).procedures.find(({ path }) => path.join(".") === CHANGE.join("."));
    expect(own?.effects).toMatchObject(PURE_EFFECTS);
    const text = JSON.stringify(own);
    for (const word of OPS) expect(text).toContain(`"${word}"`);
  });
});

describe("datastore.catalog.fromRows", () => {
  const fromRows = async (input: unknown): Promise<unknown> => outputValue(await invokePath(["datastore", "catalog", "fromRows"], input, { registry }));

  it("reads each catalog back from its rows, also after a trip through JSON", async () => {
    await fc.assert(
      fc.asyncProperty(catalogs, async (catalog) => {
        const rows = JSON.parse(JSON.stringify(catalogRows(catalog))) as unknown;
        expect(await fromRows({ workspace: catalog.workspace, rows })).toEqual({ ok: true, catalog });
      }),
      { seed: seedOf("datastore: the procedure of the rows"), numRuns: 40 },
    );
  });

  it("gives the problems of a broken catalog, and refuses a table that is not of the catalog", async () => {
    const rows = catalogRows(CONTRACT_CATALOG);
    expect(await fromRows({ workspace: "w", rows: { ...rows, "catalog-links": [] } })).toMatchObject({ ok: false, problems: expect.arrayContaining([expect.objectContaining({ code: "BROKEN_RULE" })]) });
    await expect(fromRows({ workspace: "w", rows: { people: [] } })).rejects.toBeDefined();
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
    expect(await call("toSchemas", { catalog: { ...CATALOG_OF_CATALOG } })).toMatchObject({ ok: false, counts: { documents: 0, tables: CATALOG_OF_CATALOG.tables.length } });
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

  it("has the procedures of the module in a description, and writes nothing", () => {
    const own = describeRegistry(host).procedures.filter(({ path }) => path[0] === "datastore");
    expect(own.map(({ path }) => path.join(".")).sort()).toEqual(["datastore.access.check", "datastore.access.name", "datastore.access.reach", "datastore.bucket.delete", "datastore.bucket.put", "datastore.bucket.read", "datastore.bucket.restore", "datastore.bucket.sweep", "datastore.bucket.versions", "datastore.capabilities", "datastore.catalog.change", "datastore.catalog.check", "datastore.catalog.fromGraphql", "datastore.catalog.fromRows", "datastore.catalog.fromSchemas", "datastore.catalog.fromText", "datastore.catalog.needs", "datastore.catalog.part", "datastore.catalog.tables", "datastore.catalog.toSchemas", "datastore.catalog.toText", "datastore.data.delete", "datastore.data.get", "datastore.data.list", "datastore.data.patch", "datastore.data.stream", "datastore.data.transact", "datastore.data.write", "datastore.data.writeMany", "datastore.document.indexes", "datastore.document.map", "datastore.document.query", "datastore.document.search", "datastore.document.span", "datastore.document.toNames", "datastore.document.toStored", "datastore.document.unmap", "datastore.entries.delete", "datastore.entries.save", "datastore.explain", "datastore.fault.list", "datastore.feature.list", "datastore.file.list", "datastore.file.read", "datastore.graph.delete", "datastore.graph.find", "datastore.graph.get", "datastore.graph.indexes", "datastore.graph.list", "datastore.graph.set", "datastore.graphql.mutate", "datastore.graphql.query", "datastore.graphql.schema", "datastore.key.add", "datastore.key.scan", "datastore.key.set", "datastore.migration.plan", "datastore.migration.run", "datastore.native.read", "datastore.native.write", "datastore.query.bind", "datastore.query.expand", "datastore.query.name", "datastore.search", "datastore.store.change", "datastore.store.drift", "datastore.store.import"]);
    expect(own.find(({ path }) => path[1] === "capabilities")?.effects).toMatchObject({ writes: [], idempotent: true, destructive: false });
  });
});

describe("datastore.catalog.needs", () => {
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter() });
  const host = createRegistry(root.createDatastoreModule({ storeOf: (id) => (id === "garden" ? store : id === "plain" ? { system: store.system, capabilities: store.capabilities } : undefined) }));
  const needs = async (input: object, from = host): Promise<unknown> => outputValue(await invokePath(["datastore", "catalog", "needs"], input, { registry: from }));
  const rename: SchemaChange = { op: "rename-table", table: "tbl-people0000", name: "persons" };
  const api: SchemaChange = { op: "add-record", collection: "containers", record: { id: "ctr-api0000000", shape: "graphql", name: "api", title: "API" } };

  it("gives the capabilities of the changes, and the lines of a store", async () => {
    const plain = { ok: true, needs: [{ capability: "commit" }, { capability: "define-rename" }], noData: [] };
    expect(await needs({ catalog: CONTRACT_CATALOG, changes: [rename] }, registry)).toEqual(plain);
    const answer = await needs({ store: "garden", changes: [rename] });
    expect(answer).toEqual({ ...plain, needs: plain.needs.map(({ capability }) => ({ capability, line: MEMORY_CAPABILITIES[capability as keyof typeof MEMORY_CAPABILITIES] })) });
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
  });

  it("tells the line of a new shape, and no shape is with no data", async () => {
    expect(await needs({ store: "garden", changes: [api] })).toMatchObject({ ok: true, needs: [{ capability: "commit" }, { capability: "define-container" }, { capability: "type-rows" }], noData: [] });
  });

  it("gives the problems of a change that does not fit, and NOT_FOUND for a store or a catalog that is not there", async () => {
    expect(await needs({ store: "garden", changes: [{ ...rename, table: "tbl-nothing000" }] })).toMatchObject({ ok: false, problems: [{ change: 0 }] });
    for (const input of [{ store: "other" }, { store: "other", catalog: CONTRACT_CATALOG }, { store: "plain" }]) expect(await needs({ ...input, changes: [rename] })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await needs({ store: "garden", changes: [rename] }, registry)).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await needs({ store: "plain", catalog: CONTRACT_CATALOG, changes: [rename] })).toMatchObject({ ok: true });
  });

  it("refuses an input with no catalog and no store, and it writes nothing", async () => {
    await expect(needs({ changes: [rename] })).rejects.toBeDefined();
    expect(describeRegistry(host).procedures.find(({ path }) => path.join(".") === "datastore.catalog.needs")?.effects).toMatchObject({ writes: [], idempotent: true, destructive: false });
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
