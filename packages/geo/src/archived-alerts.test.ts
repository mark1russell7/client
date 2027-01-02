/**
 * The procedure geo.archivedAlerts, with made-up answers in the form of the OpenFEMA dataset.
 */
import { SpanKind } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { afterEach, describe, expect, it, vi } from "vitest";
import { archiveAnswer } from "../test/fixtures/hazards.js";
import { callFeed, ipawsAlert, IPAWS_ARCHIVE_OPERATION } from "./hazards.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";
import type { GeoArchivedAlertsOutput } from "./types.js";

const userAgent = "test-app/1.0 (test@example.org)";
const topeka = { lat: 39.0473412, lon: -95.6751999, userAgent };
const NOW = Date.parse("2026-05-10T00:00:00Z");

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = NOW;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** A fetch that records each URL, and gives one answer. */
function recordingFetch(body: unknown, status = 200) {
  const urls: URL[] = [];
  const fetch: GeoFetch = async (url) => {
    urls.push(new URL(url));
    return { ok: status === 200, status, headers: {}, text: async () => JSON.stringify(body), json: async () => body };
  };
  return { fetch, urls };
}

async function call(input: unknown, fetch: GeoFetch): Promise<GeoArchivedAlertsOutput> {
  const path = ["geo", "archivedAlerts"];
  const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
  return (await outputValue(await invokePath(path, input, { registry }), path)) as GeoArchivedAlertsOutput;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("geo.archivedAlerts", () => {
  it("asks for the last 30 days at the point, and gives each alert", async () => {
    const { fetch, urls } = recordingFetch(archiveAnswer);
    const output = await call({ ...topeka, limit: 1 }, fetch);
    expect(`${urls[0]?.origin}${urls[0]?.pathname}`).toBe("https://www.fema.gov/api/open/v1/IpawsArchivedAlerts");
    expect(Object.fromEntries(urls[0]?.searchParams ?? [])).toEqual({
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
    expect(urls[0]?.searchParams.get("$filter")).toContain("status eq 'Exercise' and sent ge '2026-01-01T06:00:00.000Z' and sent le '2026-01-02T00:00:00.000Z'");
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
    await expect(callFeed(IPAWS_ARCHIVE_OPERATION, input, { source: "OpenFEMA", userAgent, timeoutMs: 9000 }, { fetch, pace: testPace() })).rejects.toThrow("OpenFEMA:");
    expect(urls).toEqual([]);
  });

  it("fails for an answer with no list of alerts, and for a failure of the service", async () => {
    await expect(call(topeka, recordingFetch({ metadata: {} }).fetch)).rejects.toThrow("no list of alerts");
    await expect(call(topeka, recordingFetch({}, 400).fetch)).rejects.toMatchObject({ message: expect.stringContaining("OpenFEMA: HTTP 400") });
  });

  it("records one CLIENT span of the request, with no point", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await call(topeka, recordingFetch(archiveAnswer).fetch);
      const spans = (await capture.spans()).filter((each) => each.kind === SpanKind.CLIENT);
      expect(spans).toHaveLength(1);
      const [span] = spans;
      expect(JSON.stringify(span?.attributes)).not.toMatch(/39\.04|95\.67/);
      expect(span?.attributes).toMatchObject({ "http.request.method": "GET", "server.address": "www.fema.gov", "http.response.status_code": 200 });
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
    expect(ipawsAlert({ ...row, info: [{}] }).infos).toEqual([{ event: "", severity: "Unknown", urgency: "Unknown", certainty: "Unknown", areas: [] }]);
  });

  it.each([undefined, {}, { ...row, id: null }, { ...row, identifier: "" }, { ...row, sent: undefined }])("refuses the row %j", (bad) => {
    expect(() => ipawsAlert(bad)).toThrow("no id, identifier or sent time");
  });
});
