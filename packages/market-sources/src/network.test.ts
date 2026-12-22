/**
 * The tests of the three procedures that read a public service: the request, the answer, the
 * refusals, the pace, the quota and the spans. A test `fetch` gives each answer, so no test uses the network.
 */

import { AZURE_PACE_MS, AZURE_TERMS, BLS_API_URL, BLS_STATEMENT, VULTR_PLANS } from "@mark1russell7/market-sources";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { FetchLike, Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { afterEach, describe, expect, it, vi } from "vitest";
import { azurePage, blsAnswer, NEXT_PAGE, vultrPlans, vultrRegions } from "../test/fixtures/answers.js";
import { createMarketSourcesModule, marketSourcesModule } from "./module.js";

const userAgent = "test-app/1.0 (test@example.org)";
const filter = { serviceName: "Virtual Machines", armRegionName: "eastus" };

interface Sent {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | undefined;
  readonly at: number;
}

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = 1_800_000_000_000;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

const reply = (body: unknown, status = 200) => ({ status, statusText: "", headers: new Headers({ "content-type": "application/json" }), text: async () => JSON.stringify(body) });

/** This function gives a caller over one module, and the list of the requests that its `fetch` got. */
function host(answers: readonly (() => ReturnType<typeof reply>)[]) {
  const sent: Sent[] = [];
  const pace = testPace();
  const fetch: FetchLike = async (url, init) => {
    const answer = answers[sent.length];
    sent.push({ url, method: init.method, headers: init.headers, body: init.body, at: pace.now() });
    if (answer === undefined) throw new Error("The test has no more answers");
    return answer() as Awaited<ReturnType<FetchLike>>;
  };
  const registry = createRegistry(createMarketSourcesModule({ fetch, pace }));
  const call = async (name: string, input: object): Promise<Record<string, unknown>> => {
    const path = ["market", "sources", name];
    return (await outputValue(await invokePath(path, { userAgent, ...input }, { registry }), path)) as Record<string, unknown>;
  };
  return { call, sent };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("market.sources.azurePrices", () => {
  it("reads one page, with the terms of the source and the address of the next page", async () => {
    const { call, sent } = host([() => reply(azurePage([0.096], NEXT_PAGE))]);
    const prices = await call("azurePrices", { filter });
    expect(prices).toMatchObject({ ok: true, next: NEXT_PAGE, terms: { source: AZURE_TERMS.source } });
    expect(prices["observations"]).toMatchObject([{ offer: { location: { region: "eastus" } }, reading: { meters: [{ tiers: [{ unitPrice: { value: 0.096, unit: "USD/h" } }] }] } }]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ method: "GET", headers: { "user-agent": userAgent } });
    expect(new URL(sent[0]!.url).searchParams.get("$filter")).toBe("armRegionName eq 'eastus' and serviceName eq 'Virtual Machines'");
  });

  it("reads more pages with the rest of the host between them", async () => {
    const { call, sent } = host([() => reply(azurePage([0.1], NEXT_PAGE)), () => reply(azurePage([0.2]))]);
    const prices = await call("azurePrices", { filter, pages: 2, currency: "EUR" });
    expect(prices["observations"]).toHaveLength(2);
    expect(prices["next"]).toBeNull();
    expect(new URL(sent[0]!.url).searchParams.get("currencyCode")).toContain("EUR");
    expect(sent[1]!.url).toBe(NEXT_PAGE);
    expect(sent[1]!.at - sent[0]!.at).toBeGreaterThanOrEqual(AZURE_PACE_MS);
  });

  it("gives a refusal of the service as data", async () => {
    const { call } = host([() => reply({}, 400)]);
    const prices = await call("azurePrices", { filter });
    expect(prices["ok"]).toBe(false);
    expect(String(prices["problems"])).toContain("400");
  });

  it("refuses an empty filter, an unknown field and too many pages, and sends nothing", async () => {
    const { call, sent } = host([]);
    for (const input of [{ filter: {} }, { filter: { host: "a" } }, { filter, pages: 11 }, { filter, userAgent: "a\nb" }]) await expect(call("azurePrices", input)).rejects.toThrow();
    expect(sent).toEqual([]);
  });

  it("uses the global fetch and the pace of the process with no options", async () => {
    const global = vi.fn(async () => reply(azurePage([0.3])));
    vi.stubGlobal("fetch", global);
    const path = ["market", "sources", "azurePrices"];
    const prices = await outputValue(await invokePath(path, { filter, userAgent }, { registry: createRegistry(marketSourcesModule) }), path);
    expect(prices).toMatchObject({ ok: true });
    expect(global).toHaveBeenCalledTimes(1);
  });
});

describe("market.sources.plans", () => {
  it("reads the lists of a provider of the package", async () => {
    const { call, sent } = host([() => reply(vultrPlans), () => reply(vultrRegions)]);
    const plans = await call("plans", { provider: "vultr" });
    expect(plans).toMatchObject({ ok: true, notes: [], terms: { source: "vultr" }, observations: [{ offer: { location: { provider: "vultr", region: "ewr", country: "US" } } }] });
    expect(sent.map(({ url }) => new URL(url).host)).toEqual([VULTR_PLANS.host, VULTR_PLANS.host]);
  });

  it("gives a refusal of the provider as data", async () => {
    const { call } = host([() => reply({}, 404)]);
    expect(await call("plans", { provider: "linode" })).toMatchObject({ ok: false, terms: { source: "linode" } });
  });

  it("takes no provider that is not in the list", async () => {
    const { call, sent } = host([]);
    await expect(call("plans", { provider: "http://127.0.0.1" })).rejects.toThrow();
    expect(sent).toEqual([]);
  });
});

describe("market.sources.blsAverages", () => {
  const series = [{ series: "APU0000701312", item: "Rice", area: "U.S. city average", unit: "lb" }];

  it("reads the average prices with the statement of the source", async () => {
    const { call, sent } = host([() => reply(blsAnswer)]);
    const averages = await call("blsAverages", { series, years: { start: 2025, end: 2026 } });
    expect(averages).toMatchObject({ ok: true, statement: BLS_STATEMENT, prices: [{ item: "Rice", period: "2026-10", price: { value: 1.101, unit: "USD/lb" } }] });
    expect(sent[0]).toMatchObject({ url: BLS_API_URL, method: "POST" });
    expect(JSON.parse(sent[0]!.body!)).toEqual({ seriesid: ["APU0000701312"], startyear: "2025", endyear: "2026" });
  });

  it("stops at the daily quota, and gives the time of the next query", async () => {
    const { call, sent } = host(Array.from({ length: 25 }, () => () => reply(blsAnswer)));
    for (let query = 0; query < 20; query++) expect(await call("blsAverages", {})).toMatchObject({ ok: true });
    const refused = await call("blsAverages", {});
    expect(refused).toMatchObject({ ok: false, statement: BLS_STATEMENT });
    expect(Date.parse(String(refused["retryAt"]))).toBeGreaterThan(sent[19]!.at);
    expect(sent).toHaveLength(20);
  });

  it("gives a refusal of the service as data, and throws when no answer comes", async () => {
    expect(await host([() => reply({ status: "REQUEST_NOT_PROCESSED", message: ["A test fault"], Results: {} })]).call("blsAverages", {})).toMatchObject({ ok: false });
    await expect(host([]).call("blsAverages", {})).rejects.toThrow();
  });
});

describe("the telemetry of a request", () => {
  it("gives a client span with the path, the host and the status, and no text of the input", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const { call } = host([() => reply(azurePage([0.096])), () => reply({}, 503)]);
      await call("azurePrices", { filter });
      await call("azurePrices", { filter });
      await expect(call("azurePrices", { filter })).rejects.toThrow();
      const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/market-sources");
      expect(spans.map(({ name, kind }) => ({ name, kind }))).toEqual(Array.from({ length: 3 }, () => ({ name: "GET /api/retail/prices", kind: SpanKind.CLIENT })));
      expect(spans[0]!.attributes).toEqual({ "http.request.method": "GET", "server.address": "prices.azure.com", "http.response.status_code": 200 });
      expect(spans[1]!.attributes).toMatchObject({ "http.response.status_code": 503, "error.type": "503" });
      expect(spans[2]!.attributes).toMatchObject({ "error.type": "Error" });
      expect(spans.map(({ status }) => status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR, SpanStatusCode.ERROR]);
      for (const span of spans) expect(JSON.stringify([span.name, span.attributes, span.events, span.status])).not.toContain("eastus");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("gives the error type _OTHER for a thrown value that is no error, and does not give its text", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const { call } = host([
        () => {
          throw "a private text";
        },
      ]);
      await expect(call("azurePrices", { filter })).rejects.toBeDefined();
      const [span] = (await capture.spans()).filter((one) => one.instrumentationScope.name === "@procedures/market-sources");
      expect(span!.attributes).toMatchObject({ "error.type": "_OTHER" });
      expect(JSON.stringify([span!.name, span!.attributes, span!.events, span!.status])).not.toContain("a private text");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
