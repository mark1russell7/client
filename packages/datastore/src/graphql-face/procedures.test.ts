/** The tests of the procedures `datastore.graphql.*`: the decision of the host, the answers as JSON, and the signals with no name and no value. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createRegistry, type ProcedureRegistry } from "@procedures/client";
import { callIn } from "../../test/open-store.js";
import { documentCatalog, fieldRecord } from "../../test/documents.js";
import { openDatastore } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_DURATION } from "../telemetry.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import type { GraphqlAnswer, GraphqlStore } from "./index.js";
import type { GraphqlHost } from "./procedures.js";
import type { GraphqlSchemaOutput } from "./procedure-schemas.js";

const capture = captureTelemetry();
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

const hostOf = (graphqlOf?: GraphqlHost): ProcedureRegistry => createRegistry(createDatastoreModule(graphqlOf === undefined ? {} : { graphqlOf }));

const garden = async (parts: Partial<GraphqlStore> = {}): Promise<GraphqlStore> => {
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter() });
  await store.write(PEOPLE.map((row) => ({ type: "set", table: "people", id: row.id, row })));
  return { ...store, catalog: store.catalog, may: (_use, _table, column) => column?.name !== "age", ...parts };
};

const spanOf = async (name: string) => (await capture.spans()).find((span) => span.name === name)!;

describe("the procedures datastore.graphql.*", () => {
  it("open only a store that the host gives for the use", async () => {
    const uses: unknown[] = [];
    const store = await garden();
    const host = hostOf((place) => {
      uses.push(place);
      return place.store === "garden" && place.use === "read" ? store : undefined;
    });
    expect(await callIn<GraphqlSchemaOutput>(host, "datastore.graphql.schema", { store: "garden" })).toMatchObject({ ok: true, schema: expect.stringContaining("type people {") });
    expect(await callIn(host, "datastore.graphql.query", { store: "garden", query: '{ people(where: { active: { eq: true } }) { name } }' })).toEqual({ data: { people: [{ name: "Ada" }, { name: "Cleo" }, { name: "Dan" }] } });
    const none = { errors: [{ extensions: { code: "NOT_FOUND" } }] };
    expect(await callIn(host, "datastore.graphql.mutate", { store: "garden", query: 'mutation { people_delete(_id: "p1") }' })).toMatchObject(none);
    expect(uses).toEqual([{ store: "garden", use: "read" }, { store: "garden", use: "read" }, { store: "garden", use: "write" }]);
    for (const own of [host, hostOf()]) {
      expect(await callIn(own, "datastore.graphql.schema", { store: "shed" })).toEqual({ ok: false, code: "NOT_FOUND" });
      expect(await callIn(own, "datastore.graphql.query", { store: "shed", query: "{ people { name } }" })).toMatchObject(none);
    }
    expect(await callIn(hostOf(async () => garden({ may: () => false })), "datastore.graphql.schema", { store: "garden" })).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("give answers that are JSON", async () => {
    const store = await garden();
    const host = hostOf(() => store);
    for (const [name, query] of [["query", "{ people { name born } }"], ["query", "{ people { age } }"], ["mutate", 'mutation { people_change(_id: "p2", values: { name: "Bo" }) { name } }']] as const) {
      const answer = await callIn<GraphqlAnswer>(host, `datastore.graphql.${name}`, { store: "garden", query });
      expect(JSON.parse(JSON.stringify(answer)), query).toEqual(answer);
    }
    expect((await store.data("people").get("p2"))!.value).toMatchObject({ s_name: "Bo", s_age: 24 });
  });

  it("have a span with counts and codes, and with no name, value or text", async () => {
    const store = await garden();
    const host = hostOf(() => store);
    await callIn(host, "datastore.graphql.query", { store: "garden", query: '{ people(where: { name: { eq: "Ada" } }) { name } }' });
    const good = await spanOf("datastore.graphql.query");
    expect(good.attributes).toMatchObject({ [A.graphqlOperation]: "query", [A.graphqlDepth]: 2, [A.rows]: 1 });
    expect((await spanOf("datastore.query")).parentSpanContext?.spanId).toBe(good.spanContext().spanId);
    capture.reset();

    await callIn(host, "datastore.graphql.query", { store: "garden", query: "{ people { age } }" });
    await callIn(host, "datastore.graphql.mutate", { store: "garden", query: 'mutation { people_add(_id: "p1", values: { name: "Secret" }) { name } }' });
    expect((await spanOf("datastore.graphql.query")).attributes).toMatchObject({ [A.problems]: 1, [A.problemCodes]: ["BAD_REQUEST"], [A.rows]: 0 });
    expect((await spanOf("datastore.graphql.mutate")).attributes).toMatchObject({ [A.graphqlOperation]: "mutation", [A.problemCodes]: ["ROW_EXISTS"] });
    const signals = JSON.stringify([(await capture.spans()).map(({ name, attributes, events }) => [name, attributes, events]), (await capture.logRecords()).map(({ body, attributes }) => [body, attributes])]);
    expect(signals).not.toMatch(/Secret|Ada|people\b|"age"/);
    const points = (await capture.metricPoints()).filter(({ name }) => name === DATASTORE_DURATION);
    expect(points.map(({ attributes }) => [attributes[A.method], attributes[A.outcome]])).toEqual(expect.arrayContaining([["datastore.graphql.query", "problems"], ["datastore.graphql.mutate", "problems"]]));
  });

  it("read a collection of documents, and the span counts its documents and the items of its lists", async () => {
    const store = openDatastore({ catalog: documentCatalog({ fields: [fieldRecord("title", { type: "string" }), fieldRecord("tags", { type: "array", items: { type: "string" } })] }), adapter: memoryAdapter() });
    await store.documents("docs").set("a", { title: "Secret", tags: ["hidden", "word"] });
    const open: GraphqlStore = { ...store, catalog: store.catalog, may: () => false };
    const host = hostOf(({ store: id }) => ({ ...open, ...(id === "shop" && { collections: { documents: store.documents, may: () => true } }) }));
    expect(await callIn<GraphqlSchemaOutput>(host, "datastore.graphql.schema", { store: "shop" })).toMatchObject({ ok: true, schema: expect.stringContaining("tags: [String]!") });
    // A host that gives no rule for the collections shows none of them
    expect(await callIn(host, "datastore.graphql.schema", { store: "other" })).toEqual({ ok: false, code: "NOT_FOUND" });

    expect(await callIn(host, "datastore.graphql.query", { store: "shop", query: "{ docs { title tags } }" })).toEqual({ data: { docs: [{ title: "Secret", tags: ["hidden", "word"] }] } });
    const span = await spanOf("datastore.graphql.query");
    expect(span.attributes).toMatchObject({ [A.graphqlOperation]: "query", [A.graphqlDepth]: 2, [A.rows]: 3 });
    const inner = (await capture.spans()).filter(({ name }) => name === "datastore.query");
    expect(inner.map(({ parentSpanContext }) => parentSpanContext?.spanId)).toEqual([span.spanContext().spanId, span.spanContext().spanId]);
    expect(JSON.stringify((await capture.spans()).map(({ name, attributes, events }) => [name, attributes, events]))).not.toMatch(/Secret|hidden|title|tags/);
  });

  it("give a fault of the store to the caller, and the span has the error", async () => {
    const fault = new Error("the disk is gone");
    const store = await garden({ query: () => Promise.reject(fault) });
    const error = await rejects(() => callIn(hostOf(() => store), "datastore.graphql.query", { store: "garden", query: "{ people { name } }" }), "a fault");
    expect(String((error as Error).message)).toContain("the disk is gone");
    expect((await spanOf("datastore.graphql.query")).status.code).toBe(SpanStatusCode.ERROR);
  });
});
