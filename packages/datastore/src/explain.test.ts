/**
 * The procedure `datastore.explain` and the telemetry of a plan, with `captureTelemetry` of rigor-testkit. The procedure
 * gives the plan of `Datastore.explain`. A span of a plan has the names of the steps, and no name of a table or a column.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "./catalog/index.js";
import { openDatastore } from "./contract/index.js";
import { memoryAdapter } from "./memory/index.js";
import { createDatastoreModule } from "./module.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_REFUSAL_EVENT, DATASTORE_SCOPE } from "./telemetry.js";

/** A name and a value that must not go into the telemetry. */
const SECRET = "secret7f3a";

const CATALOG: Catalog = {
  workspace: "w",
  tables: [{ id: "tbl-plants0000", name: SECRET, title: SECRET, kind: "table", stored: SECRET }],
  columns: [{ id: "col-name000000", table: "tbl-plants0000", name: SECRET, stored: SECRET, type: "text", order: 0 }],
  links: [],
};
const QUERY = { format: "query/1", from: { table: SECRET, as: "a" }, where: { [`a.${SECRET}`]: SECRET } };

const memory = openDatastore({ catalog: CATALOG, adapter: memoryAdapter() });
const lacking = openDatastore({
  catalog: CATALOG,
  adapter: { ...memoryAdapter(), capabilities: { ...memoryAdapter().capabilities, filter: { level: "none", how: "The store has no filter.", evidence: "product" } } },
});
/** A store with a broken capability list. It is a fault of the host, not an answer. */
const broken = { system: "memory", capabilities: {} as never, catalog: CATALOG };
const registry = createRegistry(createDatastoreModule({ storeOf: (id) => ({ memory, lacking, broken })[id as "memory"] }));
const explain = async (input: object): Promise<unknown> => outputValue(await invokePath(["datastore", "explain"], input, { registry }));

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

const ownSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
const PLAN = { [A.planStore]: [], [A.planCore]: ["from", "where", "select"] };

describe("datastore.explain", () => {
  it("gives the plan of the open store as JSON", async () => {
    const answer = await explain({ store: "memory", query: QUERY });
    const own = await memory.explain(QUERY);
    expect(own).toMatchObject({ ok: true, steps: [{ step: "from", by: "core" }, { step: "where", by: "core", capability: "filter" }, { step: "select", by: "core" }] });
    expect(answer).toEqual({ ...own, system: "memory", lines: expect.any(Array), whole: [] });
    expect((answer as { lines: { words: string }[] }).lines.map(({ words }) => words)).toEqual([`Read the rows of ${SECRET}`, "Keep the rows that match the filter", "Give each column"]);
    expect(await explain({ store: "memory", query: { ...QUERY, where: {} } })).toMatchObject({ whole: [SECRET] });
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
  });

  it("gives the capability and the reason of a step that no program does, and the refusal in the telemetry", async () => {
    expect(await explain({ store: "lacking", query: QUERY })).toEqual({ ok: false, code: "NO_CAPABILITY", capability: "filter", message: "The store cannot do this: filter. The store has no filter." });
    const [span] = await ownSpans();
    expect(span?.attributes).toEqual({ [A.method]: "datastore.explain", [A.outcome]: "refused", [A.capability]: "filter" });
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await capture.logRecords()).map((record) => record.eventName)).toEqual([DATASTORE_REFUSAL_EVENT]);
  });

  it("gives NOT_FOUND for a store that the host does not give, and the problems of a bad query", async () => {
    expect(await explain({ store: "shed", query: QUERY })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await explain({ store: "memory", query: { ...QUERY, from: { table: "none" } } })).toMatchObject({ ok: false, problems: expect.any(Array) });
  });

  it("fails for a fault of the host, and gives an open store the problems of a bad query", async () => {
    await expect(explain({ store: "broken", query: QUERY })).rejects.toBeDefined();
    const [span] = await ownSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(await memory.explain({ ...QUERY, from: { table: "none" } })).toMatchObject({ ok: false });
  });

  it("puts the steps of each plan on its span, and no name of the query", async () => {
    await explain({ store: "memory", query: QUERY });
    await memory.query(QUERY);
    await memory.explain(QUERY);
    const spans = await ownSpans();
    const plans = spans.filter((span) => span.attributes[A.planCore] !== undefined);
    expect(plans.map(({ name, attributes }) => [name, { [A.planStore]: attributes[A.planStore], [A.planCore]: attributes[A.planCore] }])).toEqual([
      ["datastore.explain", PLAN],
      ["datastore.query", PLAN],
      ["datastore.explain", PLAN],
    ]);
    const text = JSON.stringify({
      spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: await capture.metricPoints(),
    });
    expect(text).not.toContain(SECRET);
  });
});
