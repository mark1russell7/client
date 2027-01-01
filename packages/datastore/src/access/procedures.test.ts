/** Tests of `datastore.access.check`, `datastore.access.name` and `datastore.access.reach`: the answers, the refusals and the telemetry. */

import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context } from "@opentelemetry/api";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, describeRegistry, invokePath, outputValue, PURE_EFFECTS } from "@procedures/client";
import type { Catalog } from "../catalog/index.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES } from "../telemetry.js";
import type { AccessCheckOutput, AccessNameOutput, AccessReachOutput } from "./procedures.js";
import { accessProcedures } from "./procedures.js";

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
const NAME = "fld-secretname";
const PAY = "fld-secretpay0";
const CATALOG = {
  workspace: "one",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: DOCS, shape: "document", name: "secret docs", title: "Secret docs", stored: "secret_docs" }],
  fields: [
    { id: NAME, container: DOCS, kind: "field", name: "secret name", stored: "s_name", order: 1, value: { type: "string" } },
    { id: PAY, container: DOCS, kind: "field", name: "secret pay", stored: "s_pay", order: 2, value: { type: "number" } },
  ],
} as unknown as Catalog;
const WRONG = { ...CATALOG, containers: [] };
const MEMBER = { holders: ["secret member"], most: ["read", "write"] };
const KEPT = [{ container: DOCS, field: PAY, access: [] }];

const registry = createRegistry(createDatastoreModule());
const call = async <T>(name: string, input: object): Promise<T> => outputValue(await invokePath(["datastore", "access", name], { catalog: CATALOG, ...input }, { registry })) as T;
const check = (input: object): Promise<AccessCheckOutput> => call("check", input);
const name = (input: object): Promise<AccessNameOutput> => call("name", input);
const reach = (input: object): Promise<AccessReachOutput> => call("reach", { person: MEMBER, ...input });

describe("the procedures of the access rules", () => {
  it("gives the rules with their ids, and the names of today again", async () => {
    const rules = [{ container: "secret docs", field: "secret pay", access: [] }];
    expect(await check({ rules })).toEqual({ ok: true, rules: KEPT });
    expect(await name({ rules: KEPT })).toEqual({ ok: true, rules });
    expect(await name({ rules: [{ container: "ctr-gone", access: [] }] })).toEqual({ ok: true, rules: [{ container: "ctr-gone", access: [], gone: true }] });
  });

  it("gives the rights of a person in each part, and the hidden ids", async () => {
    expect(await reach({ rules: KEPT })).toEqual({
      ok: true,
      bound: true,
      rights: ["read", "write"],
      containers: [{ id: DOCS, rights: ["read", "write"], fields: [{ id: NAME, rights: ["read", "write"] }, { id: PAY, rights: [] }] }],
      hidden: [PAY],
    });
    expect(await reach({ rules: [] })).toMatchObject({ bound: false, hidden: [] });
    expect(await reach({ rules: [{ container: DOCS, access: [] }] })).toMatchObject({ hidden: [DOCS, NAME, PAY] });
    expect(await reach({ rules: [{ access: [] }], person: { holders: [], most: [], owner: true } })).toMatchObject({ bound: false, rights: ["read", "write", "define", "connect"], hidden: [] });
  });

  it("gives no right in a formula that reads a hidden column", async () => {
    const TABLE = "tbl-pay0000000";
    const column = (id: string, order: number, more: object) => ({ id, table: TABLE, name: id.slice(4, 7), stored: id.slice(4, 7), order, ...more });
    const catalog = { workspace: "one", tables: [{ id: TABLE, kind: "table", name: "pay", title: "Pay", stored: "pay" }], columns: [column("col-sum0000000", 1, { type: "number" }), column("col-two0000000", 2, { type: "formula", result: "number", program: { tag: "ref", path: ["col-sum0000000"] } })], links: [] };
    expect(await reach({ catalog, rules: [{ container: TABLE, field: "col-sum0000000", access: [] }] })).toMatchObject({
      containers: [{ id: TABLE, rights: ["read", "write"], fields: [{ id: "col-sum0000000", rights: [] }, { id: "col-two0000000", rights: [] }] }],
      hidden: ["col-sum0000000", "col-two0000000"],
    });
  });

  it("gives an owner each right, also when the rules are broken, so the owner can correct them", async () => {
    const rules = [{ contaner: "secret docs", access: [] }];
    expect(await reach({ rules })).toMatchObject({ ok: false, problems: [{ path: "rules/0" }] });
    expect(await reach({ rules, person: { holders: [], most: [], owner: true } })).toMatchObject({ ok: true, bound: false, rights: ["read", "write", "define", "connect"], hidden: [] });
  });

  it("refuses rules with a problem, and a catalog that breaks its rules", async () => {
    const rules = [{ container: "no", access: [{ who: "no", rights: [] }] }];
    expect(await check({ rules, holders: ["secret member"] })).toMatchObject({ ok: false, problems: [{ path: "rules/0/access/0/who" }, { path: "rules/0/container" }] });
    for (const run of [check, name, reach]) {
      expect(await run({ rules: [{ field: "x", access: [] }] })).toMatchObject({ ok: false, problems: [{ path: "rules/0/field" }] });
      expect(await run({ rules: {} })).toMatchObject({ ok: false, problems: [{ path: "rules" }] });
      expect(await run({ rules: [], catalog: WRONG })).toMatchObject({ ok: false, problems: [{ problem: expect.any(String) }, {}] });
    }
  });

  it("is pure, so a call is a dry run", () => {
    const names = accessProcedures.map(({ path }) => path.join("."));
    const own = describeRegistry(registry).procedures.filter(({ path }) => names.includes(path.join(".")));
    expect(own).toHaveLength(3);
    for (const { effects } of own) expect(effects).toMatchObject(PURE_EFFECTS);
  });

  it("puts the counts and the outcome on the telemetry, and no name, id or holder", async () => {
    await check({ rules: [{ container: "secret no", access: [] }] });
    await name({ rules: KEPT });
    await reach({ rules: KEPT });
    const own = (await capture.spans()).filter((span) => accessProcedures.some(({ path }) => path.join(".") === span.name));
    expect(own.map((span) => [span.name, span.attributes[DATASTORE_ATTRIBUTES.outcome], span.attributes[DATASTORE_ATTRIBUTES.containers], span.attributes[DATASTORE_ATTRIBUTES.problems]])).toEqual([
      ["datastore.access.check", "problems", undefined, 1],
      ["datastore.access.name", "ok", undefined, undefined],
      ["datastore.access.reach", "ok", 1, undefined],
    ]);
    expect(await capture.logRecords()).toEqual([]);
    const points = await capture.metricPoints();
    expect(points.length).toBeGreaterThan(0);
    expect(JSON.stringify([own.map(({ attributes, events }) => [attributes, events]), points])).not.toContain("secret");
  });
});
