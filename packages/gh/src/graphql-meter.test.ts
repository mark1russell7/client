/**
 * These tests examine the GraphQL meter behind the real REST client, with a fake transport and a fake time. They cover
 * the count records, the floor, the budget of answers that come in another order, and the requests that pass through.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { describe, expect, it } from "vitest";
import type { CallCountRecord, FloorHold } from "./conditional-get.js";
import { createGraphqlMeter, GRAPHQL_FLOOR, GraphqlFloorError, type GraphqlMeterOptions } from "./graphql-meter.js";
import { createRestClient, type RestExchange, type RestReply, type RestRequest, type RestTransport } from "./rest.js";

const TOKEN = "SECRET-TOKEN-1";
const NOW = Date.parse("2026-12-22T05:00:00Z");
const RESET = NOW / 1000 + 1800;
const SIGNAL = new AbortController().signal;
const EXCHANGE: RestExchange = { method: "POST", url: "https://api.github.com/graphql", headers: { authorization: `Bearer ${TOKEN}` }, body: { query: "{ viewer { login } }" } };
const REQUEST: RestRequest = { method: "POST", path: "/graphql", body: { query: "{ viewer { login } }" } };

/** The answer of `GET /rate_limit` with a GraphQL budget. */
const limits = (remaining: number, reset = RESET): RestReply => ({
  status: 200,
  headers: {},
  body: { resources: { core: { remaining: 1, limit: 5000, used: 4999, reset }, graphql: { remaining, limit: 5000, used: 5000 - remaining, reset } } },
});

/** The answer of a GraphQL request with its budget headers. */
const data = (remaining: number, reset = RESET): RestReply => ({
  status: 200,
  headers: { "X-RateLimit-Remaining": String(remaining), "X-RateLimit-Limit": "5000", "X-RateLimit-Reset": String(reset), "X-RateLimit-Resource": "graphql" },
  body: { data: {} },
});

type Step = RestReply | Error | Promise<RestReply>;

/** This function makes a fake transport that gives the steps in order, and keeps each exchange. */
function script(...steps: readonly Step[]): { readonly transport: RestTransport; readonly sent: RestExchange[]; readonly paths: () => string[] } {
  const sent: RestExchange[] = [];
  return {
    sent,
    paths: () => sent.map((exchange) => new URL(exchange.url).pathname),
    async transport(exchange) {
      const step = steps[sent.length] ?? data(4000);
      sent.push(exchange);
      if (step instanceof Error) throw step;
      return step;
    },
  };
}

const meterOf = (transport: RestTransport, options: Partial<GraphqlMeterOptions> = {}) => createGraphqlMeter({ by: "nightly-report", transport, now: () => NOW, ...options });

describe("createGraphqlMeter", () => {
  it("counts the GraphQL requests of a REST client, and writes one record at the flush", async () => {
    const records: CallCountRecord[] = [];
    const fake = script(limits(4000), data(3990));
    const meter = meterOf(fake.transport, { sink: (record) => void records.push(record) });
    const github = createRestClient({ token: TOKEN, transport: meter.transport });
    expect((await github.request(REQUEST, SIGNAL)).body).toEqual({ data: {} });
    expect(fake.paths()).toEqual(["/rate_limit", "/graphql"]);
    expect(meter.stats()).toEqual({ calls: 1, holds: 0, budget: { resource: "graphql", remaining: 3990, limit: 5000, used: null, reset: RESET } });
    expect(records).toEqual([]);
    const record = { from: "2026-12-22T05:00:00Z", at: "2026-12-22T05:00:00Z", by: "nightly-report", calls: 1, notModified: 0 };
    expect(await meter.flush()).toEqual(record);
    expect(records).toEqual([record]);
    expect(await meter.flush()).toBeNull();
  });

  it("passes the error of the floor through the REST client, with no GraphQL request and no token in the text", async () => {
    const seen: FloorHold[] = [];
    const fake = script(limits(400));
    const meter = meterOf(fake.transport, { onHold: (hold) => void seen.push(hold) });
    const github = createRestClient({ token: TOKEN, transport: meter.transport });
    const error = await github.request(REQUEST, SIGNAL).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GraphqlFloorError);
    expect((error as Error).message).toBe("The GitHub GraphQL budget has 400 of 5000 points left until 2026-12-22T05:30:00Z, under the floor of 1000. The next GraphQL request waits.");
    expect(seen).toEqual([{ at: "2026-12-22T05:00:00Z", by: "nightly-report", what: "The next GraphQL request", remaining: 400, limit: 5000, reset: "2026-12-22T05:30:00Z", floor: GRAPHQL_FLOOR, cost: 0 }]);
    expect(JSON.stringify([seen, String(error)])).not.toContain(TOKEN);
    expect(fake.paths()).toEqual(["/rate_limit"]);
    expect(meter.stats()).toMatchObject({ calls: 0, holds: 1 });
  });

  it("holds at one point under the floor and passes at the floor", async () => {
    await expect(meterOf(script(limits(999)).transport).transport(EXCHANGE, SIGNAL)).rejects.toThrow(GraphqlFloorError);
    await expect(meterOf(script(limits(1000)).transport).transport(EXCHANGE, SIGNAL)).resolves.toBeDefined();
  });

  it("holds the next request when an answer takes the budget under the floor, until the window ends", async () => {
    let time = NOW;
    const fake = script(limits(1500), data(980));
    const meter = meterOf(fake.transport, { now: () => time });
    await meter.transport(EXCHANGE, SIGNAL);
    await expect(meter.transport(EXCHANGE, SIGNAL)).rejects.toThrow(GraphqlFloorError);
    expect(fake.sent).toHaveLength(2);
    time = RESET * 1000;
    await expect(meter.transport(EXCHANGE, SIGNAL)).resolves.toBeDefined();
  });

  it("reads the budget one time for requests that start at the same time, and counts each one time", async () => {
    let release = (_reply: RestReply): void => undefined;
    const slow = new Promise<RestReply>((resolve) => { release = resolve; });
    const fake = script(limits(4000), slow, data(1200));
    const meter = meterOf(fake.transport);
    const first = meter.transport(EXCHANGE, SIGNAL);
    await meter.transport(EXCHANGE, SIGNAL);
    release(data(1300));
    await first;
    expect(fake.paths()).toEqual(["/rate_limit", "/graphql", "/graphql"]);
    // The answer with 1,300 left is older, so it does not raise the budget of its window.
    expect(meter.stats()).toMatchObject({ calls: 2, budget: { remaining: 1200 } });
  });

  it("takes the larger budget of a new window", async () => {
    const meter = meterOf(script(limits(1200), data(4999, RESET + 3600)).transport);
    await meter.transport(EXCHANGE, SIGNAL);
    expect(meter.stats().budget).toMatchObject({ remaining: 4999, reset: RESET + 3600 });
  });

  it("works with a failed read of the budget: the first answer gives the floor its budget", async () => {
    for (const failed of [new Error("no answer"), { status: 502, headers: {}, body: null }]) {
      const meter = meterOf(script(failed, data(300)).transport);
      await meter.transport(EXCHANGE, SIGNAL);
      await expect(meter.transport(EXCHANGE, SIGNAL)).rejects.toThrow(/has 300 of 5000 points left/);
    }
  });

  it("writes a WARN record for a failed read of the budget, with no token and no query", async () => {
    const cases: [Step, string][] = [
      [new TypeError("fetch failed"), "TypeError"],
      [{ status: 502, headers: {}, body: null }, "HTTP 502"],
      [{ status: 200, headers: {}, body: { resources: {} } }, "no graphql resource"],
    ];
    for (const [step, cause] of cases) {
      const telemetry = captureTelemetry();
      const unregister = telemetry.register();
      try {
        await meterOf(script(step).transport).transport(EXCHANGE, SIGNAL);
        const records = await telemetry.logRecords();
        expect(records.map((record) => [record.severityText, record.body]), cause).toEqual([["WARN", `the first read of the GraphQL budget failed: ${cause}. The floor is off until the first answer.`]]);
        expect(JSON.stringify(records.map((record) => [record.body, record.attributes]))).not.toMatch(/SECRET|viewer/);
      } finally {
        unregister();
        await telemetry.shutdown();
      }
    }
  });

  it("ends only the wait of the request with an aborted signal, and the other request goes on", async () => {
    let release = (_reply: RestReply): void => undefined;
    const slow = new Promise<RestReply>((resolve) => { release = resolve; });
    const signals: AbortSignal[] = [];
    const fake = script(slow);
    const meter = meterOf((exchange, signal) => { signals.push(signal); return fake.transport(exchange, signal); });
    const [one, two] = [new AbortController(), new AbortController()];
    const first = meter.transport(EXCHANGE, one.signal).catch((e: unknown) => e);
    const second = meter.transport(EXCHANGE, two.signal);
    one.abort(new Error("the caller stopped"));
    expect(await first).toMatchObject({ message: "the caller stopped" });
    expect(signals[0]!.aborted).toBe(false);
    release(limits(4000));
    expect((await second).status).toBe(200);
    expect(meter.stats()).toMatchObject({ calls: 1, budget: { remaining: 4000 } });
  });

  it("ends the read of the budget at its own time limit, and then sends the request", async () => {
    const fake = script(new Promise<RestReply>(() => undefined));
    const meter = meterOf(fake.transport, { readTimeoutMs: 5 });
    expect((await meter.transport(EXCHANGE, SIGNAL)).status).toBe(200);
    expect(fake.paths()).toEqual(["/rate_limit", "/graphql"]);
    expect(() => meterOf(fake.transport, { readTimeoutMs: 0 })).toThrow(RangeError);
  });

  it("counts a request that gets no answer", async () => {
    const meter = meterOf(script(limits(4000), new Error("no answer")).transport);
    await expect(meter.transport(EXCHANGE, SIGNAL)).rejects.toThrow("no answer");
    expect(meter.stats().calls).toBe(1);
  });

  it("does not read the budget and does not hold with a floor of 0", async () => {
    const fake = script(data(3));
    const meter = meterOf(fake.transport, { floor: 0 });
    await meter.transport(EXCHANGE, SIGNAL);
    await meter.transport(EXCHANGE, SIGNAL);
    expect(fake.paths()).toEqual(["/graphql", "/graphql"]);
  });

  it("passes each other request through with no count and no read", async () => {
    const fake = script();
    const meter = meterOf(fake.transport);
    const others: RestExchange[] = [
      { ...EXCHANGE, method: "GET", body: undefined },
      { ...EXCHANGE, url: "https://api.github.com/repos/octo/graphql/issues" },
    ];
    for (const other of others) await meter.transport(other, SIGNAL);
    expect(fake.sent).toEqual(others);
    expect(meter.stats()).toEqual({ calls: 0, holds: 0, budget: null });
  });

  it("reads the rate limit under the base path of an enterprise server, with the headers of the request", async () => {
    const fake = script(limits(4000));
    await meterOf(fake.transport).transport({ ...EXCHANGE, url: "https://github.example/api/v3/graphql" }, SIGNAL);
    expect(fake.sent[0]).toEqual({ method: "GET", url: "https://github.example/api/v3/rate_limit", headers: EXCHANGE.headers, body: undefined });
    // The GraphQL endpoint of an enterprise server is /api/graphql, and its REST endpoints are under /api/v3.
    const own = script(limits(4000));
    await meterOf(own.transport).transport({ ...EXCHANGE, url: "https://github.example/api/graphql" }, SIGNAL);
    expect(own.sent[0]?.url).toBe("https://github.example/api/v3/rate_limit");
  });

  it("writes a record when a span is over, and a failed sink does not stop a request", async () => {
    let time = NOW;
    let broken = true;
    const records: CallCountRecord[] = [];
    const meter = meterOf(script(limits(4000)).transport, {
      now: () => time,
      sink: (record) => {
        if (broken) throw new Error("disk full");
        records.push(record);
      },
    });
    await meter.transport(EXCHANGE, SIGNAL);
    time += 60_000;
    await expect(meter.transport(EXCHANGE, SIGNAL)).resolves.toBeDefined();
    broken = false;
    await meter.transport(EXCHANGE, SIGNAL);
    time += 60_000;
    await meter.transport(EXCHANGE, SIGNAL);
    expect(records.map((record) => record.calls)).toEqual([2]);
    expect(meter.stats().calls).toBe(4);
  });

  it("refuses options that are not valid", () => {
    expect(() => createGraphqlMeter({ by: " " })).toThrow(TypeError);
    expect(() => createGraphqlMeter({ by: "a\nb" })).toThrow(TypeError);
    expect(() => createGraphqlMeter({ by: "a", floor: -1 })).toThrow(RangeError);
    expect(() => createGraphqlMeter({ by: "a", countEveryMs: 1.5 })).toThrow(RangeError);
  });
});
