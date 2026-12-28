/**
 * The routes of the sink against the procedures of this package. The lists of the routes come from the entry
 * `/routes` of `@mark1russell7/otel-sink`, and not from a copy. The test calls each procedure and reads the method and
 * the path that it sends. Thus a procedure counts only for the route that it calls.
 *
 * A route with no procedure fails the test. To pass, add the procedure, or add the route to `NO_PROCEDURE` with its reason.
 */

import { ANNOTATION_ROUTES, GRAFANA_ROUTES, QUERY_ROUTES, SILENCE_ROUTES, WRITE_ROUTES } from "@mark1russell7/otel-sink/routes";
import { createRegistry, invokePath } from "@procedures/client";
import { beforeAll, describe, expect, it } from "vitest";
import { SINK_ROUTE_NAMES, SINK_ROUTES } from "./api.js";
import type { SinkMethod } from "./call.js";
import { createSinkModule, createSinkProcedures } from "./module.js";

/** Each route of the sink: `{method} {path}` */
const ROUTES: readonly string[] = [...QUERY_ROUTES, ...ANNOTATION_ROUTES, ...SILENCE_ROUTES, ...WRITE_ROUTES, ...GRAFANA_ROUTES];

const GRAFANA = "a Grafana server calls it. sink.logql, sink.promql, sink.exemplars and sink.traceql read the same records";

/** The routes with no procedure, each with its reason */
const NO_PROCEDURE: ReadonlyMap<string, string> = new Map([
  ["GET /api/health", "it is the check of the program that starts the sink, and it gives no telemetry"],
  ["GET /api/annotations", "it is the Grafana form of the events that sink.chartEvents reads"],
  ["PUT /api/annotations/{id}", "it writes each field of a note. sink.changeNote writes the given fields with PATCH"],
  ...GRAFANA_ROUTES.map((route) => [route, GRAFANA] as const),
]);

const TRACE = "0af7651916cd43dd8448eb211c80319c";

/** The input of each procedure with a field that it needs. The other procedures take an empty input. */
const INPUTS: { readonly [procedure: string]: unknown } = {
  "sink.trace": { id: TRACE },
  "sink.stitchedTrace": { id: TRACE },
  "sink.events": { name: "deploy.*" },
  "sink.points": { name: "nodejs.*" },
  "sink.names": { of: "spans" },
  "sink.logql": { query: '{service="shop"}' },
  "sink.promql": { query: "up" },
  "sink.exemplars": { query: "up" },
  "sink.traceql": { query: "{ status = error }" },
  "sink.flameSpans": { name: "render" },
  "sink.addNote": { timeMs: 1_764_000_000_000, text: "the cache is cold" },
  "sink.changeNote": { id: 7, text: "the cache is warm" },
  "sink.deleteNote": { id: 7 },
  "sink.retireService": { service: "shop", reason: "the shop moved" },
  "sink.addSilence": { matchers: [{ label: "alertname", op: "=", value: "shop-errors" }], endsMs: 1_764_003_600_000 },
  "sink.endSilence": { id: "00000000-0000-4000-8000-000000000001" },
};

/** This function tells if a path is a path of a template. A part `{…}` of the template is one segment. */
function fits(template: string, path: string): boolean {
  const parts = template.split("/");
  const segments = path.split("/");
  return parts.length === segments.length && parts.every((part, index) => (/^\{.+\}$/.test(part) ? segments[index] !== "" : part === segments[index]));
}

/** This function gives the route of a request: the same text first, then the first template that fits. Undefined tells that the sink has no such route. */
function routeOf(request: string, routes: readonly string[]): string | undefined {
  return routes.includes(request) ? request : routes.find((route) => fits(route, request));
}

/** This function gives the routes that no request calls and that have no reason. */
function withoutProcedure(routes: readonly string[], requests: Iterable<string>): string[] {
  const called = new Set([...requests].map((request) => routeOf(request, routes)));
  return routes.filter((route) => !called.has(route) && !NO_PROCEDURE.has(route));
}

/** The requests of each procedure: `{method} {path}` */
const sent = new Map<string, string[]>();

beforeAll(async () => {
  let requests: string[] = [];
  const record = async (method: SinkMethod | "GET", url: string): Promise<{ status: number; text: () => Promise<string> }> => {
    requests.push(`${method} ${new URL(url).pathname}`);
    return { status: 503, text: async () => "busy" };
  };
  const registry = createRegistry(createSinkModule({ fetch: (url) => record("GET", url), writeFetch: (url, init) => record(init.method, url) }));
  for (const { path } of createSinkProcedures()) {
    const name = path.join(".");
    requests = [];
    // The answer is a failure on purpose: this test reads the request only.
    await expect(invokePath(path, INPUTS[name] ?? {}, { registry }), name).rejects.toThrow();
    sent.set(name, requests);
  }
});

describe("the routes of the sink and the procedures", () => {
  it("has a procedure for each route, or a reason", () => {
    expect(withoutProcedure(ROUTES, [...sent.values()].flat())).toEqual([]);
  });

  it("sends one request from each procedure, to a route of the sink", () => {
    for (const [name, requests] of sent) {
      expect(requests, name).toHaveLength(1);
      expect(routeOf(requests[0] ?? "", ROUTES), `${name} calls ${requests[0]}`).toBeDefined();
    }
  });

  it("finds a new route with no procedure", () => {
    const requests = [...sent.values()].flat();
    const added = ["GET /api/new-view", "DELETE /api/new-view/{id}"];
    expect(withoutProcedure([...ROUTES, ...added], requests)).toEqual(expect.arrayContaining(added));
    // A route also loses its procedure when the procedure goes.
    const fewer = requests.filter((request) => request !== "GET /api/alerts");
    expect(withoutProcedure(ROUTES, fewer)).toContain("GET /api/alerts");
  });

  it("keeps a reason only for a route that the sink has and that no procedure calls", () => {
    const called = new Set([...sent.values()].flat().map((request) => routeOf(request, ROUTES)));
    for (const [route, reason] of NO_PROCEDURE) {
      expect(ROUTES, route).toContain(route);
      expect(called.has(route), `${route} has a procedure, so it needs no reason`).toBe(false);
      expect(reason, route).not.toBe("");
    }
  });

  it("names each query route one time", () => {
    expect([...SINK_ROUTE_NAMES].sort()).toEqual(Object.keys(SINK_ROUTES).sort());
    expect(new Set(SINK_ROUTE_NAMES).size).toBe(SINK_ROUTE_NAMES.length);
    for (const name of SINK_ROUTE_NAMES) expect(QUERY_ROUTES, name).toContain(`GET ${SINK_ROUTES[name]}`);
  });
});
