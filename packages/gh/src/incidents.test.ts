// All incidents in these tests are made up. Their fields are the fields of the status page of GitHub.
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { extractIncidents, INCIDENT_RULE, incidentAt, incidentLookup, INCIDENTS_METRIC, incidentsRequest, LATE_FACT_INCIDENT_RULE, openIncident, readIncidents, type Incident } from "./incidents.js";

const MIN = 60_000;
const NOW = Date.parse("2026-12-01T12:00:00Z");
const at = (minutes: number): string => new Date(NOW + minutes * MIN).toISOString();
const entry = (name: string, start: number, end: number | null, components: readonly string[] = []) => ({
  name,
  created_at: at(start),
  resolved_at: end === null ? null : at(end),
  shortlink: "https://stspg.io/x",
  components: components.map((component) => ({ name: component })),
});
const page = (...incidents: unknown[]) => ({ status: 200, body: { incidents } });
const signal = new AbortController().signal;

describe("extractIncidents", () => {
  it("gives the incidents of the services by the name or by the parts, with the time of the read as the end of an open one", () => {
    const { body } = page(
      entry("Incident with Actions", -60, null),
      entry("Delays in GitHub PAGES", -300, -200),
      entry("Disruption with some services", -10, null, ["Git Operations", "Actions"]),
      entry("Incident with Copilot", -10, null, ["Copilot"]),
      entry("Transactions are slow", -10, null),
    );
    expect(extractIncidents(body, NOW)).toEqual([
      { name: "Incident with Actions", start: NOW - 60 * MIN, end: NOW, url: "https://stspg.io/x", open: true },
      { name: "Delays in GitHub PAGES", start: NOW - 300 * MIN, end: NOW - 200 * MIN, url: "https://stspg.io/x", open: false },
      { name: "Disruption with some services", start: NOW - 10 * MIN, end: NOW, url: "https://stspg.io/x", open: true },
    ]);
  });

  it("reads other services with another rule", () => {
    const { body } = page(entry("Incident with Pull Requests", -5, null), entry("Incident with Webhooks", -5, null));
    expect(extractIncidents(body, NOW)).toEqual([]);
    expect(extractIncidents(body, NOW, LATE_FACT_INCIDENT_RULE)).toHaveLength(2);
  });

  it("leaves out an entry with no name or no start, and gives undefined for a body with no list", () => {
    expect(extractIncidents({ incidents: [null, 7, { name: "Actions" }, { created_at: at(0) }, { name: "Actions", created_at: "soon" }] }, NOW)).toEqual([]);
    for (const body of [null, "text", {}, { incidents: {} }, []]) expect(extractIncidents(body, NOW)).toBeUndefined();
  });

  it("gives the page of GitHub for a link that is not https", () => {
    const [incident] = extractIncidents({ incidents: [{ ...entry("Actions", -1, null), shortlink: "javascript:alert(1)" }] }, NOW) ?? [];
    expect(incident?.url).toBe("https://www.githubstatus.com/");
  });
});

describe("incidentAt", () => {
  const incident: Incident = { name: "Actions", start: NOW, end: NOW + 60 * MIN, url: "https://stspg.io/x", open: false };

  it("holds from 30 minutes before the start to 15 minutes after the end", () => {
    for (const [minutes, held] of [[-31, false], [-30, true], [0, true], [75, true], [76, false]] as const) expect(incidentAt([incident], NOW + minutes * MIN) !== undefined, String(minutes)).toBe(held);
  });

  it("agrees with the plain comparison of the times for each window", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.integer({ min: -500, max: 500 }), fc.nat(500)), { maxLength: 6 }), fc.integer({ min: -600, max: 1100 }), fc.nat(60), fc.nat(60), (spans, when, before, after) => {
        const incidents = spans.map(([start, length]) => ({ ...incident, start, end: start + length }));
        const held = incidentAt(incidents, when, { ...INCIDENT_RULE, beforeMs: before, afterMs: after });
        expect(held).toBe(incidents.find(({ start, end }) => start - before <= when && when <= end + after));
      }),
      { seed: seedOf("incident windows"), numRuns: 300 },
    );
  });
});

describe("incidentLookup", () => {
  it("reads the incidents one time, at the first use", async () => {
    let reads = 0;
    const lookup = incidentLookup(async () => {
      reads += 1;
      return extractIncidents(page(entry("Actions", -5, null)).body, NOW);
    });
    expect(reads).toBe(0);
    expect((await lookup(NOW))?.name).toBe("Actions");
    expect(await lookup(NOW - 600 * MIN)).toBeUndefined();
    expect(reads).toBe(1);
    expect(await incidentLookup([])(NOW)).toBeUndefined();
    expect(await incidentLookup(async () => undefined)(NOW)).toBeUndefined();
  });
});

describe("readIncidents", () => {
  const capture = captureTelemetry();
  let stop: () => void;
  beforeAll(() => {
    stop = capture.register();
  });
  afterAll(async () => {
    stop();
    await capture.shutdown();
  });

  it("sends one request, and gives undefined and not an empty list for each fault", async () => {
    const asked: string[] = [];
    const read = (answer: () => Promise<{ status: number; body: unknown }>) =>
      readIncidents(async (request) => {
        asked.push(`${request.method} ${request.url}`);
        return answer();
      }, { now: () => NOW });
    expect(await read(async () => page(entry("Actions", -5, null)))).toHaveLength(1);
    expect(await read(async () => page())).toEqual([]);
    expect(await read(async () => ({ status: 503, body: page().body }))).toBeUndefined();
    expect(await read(async () => ({ status: 200, body: "<html>" }))).toBeUndefined();
    expect(await read(() => Promise.reject(new TypeError("fetch failed")))).toBeUndefined();
    expect(new Set(asked)).toEqual(new Set([`GET ${incidentsRequest().url}`]));
    expect(asked).toHaveLength(5);
    const points = (await capture.metricPoints()).filter((point) => point.name === INCIDENTS_METRIC);
    expect(points.map((point) => point.attributes).sort((a, b) => String(a["gh.outcome"]).localeCompare(String(b["gh.outcome"])))).toEqual([{ "gh.outcome": "failed" }, { "gh.outcome": "read" }]);
    const records = await capture.logRecords();
    expect(records.map((record) => record.attributes["error.type"])).toEqual(["503", "no-list", "TypeError"]);
  });

  it("throws the reason of the signal, and does not count a stopped read as a fault of GitHub", async () => {
    const before = (await capture.logRecords()).length;
    const stopped = new AbortController();
    stopped.abort(new Error("the caller stopped"));
    await expect(readIncidents(async () => page(), { signal: stopped.signal })).rejects.toThrow("the caller stopped");
    // The signal can also stop a request that is on its way. Then the request fails, and that is no fault of GitHub.
    const late = new AbortController();
    const send = () => {
      late.abort(new Error("the caller stopped later"));
      return Promise.reject(new TypeError("fetch failed"));
    };
    await expect(readIncidents(send, { signal: late.signal })).rejects.toThrow("the caller stopped later");
    expect(await capture.logRecords()).toHaveLength(before);
  });

  it("gives no incident for a source that throws, with one read and one record", async () => {
    const before = (await capture.logRecords()).length;
    let reads = 0;
    const lookup = incidentLookup(() => {
      reads += 1;
      return Promise.reject(new TypeError("fetch failed"));
    });
    expect([await lookup(NOW), await lookup(NOW)]).toEqual([undefined, undefined]);
    expect(reads).toBe(1);
    expect((await capture.logRecords()).slice(before).map((record) => record.attributes["error.type"])).toEqual(["TypeError"]);
  });

  it("gives the incident of this time", async () => {
    const send = async () => page(entry("Actions was slow", -300, -200), entry("Incident with Actions", -5, null));
    expect((await openIncident(send, { now: () => NOW, signal }))?.name).toBe("Incident with Actions");
    expect(await openIncident(async () => ({ status: 500, body: null }), { now: () => NOW })).toBeUndefined();
  });
});

describe("the source of a lookup", () => {
  it("that throws at once is a failed read, as a source that rejects", async () => {
    let reads = 0;
    const lookup = incidentLookup(() => {
      reads += 1;
      throw new TypeError("no page");
    });
    expect([await lookup(NOW), await lookup(NOW)]).toEqual([undefined, undefined]);
    expect(reads).toBe(1);
  });
});
