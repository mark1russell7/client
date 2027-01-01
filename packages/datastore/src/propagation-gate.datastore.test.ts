/**
 * The propagation gate of rigor-testkit on each transport of the procedures `datastore.capabilities`, `datastore.catalog.fromRows`, `datastore.catalog.fromSchemas`,
 * `datastore.catalog.toSchemas`, `datastore.catalog.fromText`, `datastore.catalog.toText`, `datastore.data.get`, `datastore.data.stream`, `datastore.explain`,
 * `datastore.file.list`, `datastore.file.read`, `datastore.store.*`, `datastore.migration.*`, `datastore.search`, `datastore.document.search`,
 * `datastore.document.query`, `datastore.document.toNames`, `datastore.document.toStored`, `datastore.catalog.part`, `datastore.access.*`, `datastore.fault.list`, `datastore.catalog.tables`, `datastore.document.map`, `datastore.document.unmap`, `datastore.graph.set`, `datastore.key.set`,
 * `datastore.bucket.read`, `datastore.bucket.put`, `datastore.entries.*` and `datastore.graphql.*`.
 * One context id goes from the caller to the spans, the log records and the metrics. The SDK is
 * the one of otel-ts, as in a service. The gate also sends a call on a broken copy of each transport, and that call
 * must fail.
 *
 * The calls of `datastore.capabilities`, `datastore.data.get`, `datastore.data.stream` and `datastore.explain` reach the gate in the host function that gives the store. The call of `datastore.search` reaches it in the function that gives the search. The calls of
 * `datastore.file.*` reach it in the host function that gives the row. The calls that use an open store reach it in `openStoreOf`, and `datastore.entries.*` in `entriesOf`. The calls of the
 * owner of a store reach it in `ownerOf`, and each of them has a new store, so the plan of a run fits each time. The procedures of the move, of the mapping and of the names are
 * pure and call no host function, so an interceptor reaches the gate in the context of their call. For each procedure, the
 * gate also reads the span that the procedure makes: it must be in the trace of the caller, with the context id. A search has
 * also the span of the open store with the same name, and only the span of the procedure has the attribute of its method.
 *
 * The transports are HTTP, WebSocket, a port, a local call and MCP. The gate of the package `mark` has the CLI, because
 * the CLI calls each procedure through one path. In CI, the report goes to the summary of the job.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { context, propagation, ROOT_CONTEXT, trace } from "@opentelemetry/api";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { contextValue, defineContextKeys, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client, createRegistry, invokePath, outputValue, pathToMethod, PortTransport, ProcedureServer, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import { schemaAlgebra, type Catalog, type SchemaChange } from "./catalog/index.js";
import { documentMapping, openDatastore, rowsOfDocument } from "./contract/index.js";
import { graphAdapter, sqliteGraph } from "./graph/index.js";
import { withDefinitions, type StoreDefinitions } from "./import/index.js";
import { memoryAdapter } from "./memory/index.js";
import { planMigration } from "./migrate/index.js";
import { createDatastoreModule } from "./module.js";
import { uploadCellFiles } from "./file-cell/index.js";
import { catalogOfSchemas } from "./move/index.js";
import { sqliteAdapter } from "./sqlite/index.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "./telemetry.js";
import { CONTRACT_CATALOG } from "./testing/fixtures.js";
import { GRAPH_CATALOG } from "./testing/graph-proofs.js";
import { HAS_AUTHORIZER } from "../test/authorizer.js";
import { DOCS, WORDS } from "../test/documents.js";
import { cellOf, garden, PLANTS, sourceFile } from "../test/file-cells.js";
import { FULL_DOCUMENTS, WORKSPACE } from "../test/schema-documents.js";

const KEY = "request.id";
const TOKEN = "gate-token";
const STORE = "garden";
const MOVED = catalogOfSchemas(WORKSPACE, FULL_DOCUMENTS);

/** A row with one file. The name of its document is in the cell. */
const plants = garden();
const [DOCUMENT] = await uploadCellFiles(plants.as("ada"), { cell: cellOf("r1"), files: [sourceFile("a.txt", "text/plain", "leaf")] });
await plants.save("r1", [DOCUMENT]);

/** A document with a list, and the mapping of its container to tables. */
const LISTED = { title: "Fern", tags: ["green", "tall"] };
const MAPPED = documentMapping(WORDS, DOCS);
if (!MAPPED.ok) throw new Error(MAPPED.problems.join(". "));
const MAPPING = MAPPED.mapping;

/** A catalog with a view in the language of SQLite. */
const VIEWED: Catalog = { workspace: "views", tables: [], columns: [], links: [], features: [{ id: "fea-names00000", kind: "view", name: "names", stored: "names", dialect: "sqlite", text: "AS SELECT 1 AS n" }] };
/** A new store for each call of its owner. Its reader gives one table that the catalog does not have. */
const OUTSIDE: StoreDefinitions = { system: "memory", declared: true, containers: [{ shape: "table", stored: "seeds", declared: true, fields: [{ path: ["size"], value: { type: "number" }, type: "number", holds: [] }], keys: [], indexes: [], links: [] }] };
const owned = () => openDatastore({ catalog: CONTRACT_CATALOG, adapter: withDefinitions(memoryAdapter(), async () => OUTSIDE), changes: schemaAlgebra("contract") });
const CHANGES: SchemaChange[] = [{ op: "rename-table", table: "tbl-people0000", name: "persons" }];
const planned = await planMigration(owned(), CHANGES);
if (!planned.ok) throw new Error("the change of the gate has no plan");

/** The input of each procedure, and a part of its answer. */
const CALLS = {
  "datastore.capabilities": { input: { store: STORE }, answer: { ok: true, system: "memory" } },
  "datastore.catalog.fromRows": { input: { workspace: "gate", rows: { "catalog-tables": [] } }, answer: { ok: true, catalog: { workspace: "gate", tables: [], columns: [], links: [] } } },
  "datastore.catalog.fromSchemas": { input: { workspace: WORKSPACE, documents: FULL_DOCUMENTS }, answer: { ok: true, counts: MOVED.counts } },
  "datastore.catalog.toSchemas": { input: { catalog: MOVED.catalog }, answer: { ok: true, documents: FULL_DOCUMENTS } },
  "datastore.catalog.fromText": { input: { language: "sql", text: "DROP TABLE people;", catalog: CONTRACT_CATALOG }, answer: { ok: false, problems: [{ line: 1 }] } },
  "datastore.catalog.toText": { input: { language: "graphql", catalog: CONTRACT_CATALOG }, answer: { ok: true } },
  "datastore.access.check": { input: { catalog: WORDS, rules: [{ container: DOCS, access: [] }] }, answer: { ok: true, rules: [{ container: DOCS, access: [] }] } },
  "datastore.access.name": { input: { catalog: WORDS, rules: [{ container: "ctr-gone000000", access: [] }] }, answer: { ok: true, rules: [{ container: "ctr-gone000000", access: [], gone: true }] } },
  "datastore.access.reach": { input: { catalog: WORDS, rules: [{ container: DOCS, access: [] }], person: { holders: ["member"], most: ["read"] } }, answer: { ok: true, bound: true, hidden: expect.arrayContaining([DOCS]) } },
  "datastore.catalog.part": { input: { catalog: WORDS, hidden: [DOCS] }, answer: { ok: true } },
  "datastore.catalog.tables": { input: { catalog: WORDS, hidden: [DOCS] }, answer: { ok: true, tables: [] } },
  "datastore.fault.list": { input: { effect: "nothing" }, answer: { reasons: expect.arrayContaining([expect.objectContaining({ reason: "busy", retryable: true })]) } },
  "datastore.document.toNames": { input: { catalog: WORDS, container: DOCS, document: LISTED }, answer: { ok: true } },
  "datastore.document.toStored": { input: { catalog: WORDS, container: DOCS, document: { nothing: 1 } }, answer: { ok: false, problems: [{ path: "nothing" }] } },
  "datastore.data.get": { input: { store: STORE, container: "people", id: "p1" }, answer: { ok: true, record: { id: "p1", value: { s_name: "Ada" } } } },
  "datastore.data.stream": { input: { store: STORE, container: "people" }, answer: { ok: true, records: [{ id: "p1", value: { s_name: "Ada" } }] } },
  "datastore.explain": { input: { store: STORE, query: { format: "query/1", from: { table: "people" } } }, answer: { ok: true, system: "memory" } },
  "datastore.file.list": { input: { ...cellOf("r1") }, answer: { ok: true, files: [{ document: DOCUMENT, name: "a.txt", size: 4 }], missing: [] } },
  "datastore.file.read": { input: { ...cellOf("r1"), document: DOCUMENT! }, answer: { ok: true, size: 4, base64: "bGVhZg==" } },
  "datastore.store.change": { input: { store: STORE, changes: [{ op: "rename-record", record: DOCS, name: "papers" }] }, answer: { ok: true } },
  "datastore.document.search": { input: { store: STORE, container: "docs", text: "fern" }, answer: { ok: true, documents: [{ id: "a" }] } },
  "datastore.document.query": { input: { store: STORE, container: "docs", query: { format: "document-query/1", select: [{ column: "doc.title" }] } }, answer: { ok: true, rows: [{ "doc.title": "Fern" }] } },
  "datastore.document.map": { input: { catalog: WORDS, container: DOCS, documents: [{ id: "a", value: LISTED }] }, answer: { ok: true, documents: [{ id: "a" }] } },
  "datastore.document.unmap": { input: { catalog: WORDS, container: DOCS, documents: [rowsOfDocument(MAPPING, "a", LISTED)] }, answer: { ok: true, documents: [{ id: "a", value: LISTED }] } },
  "datastore.graph.set": { input: { store: STORE, container: "family", part: "node", kind: "person", id: "a", value: { s_name: "Ada" } }, answer: { ok: true, changed: true } },
  "datastore.key.set": { input: { store: STORE, container: "visits", key: "day:1", value: 1 }, answer: { ok: true } },
  "datastore.bucket.read": { input: { store: STORE, container: "photos", name: "a.png" }, answer: { ok: true, file: { offset: 0, base64: "bGVhZg==" } } },
  "datastore.bucket.put": { input: { store: STORE, container: "photos", name: "b.png", type: "image/png", base64: "bGVhZg==" }, answer: { ok: true, info: { name: "b.png", size: 4 } } },
  "datastore.entries.save": { input: { store: STORE, container: "visits", entries: [{ id: "day:2", value: 2 }] }, answer: { ok: true, ids: ["day:2"] } },
  "datastore.entries.delete": { input: { store: STORE, container: "visits", entries: [{ id: "day:1", version: "1" }] }, answer: { ok: true, count: 1 } },
  "datastore.graphql.schema": { input: { store: STORE }, answer: { ok: true } },
  "datastore.graphql.query": { input: { store: STORE, query: "{ people { name } }" }, answer: { data: { people: [{ name: "Ada" }] } } },
  "datastore.graphql.mutate": { input: { store: STORE, query: 'mutation { people_delete(_id: "p1") }' }, answer: { data: { people_delete: true } } },
  "datastore.feature.list": { input: { store: STORE }, answer: { ok: true, features: [{ kind: "view", stored: "names" }] } },
  "datastore.native.read": { input: { store: STORE, text: "SELECT ? AS n", values: [1] }, answer: HAS_AUTHORIZER ? { ok: true, rows: [{ n: 1 }] } : { ok: false, code: "NO_CAPABILITY" } },
  "datastore.store.import": { input: { store: STORE }, answer: { ok: true, system: "memory", changes: [{ op: "set-records", tables: [{ stored: "seeds" }] }] } },
  "datastore.store.drift": { input: { store: STORE }, answer: { ok: true, system: "memory" } },
  "datastore.migration.plan": { input: { store: STORE, changes: CHANGES }, answer: { ok: true, plan: { steps: [{ change: CHANGES[0]! }] } } },
  "datastore.migration.run": { input: { store: STORE, plan: planned.plan }, answer: { ok: true, run: { outcome: "done", steps: ["done"] } } },
  "datastore.search": { input: { store: STORE, table: "notes", index: "words", words: "rose" }, answer: { ok: true, system: "memory", rows: [{ id: "n1" }] } },
} as const;
type Method = keyof typeof CALLS;
const METHODS = Object.keys(CALLS) as Method[];

/** The definitions of a key space and of a bucket. */
const VISITS = { id: "ctr-visits0000", shape: "key", name: "visits", title: "Visits", stored: "visits", valueType: { type: "number" } } as const;
const KEPT: Catalog = {
  workspace: "gate",
  tables: [],
  columns: [],
  links: [],
  containers: [
    VISITS,
    { id: "ctr-photos0000", shape: "file", name: "photos", title: "Photos", stored: "photos" },
  ],
};

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The host function or the interceptor starts it one time. */
let handler: (() => Promise<void>) | undefined;
async function reached(): Promise<void> {
  const run = handler;
  handler = undefined;
  await run?.();
}

const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: schemaAlgebra("contract") });
/** A change that fits each time: the next name of a column. */
let renames = 0;
const rename = (): SchemaChange => ({ op: "rename-column", column: "col-peopage000", name: `age ${(renames += 1)}` });
const notes = openDatastore({
  catalog: {
    workspace: "gate",
    tables: [{ id: "tbl-notes00000", name: "notes", title: "Notes", kind: "table", stored: "notes" }],
    columns: [{ id: "col-text000000", table: "tbl-notes00000", name: "text", stored: "s_text", type: "text", order: 0 }],
    links: [],
    indexes: [{ id: "idx-words00000", container: "tbl-notes00000", name: "words", fields: ["col-text000000"], kind: "text" }],
  },
  adapter: memoryAdapter(),
});
await notes.collection("notes").set("n1", { id: "n1", values: { s_text: "A rose" } });
const datastore = createDatastoreModule({
  searchOf: async (id) => {
    await reached();
    return id === STORE ? notes : undefined;
  },
  storeOf: async (id) => {
    await reached();
    // The gate tests the operations of an open store too: a read, a write and a change of the catalog reach the adapter in the context of the call
    await store.collection("people").set("p1", { id: "p1", values: { s_name: "Ada" } });
    await store.query({ format: "query/1", from: { table: "people" } });
    expect(await store.change([rename()])).toMatchObject({ ok: true });
    expect(await outputValue(await invokePath(["datastore", "catalog", "change"], { catalog: store.catalog, changes: [rename()] }, { registry }))).toMatchObject({ ok: true });
    return id === STORE ? store : undefined;
  },
  dataOf: async ({ store: id }) => {
    await reached();
    return id === STORE ? store : undefined;
  },
  graphqlOf: async () => {
    await reached();
    const people = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter() });
    await people.collection("people").set("p1", { id: "p1", values: { s_name: "Ada" } });
    return { ...people, catalog: people.catalog, may: () => true };
  },
  // Each call gets a new store, so the same change fits each time.
  openStoreOf: async (use) => {
    await reached();
    if ("container" in use && KEPT.containers!.some(({ name }) => name === use.container)) {
      const kept = openDatastore({ catalog: KEPT, adapter: memoryAdapter() });
      await kept.bucket("photos").put("a.png", new TextEncoder().encode("leaf"), { type: "image/png" });
      return kept;
    }
    if (use.use === "write") return openDatastore({ catalog: GRAPH_CATALOG, adapter: await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() }), changes: schemaAlgebra("contract") });
    if (use.use === "features" || use.use === "native-read") return openDatastore({ catalog: VIEWED, adapter: sqliteAdapter({ catalog: VIEWED }), native: { record: () => undefined } });
    const docs = openDatastore({ catalog: WORDS, adapter: memoryAdapter(), changes: schemaAlgebra("docs") });
    await docs.documents("docs").set("a", { title: "Fern" });
    return docs;
  },
  entriesOf: async () => {
    await reached();
    const kept = openDatastore({ catalog: KEPT, adapter: memoryAdapter() });
    await kept.keySpace("visits").set("day:1", 1);
    return { store: kept, catalog: KEPT, part: KEPT, container: VISITS };
  },
  ownerOf: async (id) => {
    await reached();
    return id === STORE ? owned() : undefined;
  },
  files: {
    rowOf: async ({ row: id }) => {
      await reached();
      const row = await plants.store.collection(PLANTS).get(id);
      return row && { catalog: plants.store.catalog, row };
    },
    media: plants.media,
  },
});

/** The interceptors of each host. The second one starts the gate for a procedure with no host function. */
const interceptors = [
  tracingInterceptor({ onSpan: () => {} }),
  async (invocation: { path: readonly string[] }, next: () => Promise<unknown>) => {
    if (/Schemas$|Rows$|Text$|map$|^part$|^tables$|^toNames$|^toStored$/.test(invocation.path.at(-1) ?? "") || ["access", "fault"].includes(invocation.path[1] ?? "")) await reached();
    return next();
  },
] as NonNullable<ConstructorParameters<typeof ProcedureServer>[0]>["interceptors"] & object;
const registry = createRegistry(datastore);
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
const app = express();
const http = createServer(app);
const channel = new MessageChannel();
const cleanups: Array<() => Promise<void> | void> = [];
let mcp: McpClient;

beforeAll(async () => {
  defineContextKeys({ [KEY]: { cardinality: "high", propagate: "internal" } });
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  // A caller with the token of the server is trusted, so its baggage comes in
  const server = new ProcedureServer({ registry, token: TOKEN, interceptors });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  const ws = new WebSocketServerTransport(server, { server: http, path: "/ws" });
  server.addTransport(ws);
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  const worker = new PortTransport(channel.port1, { serve: server });
  cleanups.push(() => worker.close());
  cleanups.push(async () => {
    await ws.stop();
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });

  // An SDK face in this process is local, so its baggage comes in
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const host = createMcpHost({ modules: [datastore], faces: { sdk: serverSide }, interceptors });
  await host.start();
  mcp = new McpClient({ name: "propagation-gate", version: "0" });
  await mcp.connect(clientSide);
  cleanups.push(async () => {
    await mcp.close();
    await host.stop();
  });
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  channel.port1.close();
  channel.port2.close();
  await telemetry?.shutdown();
});

/** This function examines the span that the procedure makes: it is in the trace of the caller, and it has the context id. */
async function expectOwnSpan(method: Method): Promise<void> {
  const caller = trace.getActiveSpan()?.spanContext().traceId;
  const own = (await capture.spans()).filter(({ name, instrumentationScope }) => name === method && instrumentationScope.name === DATASTORE_SCOPE);
  expect(caller).toBeDefined();
  // Each span of the name is in the trace, and one of them is of the procedure
  expect(new Set(own.map((span) => span.spanContext().traceId))).toEqual(new Set([caller]));
  expect(own.filter((span) => span.attributes[DATASTORE_ATTRIBUTES.method] === method).map((span) => [span.spanContext().traceId, span.attributes[KEY]])).toEqual([[caller, contextValue(KEY)]]);
}

/** This function makes a transport of the gate: one call of a procedure through `send`. The call must reach the gate. */
const gate = (name: string, method: Method, send: () => Promise<unknown>): PropagationTransport => ({
  name: `${name} ${method}`,
  call: async (run) => {
    handler = run;
    try {
      expect(await send()).toMatchObject(CALLS[method].answer);
      if (handler !== undefined) throw new Error(`the call of ${method} did not reach the gate`);
      await expectOwnSpan(method);
    } finally {
      handler = undefined;
    }
  },
});

/** This function makes the transports of the calls of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): ((method: Method) => PropagationTransport) => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return (method) => gate(name, method, () => client.call(pathToMethod(method.split(".")), CALLS[method].input));
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = (method: Method): PropagationTransport =>
  gate("mcp", method, async () => {
    const _meta: Record<string, string> = {};
    withInternalCall(() => propagation.inject(context.active(), _meta));
    const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: method, arguments: CALLS[method].input, _meta }));
    if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
    return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
  });

/** The transport `engine`: a call in this process. */
const viaEngine = (method: Method): PropagationTransport => gate("engine", method, async () => outputValue(await invokePath(method.split("."), CALLS[method].input, { registry, interceptors })));

describe("the propagation gate on each transport of the datastore", () => {
  it("takes the context id from the caller to each procedure, the host and the store, and into each span, log record and metric", async () => {
    const { port } = http.address() as AddressInfo;
    const faces = [
      viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
      viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      viaClient("port", new PortTransport(channel.port2)),
      viaEngine,
      viaMcp,
    ];
    const transports = [localTransport(withInternalCall), ...faces.flatMap((face) => METHODS.map(face))];
    const report = await propagationGate({
      key: KEY,
      transports,
      capture,
      withValue: (key, value, fn) => withContext({ [key]: value }, fn),
      readValue: (key) => contextValue(key),
    });
    const text = formatPropagationReport(report);
    if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${text}\n\n`);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual(transports.map((transport) => [transport.name, "pass", []]));
    expect(report.lines).toHaveLength(201);
    expect(report.ok).toBe(true);
  });
});
