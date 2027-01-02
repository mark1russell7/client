/**
 * The procedures geo.weatherAlerts and geo.earthquakes, with made-up answers in the form of each service.
 */
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { describe, expect, it } from "vitest";
import { earthquakeAnswer, nwsAnswer } from "../test/fixtures/hazards.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.0473412, lon: -95.6751999, userAgent };

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = 1_000_000;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** A fetch that records each request, and gives one answer. */
function recordingFetch(body: unknown, status = 200) {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  const fetch: GeoFetch = async (url, init) => {
    requests.push({ url, headers: init.headers });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return { ok: status === 200, status, headers: { "content-type": "application/geo+json" }, text: async () => text, json: async () => JSON.parse(text) as unknown };
  };
  return { fetch, requests };
}

async function call(name: string, input: unknown, fetch: GeoFetch): Promise<unknown> {
  const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
  const path = ["geo", name];
  return outputValue(await invokePath(path, input, { registry }), path);
}

describe("geo.weatherAlerts", () => {
  it("asks for the point with at most 4 decimals, and gives each alert", async () => {
    const { fetch, requests } = recordingFetch(nwsAnswer);
    const output = await call("weatherAlerts", topeka, fetch);
    expect(requests.map((request) => request.url)).toEqual(["https://api.weather.gov/alerts/active?point=39.0473%2C-95.6752"]);
    expect(requests[0]?.headers).toMatchObject({ accept: "application/geo+json", "user-agent": userAgent });
    expect(output).toEqual({
      alerts: [
        {
          id: "urn:oid:test.1",
          event: "Tornado Warning",
          severity: "Extreme",
          urgency: "Immediate",
          certainty: "Observed",
          area: "Shawnee, KS",
          status: "Actual",
          headline: "Tornado Warning until 5 PM",
          expires: "2026-05-01T17:00:00-05:00",
          sender: "NWS Topeka KS",
        },
      ],
      updated: "2026-05-01T21:20:00+00:00",
      attribution: "National Weather Service (weather.gov)",
    });
  });

  it("fails with the message of the service, and for a feature that is not an alert", async () => {
    const refused = recordingFetch({ title: "Bad Request", detail: "Parameter point is invalid" }, 400);
    await expect(call("weatherAlerts", topeka, refused.fetch)).rejects.toThrow("NWS API: Parameter point is invalid");
    const bad = recordingFetch({ features: [{ properties: { event: "Flood Watch" } }] });
    await expect(call("weatherAlerts", topeka, bad.fetch)).rejects.toThrow("no id or no event");
  });
});

describe("geo.earthquakes", () => {
  it("asks for the circle with the defaults, and gives each earthquake", async () => {
    const { fetch, requests } = recordingFetch(earthquakeAnswer);
    const output = await call("earthquakes", { ...topeka, limit: 1 }, fetch);
    const url = new URL(requests[0]?.url ?? "");
    expect(`${url.origin}${url.pathname}`).toBe("https://earthquake.usgs.gov/fdsnws/event/1/query");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      format: "geojson",
      latitude: "39.0473412",
      longitude: "-95.6751999",
      maxradiuskm: "500",
      minmagnitude: "2.5",
      limit: "1",
      orderby: "time",
    });
    expect(output).toEqual({
      earthquakes: [
        {
          id: "us7000test",
          magnitude: 4.2,
          time: 1_777_000_000_000,
          lat: 36.5,
          lon: -97.1,
          depthKm: 5,
          tsunami: false,
          place: "10 km N of Test, Oklahoma",
          type: "earthquake",
          status: "reviewed",
          url: "https://earthquake.usgs.gov/earthquakes/eventpage/us7000test",
        },
      ],
      limitReached: true,
      attribution: "U.S. Geological Survey (earthquake.usgs.gov)",
    });
  });

  it("fails for an answer with no list of features", async () => {
    await expect(call("earthquakes", topeka, recordingFetch({ metadata: {} }).fetch)).rejects.toThrow("no list of features");
  });

  it("records one CLIENT span of the request, with no point", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call("earthquakes", topeka, recordingFetch(earthquakeAnswer).fetch);
      const spans = (await capture.spans()).filter((each) => each.kind === SpanKind.CLIENT);
      expect(spans).toHaveLength(1);
      const [span] = spans;
      expect(JSON.stringify(span?.attributes)).not.toMatch(/39\.04|95\.67/);
      expect(span?.attributes).toMatchObject({ "http.request.method": "GET", "server.address": "earthquake.usgs.gov", "http.response.status_code": 200 });
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
