/**
 * The telemetry of the search of a catalog (direction 40, the tool surface). Each search gives the
 * span `catalog.search` and a point of the histogram `catalog.search.duration`. The count of the
 * points gives the rate, and the points with `error.type` give the errors. The capture of
 * rigor-testkit holds the SDK of the test.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { defineProcedure } from "./define.js";
import { searchProceduresProcedure, type ProcedureSearchOutput } from "./define-procedure.js";
import { ProcedureRegistry } from "./registry.js";
import { SEARCH_TELEMETRY, searchDocuments, type SearchDocument } from "./search.js";
import type { ProcedureContext, ProcedurePath } from "./types.js";

const capture = captureTelemetry();
let unregister: (() => void) | undefined;

beforeAll(() => {
  unregister = capture.register();
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  unregister?.();
  await capture.shutdown();
});

const registry = new ProcedureRegistry();
const add = (path: ProcedurePath, description: string): void => {
  registry.register(defineProcedure({ path, input: z.object({}), output: z.unknown(), metadata: { description }, handler: async () => null }));
};
add(["statistics", "median"], "The median of the values");
add(["statistics", "wilson"], "The Wilson interval of a proportion");
add(["admin", "median"], "The median of the admin values");

const search = (query: string): Promise<ProcedureSearchOutput> =>
  searchProceduresProcedure.handler!({ query }, { registry } as unknown as ProcedureContext) as Promise<ProcedureSearchOutput>;

const searchSpans = async () => (await capture.spans()).filter((span) => span.name === SEARCH_TELEMETRY.span);

describe("the telemetry of a search", () => {
  it("gives one internal span for each call of procedure.search, with the counts of the search", async () => {
    const result = await search("median values");
    const spans = await searchSpans();
    expect(spans).toHaveLength(1);
    const [span] = spans;
    expect(span!.kind).toBe(SpanKind.INTERNAL);
    expect(span!.status.code).not.toBe(SpanStatusCode.ERROR);
    expect(span!.attributes).toMatchObject({
      [SEARCH_TELEMETRY.documents]: 3,
      [SEARCH_TELEMETRY.words]: 2,
      [SEARCH_TELEMETRY.matched]: result.matched,
      [SEARCH_TELEMETRY.hits]: result.hits.length,
    });
    expect(result.hits.length).toBeGreaterThan(0);
  });

  it("gives a span for each search, also for a search with no hit", async () => {
    await search("median");
    searchDocuments([], "anything");
    searchDocuments([{ name: "a.b" }], "the of");
    const spans = await searchSpans();
    expect(spans).toHaveLength(3);
    expect(spans.map((span) => span.attributes[SEARCH_TELEMETRY.hits])).toEqual([2, 0, 0]);
  });

  it("records the duration of each search, with no attribute of the query", async () => {
    await search("median");
    await search("wilson");
    const points = (await capture.metricPoints()).filter((point) => point.name === SEARCH_TELEMETRY.duration);
    // The two searches have the same attributes, so the histogram gives one point
    expect(points.map((point) => point.attributes)).toEqual([{}]);
  });

  it("gives a search that fails the status of an error, and its point the error type", async () => {
    const broken: SearchDocument = { name: "broken", words: [42 as unknown as string] };
    expect(() => searchDocuments([broken], "broken")).toThrow(TypeError);
    const spans = await searchSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]!.status.code).toBe(SpanStatusCode.ERROR);
    expect(spans[0]!.attributes["error.type"]).toBe("TypeError");
    const points = (await capture.metricPoints()).filter((point) => point.name === SEARCH_TELEMETRY.duration);
    expect(points.map((point) => point.attributes)).toContainEqual({ "error.type": "TypeError" });
  });
});
