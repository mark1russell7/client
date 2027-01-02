/**
 * The procedures `api.issues`, `api.build` and `api.read`: the format `api-operation/1` as data. No network call
 * starts, and no span, metric or log record holds a credential.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, LocalTransport, PURE_EFFECTS, createRegistry, effectsOf } from "@procedures/client/browser";
import type { ApiBuild, ApiRead } from "./api.js";
import { apiModule, registerApiProcedures, type ApiIssuesOutput } from "./api-module.js";

const SECRET = "s3cr3t-token-of-the-service";
const ref = (...path: string[]): unknown => ({ type: "ref", value: ["names", ...path] });

const OPERATION = {
  format: "api-operation/1",
  service: {
    origin: "https://api.example.com",
    auth: { scheme: "bearer", secret: "example", token: ref("credential", "token") },
    errors: { statuses: [{ from: 429, to: 429, kind: "rate-limited", reason: "Too many requests." }], retry: { header: "retry-after", minMs: 100, kinds: ["rate-limited"] } },
  },
  input: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
  request: { method: "GET", path: "/v1/items", query: [["q", ref("input", "q")]] },
  response: { fields: [["total", ref("body", "total"), "count"]] },
};

const client = new Client({ transport: new LocalTransport({ registry: createRegistry(apiModule) }) });
const call = <T>(name: string, input: unknown): Promise<T> => client.exec<T>(["api", name], input as Record<string, unknown>);

describe("the procedures of an API operation", () => {
  it("api.issues gives the issues and the unknown keys of a document", async () => {
    expect(await call<ApiIssuesOutput>("issues", { operation: OPERATION })).toEqual({ ok: true, issues: [], unknownKeys: [] });
    const unknown = await call<ApiIssuesOutput>("issues", { operation: { ...OPERATION, extra: 1 } });
    expect(unknown.ok).toBe(true);
    expect(unknown.unknownKeys).toHaveLength(1);
    const wrong = await call<ApiIssuesOutput>("issues", { operation: { ...OPERATION, request: { method: "FETCH", path: "/" } } });
    expect(wrong.ok).toBe(false);
    expect(wrong.issues.join(" ")).toContain("The method is not GET");
    expect((await call<ApiIssuesOutput>("issues", { operation: "text" })).ok).toBe(false);
  });

  it("api.build makes the request with its credential, and tells which part is not valid", async () => {
    expect(await call<ApiBuild>("build", { operation: OPERATION, input: { q: "a b" }, credentials: { example: { token: SECRET } } })).toMatchObject({
      ok: true,
      request: { url: "https://api.example.com/v1/items?q=a+b", method: "GET", headers: { authorization: `Bearer ${SECRET}` } },
    });
    expect(await call<ApiBuild>("build", { operation: OPERATION, input: {}, credentials: { example: { token: SECRET } } })).toMatchObject({ ok: false, kind: "input" });
    expect(await call<ApiBuild>("build", { operation: OPERATION, input: { q: "a" } })).toMatchObject({ ok: false, kind: "credential" });
  });

  it("api.read gives the fields of a success, and a failure with its kind and its wait", async () => {
    expect(await call<ApiRead>("read", { operation: OPERATION, status: 200, text: '{"total":3}' })).toEqual({ ok: true, total: 3 });
    const limited = await call<ApiRead>("read", { operation: OPERATION, status: 429, text: "", headers: { "Retry-After": "2" } });
    expect(limited).toMatchObject({ ok: false, kind: "rate-limited", status: 429, retryAfterMs: 2000 });
  });

  it("api.build and api.read refuse a document with an issue", async () => {
    const operation = { ...OPERATION, format: "api-operation/9" };
    await expect(call("build", { operation, input: { q: "a" } })).rejects.toThrow("The document is not a correct api-operation/1 document");
    await expect(call("read", { operation, status: 200, text: "{}" })).rejects.toThrow("The document is not a correct api-operation/1 document");
  });

  it("declares that each procedure is pure, and registers them in a registry", () => {
    const registry = createRegistry();
    registerApiProcedures(registry);
    for (const name of ["issues", "build", "read"]) expect(effectsOf(registry.get(["api", name])!)).toEqual(PURE_EFFECTS);
  });
});

describe("the telemetry of the API operations", () => {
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

  it("gives a span and a point of the duration for each of the three procedures, and an error for a failed call", async () => {
    await call("issues", { operation: OPERATION });
    await call("build", { operation: OPERATION, input: { q: "a" } });
    await call("read", { operation: OPERATION, status: 200, text: "{}" });
    const names = ["api.build", "api.issues", "api.read"];
    expect((await capture.spans()).map((span) => span.name).filter((name) => name.startsWith("api.")).sort()).toEqual(names);
    const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration");
    expect(points.map((point) => point.attributes["rpc.method"]).sort()).toEqual(names);

    await expect(call("build", { operation: { ...OPERATION, format: "api-operation/9" }, input: {} })).rejects.toThrow();
    const failed = (await capture.spans()).filter((span) => span.attributes["error.type"] === "VALIDATION_ERROR");
    expect(failed.map((span) => [span.name, span.status.code])).toEqual([["api.build", SpanStatusCode.ERROR]]);
    const codes = (await capture.metricPoints()).filter((point) => point.name === "rpc.client.call.duration" && point.attributes["rpc.method"] === "api.build").map((point) => point.attributes["rpc.status_code"]);
    // Each read gives the points after the read before it
    expect(codes).toEqual(["VALIDATION_ERROR"]);
  });

  it("gives a span for a build, and no signal holds the credential", async () => {
    await call("build", { operation: OPERATION, input: { q: "a" }, credentials: { example: { token: SECRET } } });
    await call("build", { operation: OPERATION, input: {}, credentials: { example: { token: SECRET } } });
    const spans = await capture.spans();
    expect(spans.map((span) => span.name)).toContain("api.build");
    expect(spans.filter((span) => span.name === "api.build")).toHaveLength(2);
    expect((await capture.metricPoints()).length).toBeGreaterThan(0);
    const signals = [
      ...spans.map((span) => [span.name, span.attributes, span.events, span.status]),
      ...(await capture.logRecords()).map((record) => [record.body, record.attributes]),
      ...(await capture.metricPoints()).map((point) => [point.name, point.attributes]),
    ];
    expect(JSON.stringify(signals)).not.toContain(SECRET);
  });
});
