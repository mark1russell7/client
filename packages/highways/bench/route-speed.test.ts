/**
 * The speed gate of `highways.route` (`route-speed.ts`). It reads a clock, so only CI runs it. To run it on one computer,
 * set `CI=1`. A mutation run has changed code with counters in it, so the gate does not run there.
 *
 * The second test gives the gate a broken call, which routes the graph two times. Thus each run shows that the gate can fail.
 */

import { asRouter, strategyOfKey, type Graph, type Strategy } from "@mark1russell7/highways";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { boardOf } from "../src/families.js";
import { highwaysModule } from "../src/module.js";
import { LIMIT, routeGate, type Route, type RouteCase } from "./route-speed.js";

const KEY = "router/shared";
const PATH = ["highways", "route"];
const registry = createRegistry(highwaysModule);

/** The plain function of the library: the router of the key with its default options. */
function plainRouter(): (graph: Graph) => unknown {
  const found = strategyOfKey(KEY);
  if (!found.ok) throw new Error(`the library has no strategy ${KEY}`);
  const router = asRouter(found.strategy as Strategy<"router">);
  return (graph) => router.route(graph);
}

const plain = plainRouter();
const callOf = async (graph: Graph): Promise<unknown> => outputValue(await invokePath(PATH, { graph, strategy: KEY }, { registry }), PATH);

/** The boards of the gate. The small one has the largest share of the fixed cost of a call, and the other one has the cost of a larger graph. */
const BOARDS = [
  { name: "10 boxes", graph: boardOf("tiny-uniform", 1, {}).graph },
  { name: "40 boxes", graph: boardOf("small-clustered", 1, { nodes: 40 }).graph },
];
const casesOf = (call: (graph: Graph) => Promise<unknown>): RouteCase[] =>
  BOARDS.map(({ name, graph }) => ({ name, plain: (() => plain(graph)) satisfies Route, call: () => call(graph) }));

describe("the two arms of the gate", () => {
  it.each(BOARDS)("give the same routes for $name", async ({ graph }) => {
    expect(await callOf(graph)).toMatchObject(JSON.parse(JSON.stringify(plain(graph))) as object);
  });
});

describe.runIf(process.env["CI"] !== undefined && process.env["STRYKER_MUTATOR_WORKER"] === undefined)("the speed of highways.route", () => {
  it(`is at most ${String(LIMIT)} times the time of the plain function`, { timeout: 120_000 }, async () => {
    const { gate, verdict } = await routeGate(casesOf(callOf));
    expect(gate.outcome, `${gate.reason} ${verdict.reason} ${JSON.stringify(verdict.cases)}`).toBe("pass");
  });

  it("fails the gate when a call routes the graph two times", { timeout: 120_000 }, async () => {
    const twice = async (graph: Graph): Promise<unknown> => {
      await callOf(graph);
      return callOf(graph);
    };
    const { gate } = await routeGate(casesOf(twice));
    expect(gate.outcome).toBe("block");
    expect([...gate.blocks].sort()).toEqual(BOARDS.map(({ name }) => name));
  });
});
