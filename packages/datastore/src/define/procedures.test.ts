/** Tests of `datastore.catalog.part`, `datastore.catalog.tables`, `datastore.document.toNames` and `datastore.document.toStored`: the answers, the refusals and the telemetry. */

import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context } from "@opentelemetry/api";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, describeRegistry, invokePath, outputValue, PURE_EFFECTS } from "@procedures/client";
import { recordsIn, type Catalog } from "../catalog/index.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES } from "../telemetry.js";
import type { CatalogPartOutput, CatalogTablesOutput, DocumentNamesOutput } from "./procedures.js";
import { defineProcedures } from "./procedures.js";

const capture = captureTelemetry();
let unregister: () => void;
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});
beforeEach(() => capture.reset());

const DOCS = "ctr-secretdocs";
const PAY = "fld-secretpay0";
const CATALOG = {
  workspace: "one",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: DOCS, shape: "document", name: "secret docs", title: "Secret docs", stored: "secret_docs" }],
  fields: [
    { id: "fld-secretname", container: DOCS, kind: "field", name: "secret name", stored: "s_name", order: 1, value: { type: "string" } },
    { id: PAY, container: DOCS, kind: "field", name: "secret pay", stored: "s_pay", order: 2, value: { type: "number" } },
  ],
} as unknown as Catalog;

const registry = createRegistry(createDatastoreModule());
const call = async <T>(path: readonly string[], input: object): Promise<T> => outputValue(await invokePath(["datastore", ...path], { catalog: CATALOG, ...input }, { registry })) as T;
const part = (input: object): Promise<CatalogPartOutput> => call(["catalog", "part"], input);
const tables = (input: object): Promise<CatalogTablesOutput> => call(["catalog", "tables"], input);
const toNames = (input: object): Promise<DocumentNamesOutput> => call(["document", "toNames"], { container: DOCS, ...input });
const toStored = (input: object): Promise<DocumentNamesOutput> => call(["document", "toStored"], { container: DOCS, ...input });

describe("the procedures of the define entry", () => {
  it("gives the part of a catalog", async () => {
    const answer = await part({ hidden: [PAY] });
    if (!answer.ok) throw new Error("no part");
    expect(recordsIn(answer.catalog, "fields").map(({ stored }) => stored)).toEqual(["s_name"]);
    expect(await part({})).toEqual({ ok: true, catalog: CATALOG });
  });

  it("gives the tables that a query reads, with no hidden type", async () => {
    const LOG = "ctr-secretlog0";
    const type = (id: string, name: string) => ({ id, container: LOG, kind: "type", name, stored: name, order: 1 });
    const catalog = { ...CATALOG, containers: [...CATALOG.containers!, { id: LOG, shape: "event", name: "log", title: "Log", stored: "log" }], fields: [...CATALOG.fields!, type("fld-paid000000", "paid"), type("fld-sent000000", "sent")] };
    const answer = await tables({ catalog, hidden: ["fld-sent000000"] });
    if (!answer.ok) throw new Error("no tables");
    expect(answer.tables.map(({ table, container, shape }) => [table, container, shape])).toEqual([["log", "log", "event"], ["log-readers", "log", "event"], ["paid", "log", "event"]]);
    expect(answer.tables[2]!.fields).toContainEqual({ name: "subject", type: "text" });
    expect(await tables({ catalog: { ...CATALOG, containers: [] } })).toMatchObject({ ok: false, problems: [{ problem: expect.any(String) }, {}] });
  });

  it("gives a document with the names of today, and its stored names again", async () => {
    const current = { s_name: "Ada", s_pay: 3 };
    expect(await toNames({ hidden: [PAY], document: current })).toEqual({ ok: true, document: { "secret name": "Ada" } });
    expect(await toStored({ hidden: [PAY], document: { "secret name": "Eva" }, current })).toEqual({ ok: true, document: { s_name: "Eva", s_pay: 3 } });
  });

  it("gives the path of each name with no field", async () => {
    expect(await toStored({ hidden: [PAY], document: { "secret pay": 9, other: 1 } })).toEqual({
      ok: false,
      problems: [
        { path: "secret pay", problem: 'The definition has no field "secret pay". Add the field to the definition first.' },
        { path: "other", problem: 'The definition has no field "other". Add the field to the definition first.' },
      ],
    });
  });

  it("refuses a hidden container and a catalog that breaks its rules", async () => {
    const wrong = { ...CATALOG, containers: [] };
    for (const run of [toNames, toStored]) {
      expect(await run({ hidden: [DOCS], document: {} })).toEqual({ ok: false, problems: [{ problem: "The catalog has no such container for this reader." }] });
      expect(await run({ catalog: wrong, document: {} })).toMatchObject({ ok: false, problems: [{ problem: expect.any(String) }, {}] });
    }
    expect(await part({ catalog: wrong })).toMatchObject({ ok: false });
  });

  it("is pure, so a call is a dry run", () => {
    const names = defineProcedures.map(({ path }) => path.join("."));
    const own = describeRegistry(registry).procedures.filter(({ path }) => names.includes(path.join(".")));
    expect(own).toHaveLength(4);
    for (const { effects } of own) expect(effects).toMatchObject(PURE_EFFECTS);
  });

  it("puts the counts and the outcome on the telemetry, and no name, id or value", async () => {
    await part({ hidden: [PAY] });
    await tables({});
    await toNames({ document: { s_name: "secret value" } });
    await toStored({ document: { secretother: "secret value" } });
    const own = (await capture.spans()).filter(({ name }) => defineProcedures.some(({ path }) => path.join(".") === name));
    expect(own.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.outcome], attributes[DATASTORE_ATTRIBUTES.containers], attributes[DATASTORE_ATTRIBUTES.problems]])).toEqual([
      ["datastore.catalog.part", "ok", 1, undefined],
      ["datastore.catalog.tables", "ok", undefined, undefined],
      ["datastore.document.toNames", "ok", undefined, undefined],
      ["datastore.document.toStored", "problems", undefined, 1],
    ]);
    expect(await capture.logRecords()).toEqual([]);
    const points = await capture.metricPoints();
    expect(points.length).toBeGreaterThan(0);
    expect(JSON.stringify([own.map(({ attributes, events }) => [attributes, events]), points])).not.toContain("secret");
  });
});
