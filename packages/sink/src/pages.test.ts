/**
 * The tests of the pages of a read: `sink.logsPage` and `sink.tracesPage`. A small sink of the test holds its records in
 * memory, and it gives pages by the rule of the sink: the newest first, the start after a cursor, the count of all the
 * matches. The seeds of the property tests come from `rigor-generators`.
 *
 * - A caller that follows `next` reads each record one time, in the order of the sink, for each page size.
 * - A record that arrives between two pages moves no page.
 * - A bad cursor gets a `SinkInputError` before any request.
 * - A call gives one server span and one duration point, and no signal holds the text of the search or the cursor.
 * - Each fault gives the exact answer or a typed error.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue, tracingInterceptor } from "@procedures/client";
import { createHostFetch } from "@procedures/http";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sinkRequest, SinkAnswerError, SinkInputError } from "./api.js";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import type { SinkLogsPageOutput, SinkTracesPageOutput } from "./types.js";

/** One record of the small sink: its time in milliseconds and its row id */
interface Row {
  readonly timeMs: number;
  readonly id: number;
}

type PageRoute = "logsPage" | "tracesPage";
type Call = (name: string, input: object) => Promise<unknown>;

const TRACE = "0af7651916cd43dd8448eb211c80319c";

/** This function gives a log record as the sink sends it. */
const logOf = ({ timeMs, id }: Row) => ({
  timeMs,
  service: "shop",
  severity: 9,
  body: `record ${id}`,
  eventName: null,
  traceId: TRACE,
  spanId: "b7ad6b7169203331",
  attributes: { row: id },
});

/** This function gives a trace as the sink sends it. */
const traceOf = ({ timeMs, id }: Row) => ({
  traceId: id.toString(16).padStart(32, "0"),
  service: "shop",
  name: `GET /${id}`,
  startMs: timeMs,
  durationMs: 5,
  spans: 1,
  failed: 0,
  services: ["shop"],
});

/** This function sorts rows as the sink does: by the time, then by the id, the newest first. */
const newestFirst = (rows: readonly Row[]): Row[] => [...rows].sort((a, b) => b.timeMs - a.timeMs || b.id - a.id);

/** This function gives the ids of the rows in the order of the sink. */
const orderOf = (rows: readonly Row[]): number[] => newestFirst(rows).map((row) => row.id);

/** This function gives rows from a list of times. Many equal times make a page end between two records of one time. */
const rowsOf = (times: readonly number[]): Row[] => times.map((timeMs, index) => ({ timeMs, id: index + 1 }));

/** This function gives the body of a page of sorted rows. */
function bodyOf(name: PageRoute, page: readonly Row[], total: number, more: boolean): object {
  const last = page.at(-1);
  const next = last === undefined || !more ? null : name === "logsPage" ? `${last.timeMs}-0-${last.id}` : `${last.timeMs}-${last.id}`;
  return name === "logsPage" ? { logs: page.map(logOf), total, next } : { traces: page.map(traceOf), total, next };
}

/** This function answers a page as the sink does. */
function answerOf(rows: readonly Row[], url: URL): object {
  const cursor = url.searchParams.get("cursor")?.split("-").map(Number);
  const [time, id] = cursor === undefined ? [Infinity, Infinity] : [cursor[0] ?? 0, cursor.at(-1) ?? 0];
  const limit = Number(url.searchParams.get("limit") ?? "50");
  const rest = newestFirst(rows).filter((row) => row.timeMs < time || (row.timeMs === time && row.id < id));
  return bodyOf(url.pathname === "/api/logs/page" ? "logsPage" : "tracesPage", rest.slice(0, limit), rows.length, rest.length > limit);
}

/** This function gives a caller of the procedures on a fetch. */
const callerOf = (fetch: SinkFetch): Call => {
  const registry = createRegistry(createSinkModule({ fetch }));
  return async (name, input) => outputValue(await invokePath(["sink", name], input, { registry }), ["sink", name]);
};

/** This function gives the fetch of the small sink. The rows can grow between two pages. */
const fetchOf =
  (rows: readonly Row[]): SinkFetch =>
  async (url) => ({ status: 200, text: async () => JSON.stringify(answerOf(rows, new URL(url))) });

/** This function follows `next` to the last page, and it gives the ids of the records and the count of each page. */
async function readAll(call: Call, name: PageRoute, limit: number, afterPage: () => void = () => undefined): Promise<{ ids: number[]; totals: number[] }> {
  const ids: number[] = [];
  const totals: number[] = [];
  let cursor: string | null = null;
  do {
    const answer: unknown = await call(name, { limit, ...(cursor === null ? {} : { cursor }) });
    const page = answer as Partial<SinkLogsPageOutput & SinkTracesPageOutput> & { readonly total: number; readonly next: string | null };
    ids.push(...(page.logs ?? []).map((row) => Number(row.attributes["row"])), ...(page.traces ?? []).map((row) => Number.parseInt(row.traceId, 16)));
    totals.push(page.total);
    cursor = page.next;
    afterPage();
  } while (cursor !== null);
  return { ids, totals };
}

describe.each(["logsPage", "tracesPage"] as const)("the pages of sink.%s", (name) => {
  it("give each record one time, in the order of the sink, for each page size", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 9 }), { maxLength: 40 }), fc.integer({ min: 1, max: 12 }), async (times, limit) => {
        const rows = rowsOf(times);
        const { ids, totals } = await readAll(callerOf(fetchOf(rows)), name, limit);
        expect(ids).toEqual(orderOf(rows));
        expect(new Set(totals)).toEqual(new Set([rows.length]));
      }),
      { seed: seedOf(`sink ${name}: each record one time`), numRuns: 100 },
    );
  });

  it("do not move when a new record arrives between two pages", async () => {
    const rows = rowsOf([5, 5, 4, 3, 3, 2, 1]);
    const before = orderOf(rows);
    const { ids } = await readAll(callerOf(fetchOf(rows)), name, 2, () => rows.push({ timeMs: 9, id: rows.length + 1 }));
    expect(ids).toEqual(before);
  });

  it("read 50 000 records in 50 requests of 1000", async () => {
    const sorted = newestFirst(rowsOf(Array.from({ length: 50_000 }, (_, index) => 1_764_000_000_000 + Math.floor(index / 3))));
    const urls: URL[] = [];
    const fetch: SinkFetch = async (url) => {
      const start = urls.length * 1000;
      urls.push(new URL(url));
      return { status: 200, text: async () => JSON.stringify(bodyOf(name, sorted.slice(start, start + 1000), sorted.length, start + 1000 < sorted.length)) };
    };
    const { ids, totals } = await readAll(callerOf(fetch), name, 1000);
    expect(ids).toEqual(sorted.map((row) => row.id));
    expect(new Set(totals)).toEqual(new Set([50_000]));
    expect(urls).toHaveLength(50);
    const end = sorted[999] ?? { timeMs: 0, id: 0 };
    expect(urls[1]?.searchParams.get("cursor")).toBe(name === "logsPage" ? `${end.timeMs}-0-${end.id}` : `${end.timeMs}-${end.id}`);
  });

  it("refuse a cursor of another shape before any request", async () => {
    const good = name === "logsPage" ? /^\d{1,19}-[01]-\d{1,19}$/ : /^\d{1,19}-\d{1,19}$/;
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.stringMatching(/^[0-9-]{0,24}$/)), (cursor) => {
        const build = () => sinkRequest({ route: name, cursor });
        if (good.test(cursor)) expect(new URL(build().url).searchParams.get("cursor")).toBe(cursor);
        else expect(build).toThrow(SinkInputError);
      }),
      { seed: seedOf(`sink ${name}: cursor shape`), numRuns: 300 },
    );
    const fetch = vi.fn<SinkFetch>();
    await expect(callerOf(fetch)(name, { cursor: "page 2" })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the telemetry of the pages", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  beforeEach(async () => {
    await capture.reset();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  /** The input of each route. The test checks that no name and no attribute of a signal holds the number 7919. A measured time can hold it by chance. */
  const INPUTS = {
    logsPage: { text: "tenant-7919", cursor: "7919791979197919-0-7919" },
    tracesPage: { name: "tenant-7919", cursor: "7919791979197919-7919" },
  } as const;

  for (const name of ["logsPage", "tracesPage"] as const) {
    for (const status of [200, 400]) {
      it(`gives one server span and one duration point for sink.${name} with the answer ${status}`, async () => {
        const body = status === 200 ? { logs: [], traces: [], total: 0, next: null } : { problems: ["bad window"] };
        const registry = createRegistry(createSinkModule({ fetch: async () => ({ status, text: async () => JSON.stringify(body) }) }));
        const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
        const done = invokePath(["sink", name], INPUTS[name], { registry, interceptors }).then((result) => outputValue(result, ["sink", name]));
        if (status === 200) await done;
        else await expect(done).rejects.toThrow(/bad window/);

        const spans = (await capture.spans()).filter((span) => span.kind === SpanKind.SERVER && span.name === `sink.${name}`);
        expect(spans).toHaveLength(1);
        expect(spans[0]?.status.code === SpanStatusCode.ERROR).toBe(status === 400);
        const points = (await capture.metricPoints()).filter((point) => point.name === "rpc.server.call.duration" && point.attributes["rpc.method"] === `sink.${name}`);
        expect(points).toHaveLength(1);
        expect("error.type" in (points[0]?.attributes ?? {})).toBe(status === 400);
        expect(JSON.stringify([spans.map((span) => [span.name, span.attributes, span.status]), points.map((point) => [point.name, point.attributes])])).not.toContain("7919");
      });
    }
  }
});

describe("the pages under drawn faults", () => {
  const stops: (() => Promise<void>)[] = [];
  afterEach(async () => {
    for (const stop of stops.splice(0).reverse()) await stop();
  });

  it.each([1, 2])("give each record one time after retries, with the seed %i", async (seed) => {
    const rows = rowsOf([5, 5, 4, 3, 3, 2, 1, 1, 1]);
    const server: Server = createServer((req, res) => {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answerOf(rows, new URL(req.url ?? "/", "http://sink"))));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    stops.push(
      () =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    );
    const plan = faultPlan(
      {
        connections: 24,
        perConnection: 1,
        kinds: { delay: 1, cut: 2, reset: 2, split: 2, duplicate: 1, drop: 1 },
        within: { frame: 3 },
        ranges: { delayMs: [1, 20], delayForMs: [10, 50], stallMs: [1, 20], splitGapMs: [0, 5], reorderHoldMs: [5, 20] },
      },
      `sink-pages-${seed}`,
    );
    const proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const call = callerOf(createHostFetch({ allow: [`127.0.0.1:${proxy.port}`], publicHosts: false }));

    let failures = 0;
    /** This function calls again after each typed error. A repeat gives the same page, because the cursor is a place. */
    const retried: Call = async (name, input) => {
      for (let tries = 0; tries < 40; tries += 1) {
        try {
          return await call(name, { ...input, baseUrl: `http://127.0.0.1:${proxy.port}`, timeoutMs: 1_500 });
        } catch (error) {
          const typed = error instanceof SinkAnswerError || (error instanceof Error && /did not answer: (no answer in \d+ ms|the request failed)/.test(error.message));
          if (!typed) throw error;
          failures += 1;
        }
      }
      throw new Error("no answer after 40 calls");
    };
    for (let round = 0; round < 4; round += 1) {
      for (const name of ["logsPage", "tracesPage"] as const) expect((await readAll(retried, name, 2)).ids).toEqual(orderOf(rows));
    }
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 60_000);
});
