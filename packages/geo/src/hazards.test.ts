/**
 * The procedures geo.weatherAlerts and geo.earthquakes, with made-up answers in the form of each service.
 */
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { earthquakeAnswer, nwsAnswer } from "../test/fixtures/hazards.js";
import { recordingFetch, testPace } from "../test/support.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.0473412, lon: -95.6751999, userAgent };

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

  it("keeps the good alerts of an answer with a bad feature, tells the bad one, and records the count on the span", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const features = [{ properties: { event: "Flood Watch" } }, ...nwsAnswer.features];
      const output = (await call("weatherAlerts", topeka, recordingFetch({ ...nwsAnswer, features }).fetch)) as { alerts: unknown[]; skipped?: unknown };
      expect(output.alerts).toHaveLength(1);
      expect(output.skipped).toEqual([{ index: 0, reason: "NWS API: A feature has no id or no event." }]);
      const span = (await capture.spans()).find((each) => each.name === "GET /alerts/active");
      expect(span?.attributes["geo.feed.rows_skipped"]).toBe(1);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("records the error on the span when the reader refuses each feature", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await expect(call("weatherAlerts", topeka, recordingFetch({ features: [{}] }).fetch)).rejects.toThrow("no id or no event");
      const span = (await capture.spans()).find((each) => each.name === "GET /alerts/active");
      expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("gives the codes of the zones and counties of an alert", async () => {
    const [feature] = nwsAnswer.features;
    const coded = { ...feature, properties: { ...feature!.properties, geocode: { UGC: ["KSC177", 5, "KSZ055"] } } };
    const output = await call("weatherAlerts", topeka, recordingFetch({ features: [coded] }).fetch);
    expect(output).toMatchObject({ alerts: [{ ugc: ["KSC177", "KSZ055"] }] });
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

  it("gives the reason of the plain text of the service, with no point of the request", async () => {
    const text = "Error 400: Bad Request\n\nBad starttime value.\n\nRequest:\n/query?latitude=39.0473412";
    const failed = call("earthquakes", topeka, recordingFetch(text, 400).fetch);
    await expect(failed).rejects.toThrow("Bad starttime value.");
    await expect(failed).rejects.not.toThrow("39.04");
  });

  it("refuses an earthquake with a point that is not on the map", async () => {
    const [feature] = earthquakeAnswer.features;
    const off = { ...feature, geometry: { type: "Point", coordinates: [-97, 200, 5] } };
    await expect(call("earthquakes", topeka, recordingFetch({ features: [off] }).fetch)).rejects.toThrow("us7000test is not on the map");
  });

  it("fails for an answer with no list of features", async () => {
    await expect(call("earthquakes", topeka, recordingFetch({ metadata: {} }).fetch)).rejects.toThrow("no list of features");
  });

  it("records a CLIENT span of the request with no point", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call("earthquakes", topeka, recordingFetch(earthquakeAnswer).fetch);
      const span = (await capture.spans()).find((each) => each.name === "GET /fdsnws/event/1/query");
      expect(span?.kind).toBe(SpanKind.CLIENT);
      expect(span?.attributes).toEqual({ "http.request.method": "GET", "server.address": "earthquake.usgs.gov", "http.response.status_code": 200 });
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
