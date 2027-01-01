/**
 * The cases of the speed gate of `highways.route`: two boards, the plain function of the library and the call of the
 * procedure. The flip test has a call that routes the graph two times.
 */

import { asRouter, strategyOfKey, type Graph, type Strategy } from "@mark1russell7/highways";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { boardOf } from "../src/families.js";
import { highwaysModule } from "../src/module.js";
import type { RouteCase } from "./route-speed.js";

const KEY = "router/shared";
const PATH = ["highways", "route"];
const registry = createRegistry(highwaysModule);

/** This function gives the plain function of the library: the router of the key with its default options. */
function plainRouter(): (graph: Graph) => unknown {
  const found = strategyOfKey(KEY);
  if (!found.ok) throw new Error(`the library has no strategy ${KEY}`);
  const router = asRouter(found.strategy as Strategy<"router">);
  return (graph) => router.route(graph);
}

/** This function routes a graph with the plain function of the library. */
export const plainRoute = plainRouter();

/** This function routes a graph with a call of the procedure. */
export const callRoute = async (graph: Graph): Promise<unknown> => outputValue(await invokePath(PATH, { graph, strategy: KEY }, { registry }), PATH);

/** The boards of the gate. The small one has the largest share of the fixed cost of a call, and the other one has the cost of a larger graph. */
export const BOARDS: readonly { readonly name: string; readonly graph: Graph }[] = [
  { name: "10 boxes", graph: boardOf("tiny-uniform", 1, {}).graph },
  { name: "40 boxes", graph: boardOf("small-clustered", 1, { nodes: 40 }).graph },
];

/** This function gives the cases of the gate. Each call starts `route` `times` times: 1 is a usual run, and 2 is the flip test. */
export function routeCases(times = 1, route: (graph: Graph) => Promise<unknown> = callRoute): RouteCase[] {
  return BOARDS.map(({ name, graph }) => ({
    name,
    plain: () => plainRoute(graph),
    call: async () => {
      for (let i = 0; i < times; i += 1) await route(graph);
    },
  }));
}
