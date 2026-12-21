/**
 * The tests of the streaming runs of `@procedures/strategy-search`. The items of a stream give back
 * the record of the home: no row and no part of the record is lost. A property test compares the two
 * on generated spaces. Its seed comes from `rigor-generators`, so each run checks the same cases.
 */

import * as home from "@mark1russell7/strategy-search";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputItems, outputValue, pathToMethod } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { strategySearchModule } from "./module.js";

type Config = { readonly stages: Readonly<Record<string, { readonly option: string } | null>> };

/** The evaluation of the fixture. The option `o0` breaks the hard constraint `fast`. */
const measure = (config: Config): home.Measure => {
  const option = config.stages["order"]?.option ?? "o0";
  const place = Number(option.slice(1));
  return { breaks: place === 0 ? ["fast"] : [], values: { cost: place % 3, time: (7 - place) % 5 } };
};

/** The value of a choice of the fixture: each item gains one time. */
const value = (selection: home.Selection): number[] => [(selection["a"] ? 5 : 0) + (selection["b"] ? 3 : 0) + (selection["c"] ? 1 : 0)];

/** The two pure procedures that the sub-programs call. */
const fixtureManifest: ExportsManifest = {
  format: "procedures-exports/1",
  package: "fixture",
  version: "0.0.0",
  entry: ".",
  namespace: ["fixture"],
  $defs: {},
  procedures: [
    {
      name: "measure",
      path: ["fixture", "measure"],
      params: ["config"],
      input: { type: "object", properties: { config: { type: "object" } }, required: ["config"], additionalProperties: false },
      output: {
        type: "object",
        properties: { breaks: { type: "array", items: { type: "string" } }, values: { type: "object", additionalProperties: { type: "number" } } },
        required: ["breaks", "values"],
      },
      effects: { reads: [], writes: [] },
    },
    {
      name: "value",
      path: ["fixture", "value"],
      params: ["selection"],
      input: { type: "object", properties: { selection: { type: "object" } }, required: ["selection"], additionalProperties: false },
      output: { type: "array", items: { type: "number" } },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};

const registry = createRegistry(strategySearchModule, exportsModule(fixtureManifest, { measure, value }, { name: "fixture" }));

const items = async (name: string, input: unknown): Promise<any[]> => {
  const path = ["strategy", "search", name];
  const all: any[] = [];
  for await (const item of outputItems(await invokePath(path, input, { registry }))) all.push(item);
  return all;
};

/** The record that the items of a sweep or of a genetic search give back. */
const recordOfRows = (all: any[]): unknown => ({
  ...all.at(-1).run,
  rows: all.slice(0, -1).map((item) => item.row),
  configs: Object.fromEntries(all.slice(0, -1).map((item) => [item.row.config, item.config])),
});

/** The JSON form of a record, as a call gives it. */
const json = (record: unknown): unknown => JSON.parse(JSON.stringify(record));

/** A space with one stage of `count` options. */
const space = (count: number) => ({
  schema: "strategy-space/1" as const,
  engine: "fixture",
  version: "1",
  stages: [{ name: "order", options: Array.from({ length: count }, (_, place) => ({ id: `o${place}`, params: [] })) }],
});

const OBJECTIVES: readonly home.Objective[] = [
  { name: "cost", goal: "min" },
  { name: "time", goal: "min" },
];
const EVALUATE = { $proc: ["fixture", "measure"], input: { config: { $ref: "config" } }, $when: "$never" };
const VALUE = { $proc: ["fixture", "value"], input: { selection: { $ref: "selection" } }, $when: "$never" };
const ITEMS = [
  { id: "a", cost: 2 },
  { id: "b", cost: 2 },
  { id: "c", cost: 1 },
];

describe("the streaming runs", () => {
  it("gives a sweep as one item for each row, then the rest of the record", async () => {
    const enumerate = { mode: "grid", levels: 1 } as const;
    const all = await items("sweepStream", { space: space(4), options: { objectives: OBJECTIVES, evaluate: EVALUATE, enumerate } });
    const expected = home.sweep(space(4), { objectives: OBJECTIVES, evaluate: measure, enumerate });
    expect(all.map((item) => item.kind)).toEqual(["row", "row", "row", "row", "end"]);
    expect(all.at(-1).run.rows).toBeUndefined();
    expect(all.at(-1).run.configs).toBeUndefined();
    expect(recordOfRows(all)).toEqual(json(expected));
  });

  it("gives a genetic search in the same form, with the generation of each row", async () => {
    const options = { objectives: OBJECTIVES, seed: "stream", evaluations: 6, population: 4 };
    const all = await items("evolveStream", { space: space(6), options: { ...options, evaluate: EVALUATE } });
    const expected = home.evolve(space(6), { ...options, evaluate: measure });
    expect(all.at(-1).kind).toBe("end");
    expect(all[0].row.generation).toBe(0);
    expect(recordOfRows(all)).toEqual(json(expected));
  });

  it("gives a greedy choice as one item for each pick, then the rest of the record", async () => {
    const all = await items("greedyStream", { options: { items: ITEMS, budget: 4, value: VALUE } });
    const expected = home.greedy({ items: ITEMS, budget: 4, value });
    expect(all.map((item) => item.kind)).toEqual([...expected.picks.map(() => "pick"), "end"]);
    expect({ ...all.at(-1).run, picks: all.slice(0, -1).map((item) => item.pick) }).toEqual(json(expected));
  });

  it("gives only the last item for a choice with no money", async () => {
    const all = await items("greedyStream", { options: { items: ITEMS, budget: 0, value: VALUE } });
    expect(all.map((item) => item.kind)).toEqual(["end"]);
  });

  it("gives back the record of the home for generated spaces", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 9 }), fc.integer({ min: 0, max: 12 }), fc.nat(1000), async (count, n, seed) => {
        const enumerate = { mode: "sample", n, seed } as const;
        const all = await items("sweepStream", { space: space(count), options: { objectives: OBJECTIVES, evaluate: EVALUATE, enumerate } });
        const expected = home.sweep(space(count), { objectives: OBJECTIVES, evaluate: measure, enumerate });
        expect(all).toHaveLength(expected.rows.length + 1);
        expect(recordOfRows(all)).toEqual(json(expected));
      }),
      { seed: seedOf("strategy-search: sweepStream"), numRuns: 60 },
    );
  });

  it("takes a sub-program with no $when, as the run with one result does", async () => {
    const evaluate = { $proc: ["fixture", "measure"], input: { config: { $ref: "config" } } };
    const input = { space: space(3), options: { objectives: OBJECTIVES, evaluate, enumerate: { mode: "grid", levels: 1 } } };
    const one = await outputValue(await invokePath(["strategy", "search", "sweep"], input, { registry }));
    expect(recordOfRows(await items("sweepStream", input))).toEqual(one);
  });

  it("refuses the input that the run with one result refuses", async () => {
    await expect(items("sweepStream", { space: space(2), options: { objectives: OBJECTIVES, evaluate: (): number => 1, enumerate: { mode: "grid", levels: 1 } } })).rejects.toThrow();
    await expect(items("greedyStream", { options: { items: ITEMS, budget: -1, value: VALUE } })).rejects.toThrow();
  });

  it("declares a stream with an end and no effect, and the procedure that it calls", () => {
    for (const name of ["sweep", "evolve", "greedy"]) {
      const procedure = registry.get(["strategy", "search", `${name}Stream`]);
      expect(procedure?.metadata).toMatchObject({
        streaming: true,
        stream: { unbounded: false },
        effects: { reads: [], writes: [] },
        calls: [`strategy.search.${name}`],
      });
    }
  });
});

describe("the telemetry of a streaming run", () => {
  /** A name of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one client span for each stream, with the RPC attributes, the error status and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const method = pathToMethod(["strategy", "search", "sweepStream"]);
    const options = { objectives: OBJECTIVES, evaluate: EVALUATE, enumerate: { mode: "grid", levels: 1 }, evaluator: SECRET };
    let count = 0;
    for await (const _ of client.stream(method, { space: space(3), options })) count++;
    expect(count).toBe(4);
    await expect(async () => {
      for await (const _ of client.stream(method, { space: space(3), options: { ...options, objectives: [] } })) count++;
    }).rejects.toThrow();

    const spans = await capture.spans();
    const calls = spans.filter((span) => span.name === "strategy.search.sweepStream" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(2);
    for (const span of calls) expect(span.attributes["rpc.method"]).toBe("strategy.search.sweepStream");
    expect(calls.map((span) => span.status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
    for (const span of spans) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
