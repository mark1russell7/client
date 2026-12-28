/**
 * The telemetry of the calls that start programs and send packets, with `captureTelemetry` of rigor-testkit. A visit gives
 * the span of the server, the span of the procedure, and one span for each probe. It gives one duration point for the
 * call and for each run of a probe, and the gauges of its facts. A failure gives a log record in the span of the failure.
 * No signal holds an address, a host or the text of an error.
 */

import { realClock } from "@mark1russell7/algebra/clock";
import * as home from "@mark1russell7/netdiag";
import { HISTORY_PROBE, httpProbe, linkProbe, PATH_REPORT, PROBE_TRACER } from "@mark1russell7/netdiag";
import type { ToolRaw } from "@mark1russell7/netdiag/tools";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { call, fakeTools, GRANTS, listen, SERVER, type Step } from "../test/network.js";
import { NETDIAG_CONTRACT_ERROR, NETDIAG_DURATION, NETDIAG_FAILURE_EVENT, NETDIAG_OUTCOME, NETDIAG_PROBE_DURATION, NETDIAG_SCOPE, NETDIAG_SEND_SPAN, NETDIAG_VISIT_ATTRIBUTES } from "./module.js";

/** The text of an error of the tests. No signal can hold it. */
const SECRET = "s3cr3t-fixture";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
let server: Awaited<ReturnType<typeof listen>>;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
beforeEach(async () => {
  server = await listen();
});
afterEach(async () => {
  await server.close();
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** The input of a visit of the server, with no Wi-Fi read. */
const visitOf = (more: object = {}): object => ({ target: { host: SERVER, port: server.port }, grants: GRANTS, scheme: "http", pingCount: 0, wifi: false, ...more });
const probeSpans = async () => (await capture.spans()).filter((span) => span.name.startsWith("probe "));
const sendSpans = async () => (await capture.spans()).filter((span) => span.name.startsWith(`${NETDIAG_SEND_SPAN} `));
/** The attributes of the points of a histogram. */
const pointsOf = async (name: string) => (await capture.metricPoints()).filter((point) => point.name === name).map((point) => point.attributes);

/** The points of the durations of one probe: the class and the stage of the failure, and the count. */
const probePoints = async (id: string) =>
  (await capture.metricPoints())
    .filter((point) => point.name === NETDIAG_PROBE_DURATION && point.attributes["netdiag.probe.id"] === id)
    .map(({ attributes, value }) => [attributes["error.type"], attributes["netdiag.probe.stage"], (value as { count: number }).count]);

/** All the signals as one text: the names, the attributes, the events, the states and the bodies. */
async function signals(): Promise<string> {
  const [spans, points, records] = [await capture.spans(), await capture.metricPoints(), await capture.logRecords()];
  return JSON.stringify([spans.map((span) => [span.name, span.attributes, span.events, span.status]), points.map((point) => [point.name, point.attributes]), records.map((record) => [record.body, record.attributes])]);
}

describe("the spans of a visit", () => {
  it("gives the server span, the span of the procedure and one span for each probe, in one trace", async () => {
    const { host } = fakeTools();
    const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], visitOf({ pingCount: 1 }));
    const spans = await capture.spans();
    const [inner, outer] = [NETDIAG_SCOPE, "@procedures/client"].map((scope) => spans.find((span) => span.instrumentationScope.name === scope && span.name === "netdiag.visitTarget"));
    expect([outer?.kind, inner?.kind]).toEqual([SpanKind.SERVER, SpanKind.INTERNAL]);
    expect(inner?.parentSpanContext?.spanId).toBe(outer?.spanContext().spanId);
    expect(inner?.attributes).toEqual({ "rpc.method": "netdiag.visitTarget", [NETDIAG_OUTCOME]: "ok", [NETDIAG_VISIT_ATTRIBUTES.facts]: steps.length, [NETDIAG_VISIT_ATTRIBUTES.problems]: 0 });

    const probes = await probeSpans();
    // The runner of the home gives the span. A second span of the same probe makes each count wrong.
    expect(probes.map((span) => [span.instrumentationScope.name, span.name, span.attributes["netdiag.probe.status"]])).toEqual(["link.state", "icmp.ping", "http.request"].map((id) => [PROBE_TRACER, `probe ${id}`, "done"]));
    for (const span of probes) expect(span.parentSpanContext?.spanId).toBe(inner?.spanContext().spanId);
    // Only an active probe calls a peer: its packets are a child span of kind CLIENT
    const idOf = (id: string) => probes.find((span) => span.name === `probe ${id}`)?.spanContext().spanId;
    expect((await sendSpans()).map((span) => [span.name, span.kind, span.parentSpanContext?.spanId])).toEqual(["icmp.ping", "http.request"].map((id) => [`send ${id}`, SpanKind.CLIENT, idOf(id)]));
    expect(await signals()).not.toContain(SERVER);
  });

  it("counts a target out of the grants as a problem, with the status refused, no duration point and no log record", async () => {
    const { host } = fakeTools();
    await call({ tools: host }, ["visitTarget"], { ...visitOf(), target: { host: "192.0.2.7" } });
    const visit = (await capture.spans()).find((span) => span.instrumentationScope.name === NETDIAG_SCOPE);
    expect(visit?.attributes).toMatchObject({ [NETDIAG_VISIT_ATTRIBUTES.facts]: 1, [NETDIAG_VISIT_ATTRIBUTES.problems]: 1 });
    expect((await probeSpans()).map((span) => [span.name, span.attributes["netdiag.probe.status"], span.status.code])).toContainEqual(["probe http.request", "refused", SpanStatusCode.UNSET]);
    const points = await capture.metricPoints();
    expect(points.filter(({ name }) => name === NETDIAG_PROBE_DURATION).map(({ attributes }) => attributes["netdiag.probe.id"])).toEqual(["link.state"]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("starts the lookups of a host, each with a span", async () => {
    const { host } = fakeTools();
    const looked: string[] = [];
    const hop = "127.0.0.9";
    const name = "shop.example.com";
    const certificate = { subject: name, issuer: "A test", names: [name], validFrom: "2026-01-01T00:00:00Z", validTo: "2027-01-01T00:00:00Z", fingerprint256: "00", selfSigned: false, chain: 2, trust: "private" };
    const read = { version: "1", summary: "A test.", layer: "ip" as const, mode: "passive" as const, peers: () => [], available: async () => ({ available: true as const }) };
    const mtr = { ...read, id: "test.mtr", kinds: [PATH_REPORT], run: async () => ({}) as ToolRaw, parse: () => [{ kind: PATH_REPORT, subject: home.target(SERVER), value: { address: SERVER, outcome: "reached", cycles: 1, hops: [{ ttl: 1, address: hop, sent: 1, received: 1 }] } as never }] };
    const lookup = (id: string) => ({ ...read, id, kinds: [PATH_REPORT], parse: () => [], run: async (input: { addresses?: readonly string[]; names?: readonly string[] }) => (looked.push(`${id} ${(input.addresses ?? input.names ?? []).join(",")}`), {} as never) });
    const dns = { ...read, id: "test.dns", kinds: [home.DNS_ANSWER], run: async () => ({}) as never, parse: () => [{ kind: home.DNS_ANSWER, subject: home.target(name), value: { name, record: "A", resolver: SERVER, outcome: "ok", addresses: [SERVER], ms: 1 } as never }] };
    const http = { ...read, id: "test.http", kinds: [home.TLS_HANDSHAKE], run: async () => ({}) as never, parse: () => [{ kind: home.TLS_HANDSHAKE, subject: home.target(SERVER), value: { address: SERVER, port: 443, outcome: "ok", ms: 1, certificate } as never }] };
    const probes = { mtr, dns, http, owner: lookup("test.owner"), origin: lookup("test.origin"), transparency: lookup("test.logs") };
    const grants = [...GRANTS, { kind: "host", host: name, basis: "owned" }];
    const { steps } = await call<{ steps: Step[] }>({ tools: host, clock: realClock, probes: probes as never }, ["visitTarget"], { target: { host: name }, resolver: { address: SERVER }, grants, pingCount: 0, mtrCycles: 1, mtu: "never", wifi: false });
    expect(steps.filter((step) => step.kind === "problem")).toEqual([]);
    expect(looked).toEqual([`test.owner ${hop}`, `test.origin ${hop}`, `test.logs ${name}`]);
    expect((await probeSpans()).map((span) => span.name)).toEqual(expect.arrayContaining(["probe test.mtr", "probe test.owner", "probe test.origin", "probe test.logs"]));
  });
});

describe("the metrics of a visit", () => {
  it("gives one duration point for the call and for each run of a probe, and the gauges of the facts", async () => {
    const { host } = fakeTools();
    await call({ tools: host }, ["visitTarget"], visitOf({ pingCount: 1 }));
    const points = await capture.metricPoints();
    const of = (name: string) => points.filter((point) => point.name === name).map(({ attributes, value }) => [attributes, (value as { count: number }).count]);
    expect(of("rpc.server.call.duration")).toEqual([[{ "rpc.system.name": "procedures", "rpc.method": "netdiag.visitTarget", "rpc.status_code": "OK" }, 1]]);
    expect(of(NETDIAG_DURATION)).toEqual([[{ "rpc.method": "netdiag.visitTarget", [NETDIAG_OUTCOME]: "ok" }, 1]]);
    expect(of(NETDIAG_PROBE_DURATION)).toEqual([
      [{ "netdiag.probe.id": "link.state", "netdiag.probe.layer": "link", "netdiag.probe.mode": "passive" }, 1],
      [{ "netdiag.probe.id": "icmp.ping", "netdiag.probe.layer": "ip", "netdiag.probe.mode": "active" }, 1],
      [{ "netdiag.probe.id": "http.request", "netdiag.probe.layer": "http", "netdiag.probe.mode": "active" }, 1],
    ]);
    const loss = points.find((point) => point.name === "netdiag.loss");
    expect([loss?.attributes, loss?.value]).toEqual([{ "netdiag.probe.id": "icmp.ping", "netdiag.role": "target", "network.type": "ipv4" }, 0]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives a duration point for the check of the tools", async () => {
    const { host } = fakeTools();
    await call({ tools: host }, ["tools", "availability"], { tools: ["ping"] });
    expect(await pointsOf(NETDIAG_DURATION)).toEqual([{ "rpc.method": "netdiag.tools.availability", [NETDIAG_OUTCOME]: "ok" }]);
  });
});

describe("the failure of a probe", () => {
  const history = { checked: "2026-01-01T00:00:00.000Z", key: "k1", values: {} };
  const broken = () => {
    throw new RangeError(SECRET);
  };

  it.each([
    ["the peers", "probe", { peers: broken }, "RangeError"],
    ["the check of the tool", "probe", { available: () => Promise.reject(new TypeError(SECRET)) }, "TypeError"],
    ["the run", "run", { run: () => Promise.reject(Object.assign(new Error(SECRET), { code: "ECONNRESET" })) }, "ECONNRESET"],
    ["the run, with a text", "run", { run: () => Promise.reject(SECRET) }, "_OTHER"],
    ["the parse", "parse", { parse: broken }, "RangeError"],
    ["the check of a fact", "parse", { parse: () => [{ kind: { ...HISTORY_PROBE.kinds[0], check: broken }, value: 1 }] }, "RangeError"],
  ])("gives a log record in the span of the probe, and a problem as a step: %s", async (_name, stage, part, type) => {
    const { host } = fakeTools();
    const target = { host: SERVER, port: server.port, history };
    const { steps } = await call<{ steps: Step[] }>({ tools: host, probes: { history: { ...HISTORY_PROBE, ...part } as never } }, ["visitTarget"], visitOf({ target }));
    expect(steps.filter((step) => step.kind === "problem").map((step) => step.problem)).toEqual([expect.stringContaining(SECRET)]);

    const [span, ...more] = (await probeSpans()).filter((one) => one.status.code === SpanStatusCode.ERROR);
    expect(more).toEqual([]);
    expect(span?.attributes).toMatchObject({ "netdiag.probe.id": HISTORY_PROBE.id, "netdiag.probe.stage": stage, "error.type": type });
    const records = await capture.logRecords();
    expect(records.map((record) => [record.eventName, record.severityNumber, record.attributes])).toEqual([
      [NETDIAG_FAILURE_EVENT, SeverityNumber.ERROR, { "netdiag.probe.id": HISTORY_PROBE.id, "netdiag.probe.layer": HISTORY_PROBE.layer, "netdiag.probe.mode": HISTORY_PROBE.mode, "netdiag.probe.stage": stage, "error.type": type }],
    ]);
    expect(records[0]?.spanContext).toMatchObject({ traceId: span?.spanContext().traceId, spanId: span?.spanContext().spanId });
    // One point for the probe, at each stage: the points with error.type are the errors
    expect(await probePoints(HISTORY_PROBE.id)).toEqual([[type, stage, 1]]);
    await capture.reset();
    await call({ tools: host, probes: { history: { ...HISTORY_PROBE, ...part } as never } }, ["visitTarget"], visitOf({ target }));
    expect(await signals()).not.toContain(SECRET);
  });

  it("records the error of the packets of an active probe on the CLIENT span and on the span of the probe", async () => {
    const { host } = fakeTools();
    const http = { ...httpProbe(), run: () => Promise.reject(Object.assign(new Error(SECRET), { code: "EMFILE" })) };
    await call({ tools: host, probes: { http } }, ["visitTarget"], visitOf());
    const spans = [...(await probeSpans()), ...(await sendSpans())].filter((span) => span.name.endsWith(" http.request"));
    expect(spans.map((span) => [span.name, span.status.code, span.attributes["error.type"]])).toEqual(["probe", "send"].map((name) => [`${name} http.request`, SpanStatusCode.ERROR, "EMFILE"]));
    expect((await capture.logRecords()).map((record) => record.spanContext?.spanId)).toEqual([spans[0]?.spanContext().spanId]);
    expect(await signals()).not.toContain(SECRET);
  });

  // The runner of the home refuses these probes with no error
  it.each([
    ["an active probe with no peer", "probe", "http", { ...httpProbe(), peers: () => [] }],
    ["a passive probe with a peer", "probe", "link", { ...linkProbe(), peers: () => [home.target(SERVER)] }],
    ["a fact of a kind that the probe does not declare", "parse", "link", { ...linkProbe(), kinds: [PATH_REPORT] }],
    ["a value that does not pass the check of its kind", "parse", "link", { ...linkProbe(), parse: () => [{ kind: linkProbe().kinds[0], subject: home.target(SERVER), value: SECRET }] }],
  ])("gives one log record for a probe that breaks its contract: %s", async (_name, stage, key, probe) => {
    const { host } = fakeTools();
    const { steps } = await call<{ steps: Step[] }>({ tools: host, probes: { [key]: probe } as never }, ["visitTarget"], visitOf());
    expect(steps.filter((step) => step.kind === "problem")).toHaveLength(1);
    const failed = (await probeSpans()).filter((span) => span.status.code === SpanStatusCode.ERROR);
    expect(failed.map((span) => [span.attributes["netdiag.probe.stage"], span.attributes["error.type"]])).toEqual([[stage, NETDIAG_CONTRACT_ERROR]]);
    expect((await capture.logRecords()).map((record) => [record.eventName, record.attributes["netdiag.probe.stage"], record.attributes["error.type"], record.spanContext?.spanId])).toEqual([
      [NETDIAG_FAILURE_EVENT, stage, NETDIAG_CONTRACT_ERROR, failed[0]?.spanContext().spanId],
    ]);
    expect(await probePoints(failed[0]?.attributes["netdiag.probe.id"] as string)).toEqual([[NETDIAG_CONTRACT_ERROR, stage, 1]]);
    expect(await signals()).not.toContain(SECRET);
  });
});

describe("a stop by the caller", () => {
  const history = { checked: "2026-01-01T00:00:00.000Z", key: "k1", values: {} };

  it.each([
    ["the run of a passive probe", HISTORY_PROBE, "history", "run"],
    ["the check of a passive probe", HISTORY_PROBE, "history", "available"],
    ["the run of an active probe", httpProbe(), "http", "run"],
  ] as const)("is not a failure: %s", async (_name, probe, key, part) => {
    const { host } = fakeTools();
    const stop = new AbortController();
    const slow = () => {
      stop.abort();
      return Promise.reject(new Error(SECRET));
    };
    await call({ tools: host, probes: { [key]: { ...probe, [part]: slow } } as never }, ["visitTarget"], visitOf({ target: { host: SERVER, port: server.port, history } }), stop.signal).catch(() => undefined);
    const own = [...(await probeSpans()), ...(await sendSpans())].filter((span) => span.attributes["netdiag.probe.id"] === probe.id);
    expect(own.map((span) => [span.attributes["error.type"], span.status.code])).toEqual(own.map(() => [undefined, SpanStatusCode.UNSET]));
    expect(own.find((span) => span.name.startsWith("probe "))?.attributes["netdiag.probe.status"]).toBe("aborted");
    // The visit gives its steps after a stop, and the call has the outcome of the stop
    const points = await capture.metricPoints();
    expect(points.filter(({ name }) => name === NETDIAG_DURATION).map(({ attributes }) => attributes)).toEqual([{ "rpc.method": "netdiag.visitTarget", [NETDIAG_OUTCOME]: "aborted" }]);
    expect(own.length).toBe(key === "http" ? 2 : 1);
    const runs = points.filter(({ name, attributes }) => name === NETDIAG_PROBE_DURATION && attributes["netdiag.probe.id"] === probe.id);
    expect(runs.map(({ attributes }) => [attributes["netdiag.probe.status"], attributes["error.type"]])).toEqual(part === "run" ? [["aborted", undefined]] : []);
    expect((await capture.logRecords()).filter((record) => record.eventName === NETDIAG_FAILURE_EVENT)).toEqual([]);
  });

  it("gives the outcome aborted to a call that ends with the error of the stop, and the error goes to the caller", async () => {
    const stop = new AbortController();
    const run = async () => {
      stop.abort(new Error(SECRET));
      return Promise.reject(stop.signal.reason);
    };
    await expect(call({ tools: { platform: "linux", run } }, ["tools", "availability"], { tools: ["mtr"] }, stop.signal)).rejects.toThrow(SECRET);
    expect(await pointsOf(NETDIAG_DURATION)).toEqual([{ "rpc.method": "netdiag.tools.availability", [NETDIAG_OUTCOME]: "aborted" }]);
    const span = (await capture.spans()).find((one) => one.instrumentationScope.name === NETDIAG_SCOPE);
    expect([span?.status.code, span?.attributes["error.type"], span?.attributes[NETDIAG_OUTCOME]]).toEqual([SpanStatusCode.UNSET, undefined, "aborted"]);
    expect((await capture.logRecords()).filter((record) => record.eventName === NETDIAG_FAILURE_EVENT)).toEqual([]);
  });
});

describe("the faults of the network, with a plan of rigor-proxy", () => {
  // A fault of the network is a fact of the visit. It is not a failure of the probe.
  it.each([
    ["reset", { kind: "reset" }, "reset"],
    ["cut", { kind: "cut" }, "closed"],
    ["stall", { kind: "stall", ms: 60_000 }, "timeout"],
  ] as const)("gives the outcome of the request as a fact, and no failure: %s", async (_name, action, outcome) => {
    const { host } = fakeTools();
    const plan = { format: "rigor-faults/1", seed: null, faults: [{ connection: 0, direction: "up", at: { frame: 0 }, ...action }] } as const;
    const proxy = await startFaultProxy({ target: { port: server.port }, plan });
    try {
      const { steps } = await call<{ steps: Step[] }>({ tools: host }, ["visitTarget"], visitOf({ target: { host: SERVER, port: proxy.port }, httpTimeoutMs: 1_000 }));
      expect(proxy.records.map((record) => record.kind)).toEqual([action.kind]);
      expect(steps.filter((step) => step.kind === "problem")).toEqual([]);
      expect(steps.find((step) => step.fact?.kind === "http.response")?.fact?.value).toMatchObject({ outcome });
    } finally {
      await proxy.close();
    }
    const spans = [...(await probeSpans()), ...(await sendSpans())].filter((span) => span.name.endsWith(" http.request"));
    expect(spans.map((span) => [span.name, span.status.code])).toEqual(["probe", "send"].map((name) => [`${name} http.request`, SpanStatusCode.UNSET]));
    expect((await pointsOf(NETDIAG_PROBE_DURATION)).filter((point) => point["netdiag.probe.id"] === "http.request")).toEqual([{ "netdiag.probe.id": "http.request", "netdiag.probe.layer": "http", "netdiag.probe.mode": "active" }]);
    expect(await capture.logRecords()).toEqual([]);
  });
});

describe("the failure of a call", () => {
  it("gives the status ERROR, error.type and a log record with the trace link, and no value of the input", async () => {
    const { host } = fakeTools();
    const grants = [{ kind: "range", cidr: "127.0.0.0/99", basis: "owned", note: SECRET }];
    await expect(call({ tools: host }, ["visitTarget"], visitOf({ grants }))).rejects.toThrow("The grants of the visit have problems");
    const span = (await capture.spans()).find((one) => one.instrumentationScope.name === NETDIAG_SCOPE);
    expect([span?.status.code, span?.attributes["error.type"]]).toEqual([SpanStatusCode.ERROR, "RangeError"]);
    const records = await capture.logRecords();
    expect(records.map((record) => [record.eventName, record.body, record.attributes, record.spanContext?.spanId])).toEqual([
      [NETDIAG_FAILURE_EVENT, "The procedure netdiag.visitTarget failed: RangeError", { "rpc.method": "netdiag.visitTarget", [NETDIAG_OUTCOME]: "error", "error.type": "RangeError" }, span?.spanContext().spanId],
    ]);
    expect(await pointsOf(NETDIAG_DURATION)).toEqual([{ "rpc.method": "netdiag.visitTarget", [NETDIAG_OUTCOME]: "error", "error.type": "RangeError" }]);
    expect(JSON.stringify([span?.attributes, span?.events, span?.status, records.map((record) => [record.body, record.attributes])])).not.toMatch(new RegExp(`${SECRET}|127\\.0`));
  });
});
