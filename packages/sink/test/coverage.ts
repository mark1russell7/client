/** The answers of a sink to the routes of the coverage, the series, the exemplars and the retires, in the shape of the sink */

/** The answer of `GET /api/coverage` */
export const COVERAGE = [
  { service: "shop", signal: "spans", records: 40, keys: { "app.workspace.id": { count: 30, share: 0.75 }, trace_id: { count: 40, share: 1 } } },
  { service: "shop", signal: "metrics", records: 12, keys: { "app.workspace.id": { count: 0, share: 0 } } },
];

/** The answer of `GET /api/cardinality` */
export const CARDINALITY = [
  { service: "shop", metric: "http.server.request.duration", series: 240, points: 960 },
  { service: "payments", metric: "queue.depth", series: 2, points: 60 },
];

const floor = { service: "shop", signal: "spans", key: "app.workspace.id", share: 0.9 };
const broken = { floor, records: 40, share: 0.75, holds: false };
const silent = { floor: { service: "mail", signal: "logs", key: "trace_id", share: 0.5, better: "higher" }, records: 0, share: null, holds: false };
const budget = { metric: "http.server.request.duration", series: 200 };

/** The answer of `GET /api/coverage/floors` after a check with two breaks and one overrun */
export const COVERAGE_GATE = {
  floors: [floor, silent.floor],
  budgets: [budget],
  windowMs: 3_600_000,
  last: { atMs: 1_764_003_600_000, sinceMs: 1_764_000_000_000, readings: [broken, silent], breaks: [broken, silent], overruns: [{ ...CARDINALITY[0], budget }] },
};

/** The answer of `GET /api/exemplars` */
export const EXEMPLARS = {
  kind: "exemplars",
  series: [
    {
      labels: { __name__: "http_server_request_duration_bucket", service: "shop", le: "0.5" },
      exemplars: [
        { timeMs: 1_764_000_000_000, value: 0.412, traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331", attributes: { "http.route": "/cart" } },
        { timeMs: 1_764_000_000_500, value: null, traceId: "4bf92f3577b34da6a3ce929d0e0e4736", spanId: null, attributes: {} },
      ],
    },
  ],
  truncated: false,
};

/** The answer of `GET /api/trace-shape/retired` */
export const RETIRED = [{ service: "legacy-mail", atMs: 1_764_000_000_000, reason: "The new mail service replaced it" }];
