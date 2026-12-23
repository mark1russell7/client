/** The telemetry of the adapter of a GraphQL service: the trace of a request, and the log record of an error of the feed. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { fakeGraphql } from "../../test/fake-graphql.js";
import { EMPTY, imported, rowsOf } from "../../test/imports.js";
import { recordsIn } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_FEED_EVENT } from "../telemetry.js";
import { graphqlAdapter, graphqlDraft, readGraphqlSchema } from "./index.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret7f3a";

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

/** This function opens a store on a small service. `spans` gets the id of the active span of each request. */
async function opened() {
  const service = fakeGraphql("type Pen { id: ID! ink: String } type Query { pens(ink: String): [Pen] } type Subscription { penSaved: Pen penDeleted: ID }", {
    "Query.pens": ({ ink }) => (ink === "none" ? Promise.reject(new Error(SECRET)) : [{ id: SECRET, ink: SECRET }]),
    "Subscription.penSaved": () => Promise.reject(new Error(SECRET)),
  });
  const schema = await readGraphqlSchema(service.call);
  const catalog = imported(EMPTY, graphqlDraft({ name: "pens", title: "Pens", schema }));
  const spans: (string | undefined)[] = [];
  const adapter = graphqlAdapter({
    schema,
    container: recordsIn(catalog, "containers")[0]!.id,
    subscribe: service.subscribe,
    call: (request) => {
      spans.push(trace.getActiveSpan()?.spanContext().spanId);
      return service.call(request);
    },
  });
  return { store: openDatastore({ catalog, adapter }), service, spans };
}

it("sends each request in the span of its call to the store, so a transport can send the trace on", async () => {
  const { store, spans } = await opened();
  expect(await rowsOf(store, { from: { table: "pen" }, select: [{ column: "pen.ink", as: "ink" }] })).toEqual([{ ink: SECRET }]);
  const call = (await capture.spans()).find(({ name }) => name.startsWith("select "))!;
  expect(call.attributes).toMatchObject({ [A.system]: "graphql", [A.storeOperation]: "select" });
  expect(spans).toEqual([call.spanContext().spanId]);
});

it("gives an error of the service its code, and no text", async () => {
  const { store } = await opened();
  await expect(rowsOf(store, { from: { table: "pen" }, where: { "pen.ink": "none" } })).rejects.toMatchObject({ code: "GRAPHQL_ERROR" });
  const spans = await capture.spans();
  expect(spans.map(({ attributes }) => attributes[A.errorType])).toEqual(["GRAPHQL_ERROR", "GRAPHQL_ERROR"]);
  expect(JSON.stringify([spans.map(({ attributes, events, status }) => [attributes, events, status]), (await capture.logRecords()).map(({ body, attributes }) => [body, attributes])])).not.toContain(SECRET);
});

it("gives a log record for each error of the feed, because no caller waits for it", async () => {
  const { store, service } = await opened();
  const seen: unknown[] = [];
  store.collection("pen").observe!((changes) => seen.push(...changes));
  service.publish("penSaved", { id: SECRET });
  for (let turn = 0; turn < 50; turn++) await Promise.resolve();
  service.fail(new TypeError(SECRET));
  const record = (type: string) => ({ eventName: DATASTORE_FEED_EVENT, severityNumber: SeverityNumber.ERROR, body: `The feed of the store failed: ${type}`, attributes: { [A.system]: "graphql", [A.errorType]: type } });
  // The service has two subscriptions, and the connection of each one fails.
  expect((await capture.logRecords()).map(({ eventName, severityNumber, body, attributes }) => ({ eventName, severityNumber, body, attributes }))).toEqual([record("GRAPHQL_ERROR"), record("TypeError"), record("TypeError")]);
  expect(seen).toEqual([]);
});
