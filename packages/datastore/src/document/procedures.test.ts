/**
 * The tests of `datastore.store.change` and of the procedures `datastore.document.*`. A caller makes a container of
 * documents with nested fields, a rule and an index through the procedures. The store then refuses a document that breaks
 * the rules. The host decides for each use, and no signal holds a name or a value.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { describeRegistry } from "@procedures/client";
import fc from "fast-check";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { DOCS, documentCatalog, documentCatalogs, documentsFor, fieldRecord, formIn, NESTED, WORDS } from "../../test/documents.js";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import { callIn, makeAndRefuse, making, openStoreHost } from "../../test/open-store.js";
import { schemaAlgebra, type Catalog, type SchemaChange } from "../catalog/index.js";
import { openDatastore, type Datastore } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { mongoAdapter } from "../mongo/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "../telemetry.js";
import { documentProblems } from "./check.js";
import { CHANGE_ROWS, type OpenStoreRefusal, type StoreChangeOutput } from "./procedure-schemas.js";
import type { OpenStoreHost, OpenStoreUse } from "./procedures.js";

const EMPTY: Catalog = { workspace: "docs", tables: [], columns: [], links: [] };
const open = (catalog: Catalog = EMPTY): Datastore<SchemaChange> => openDatastore({ catalog, adapter: memoryAdapter(), changes: schemaAlgebra("docs") });
const mongo = async (replicaSet: boolean): Promise<Datastore<SchemaChange>> =>
  openDatastore({ catalog: EMPTY, adapter: await mongoAdapter({ client: fakeClient(new FakeServer(), { replicaSet }), database: "fake", catalog: EMPTY }), changes: schemaAlgebra("docs") });
const NOT_FOUND = { ok: false, code: "NOT_FOUND" };

describe("datastore.store.change", () => {
  it("makes a container with nested fields, a rule, a key and an index. The store then refuses a document that breaks them", async () => {
    await makeAndRefuse(await mongo(true));
  });

  it("is refused on a server with no transactions, with the capability that it needs", async () => {
    const store = await mongo(false);
    expect(await callIn(openStoreHost(() => store), "datastore.store.change", { store: "garden", changes: making(documentCatalog({ fields: [fieldRecord("title", { type: "string" })] })) })).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "commit" });
    expect(store.catalog).toEqual(EMPTY);
  });

  it("changes and drops a container, and gives the documents that break a new rule", async () => {
    const store = open(documentCatalog({ fields: [fieldRecord("title", { type: "string" })] }));
    const host = openStoreHost(() => store);
    const change = (...changes: SchemaChange[]) => callIn<StoreChangeOutput>(host, "datastore.store.change", { store: "garden", changes });
    for (let n = 0; n <= CHANGE_ROWS; n += 1) await store.documents("docs").set(`d${n}`, { title: "much too long" });
    const rule = { op: "add-record", collection: "rules", record: { id: "rul-title00000", container: DOCS, name: "short", field: "fld-title00000", schema: { maxLength: 5 } } } as SchemaChange;
    const refused = await change(rule);
    expect(refused).toMatchObject({ ok: false, code: "PROBLEMS", problems: [expect.stringContaining(`(${CHANGE_ROWS + 1} rows)`)] });
    expect("rows" in refused && refused.rows).toHaveLength(CHANGE_ROWS);
    expect(await change({ op: "drop-record", record: DOCS }, rule)).toMatchObject({ ok: false, code: "PROBLEMS", rows: [] });
    expect(store.catalog.rules ?? []).toEqual([]);
    expect(await change({ op: "drop-record", record: DOCS })).toMatchObject({ ok: true });
    expect(() => store.documents("docs")).toThrow("no live container");
  });

  it("makes a store that takes a document only when the rules of the catalog permit it, for random catalogs", async () => {
    await fc.assert(
      fc.asyncProperty(documentCatalogs(true).chain((catalog) => fc.tuple(fc.constant(catalog), documentsFor(formIn(catalog), 20))), async ([catalog, value]) => {
        const store = open();
        const answer = await callIn<StoreChangeOutput>(openStoreHost(() => store), "datastore.store.change", { store: "garden", changes: making(documentCatalog({ ...catalog, fields: catalog.fields!.filter(({ dropped }) => dropped === undefined) })) });
        fc.pre(answer.ok);
        const good = documentProblems(formIn(store.catalog), value).length === 0;
        const taken = await store.documents("docs").set("a", value).then(() => true, () => false);
        expect(taken).toBe(good);
      }),
      { seed: seedOf("datastore: the change of an open store"), numRuns: 60 },
    );
  });

  it("gives a refusal as an answer with its code, and gives a fault to the caller", async () => {
    const plain = openDatastore({ catalog: EMPTY, adapter: memoryAdapter() });
    const changes = making(documentCatalog());
    expect(await callIn(openStoreHost(() => plain), "datastore.store.change", { store: "garden", changes })).toMatchObject({ ok: false, code: "NO_CHANGE_LANGUAGE" });
    const shape = { op: "add-record", collection: "containers", record: { id: "ctr-api0000000", shape: "graphql", name: "api", title: "API" } };
    expect(await callIn(openStoreHost(() => open()), "datastore.store.change", { store: "garden", changes: [shape] })).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "define-container" });
    const conflict = Object.assign(new Error("a newer record"), { code: "VERSION_CONFLICT" });
    const broken = (error: unknown): OpenStoreHost => () => ({ ...open(), change: () => Promise.reject(error) });
    expect(await callIn(openStoreHost(broken(conflict)), "datastore.store.change", { store: "garden", changes })).toEqual({ ok: false, code: "VERSION_CONFLICT", message: "a newer record" });
    await expect(callIn(openStoreHost(broken(new Error("the disk is full"))), "datastore.store.change", { store: "garden", changes })).rejects.toThrow("the disk is full");
    await expect(callIn(openStoreHost(broken(Object.assign(new Error("not of the datastore"), { code: "BAD_ROWS" }))), "datastore.store.change", { store: "garden", changes })).rejects.toThrow("not of the datastore");
    await expect(callIn(openStoreHost(() => open()), "datastore.store.change", { store: "garden", changes: [] })).rejects.toBeDefined();
  });
});

describe("the access to an open store", () => {
  const uses: OpenStoreUse[] = [];
  const store = open(WORDS);
  const host = openStoreHost((use) => {
    uses.push(use);
    return use.use === "read" && use.container === "docs" ? store : undefined;
  });
  const INPUTS = {
    "datastore.store.change": { store: "garden", changes: [{ op: "drop-record", record: DOCS }] },
    "datastore.document.search": { store: "garden", container: "other", text: "x" },
    "datastore.document.span": { store: "garden", container: "other" },
    "datastore.document.indexes": { store: "garden", container: "other" },
    "datastore.document.query": { store: "garden", container: "other", query: {} },
  };

  it("is a decision of the host for each use. A host with no such part opens no store", async () => {
    for (const [path, input] of Object.entries(INPUTS)) {
      expect(await callIn(host, path, input)).toMatchObject(NOT_FOUND);
      expect(await callIn(openStoreHost(), path, input)).toMatchObject(NOT_FOUND);
    }
    expect(uses).toEqual([{ store: "garden", use: "define" }, ...["search", "span", "indexes", "query"].map(() => ({ store: "garden", container: "other", use: "read" }))]);
    expect(store.catalog).toEqual(WORDS);
  });

  it("is a write for the change only", () => {
    const own = describeRegistry(host).procedures.filter(({ path }) => path.join(".") in INPUTS);
    expect(Object.fromEntries(own.map(({ path, effects }) => [path.join("."), effects?.writes]))).toEqual({ "datastore.store.change": ["datastore"], "datastore.document.search": [], "datastore.document.span": [], "datastore.document.indexes": [], "datastore.document.query": [] });
    expect(own.find(({ path }) => path[1] === "store")?.effects).toMatchObject({ destructive: true, idempotent: false });
  });
});

describe("datastore.document.search and datastore.document.span", () => {
  it("give the documents of the words, and the reason when the container has no such index", async () => {
    const store = open(WORDS);
    const host = openStoreHost(() => store);
    await store.documents("docs").set("a", { title: "Fern" });
    await store.documents("docs").set("b", { title: "Moss" });
    const answer = await callIn<{ documents: unknown[] }>(host, "datastore.document.search", { store: "garden", container: "docs", text: "fern palm" });
    expect(answer).toMatchObject({ ok: true, documents: [{ id: "a", value: { title: "Fern" } }] });
    expect(answer.documents).toHaveLength(1);
    expect(await callIn(host, "datastore.document.span", { store: "garden", container: "docs" })).toMatchObject({ ok: false, code: "BAD_ROWS", message: expect.stringContaining("no field of the time") });
    expect(await callIn(host, "datastore.document.search", { store: "garden", container: "none", text: "x" })).toMatchObject({ ok: false, code: "NO_TABLE" });
  });

  it("give the documents of a span of time in the order of their times", async () => {
    const store = open(documentCatalog({ fields: [fieldRecord("at", { type: "string", format: "date-time" }, { required: true })] }, { timeField: "fld-at00000000" }));
    const host = openStoreHost(() => store);
    const at = (day: number): string => new Date(Date.UTC(2030, 0, day)).toISOString();
    for (const [id, day] of [["c", 3], ["a", 1], ["b", 2]] as const) await store.documents("docs").set(id, { at: at(day) });
    const span = (input: object) => callIn(host, "datastore.document.span", { store: "garden", container: "docs", ...input });
    expect(await span({})).toMatchObject({ ok: true, documents: [{ id: "a" }, { id: "b" }, { id: "c" }] });
    const part = (await span({ from: Date.UTC(2030, 0, 2), to: Date.UTC(2030, 0, 3) })) as { documents: unknown[] };
    expect(part.documents).toMatchObject([{ id: "b" }]);
    expect(part.documents).toHaveLength(1);
  });
});

describe("datastore.document.query", () => {
  it("gives the rows of nested fields and of a list, the problems of a bad query, and the refusal of a container that is not there", async () => {
    const store = open(documentCatalog({ fields: NESTED.fields }));
    const host = openStoreHost(() => store);
    await store.documents("docs").set("a", { title: "one", buyer: { mail: "a@x" }, lines: [{ sku: "s", n: 2 }, { sku: "t" }] });
    await store.documents("docs").set("b", { title: "two" });
    const query = { format: "document-query/1", lists: [{ path: "doc.lines", as: "line" }], order: [{ column: "line.sku", direction: "desc" }], select: [{ column: "doc.buyer.mail", as: "mail" }, { column: "line.sku", as: "sku" }, { column: "line.n", as: "n" }] };
    const ask = (container: string, value: unknown) => callIn(host, "datastore.document.query", { store: "garden", container, query: value });
    expect(await ask("docs", query)).toEqual({
      ok: true,
      columns: [{ name: "mail", type: "text" }, { name: "sku", type: "text" }, { name: "n", type: "number" }],
      rows: [{ mail: "a@x", sku: "t", n: null }, { mail: "a@x", sku: "s", n: 2 }],
    });
    expect(await ask("docs", { ...query, lists: [{ path: "doc.title", as: "line" }] })).toMatchObject({ ok: false, code: "PROBLEMS", problems: [{ path: "/lists/0/path", problem: expect.stringContaining("is not a list") }] });
    expect(await ask("docs", undefined)).toMatchObject({ ok: false, code: "PROBLEMS" });
    expect(await ask("none", query)).toMatchObject({ ok: false, code: "NO_TABLE" });
  });
});

describe("the telemetry of the procedures of an open store", () => {
  const capture = captureTelemetry();
  const SECRET = "wasabi";
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("has a span and a point for each call, with counts and codes and no name or value", async () => {
    const store = open();
    const host = openStoreHost(({ store: id }) => (id === "garden" ? store : undefined));
    const catalog = documentCatalog({ fields: [{ ...fieldRecord("title", { type: "string" }, { required: true }), name: SECRET, stored: SECRET }], indexes: [{ id: "idx-words00000", container: DOCS, name: SECRET, fields: ["fld-title00000"], kind: "text" }] });
    await callIn(host, "datastore.store.change", { store: "garden", changes: making(catalog) });
    await store.documents("docs").set(SECRET, { [SECRET]: SECRET });
    await rejects(() => store.documents("docs").set("b", { [SECRET]: 1 }), "a number in a field of text");
    await callIn(host, "datastore.document.search", { store: "garden", container: "docs", text: SECRET });
    await callIn(host, "datastore.document.query", { store: "garden", container: "docs", query: { format: "document-query/1", select: [{ column: `doc.${SECRET}` }] } });
    await callIn(host, "datastore.document.query", { store: "garden", container: "docs", query: { format: "document-query/1", select: [{ column: `${SECRET}.x` }] } });
    await callIn<OpenStoreRefusal>(host, "datastore.document.search", { store: SECRET, container: "docs", text: SECRET });
    await callIn(host, "datastore.store.change", { store: "garden", changes: making(catalog) });

    const all = (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE);
    const own = all.filter(({ name }) => /^datastore\.(store|document)\./.test(name));
    expect(own.map(({ name, attributes }) => [name, attributes[A.outcome], attributes[A.rows], attributes[A.problemCodes]])).toEqual([
      ["datastore.store.change", "ok", 3, undefined],
      ["datastore.document.search", "ok", 1, undefined],
      ["datastore.document.query", "ok", 1, undefined],
      ["datastore.document.query", "problems", undefined, ["PROBLEMS"]],
      ["datastore.document.search", "problems", undefined, ["NOT_FOUND"]],
      ["datastore.store.change", "problems", undefined, ["PROBLEMS"]],
    ]);
    // The write of a document is an operation, with the call of the store in it.
    const write = all.find(({ name }) => name === "datastore.write")!;
    const inner = all.find(({ name }) => name === `document.set ${DOCS}`)!;
    expect(inner.parentSpanContext?.spanId).toBe(write.spanContext().spanId);
    expect(all.filter(({ name }) => name === "datastore.write").map(({ attributes }) => attributes[A.outcome])).toEqual(["ok", "refused"]);
    const text = JSON.stringify({ spans: all.map(({ name, attributes, events, status }) => ({ name, attributes, events, status })), points: await capture.metricPoints(), logs: (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })) });
    expect(text).toContain("BAD_ROWS");
    expect(text).not.toContain(SECRET);
  });
});
