/**
 * The tests of `sink.traceShape`: the read of `GET /api/trace-shape`.
 *
 * - The procedure sends the window, the service and the limit, and it gives the answer of the sink unchanged.
 * - Each required field of the answer is necessary: an answer with no such field, or with another type, is refused.
 * - The two fields of a newer sink are optional, but a wrong type in them is refused too.
 */

import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { readSinkAnswer, SinkAnswerError } from "./api.js";
import type { SinkFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import type { SinkTraceShapeOutput } from "./types.js";

const count = fc.record({ count: fc.nat(), share: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }).map((share) => share + 0) });
const row = fc.record(
  {
    service: fc.string({ minLength: 1, maxLength: 12 }),
    spans: fc.nat(),
    traces: fc.nat(),
    spansPerTrace: fc.record({ p50: fc.nat(), p90: fc.nat() }),
    deep: count,
    crossService: count,
    orphans: count,
    conventions: count,
    secrets: fc.nat(),
    linked: count,
    danglingLinks: count,
  },
  { requiredKeys: ["service", "spans", "traces", "spansPerTrace", "deep", "crossService", "orphans", "conventions", "secrets"] },
);
const answer: fc.Arbitrary<SinkTraceShapeOutput> = fc.record({ traces: fc.nat(), crossService: fc.nat(), services: fc.array(row, { minLength: 1, maxLength: 4 }) });

/** The answer of a sink with one service */
const ONE = {
  traces: 12,
  crossService: 5,
  services: [
    {
      service: "shop",
      spans: 40,
      traces: 10,
      spansPerTrace: { p50: 4, p90: 7.5 },
      deep: { count: 9, share: 0.9 },
      crossService: { count: 5, share: 0.5 },
      orphans: { count: 2, share: 0.05 },
      conventions: { count: 30, share: 0.75 },
      secrets: 0,
    },
  ],
};

/** This function gives the path of each field of a value: `["services", "0", "deep", "count"]`. */
function pathsOf(value: unknown, at: readonly string[] = []): string[][] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, part]) => [[...at, key], ...pathsOf(part, [...at, key])]);
}

/** This function gives a copy of the answer with a changed field: `undefined` removes the field. */
function withField(path: readonly string[], value: unknown): string {
  const copy = JSON.parse(JSON.stringify(ONE)) as Record<string, unknown>;
  const parent = path.slice(0, -1).reduce<Record<string, unknown>>((part, key) => part[key] as Record<string, unknown>, copy);
  parent[path.at(-1)!] = value;
  return JSON.stringify(copy);
}

const FIELDS = pathsOf(ONE).filter((path) => path.join(".") !== "services.0");

describe("the answer of the shape of the traces", () => {
  it("gives each good answer unchanged, with and without the fields of a newer sink", () => {
    fc.assert(
      fc.property(answer, (body) => {
        expect(readSinkAnswer("traceShape", 200, JSON.stringify(body))).toEqual(body);
      }),
      { seed: seedOf("sink trace-shape: answer round trip"), numRuns: 200 },
    );
  });

  it("names each field of the route", () => {
    expect(FIELDS.map((path) => path.join("."))).toEqual(expect.arrayContaining(["traces", "crossService", "services", "services.0.orphans.share", "services.0.spansPerTrace.p90", "services.0.secrets"]));
    expect(FIELDS).toHaveLength(22);
  });

  it.each(FIELDS.map((path) => [path.join("."), path] as const))("refuses an answer with no %s, or with another type in it", (_, path) => {
    expect(() => readSinkAnswer("traceShape", 200, withField(path, undefined))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShape", 200, withField(path, null))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShape", 200, withField(path, true))).toThrow(SinkAnswerError);
  });

  it.each(["linked", "danglingLinks"])("refuses a wrong type in the optional field %s", (key) => {
    expect(() => readSinkAnswer("traceShape", 200, withField(["services", "0", key], 3))).toThrow(SinkAnswerError);
    expect(() => readSinkAnswer("traceShape", 200, withField(["services", "0", key], { count: 1 }))).toThrow(SinkAnswerError);
  });
});

describe("the procedure sink.traceShape", () => {
  it("sends the window, the service and the limit, and gives the answer of the sink", async () => {
    const urls: string[] = [];
    const fetch: SinkFetch = async (url) => {
      urls.push(url);
      return { status: 200, text: async () => JSON.stringify(ONE) };
    };
    const path = ["sink", "traceShape"];
    const result = await invokePath(path, { since: 5, until: 9, service: "shop", limit: 20 }, { registry: createRegistry(createSinkModule({ fetch })) });
    expect(await outputValue(result, path)).toEqual(ONE);
    expect(urls).toHaveLength(1);
    const url = new URL(urls[0]!);
    expect(url.pathname).toBe("/api/trace-shape");
    expect(Object.fromEntries(url.searchParams)).toEqual({ since: "5", until: "9", service: "shop", limit: "20" });
  });
});
