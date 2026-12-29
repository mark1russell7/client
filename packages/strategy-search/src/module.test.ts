/**
 * The tests of the generated procedures of `@procedures/strategy-search`. Each procedure gives the
 * value of the function of the home. The property tests compare the two on generated points. Their
 * seeds come from `rigor-generators`, so each run checks the same cases. A sweep takes its
 * evaluation as a sub-program: one call of a pure procedure. The telemetry test holds the span of a call.
 */

import * as home from "@mark1russell7/strategy-search";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { strategySearchManifest, strategySearchModule } from "./module.js";

/** The cost of each option of the fixture space. */
const COST: Readonly<Record<string, number>> = { asc: 1, desc: 2, none: 3 };
/** The time of each option of the fixture space. The option `none` breaks the hard constraint `fast`. */
const TIME: Readonly<Record<string, number>> = { asc: 3, desc: 1, none: 9 };

/** The evaluation of the fixture: a pure function of a config. */
const measure = (config: { readonly stages: Readonly<Record<string, { readonly option: string } | null>> }): home.Measure => {
  const option = config.stages["order"]?.option ?? "none";
  return { breaks: option === "none" ? ["fast"] : [], values: { cost: COST[option] ?? 0, time: TIME[option] ?? 0 } };
};

/** The cell of a halving of the fixture: a pure function of the candidate and the input. A shorter id has a smaller loss. */
const lossOf = (id: string, input: number): home.HalvingCell => ({ loss: id.length + input / 10, hash: `${id}-${input}` });

/** A manifest with two pure procedures. A sub-program of a sweep calls `fixture.measure`, and one of a halving calls `fixture.cell`. */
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
      name: "cell",
      path: ["fixture", "cell"],
      params: ["id", "input"],
      input: { type: "object", properties: { id: { type: "string" }, input: { type: "number" } }, required: ["id", "input"], additionalProperties: false },
      output: { type: "object", properties: { loss: { type: "number" }, hash: { type: "string" } }, required: ["loss", "hash"] },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};

const registry = createRegistry(strategySearchModule, exportsModule(fixtureManifest, { measure, cell: lossOf }, { name: "fixture" }));
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["strategy", "search", name], input, { registry }), ["strategy", "search", name])) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`strategy-search: ${name}`), numRuns: 100 });

/** A space with one stage of three options. */
const SPACE = {
  schema: "strategy-space/1",
  engine: "fixture",
  version: "1",
  stages: [{ name: "order", options: [{ id: "asc", params: [] }, { id: "desc", params: [] }, { id: "none", params: [] }] }],
} as const;

const OBJECTIVES: readonly home.Objective[] = [
  { name: "cost", goal: "min" },
  { name: "time", goal: "min" },
];

describe("the generated procedures of @mark1russell7/strategy-search", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("dominates", { a: [1, 1], b: [2, 2], goals: ["min", "min"] })).toBe(true);
    expect(await call("dominates", { a: [1, 3], b: [2, 2], goals: ["min", "min"] })).toBe(home.dominates([1, 3], [2, 2], ["min", "min"]));
    expect(await call("paretoRanks", { points: [[1, 3], [2, 2], [3, 3], [3, 1]], goals: ["min", "min"] })).toEqual(
      home.paretoRanks([[1, 3], [2, 2], [3, 3], [3, 1]], ["min", "min"]),
    );
    expect(await call("isRead", { point: [1, 2] })).toBe(true);
    expect(await call("objectiveProblems", { objectives: [] })).toEqual(home.objectiveProblems([]));
    expect(await call("objectiveProblems", { objectives: OBJECTIVES })).toEqual([]);
  });

  it("gives the same Pareto ranks and dominance as the home for generated points", async () => {
    const goals = fc.array(fc.constantFrom<home.Goal>("min", "max"), { minLength: 1, maxLength: 3 });
    const case_ = goals.chain((g) =>
      fc.record({ goals: fc.constant(g), points: fc.array(fc.array(fc.integer({ min: -5, max: 5 }), { minLength: g.length, maxLength: g.length }), { maxLength: 12 }) }),
    );
    await fc.assert(
      fc.asyncProperty(case_, async ({ goals: g, points }) => {
        expect(await call("paretoRanks", { points, goals: g })).toEqual(home.paretoRanks(points, g));
        if (points.length >= 2) expect(await call("dominates", { a: points[0], b: points[1], goals: g })).toBe(home.dominates(points[0]!, points[1]!, g));
      }),
      params("pareto"),
    );
  });

  it("runs a sweep whose evaluation is a sub-program, with the record of the home", async () => {
    const evaluate = { $proc: ["fixture", "measure"], input: { config: { $ref: "config" } }, $when: "$never" };
    const enumerate = { mode: "grid", levels: 1 } as const;
    const run = await call<home.SweepRun>("sweep", { space: SPACE, options: { objectives: OBJECTIVES, evaluate, enumerate, evaluator: "fixture@1" } });
    const expected = home.sweep(SPACE, { objectives: OBJECTIVES, evaluate: measure, enumerate, evaluator: "fixture@1" });
    expect(run).toEqual(JSON.parse(JSON.stringify(expected)));
    expect(run.counts).toEqual({ feasible: 2, breaks: 1, unread: 0, front: 2 });
    const front = await call<home.FrontEntry[]>("frontOf", { run });
    expect(front.map((entry) => entry.config.stages["order"]?.option).sort()).toEqual(["asc", "desc"]);
  });

  it("grows a tree of attempts, with the value of the home at each step", async () => {
    const choice = { strategy: "asc", seed: 7 };
    const started = home.startAttempt([], choice);
    expect(await call("startAttempt", { attempts: [], choice })).toEqual(started);
    const first = started[0]!.id;
    const result = { state: "s1", values: { cost: 1 } };
    const ended = home.endAttempt(started, first, result);
    expect(await call("endAttempt", { attempts: started, id: first, result })).toEqual(ended);
    const forked = home.forkAttempt(ended, first, { strategy: "desc" });
    expect(await call("forkAttempt", { attempts: ended, parent: first, choice: { strategy: "desc" } })).toEqual(forked);
    const last = forked[1]!.id;
    expect((await call<home.Attempt[]>("attemptPath", { attempts: forked, id: last })).map(({ id }) => id)).toEqual([first, last]);
    expect((await call<home.Attempt[]>("attemptLeaves", { attempts: forked })).map(({ id }) => id)).toEqual([last]);
    expect(await call("attemptProblems", { attempts: forked })).toEqual([]);
    // A fork before its parent is a problem
    const turned = [...forked].reverse();
    expect(home.attemptProblems(turned)).not.toEqual([]);
    expect(await call("attemptProblems", { attempts: turned })).toEqual(home.attemptProblems(turned));
    // An open attempt has no last state to continue from
    await expect(call("forkAttempt", { attempts: started, parent: first, choice })).rejects.toThrow();
  });

  it("plans the rungs of a halving and ranks its cells, with the values of the home", async () => {
    const schedule = { rungs: [1, 2, 4], eta: 2, keep: 1 };
    expect(await call("halvingProblems", { arg0: schedule, inputs: 4 })).toEqual([]);
    expect(await call("halvingProblems", { arg0: schedule, inputs: 3 })).toEqual(home.halvingProblems(schedule, 3));
    expect(home.halvingProblems(schedule, 3)).not.toEqual([]);
    expect(await call("liveCounts", { n: 8, arg1: schedule })).toEqual(home.liveCounts(8, schedule));
    expect(await call("survivalBound", { n: 8, schedule, gap: 3 })).toBe(home.survivalBound(8, schedule, 3));
    const rows = [{ id: "a", cells: [{ loss: 2, hash: "x" }] }, { id: "b", cells: [{ loss: 1, hash: "y" }] }, { id: "c", cells: [{ loss: 1, hash: "y" }] }];
    expect(await call("rankCells", { rows })).toEqual(home.rankCells(rows));
    // Each cell is a sub-program that gets the id of the candidate and the index of the input
    const cell = { $proc: ["fixture", "cell"], input: { id: { $ref: "id" }, input: { $ref: "input" } }, $when: "$never" };
    const run = await call<home.HalvingRun>("halve", { arg0: { ids: ["aaa", "b", "cc"], cell, schedule } });
    expect(run).toEqual(home.halve({ ids: ["aaa", "b", "cc"], cell: lossOf, schedule }));
    expect(run.live.map(({ id }) => id)).toEqual(["b"]);
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("dominates", { a: [1], b: ["2"], goals: ["min"] })).rejects.toThrow();
    await expect(call("paretoRanks", { points: [[1]], goals: ["least"] })).rejects.toThrow();
    await expect(call("sweep", { space: SPACE, options: { objectives: OBJECTIVES, evaluate: (): number => 1, enumerate: { mode: "grid", levels: 1 } } })).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the home, and no exemption", () => {
    const names = strategySearchManifest.procedures.map((procedure) => procedure.name).sort();
    expect(names).toEqual(
      [
        "attemptLeaves",
        "attemptPath",
        "attemptProblems",
        "crowdingDistances",
        "dominates",
        "endAttempt",
        "evolve",
        "evolveProblems",
        "forkAttempt",
        "frontOf",
        "greedy",
        "greedyProblems",
        "halve",
        "halvingProblems",
        "isRead",
        "liveCounts",
        "objectiveProblems",
        "paretoRanks",
        "rankCells",
        "startAttempt",
        "survivalBound",
        "sweep",
      ],
    );
    for (const procedure of strategySearchManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    expect(strategySearchManifest.exempt).toEqual([]);
  });

  it("gives the crowding distances, with the string Infinity for each end of an objective", async () => {
    const points = [[1, 9], [2, 7], [4, 4], [7, 2]];
    const distances = home.crowdingDistances(points);
    expect(await call("crowdingDistances", { points })).toEqual(distances.map((distance) => (Number.isFinite(distance) ? distance : String(distance))));
    expect(distances).toContain(Infinity);
  });
});

describe("the telemetry of a call", () => {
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

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["strategy", "search", "objectiveProblems"]), { objectives: [{ name: SECRET, goal: "min" }] });
    expect(out).toEqual([]);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === "strategy.search.objectiveProblems" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("strategy.search.objectiveProblems");
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
