/**
 * The telemetry of the engine, with `captureTelemetry` of rigor-testkit. Each procedure gives a span with its name and
 * one point of the duration histogram for each call, and each call of the store is a child span with its own histogram.
 * A refusal gives a point of its counter. No span, point or record holds a value of an app or of a caller.
 */

import { describe, expect, it } from "vitest";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { pathToKey } from "@procedures/client";
import { STOCK, titled } from "../../test/apps.js";
import { captureOfFile, textOfSignals } from "../../test/capture.js";
import { memoryAppStore, MODEL, testHost, type TestHost } from "../../test/engine.js";
import { APPS_DURATION_METRIC, APPS_EXTRA_NEEDS_METRIC, APPS_FAILURE_EVENT, APPS_PROBLEMS_METRIC, APPS_REFUSALS_METRIC, APPS_STORE_DURATION_METRIC, APPS_STORE_SPAN } from "../telemetry.js";
import type { AppManifest } from "../types.js";
import { createAppEngine, engineProcedures } from "./index.js";

/** A value that must not go into the telemetry. */
const SECRET = "secret-7f3a91";

/** The stock app with the secret in its name, its title, its owner, a shape and a need. */
const APP: AppManifest = {
  ...STOCK,
  identity: { ...STOCK.identity, name: SECRET, title: SECRET, owner: SECRET },
  shapes: [...STOCK.shapes, { name: SECRET, kind: "table", version: 1, stored: true, fields: [{ name: "name", type: "text" }] }],
  needs: { powers: { search: [SECRET] }, apps: [] },
};
const NEEDS = [`power:search:${SECRET}`];
const place = { name: SECRET };

/**
 * One good call of each operation, in an order that a host can do, with the calls of the store and the attributes of
 * the span. A new operation with no call here fails the first test.
 */
const CALLS: readonly { readonly operation: string; readonly input: object; readonly store: readonly string[]; readonly attributes: object }[] = [
  { operation: "save", input: { manifest: APP }, store: ["app", "commit"], attributes: { "apps.version.made": true } },
  { operation: "list", input: {}, store: ["apps"], attributes: { "apps.app.count": 1, "apps.workspace.count": 1, "apps.unread.count": 0 } },
  { operation: "read", input: place, store: ["app"], attributes: { "apps.source": "saved", "apps.state": "draft" } },
  { operation: "propose", input: { ...place, base: 1, manifest: titled("Parts", APP), note: SECRET }, store: ["app", "commit"], attributes: { "apps.change.count": 1 } },
  { operation: "history", input: place, store: ["app", "versions", "proposals", "apps"], attributes: { "apps.version.count": 1, "apps.proposal.count": 1 } },
  { operation: "decide", input: { ...place, number: 1, head: 1, keep: [0] }, store: ["app", "proposals", "commit"], attributes: { "apps.change.kept": 1, "apps.change.dropped": 0, "apps.version.made": true } },
  { operation: "publish", input: { ...place, head: 2, needs: NEEDS }, store: ["app", "commit"], attributes: { "apps.need.count": 1 } },
  { operation: "unpublish", input: { ...place, version: 2 }, store: ["app", "commit"], attributes: {} },
  { operation: "remove", input: { ...place, rev: 2 }, store: ["app", "commit"], attributes: {} },
  { operation: "removed", input: {}, store: ["apps"], attributes: { "apps.app.count": 1 } },
  { operation: "restore", input: { ...place, rev: 2 }, store: ["app", "commit"], attributes: {} },
];

const { capture, appSpans } = captureOfFile();

/** The points of a metric: the attributes as JSON with sorted keys, and the count or the sum. A collection takes the points of all the metrics. */
async function pointsOf(...names: readonly string[]): Promise<Record<string, number>[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const metrics = resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics);
  return names.map((name) =>
    Object.fromEntries(
      metrics
        .filter((metric) => metric.descriptor.name === name)
        .flatMap((metric) => metric.dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[])
        .map(({ attributes, value }) => [JSON.stringify(attributes, Object.keys(attributes).sort()), typeof value === "number" ? value : (value as { count: number }).count]),
    ),
  );
}

/** This function gives a host with the secret app, and an empty capture. */
async function secretHost(): Promise<TestHost> {
  const host = testHost();
  await host.call("save", { manifest: APP });
  await capture.reset();
  await capture.metricReader.collect();
  return host;
}

describe("the telemetry of the engine", () => {
  it("gives each procedure a span with counts, a duration point and a child span for each call of the store", async () => {
    const operations = engineProcedures(createAppEngine({ store: memoryAppStore(), workspaces: MODEL })).map(({ path }) => pathToKey(path));
    expect(CALLS.map(({ operation }) => `apps.${operation}`).sort()).toEqual([...operations].sort());
    const host = testHost();
    for (const { operation, input } of CALLS) expect(await host.call(operation, input), operation).toMatchObject({ ok: true });

    const spans = await appSpans();
    for (const { operation, store, attributes } of CALLS) {
      const [span, ...more] = spans.filter(({ name }) => name === `apps.${operation}`);
      expect(more).toEqual([]);
      expect([span?.kind, span?.status.code], operation).toEqual([SpanKind.INTERNAL, SpanStatusCode.UNSET]);
      expect(span?.attributes, operation).toEqual({ "rpc.system.name": "procedures", "rpc.method": `apps.${operation}`, "apps.ok": true, ...attributes });
      const children = spans.filter(({ name, parentSpanContext }) => name === APPS_STORE_SPAN && parentSpanContext?.spanId === span?.spanContext().spanId);
      expect(children.map((child) => child.attributes["apps.store.operation"]).sort(), operation).toEqual([...store].sort());
    }
    expect(await capture.logRecords()).toEqual([]);

    const [durations, stores, refusals] = await pointsOf(APPS_DURATION_METRIC, APPS_STORE_DURATION_METRIC, APPS_REFUSALS_METRIC);
    expect(Object.values(durations!)).toEqual(CALLS.map(() => 1));
    for (const { operation } of CALLS) expect(Object.keys(durations!).filter((key) => key.includes(`"apps.${operation}"`)), operation).toHaveLength(1);
    const storeCalls = CALLS.flatMap(({ store }) => store);
    expect(Object.values(stores!).reduce((sum, count) => sum + count, 0)).toBe(storeCalls.length);
    expect(Object.keys(stores!)).toHaveLength(new Set(storeCalls).size);
    expect(refusals).toEqual({});
  });

  it("counts a refusal with its code and the codes of its problems, and gives no failure", async () => {
    const host = await secretHost();
    await host.call("save", { manifest: titled("Parts", APP) });
    await host.call("read", place, "dov");
    await host.call("read", place, "dov");
    await host.call("save", { manifest: { ...APP, identity: { ...APP.identity, name: "tools" }, operations: [{ name: "parts.low", reads: ["shelves"] }], access: { ...APP.access, grants: [] } } });
    await host.call("propose", { ...place, base: 1, manifest: { ...APP, needs: { powers: { search: [SECRET, "parts"] }, apps: [], rights: ["tables.read"] } } }, "agent:ben");

    const spans = (await appSpans()).filter(({ name }) => name !== APPS_STORE_SPAN);
    expect(spans.map(({ attributes, status }) => [attributes["apps.ok"], attributes["apps.refusal.code"], attributes["apps.problem.count"], status.code])).toEqual(
      ["CONFLICT", "NOT_FOUND", "NOT_FOUND", "INVALID", "FORBIDDEN"].map((code) => [false, code, 1, SpanStatusCode.UNSET]),
    );
    expect(await capture.logRecords()).toEqual([]);
    const key = (operation: string, name: string, value: string): string => JSON.stringify({ [name]: value, "rpc.method": `apps.${operation}` });
    expect(await pointsOf(APPS_REFUSALS_METRIC, APPS_PROBLEMS_METRIC, APPS_EXTRA_NEEDS_METRIC)).toEqual([
      { [key("save", "apps.refusal.code", "CONFLICT")]: 1, [key("read", "apps.refusal.code", "NOT_FOUND")]: 2, [key("save", "apps.refusal.code", "INVALID")]: 1, [key("propose", "apps.refusal.code", "FORBIDDEN")]: 1 },
      { [key("save", "apps.problem.code", "unknown-shape")]: 1 },
      { [key("propose", "apps.need.kind", "power")]: 1, [key("propose", "apps.need.kind", "right")]: 1 },
    ]);
  });

  it("gives a bad document of the store the status ERROR and one log record with the trace link", async () => {
    const host = testHost({ store: { ...memoryAppStore(), app: () => ({ name: SECRET }) } });
    await expect(host.call("read", place)).rejects.toMatchObject({ code: "BAD_STORE" });
    const span = (await appSpans()).find(({ name }) => name === "apps.read");
    expect([span?.status.code, span?.attributes["error.type"]]).toEqual([SpanStatusCode.ERROR, "BAD_STORE"]);
    const records = await capture.logRecords();
    expect(records.map(({ eventName, attributes, spanContext }) => [eventName, attributes["error.type"], spanContext?.spanId])).toEqual([[APPS_FAILURE_EVENT, "BAD_STORE", span?.spanContext().spanId]]);
    expect(await textOfSignals(capture)).not.toContain(SECRET);
  });

  it("puts no value of an app, of a caller or of a workspace in a signal", async () => {
    const host = testHost();
    for (const { operation, input } of CALLS) expect(await host.call(operation, input), operation).toMatchObject({ ok: true });
    // Each call that a person who only reads makes is a refusal, or an answer with nothing live
    for (const { operation, input } of CALLS) await host.call(operation, input, "cleo");
    const text = await textOfSignals(capture);
    expect(text).toContain(APPS_REFUSALS_METRIC);
    for (const value of [SECRET, "ana", "cleo", "garden", "Parts"]) expect(text, value).not.toContain(value);
  });
});
