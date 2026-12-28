/**
 * The fault tests of the sink client for the read routes of 12-21: `sink.serviceGraph`, `sink.chartEvents`, `sink.alerts`
 * and `sink.links`, and for `sink.flameSpans`, through the host fetch of `@procedures/http`. A fault proxy of `rigor-proxy` stands between the client and a stub sink
 * on the loopback, and it applies the plans of `rigor-chaos`.
 *
 * - A drawn plan of each seed puts delays, cuts, resets, split frames, reordered frames, duplicate frames and lost
 *   frames into the connections. Each call gives the exact answer of the sink, or a typed error. No call gives a wrong
 *   answer, and a retry of each procedure gives the answer.
 * - A written plan gives each answer of a sick server one time: a 503, a body that is not JSON, a body of another
 *   shape, a 404 of an old sink, a 400 with problems, a reset and a stall past the time limit. Each one gives its own error.
 *
 * `notes.faults.test.ts` and `silences.faults.test.ts` have the write routes.
 *
 * No assertion reads a time of a run. The time limits only end the calls that a lost frame or a stall holds.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { faultPlan, faultPlanOf } from "@mark1russell7/rigor-chaos";
import { startFaultProxy, type FaultProxy } from "@mark1russell7/rigor-proxy";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { createHostFetch } from "@procedures/http";
import { afterEach, describe, expect, it } from "vitest";
import { SinkAnswerError, SinkQueryError, SINK_ROUTES, SINK_TOO_OLD, type SinkRoute } from "./api.js";
import { createSinkModule } from "./module.js";

/** The answer of the stub sink for each route of 12-21 */
const BODIES = {
  serviceGraph: {
    sinceMs: 0,
    untilMs: 600_000,
    nodes: [
      { service: "payments", spans: 12, errors: 1 },
      { service: "shop", spans: 40, errors: 2 },
    ],
    edges: [{ client: "shop", server: "payments", calls: 12, ratePerS: 0.02, errors: 1, errorShare: 0.25, p50Ms: 40.5, p95Ms: 812.5, sampled: 12 }],
    truncated: false,
  },
  chartEvents: {
    annotations: [
      {
        id: 3,
        kind: "note",
        timeMs: 1_764_000_000_400,
        timeEndMs: null,
        text: "the cache is cold",
        tags: ["note"],
        service: null,
        url: null,
        traceId: null,
        spanId: null,
        login: "ops",
        attributes: {},
        createdMs: 1_764_000_000_400,
        updatedMs: 1_764_000_000_400,
      },
    ],
    kinds: [{ kind: "note", count: 1 }],
    truncated: false,
  },
  alerts: {
    rules: [
      {
        rule: { id: "shop-errors", title: "The shop fails", query: { language: "promql", text: "up" }, condition: { op: "<", threshold: 1 }, pendingMs: 0 },
        evaluatedMs: 1_764_000_000_500,
        durationMs: 3.5,
        instances: [
          { instance: "4bf92f3577b34da6", state: "alerting", sinceMs: 1, activeMs: 1, value: 0, labels: { alertname: "shop-errors" }, silencedBy: [], contactPoints: ["phone"] },
        ],
      },
    ],
    silences: [],
    contactPoints: [{ name: "phone", kind: "ntfy", settings: { topic: "shop" } }],
    policy: { contactPoint: "phone" },
  },
  links: [
    { from: "metrics", to: "traces", key: "exemplar", precision: "exact", state: "live", reason: null },
    { from: "profiles", to: "logs", key: "time window", precision: "window", state: "missing", reason: "no profile has a trace id" },
  ],
  flameSpans: {
    name: "render",
    file: null,
    profiles: 2,
    read: 2,
    precision: "window",
    linked: 0,
    windowMs: 10_000,
    spans: [
      {
        traceId: "0af7651916cd43dd8448eb211c80319c",
        spanId: "b7ad6b7169203331",
        parentId: null,
        service: "shop",
        name: "GET /cart",
        kind: 2,
        startMs: 1_764_000_000_000,
        durationMs: 812.5,
        status: 1,
        attributes: { "http.route": "/cart" },
        overlapMs: 640.5,
        total: null,
      },
    ],
  },
} as const;

/** The input of each procedure */
const INPUTS = { serviceGraph: { since: 0, until: 600_000 }, chartEvents: { names: ["deploy*"], tags: ["shop"] }, alerts: {}, links: {}, flameSpans: { name: "render" } } as const;

type Route = keyof typeof BODIES;
const ROUTES: readonly Route[] = ["serviceGraph", "chartEvents", "alerts", "links", "flameSpans"];

/** The output of the procedure of a route. The list of the links is an array in the body, and a field in the output. */
const outputOf = (route: Route): unknown => (route === "links" ? { links: BODIES.links } : BODIES[route]);

const stops: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function starts the stub sink: each route of 12-21 answers its body with 200, and another path gets 404. */
async function startStub(): Promise<number> {
  const server: Server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://sink").pathname;
    const route = ROUTES.find((name) => SINK_ROUTES[name as SinkRoute] === path);
    if (route === undefined) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not Found");
      return;
    }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(BODIES[route]));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  stops.push(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  );
  return (server.address() as AddressInfo).port;
}

/** This function gives a caller of the procedures through the host fetch, with only the port of the proxy allowed. */
function callerOf(proxy: FaultProxy, timeoutMs: number) {
  const fetch = createHostFetch({ allow: [`127.0.0.1:${proxy.port}`], publicHosts: false });
  const registry = createRegistry(createSinkModule({ fetch }));
  const baseUrl = `http://127.0.0.1:${proxy.port}`;
  return async (route: Route): Promise<unknown> =>
    outputValue(await invokePath(["sink", route], { ...INPUTS[route], baseUrl, timeoutMs }, { registry }), ["sink", route]);
}

/** This function tells if an error is one of the typed errors of a failed call: no answer, or an answer that the client refuses. */
function isTypedFailure(error: unknown): boolean {
  if (error instanceof SinkAnswerError) return true;
  return error instanceof Error && /^The sink at http:\/\/127\.0\.0\.1:\d+ did not answer: (no answer in \d+ ms|the request failed)\. Is the sink started\?$/.test(error.message);
}

/** The short ranges of the drawn faults, so that a test with many faults stays short */
const RANGES = { delayMs: [1, 40], delayForMs: [10, 100], stallMs: [1, 40], splitGapMs: [0, 5], reorderHoldMs: [5, 30] } as const;

describe.each([1, 2, 3])("the sink client of the routes of 12-21 under the drawn faults of the seed %i", (seed) => {
  it("gives the exact answer or a typed error for each call, and the answer after retries", async () => {
    const port = await startStub();
    const plan = faultPlan(
      {
        connections: 30,
        perConnection: 1,
        kinds: { delay: 2, cut: 2, reset: 2, split: 2, reorder: 1, duplicate: 1, drop: 1 },
        within: { frame: 3 },
        ranges: RANGES,
      },
      `sink-routes-1221-${seed}`,
    );
    const proxy = await startFaultProxy({ target: { port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const call = callerOf(proxy, 1_500);

    let failures = 0;
    // Six rounds of the five routes use the connections of the plan, so its faults occur.
    for (const route of Array.from({ length: 6 }, () => ROUTES).flat()) {
      let answered = false;
      for (let tries = 0; tries < 40 && !answered; tries += 1) {
        try {
          // A call that gives a value gives exactly the answer of the sink: a fault never makes a wrong answer.
          expect(await call(route), route).toEqual(outputOf(route));
          answered = true;
        } catch (error) {
          if (!isTypedFailure(error)) throw error;
          failures += 1;
        }
      }
      expect(answered, `${route} after retries`).toBe(true);
    }
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 120_000);
});

describe("the sink client of the routes of 12-21 under a written plan of a sick server", () => {
  it("gives the error of each sick answer, then the answer", async () => {
    const port = await startStub();
    const answer = (connection: number, status: number, body: string) =>
      ({ connection, direction: "up", at: { frame: 0 }, kind: "answer", status, fields: { "content-type": "application/json" }, body }) as const;
    const plan = faultPlanOf([
      answer(0, 503, "busy"),
      answer(1, 200, '{"rules": ['),
      answer(2, 200, JSON.stringify({ annotations: "none" })),
      answer(3, 404, "Not Found"),
      answer(4, 400, JSON.stringify({ problems: ["the window from since to until must be at most 24 hours"] })),
      { connection: 5, direction: "up", at: { byte: 0 }, kind: "reset" },
      { connection: 6, direction: "down", at: { frame: 0 }, kind: "stall", ms: 5_000 },
      answer(7, 200, JSON.stringify({ links: "none" })),
      answer(8, 404, "Not Found"),
      answer(9, 502, "bad gateway"),
      answer(10, 200, JSON.stringify({ name: "render", spans: [] })),
      { connection: 11, direction: "up", at: { byte: 0 }, kind: "reset" },
    ]);
    const proxy = await startFaultProxy({ target: { port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const call = callerOf(proxy, 500);
    const failure = (route: Route) =>
      call(route).then(
        () => undefined,
        (error: unknown) => error,
      );

    expect(await failure("alerts")).toMatchObject({ name: "SinkAnswerError", status: 503, message: expect.stringContaining("HTTP 503 for GET /api/alerts") });
    expect(await failure("alerts")).toMatchObject({ name: "SinkAnswerError", status: 200, message: expect.stringContaining("is not JSON") });
    expect(await failure("chartEvents")).toMatchObject({ name: "SinkAnswerError", status: 200, message: expect.stringContaining("has an unknown shape") });
    expect(await failure("serviceGraph")).toMatchObject({ code: SINK_TOO_OLD, route: "serviceGraph", needs: "0.5.0" });
    const refused = await failure("serviceGraph");
    expect(refused).toBeInstanceOf(SinkQueryError);
    expect(refused).toMatchObject({ problems: ["the window from since to until must be at most 24 hours"] });
    expect(await failure("chartEvents")).toMatchObject({ message: expect.stringMatching(/did not answer: the request failed/) });
    expect(await failure("alerts")).toMatchObject({ message: expect.stringMatching(/did not answer: no answer in 500 ms/) });
    expect(await failure("links")).toMatchObject({ name: "SinkAnswerError", route: "links", message: expect.stringContaining("has an unknown shape") });
    expect(await failure("links")).toMatchObject({ code: SINK_TOO_OLD, route: "links", needs: "0.4.0" });
    expect(await failure("flameSpans")).toMatchObject({ name: "SinkAnswerError", status: 502, message: expect.stringContaining("HTTP 502 for GET /api/flame/spans") });
    expect(await failure("flameSpans")).toMatchObject({ name: "SinkAnswerError", route: "flameSpans", message: expect.stringContaining("has an unknown shape") });
    expect(await failure("links")).toMatchObject({ message: expect.stringMatching(/did not answer: the request failed/) });
    // The plan has no fault for the next connections, so each route gives its answer.
    for (const route of ROUTES) expect(await call(route), route).toEqual(outputOf(route));
    expect(proxy.records.map((record) => record.kind)).toEqual(["answer", "answer", "answer", "answer", "answer", "reset", "stall", "answer", "answer", "answer", "answer", "reset"]);
  }, 60_000);
});
