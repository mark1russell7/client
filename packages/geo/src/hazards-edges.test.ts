/**
 * The edges of the two hazard feeds: an answer with few fields, a feature with a missing part, each
 * kind of failure, and the module with no `fetch` of its own.
 */
import { SpanStatusCode } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { earthquakeAnswer, nwsAnswer } from "../test/fixtures/hazards.js";
import { testPace } from "../test/support.js";
import { callFeed, HazardFeedError, nwsAlert, NWS_ALERTS_OPERATION, usgsEarthquake } from "./hazards.js";
import { createGeoModule } from "./module.js";
import type { GeoProceduresOptions } from "./procedures.js";
import type { GeoFetch } from "./polite.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.0473, lon: -95.6752, userAgent };

const answer = (body: unknown, status = 200) => ({
  ok: status === 200,
  status,
  headers: { "content-type": "application/geo+json" },
  text: async () => JSON.stringify(body),
  json: async () => body,
});

const reply =
  (body: unknown, status = 200): GeoFetch =>
  async () =>
    answer(body, status);

async function call(name: string, input: unknown, options: GeoProceduresOptions): Promise<unknown> {
  const registry = createRegistry(createGeoModule(options));
  const path = ["geo", name];
  return outputValue(await invokePath(path, input, { registry }), path);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("nwsAlert", () => {
  it("gives a default for each field that the service omits", () => {
    expect(nwsAlert({ properties: { id: "a", event: "Flood Watch" } })).toEqual({
      id: "a",
      event: "Flood Watch",
      severity: "Unknown",
      urgency: "Unknown",
      certainty: "Unknown",
      area: "",
    });
  });

  it.each([undefined, {}, { properties: { id: "a" } }, { properties: { id: "", event: "Flood Watch" } }])("refuses the feature %j", (feature) => {
    expect(() => nwsAlert(feature)).toThrow(HazardFeedError);
  });
});

describe("usgsEarthquake", () => {
  const whole = { id: "q", properties: { time: 5 }, geometry: { coordinates: [-97, 36] } };

  it("gives null for a magnitude and a depth that the service omits", () => {
    expect(usgsEarthquake(whole)).toEqual({ id: "q", magnitude: null, time: 5, lat: 36, lon: -97, depthKm: null, tsunami: false });
  });

  it.each([
    { ...whole, id: undefined },
    { ...whole, properties: {} },
    { ...whole, geometry: null },
    { ...whole, geometry: { coordinates: [-97] } },
    { ...whole, geometry: { coordinates: ["west", 36] } },
  ])("refuses a feature with no id, time or point: %j", (feature) => {
    expect(() => usgsEarthquake(feature)).toThrow("no id, time or point");
  });
});

describe("a call of a feed", () => {
  it("sends the start time and the time limit of the input", async () => {
    const urls: string[] = [];
    const fetch: GeoFetch = async (url) => {
      urls.push(url);
      return answer(earthquakeAnswer);
    };
    await call("earthquakes", { ...topeka, since: "2026-01-01T00:00:00Z", radiusKm: 50, minMagnitude: 1, timeoutMs: 9000 }, { fetch, pace: testPace() });
    expect(new URL(urls[0] ?? "").searchParams.get("starttime")).toBe("2026-01-01T00:00:00Z");
  });

  it("gives no time of update when the service gives none", async () => {
    await expect(call("weatherAlerts", { ...topeka, timeoutMs: 9000 }, { fetch: reply({ features: [] }), pace: testPace() })).resolves.toEqual({
      alerts: [],
      attribution: "National Weather Service (weather.gov)",
    });
  });

  it.each([
    [429, "rate-limited"],
    [500, "server"],
  ])("gives the status %i the kind %s, and records it on the span", async (status, kind) => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const failed = callFeed(NWS_ALERTS_OPERATION, { point: "39,-95" }, { source: "NWS API", userAgent, timeoutMs: 9000 }, { fetch: reply({}, status), pace: testPace() });
      await expect(failed).rejects.toMatchObject({ name: "HazardFeedError", kind, status });
      const span = (await capture.spans()).find((each) => each.name === "GET /alerts/active");
      expect(span?.attributes["error.type"]).toBe(kind);
      expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it.each([
    [200, "server", false],
    [400, "refused", false],
    [403, "auth", false],
    [429, "rate-limited", true],
    [500, "server", true],
  ])("gives a failure with the status %i the code of its kind %s, and tells if it can pass: %s", (status, kind, retryable) => {
    const error = new HazardFeedError("NWS API", kind as HazardFeedError["kind"], status, "a reason");
    expect(error).toMatchObject({ code: `FEED_${kind.replace("-", "_").toUpperCase()}`, retryable, status });
  });

  it("records the name of an error that is not a failure of the service", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const fetch: GeoFetch = async () => {
        throw new TypeError("the socket closed");
      };
      await expect(call("weatherAlerts", topeka, { fetch, pace: testPace() })).rejects.toThrow();
      const span = (await capture.spans()).find((each) => each.name === "GET /alerts/active");
      expect(span?.status.code).toBe(SpanStatusCode.ERROR);
      expect(span?.attributes["error.type"]).toBe("ApiError");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("refuses an input that does not fit the operation, and sends nothing", async () => {
    let sent = 0;
    const fetch: GeoFetch = async () => {
      sent += 1;
      return answer({ features: [] });
    };
    await expect(callFeed(NWS_ALERTS_OPERATION, { point: "here" }, { source: "NWS API", userAgent, timeoutMs: 9000 }, { fetch, pace: testPace() })).rejects.toThrow("NWS API:");
    expect(sent).toBe(0);
  });

  it("uses the global fetch and the pace of the process when the module has none", async () => {
    vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(new URL(url).hostname === "api.weather.gov" ? nwsAnswer : earthquakeAnswer)));
    await expect(call("weatherAlerts", topeka, {})).resolves.toMatchObject({ attribution: "National Weather Service (weather.gov)" });
    await expect(call("earthquakes", topeka, {})).resolves.toMatchObject({ limitReached: false });
  });
});
