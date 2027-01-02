/**
 * The signals of the requests to GitHub (`request-signals.ts`): the spans, the metrics and the records of the REST client, the
 * conditional GET client, the meter of GraphQL, the hold of the rate, the file store, the token of an App and the merge rule.
 */

import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClock } from "@mark1russell7/service/testing";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInstallationToken } from "./app-token.js";
import { BEHIND_MERGE_DEFAULTS, readBehindMerge } from "./behind-merge.js";
import { createConditionalGet, RestFloorError, type FetchGet } from "./conditional-get.js";
import { fileCountSink, fileEtagStore } from "./conditional-get-node.js";
import { createGraphqlMeter, GraphqlFloorError } from "./graphql-meter.js";
import { rateHold } from "./rate-hold.js";
import { errorName, REQUEST_METRICS, resourceOf } from "./request-signals.js";
import { createRestClient, RestRateError, type RestReply, type RestTransport } from "./rest.js";

const TOKEN = "SECRET-TOKEN-1";
const SECRET = /SECRET|hidden-query|hidden-body/;
const RUNS = "/repos/example-owner/busy-repo/actions/runs/12";
const RUNS_NAME = "GET /repos/{owner}/{repo}/actions/runs/{number}";
const NOW = Date.parse("2026-12-05T22:00:00Z");
const RESET = NOW / 1000 + 1800;
const signal = new AbortController().signal;
const reply = (status: number, headers: Record<string, string> = {}, body: unknown = { text: "hidden-body" }): RestReply => ({ status, headers, body });
const limits = (remaining: number, more: Record<string, string> = {}): Record<string, string> => ({ "x-ratelimit-remaining": String(remaining), "x-ratelimit-limit": "5000", "x-ratelimit-reset": String(RESET), ...more });

const capture = captureTelemetry();
const contexts = new AsyncLocalStorageContextManager();
let unregister = (): void => {};
beforeEach(() => {
  unregister = capture.register();
  context.setGlobalContextManager(contexts.enable());
});
afterEach(async () => {
  context.disable();
  unregister();
  await capture.reset();
});
afterAll(async () => {
  await capture.shutdown();
});

/** This function gives the points of one metric: their attributes with no client. One read gives all the metrics since the last read. */
const points = async () => {
  const all = await capture.metricPoints();
  return (name: string) => all.filter((point) => point.name === name).map((point) => point.attributes);
};
const spans = async () => (await capture.spans()).map((span) => [span.name, span.attributes["error.type"] ?? span.attributes["http.response.status_code"] ?? null]);
const warnings = async () => (await capture.logRecords()).map((record) => [record.severityNumber, record.body]);

/** This function makes a REST client on a fake clock with the answers in order. */
function rest(...answers: (RestReply | Error)[]) {
  const clock = fakeClock(0);
  const transport: RestTransport = async () => {
    const next = answers.shift() ?? reply(200);
    if (next instanceof Error) throw next;
    return next;
  };
  return { clock, client: createRestClient({ token: TOKEN, transport, clock, maxWaitMs: 45_000 }) };
}
const get = { method: "GET" as const, path: RUNS, query: { q: "hidden-query" } };

describe("the REST client", () => {
  it("gives each request one client span below the active span, and a point with no path", async () => {
    const { client } = rest(reply(200));
    const parent = await trace.getTracer("test").startActiveSpan("step", async (span) => {
      await client.request(get, signal);
      span.end();
      return span.spanContext().spanId;
    });
    const span = (await capture.spans()).find((each) => each.name === RUNS_NAME);
    expect([span?.kind, span?.parentSpanContext?.spanId, span?.status.code]).toEqual([SpanKind.CLIENT, parent, SpanStatusCode.UNSET]);
    const common = { "gh.client": "rest", "http.request.method": "GET", "server.address": "api.github.com", "http.response.status_code": 200, "gh.outcome": "ok" };
    expect(span?.attributes).toEqual({ ...common, "url.template": "/repos/{owner}/{repo}/actions/runs/{number}" });
    expect((await points())(REQUEST_METRICS.duration)).toEqual([common]);
    expect(await warnings()).toEqual([]);
  });

  it("gives a failed answer the status error, and an answer that did not come its code in one record", async () => {
    const lost = Object.assign(new TypeError(`fetch failed for ${TOKEN}`), { cause: { code: "ECONNRESET" } });
    const { client } = rest(reply(404), lost);
    await client.request(get, signal);
    await expect(client.request(get, signal)).rejects.toBe(lost);
    const made = await capture.spans();
    expect(made.map((span) => span.status)).toEqual([
      { code: SpanStatusCode.ERROR, message: "404" },
      { code: SpanStatusCode.ERROR, message: "ECONNRESET" },
    ]);
    const records = await capture.logRecords();
    expect(records.map((record) => [record.severityNumber, record.body, record.spanContext?.spanId])).toEqual([
      [SeverityNumber.WARN, `The request ${RUNS_NAME} got no answer: ECONNRESET`, made[1]?.spanContext().spanId],
    ]);
    const all = [made.map((span) => [span.name, span.attributes, span.status, span.events]), records.map((record) => [record.body, record.attributes]), await capture.metricPoints()];
    expect(JSON.stringify(all)).not.toMatch(SECRET);
  });

  it("counts an answer 304 with its resource", async () => {
    const { client } = rest(reply(200, { etag: '"e"' }), reply(304, { "x-ratelimit-resource": "search" }));
    await client.request(get, signal);
    expect((await client.request(get, signal)).cached).toBe(true);
    expect((await points())(REQUEST_METRICS.notModified)).toEqual([{ "gh.client": "rest", "gh.rate.resource": "search" }]);
  });

  it("counts each refusal, writes one record for the block, and gives the wait its span and its time", async () => {
    const refusal = reply(403, { "retry-after": "30", "x-ratelimit-resource": "core" });
    const { client, clock } = rest(refusal, refusal, reply(200));
    await Promise.all([client.request(get, signal), client.request(get, signal)]);
    const next = client.request(get, signal);
    await clock.advance(30_000);
    expect((await next).status).toBe(200);
    expect(await spans()).toEqual([[RUNS_NAME, "403"], [RUNS_NAME, "403"], ["gh wait refusal", null], [RUNS_NAME, 200]]);
    const limit = { "gh.client": "rest", "gh.wait.cause": "refusal", "gh.rate.resource": "core" };
    const all = await capture.metricPoints();
    expect(all.filter((point) => point.name === REQUEST_METRICS.refusals)).toMatchObject([{ value: 2, attributes: { "gh.client": "rest", "gh.rate.resource": "core", "http.response.status_code": 403 } }]);
    expect(all.filter((point) => point.name === REQUEST_METRICS.waits)).toMatchObject([{ value: { count: 1, sum: 30 }, attributes: limit }]);
    const records = await capture.logRecords();
    expect(records.map((record) => [record.body, record.attributes])).toEqual([["The core budget of GitHub has no call left: the requests wait 30 s", { ...limit, "gh.block.ms": 30_000 }]]);
  });

  it("counts a request that does not start because its wait is too long", async () => {
    const { client } = rest(reply(429, { "retry-after": "3600" }));
    await client.request(get, signal);
    await expect(client.request(get, signal)).rejects.toThrow(RestRateError);
    expect((await points())(REQUEST_METRICS.held)).toEqual([{ "gh.client": "rest", "gh.wait.cause": "refusal", "gh.rate.resource": "core" }]);
  });

  it("gives a wait between two writes its span, and the status error when the signal stops it", async () => {
    const { client, clock } = rest();
    const write = { method: "POST" as const, path: "/repos/o/r/issues", body: { title: "hidden-body" } };
    await client.request(write, signal);
    const second = client.request(write, signal);
    await clock.advance(1_000);
    await second;
    const stop = new AbortController();
    const third = client.request(write, stop.signal);
    stop.abort();
    await expect(third).rejects.toThrow("The signal stopped");
    const waits = (await capture.spans()).filter((span) => span.name === "gh wait writes");
    expect(waits.map((span) => [span.status.code, span.attributes["gh.rate.resource"]])).toEqual([[SpanStatusCode.UNSET, "secondary"], [SpanStatusCode.ERROR, "secondary"]]);
  });
});

describe("the conditional GET client", () => {
  /** This function makes a client with the answers in order. */
  function conditional(answers: { status: number; headers?: Record<string, string>; text?: () => Promise<string> }[], options: object = {}) {
    const fetch: FetchGet = async () => {
      const next = answers.shift() ?? { status: 200 };
      return { status: next.status, headers: { get: (name) => next.headers?.[name] ?? null }, text: next.text ?? (async () => '{"text":"hidden-body"}') };
    };
    return createConditionalGet({ by: "nightly-report", token: TOKEN, fetch, now: () => NOW, ...options });
  }
  const path = `${RUNS.slice(1)}?q=hidden-query`;

  it("gives each GET a span with its text, and counts the answers 304", async () => {
    const client = conditional([{ status: 200, headers: limits(4000, { etag: '"e"' }) }, { status: 304, headers: limits(4000) }, { status: 200, text: () => Promise.reject(new TypeError("terminated")) }]);
    await client.get(path);
    await client.get(path);
    await expect(client.get(path)).rejects.toThrow("terminated");
    expect(await spans()).toEqual([[RUNS_NAME, 200], [RUNS_NAME, 304], [RUNS_NAME, "TypeError"]]);
    const of = await points();
    expect(of(REQUEST_METRICS.notModified)).toEqual([{ "gh.client": "conditional-get", "gh.rate.resource": "core" }]);
    expect(of(REQUEST_METRICS.duration)).toHaveLength(3);
    expect(JSON.stringify([(await capture.spans()).map((span) => [span.name, span.attributes, span.events])])).not.toMatch(SECRET);
  });

  it("counts each hold of the floor and each refusal, and writes one record for each window", async () => {
    const client = conditional([{ status: 200, headers: limits(10) }]);
    await client.get(path);
    for (let i = 0; i < 3; i++) await expect(client.get(path)).rejects.toThrow(RestFloorError);
    const refused = conditional([{ status: 403, headers: limits(0) }, { status: 403, headers: limits(0) }, { status: 403 }], { floor: 0 });
    for (let i = 0; i < 3; i++) await expect(refused.get(path)).rejects.toThrow("HTTP 403");
    const all = await capture.metricPoints();
    expect(all.filter((point) => point.name === REQUEST_METRICS.held)).toMatchObject([{ value: 3, attributes: { "gh.client": "conditional-get", "gh.wait.cause": "floor", "gh.rate.resource": "core" } }]);
    // A 403 with calls left is a right that the token does not have, so it is no refusal for the rate
    expect(all.filter((point) => point.name === REQUEST_METRICS.refusals)).toMatchObject([{ value: 2 }]);
    expect(await warnings()).toEqual([
      [SeverityNumber.WARN, "The core budget of GitHub is under its floor: the requests wait 1800 s"],
      [SeverityNumber.WARN, "The core budget of GitHub has no call left: the requests wait 1800 s"],
    ]);
  });

  it("records each fault of the store and of the sink, and the read goes on", async () => {
    const broken = (): never => {
      throw Object.assign(new Error(TOKEN), { code: "EACCES" });
    };
    const entry = { etag: '"e"', text: "{}" };
    const store = { get: broken, set: broken, touch: broken, flush: broken };
    const client = conditional([{ status: 200, headers: { etag: '"e"' } }], { store, sink: broken });
    expect(await client.get(path)).toEqual({ text: "hidden-body" });
    await client.flush();
    await conditional([{ status: 304 }], { store: { ...store, get: () => entry } }).get(path);
    expect((await points())(REQUEST_METRICS.storeFaults)).toEqual(["get", "set", "count", "flush", "touch"].map((operation) => ({ "gh.store.operation": operation, "error.type": "EACCES" })));
    expect(JSON.stringify(await warnings())).not.toMatch(SECRET);
    expect(await warnings()).toHaveLength(5);
  });
});

describe("the file store", () => {
  it("records a file that it cannot read, and a file that is not there is a normal miss", async () => {
    const dir = await mkdtemp(join(tmpdir(), "gh-signals-"));
    const file = join(dir, "file");
    await writeFile(file, "");
    // The folder of the store is a file, so each operation has a fault
    const broken = fileEtagStore({ dir: file });
    expect(await broken.get("key")).toBeUndefined();
    const store = fileEtagStore({ dir });
    expect(await store.get("key")).toBeUndefined();
    // Another process can remove the file between the GET and its answer 304
    const shared = { ...store, get: () => ({ etag: '"e"', text: "{}" }) };
    const fetch: FetchGet = async () => ({ status: 304, headers: { get: () => null }, text: async () => "" });
    await createConditionalGet({ by: "nightly-report", token: TOKEN, fetch, store: shared }).get("rate");
    await expect(Promise.resolve(fileCountSink(join(file, "counts"))({ from: "", at: "", by: "b", calls: 1, notModified: 0 }))).rejects.toThrow();
    expect((await points())(REQUEST_METRICS.storeFaults)).toEqual([{ "gh.store.operation": "get", "error.type": expect.stringMatching(/^E/) }]);
  });
});

describe("the meter of GraphQL", () => {
  it("gives its read of the budget a span, and counts a hold with one record for each window", async () => {
    const budget = { remaining: 10, limit: 5000, used: 4990, reset: RESET };
    const meter = createGraphqlMeter({ by: "nightly-report", now: () => NOW, transport: async () => reply(200, {}, { resources: { graphql: budget } }) });
    const client = createRestClient({ token: TOKEN, transport: meter.transport });
    const query = () => client.request({ method: "POST", path: "/graphql", body: { query: "hidden-query" } }, signal);
    await expect(query()).rejects.toThrow(GraphqlFloorError);
    expect(await spans()).toEqual([["GET /rate_limit", 200], ["POST /graphql", "GraphqlFloorError"]]);
    expect((await points())(REQUEST_METRICS.held)).toEqual([{ "gh.client": "graphql-meter", "gh.wait.cause": "floor", "gh.rate.resource": "graphql" }]);
    expect(await warnings()).toEqual([[SeverityNumber.WARN, "The graphql budget of GitHub is under its floor: the requests wait 1800 s"]]);
  });
});

describe("the hold of the rate", () => {
  it("gives each wait its span and its time, each refusal a count and each hold a record", async () => {
    let now = 0;
    const answers = [reply(429, { "retry-after": "30" }), reply(200, {}, { errors: [{ type: "RATE_LIMITED" }] }), reply(200)];
    const hold = rateHold({ now: () => now, pause: async (ms) => void (now += ms), budgetMs: 200_000 });
    expect((await hold(async () => answers.shift()!)).status).toBe(200);
    expect(await spans()).toEqual([["gh wait refusal", null], ["gh wait refusal", null]]);
    const all = await capture.metricPoints();
    expect(all.filter((point) => point.name === REQUEST_METRICS.waits)).toMatchObject([{ value: { sum: 30 }, attributes: { "gh.rate.resource": "core" } }, { value: { sum: 120 }, attributes: { "gh.rate.resource": "graphql" } }]);
    expect(all.filter((point) => point.name === REQUEST_METRICS.refusals)).toHaveLength(2);
    expect(await warnings()).toHaveLength(2);
  });

  it("counts a refusal that goes to the caller, because its wait is longer than the budget", async () => {
    const hold = rateHold({ now: () => 0, pause: async () => {}, budgetMs: 1_000 });
    expect((await hold(async () => reply(429, { "retry-after": "30" }))).status).toBe(429);
    expect((await points())(REQUEST_METRICS.held)).toEqual([{ "gh.client": "rate-hold", "gh.wait.cause": "refusal", "gh.rate.resource": "core" }]);
    expect(await warnings()).toEqual([]);
  });
});

describe("the token of an App and the merge rule", () => {
  it("counts each token request, and writes the status of a request with no token", async () => {
    const input = { installationId: 1, repositories: ["busy-repo"], permissions: { contents: "read" } } as const;
    const good = { token: TOKEN, expires_at: "2026-12-05T23:00:00Z", permissions: { contents: "read" } };
    expect(await createInstallationToken(rest(reply(201, {}, good)).client, input, signal)).toBeDefined();
    expect(await createInstallationToken(rest(reply(422)).client, input, signal)).toBeUndefined();
    expect((await points())(REQUEST_METRICS.tokens)).toEqual([{ "gh.outcome": "ok", "http.response.status_code": 201 }, { "gh.outcome": "error", "http.response.status_code": 422 }]);
    expect(await warnings()).toEqual([[SeverityNumber.WARN, "GitHub gave no installation token: HTTP 422"]]);
    expect(JSON.stringify((await capture.spans()).map((span) => span.attributes))).not.toMatch(SECRET);
  });

  it("gives the reads of the merge rule one span with the code, and a record for a read that failed", async () => {
    const target = { repoPath: "/repos/o/r", number: 7, behind: 3, baseAgeHours: 2, mergeBase: "base1", mainHead: "main1", filesMax: 300 };
    const io = { get: async () => ({ ok: false, data: null }), clock: fakeClock(0) };
    expect((await readBehindMerge(BEHIND_MERGE_DEFAULTS, io, target)).code).toBe("main-files-no-read");
    await readBehindMerge(BEHIND_MERGE_DEFAULTS, io, { ...target, baseAgeHours: 90 });
    await expect(readBehindMerge(BEHIND_MERGE_DEFAULTS, { ...io, get: () => Promise.reject(new TypeError("x")) }, target)).rejects.toThrow("x");
    const made = await capture.spans();
    expect(made.map((span) => [span.name, span.attributes["gh.merge.code"] ?? span.attributes["error.type"], span.status.code])).toEqual([
      ["gh merge behind", "main-files-no-read", SpanStatusCode.UNSET],
      ["gh merge behind", "too-old", SpanStatusCode.UNSET],
      ["gh merge behind", "TypeError", SpanStatusCode.ERROR],
    ]);
    expect((await points())(REQUEST_METRICS.mergeDecisions)).toEqual([{ "gh.merge.code": "main-files-no-read" }, { "gh.merge.code": "too-old" }]);
    expect(await warnings()).toHaveLength(1);
  });
});

describe("the words of an attribute", () => {
  it.each<[string, unknown, string]>([
    ["the code of an error", Object.assign(new Error("x"), { code: "ECONNREFUSED" }), "ECONNREFUSED"],
    ["the code of its cause", new TypeError("x", { cause: { code: "UND_ERR_SOCKET" } }), "UND_ERR_SOCKET"],
    ["its name", new RangeError("x"), "RangeError"],
    ["a name that is a text", { name: "a secret word", code: "a secret word" }, "Error"],
    ["no error", null, "Error"],
  ])("take %s, and no message", (_name, error, type) => {
    expect(errorName(error)).toBe(type);
  });

  it("have a resource of few values", () => {
    expect([resourceOf(null), resourceOf(undefined), resourceOf("code_search"), resourceOf("x y"), resourceOf("")]).toEqual(["core", "core", "code_search", "other", "other"]);
  });
});
