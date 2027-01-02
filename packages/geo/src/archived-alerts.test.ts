/**
 * The procedure geo.archivedAlerts, with made-up answers in the form of the OpenFEMA dataset.
 */
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { archiveAnswer } from "../test/fixtures/hazards.js";
import { recordingFetch, testPace } from "../test/support.js";
import { callFeed, ipawsAlert, IPAWS_ARCHIVE_OPERATION } from "./hazards.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";
import type { GeoArchivedAlertsOutput } from "./types.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.0473412, lon: -95.6751999, userAgent };
const NOW = Date.parse("2026-05-10T00:00:00Z");

async function call(input: unknown, fetch: GeoFetch): Promise<GeoArchivedAlertsOutput> {
  const path = ["geo", "archivedAlerts"];
  const registry = createRegistry(createGeoModule({ fetch, pace: testPace(NOW) }));
  return (await outputValue(await invokePath(path, input, { registry }), path)) as GeoArchivedAlertsOutput;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("geo.archivedAlerts", () => {
  it("asks for the last 30 days at the point, and gives each alert", async () => {
    const { fetch, urls } = recordingFetch(archiveAnswer);
    const output = await call({ ...topeka, limit: 1 }, fetch);
    const url = new URL(urls[0] ?? "");
    expect(`${url.origin}${url.pathname}`).toBe("https://www.fema.gov/api/open/v1/IpawsArchivedAlerts");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      $filter:
        "geo.intersects(searchGeometry, geography'POINT(-95.6752 39.0473)') and status eq 'Actual' and sent ge '2026-04-10T00:00:00.000Z' and sent le '2026-05-10T00:00:00.000Z'",
      $orderby: "sent desc",
      $select: "id,identifier,sender,sent,status,msgType,info",
      $top: "1",
    });
    expect(output).toEqual({
      alerts: [
        {
          id: "0d0ff5b2-0000-4000-8000-000000000001",
          identifier: "TEST-1",
          sender: "alerts@example.org",
          sent: "2026-05-01T21:20:00.000Z",
          status: "Actual",
          messageType: "Alert",
          infos: [
            {
              language: "en-US",
              event: "Flash Flood Warning",
              urgency: "Immediate",
              severity: "Severe",
              certainty: "Likely",
              headline: "Flash flood until 8 PM",
              expires: "2026-05-02T01:00:00.000Z",
              senderName: "Test County",
              areas: ["Shawnee, KS"],
            },
          ],
        },
      ],
      limitReached: true,
      attribution: "FEMA, OpenFEMA dataset IPAWS Archived Alerts (fema.gov)",
    });
  });

  it("sends the window in UTC, the status and the time limit of the input", async () => {
    const { fetch, urls } = recordingFetch({ IpawsArchivedAlerts: [] });
    const input = { ...topeka, since: "2026-01-01T00:00:00-06:00", until: "2026-01-02T00:00:00Z", status: "Exercise", timeoutMs: 9000 };
    expect(await call(input, fetch)).toMatchObject({ alerts: [], limitReached: false });
    expect(new URL(urls[0] ?? "").searchParams.get("$filter")).toContain("status eq 'Exercise' and sent ge '2026-01-01T06:00:00.000Z' and sent le '2026-01-02T00:00:00.000Z'");
  });

  it("accepts the limits 1 and 1000, and refuses the numbers next to them before a request", async () => {
    for (const limit of [1, 1000]) {
      const { fetch, urls } = recordingFetch({ IpawsArchivedAlerts: [] });
      expect(await call({ ...topeka, limit }, fetch)).toMatchObject({ limitReached: false });
      expect(new URL(urls[0] ?? "").searchParams.get("$top")).toBe(String(limit));
    }
    for (const limit of [0, 1001]) {
      const { fetch, urls } = recordingFetch(archiveAnswer);
      await expect(call({ ...topeka, limit }, fetch)).rejects.toThrow(/limit/);
      expect(urls).toEqual([]);
    }
  });

  it("accepts a window of one moment, and a point on a pole and on the antimeridian", async () => {
    const { fetch, urls } = recordingFetch({ IpawsArchivedAlerts: [] });
    const moment = "2026-01-01T00:00:00Z";
    await call({ userAgent, lat: -90, lon: 180, since: moment, until: moment }, fetch);
    expect(new URL(urls[0] ?? "").searchParams.get("$filter")).toContain("POINT(180 -90)");
  });

  it("refuses a window with its start after its end and a status that is not known, and sends nothing", async () => {
    const { fetch, urls } = recordingFetch(archiveAnswer);
    await expect(call({ ...topeka, since: "2026-02-01T00:00:00Z", until: "2026-01-01T00:00:00Z" }, fetch)).rejects.toThrow("after the time until");
    await expect(call({ ...topeka, status: "Actual' or status eq 'Test" }, fetch)).rejects.toThrow();
    expect(urls).toEqual([]);
  });

  it.each([
    { point: "1 2')", since: "2026-01-01T00:00:00.000Z" },
    { point: "1 2", since: "2026-01-01T00:00:00.000Z' or '1' eq '1" },
  ])("keeps a quote out of the filter of the operation: %j", async (part) => {
    const { fetch, urls } = recordingFetch(archiveAnswer);
    const input = { until: "2026-01-02T00:00:00.000Z", status: "Actual", limit: 1, ...part };
    await expect(callFeed(IPAWS_ARCHIVE_OPERATION, input, { source: "OpenFEMA", userAgent, timeoutMs: 9000 }, { fetch, pace: testPace(NOW) })).rejects.toThrow("OpenFEMA:");
    expect(urls).toEqual([]);
  });

  it("fails for an answer with no list of alerts, and for a failure of the service", async () => {
    await expect(call(topeka, recordingFetch({ metadata: {} }).fetch)).rejects.toThrow("no list of alerts");
    await expect(call(topeka, recordingFetch({}, 400).fetch)).rejects.toMatchObject({ message: expect.stringContaining("OpenFEMA: HTTP 400") });
  });

  it("records a CLIENT span of the request with no point", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call(topeka, recordingFetch(archiveAnswer).fetch);
      const span = (await capture.spans()).find((each) => each.name === "GET /api/open/v1/IpawsArchivedAlerts");
      expect(span?.kind).toBe(SpanKind.CLIENT);
      expect(span?.attributes).toEqual({ "http.request.method": "GET", "server.address": "www.fema.gov", "http.response.status_code": 200 });
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("uses the global fetch and the pace of the process when the module has none", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(archiveAnswer)));
    const path = ["geo", "archivedAlerts"];
    const output = await outputValue(await invokePath(path, topeka, { registry: createRegistry(createGeoModule({})) }), path);
    expect(output).toMatchObject({ limitReached: false });
  });
});

describe("ipawsAlert", () => {
  const row = { id: "a", identifier: "b", sent: "2026-05-01T00:00:00.000Z" };

  it("gives a default for each field that the archive omits", () => {
    expect(ipawsAlert(row)).toEqual({ ...row, sender: "", status: "", messageType: "", infos: [] });
    expect(ipawsAlert({ ...row, info: null }).infos).toEqual([]);
    expect(ipawsAlert({ ...row, info: [{ event: "Flood Watch" }] }).infos).toEqual([{ event: "Flood Watch", severity: "Unknown", urgency: "Unknown", certainty: "Unknown", areas: [] }]);
  });

  it("refuses a row with an info that is not a list, or with a block that has no event", () => {
    expect(() => ipawsAlert({ ...row, info: { event: "Flood Watch" } })).toThrow("A row has an info that is not a list.");
    expect(() => ipawsAlert({ ...row, info: [{ event: "Flood Watch" }, {}] })).toThrow("An info block of a row has no event.");
  });

  it.each([undefined, {}, { ...row, id: null }, { ...row, identifier: "" }, { ...row, sent: undefined }])("refuses the row %j", (bad) => {
    expect(() => ipawsAlert(bad)).toThrow("no id, identifier or sent time");
  });
});
