/**
 * The run of a strategy from its key and JSON options. The library gives a strategy as an object with the method `run`,
 * and an option of a strategy can take a second strategy. Here each of them is a key.
 */

import {
  asRouter,
  checkOptions,
  curveSpace,
  nearestSide,
  SIDE_NORMAL,
  stepRouterStrategy,
  strategyOfKey,
  wholeBoard,
  type AnyOption,
  type AnyStrategy,
  type Box,
  type CurveSegment,
  type Graph,
  type Point,
  type Result,
  type Router,
  type Step,
  type Strategy,
} from "@mark1russell7/highways";
import { graphFault } from "./graph-faults.js";
import { refusal } from "./schemas.js";

/** The options of a strategy as JSON. */
export type JsonOptions = Readonly<Record<string, unknown>>;

/** The curve of one route. */
export interface EdgeCurve {
  readonly edge: string;
  readonly segments: readonly CurveSegment[];
}

/** The result of `highways.route`: the result of the library, and the parts that some steps add. */
export interface RouteOutput extends Result {
  /** The graph with its boxes after the call, from a strategy of the step `whole` or `room`. */
  readonly board?: Graph;
  /** The curve of each route, from a strategy of the step `curve`. */
  readonly curves?: readonly EdgeCurve[];
}

/** The strategy that gives the routes for a step with no routes of its own, and its option for the strategy. */
const CARRIERS: Partial<Record<Step, { readonly key: string; readonly option?: string; readonly optionsKey?: string }>> = {
  group: { key: "router/sections", option: "group", optionsKey: "groupOptions" },
  room: { key: "whole/pipeline", option: "room", optionsKey: "roomOptions" },
  curve: { key: "router/corners" },
};

/** This function gives the key of the strategy that gives the routes for a step, or `undefined` when the strategies of the step give them. */
export const carrierOf = (step: Step): string | undefined => CARRIERS[step]?.key;

/** This function finds the strategy of a key. An unknown key, or a key of a step other than `step`, gives the error of the field. */
function strategyAt(key: unknown, field: string, step?: Step): AnyStrategy {
  if (typeof key !== "string") throw refusal("route", field, "The value is the key of a strategy, a text.");
  const found = strategyOfKey(key);
  if (!found.ok) throw refusal("route", field, "The library has no strategy with this key. The procedure highways.strategies gives the keys.");
  if (step !== undefined && found.strategy.step !== step) throw refusal("route", field, `The strategy is not of the step ${step}.`);
  return found.strategy;
}

/** This function checks the options of a strategy, and puts the strategy in place of each key in them. */
function optionsAt(strategy: AnyStrategy, given: JsonOptions, field: string): Record<string, unknown> {
  const schema = strategy.schema as Readonly<Record<string, AnyOption>>;
  const options: Record<string, unknown> = { ...given };
  for (const [key, declaration] of Object.entries(schema)) {
    if (declaration.type !== "strategy") continue;
    if (Object.hasOwn(given, key)) options[key] = strategyAt(given[key], `${field}.${key}`, declaration.step as Step);
    // The options of the member belong to the named strategy, or to the default one
    const member = (options[key] ?? (strategy.defaults as JsonOptions)[key]) as AnyStrategy | undefined;
    const optionsKey = declaration.optionsKey as string;
    const own = given[optionsKey];
    if (member !== undefined && typeof own === "object" && own !== null) options[optionsKey] = optionsAt(member, own as JsonOptions, `${field}.${optionsKey}`);
  }
  const [issue] = checkOptions(strategy as Strategy, options);
  if (issue === undefined) return options;
  // The library names the refused value of an option with a list of values, and that value can be any text
  const { values } = (schema[issue.key] ?? {}) as { readonly values?: readonly unknown[] };
  throw refusal("route", `${field}.${issue.key}`, issue.problem === "value" ? `The option "${issue.key}" takes ${values!.join(", ")}.` : issue.message);
}

/** This function gives the outward normal of the side of a box that has the end of a route. */
const normalAt = (box: Box, end: Point): Point => SIDE_NORMAL[nearestSide(box, end)];

/** This function draws the curve of each route around the boxes of the graph. */
function curvesOf(graph: Graph, result: Result, strategy: Strategy<"curve">, options: object): EdgeCurve[] {
  const boxes = new Map(graph.nodes.map(({ id, box }) => [id, box]));
  const edges = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const space = curveSpace([...boxes.values()]);
  return result.routes.map(({ edge, points }) => {
    // The router gives a route with two or more points, for an edge of the graph between two boxes of the graph
    const { source, target } = edges.get(edge)!;
    const ends = { startNormal: normalAt(boxes.get(source.node)!, points[0]!), endNormal: normalAt(boxes.get(target.node)!, points.at(-1)!) };
    return { edge, segments: strategy.run({ points, space, ...ends }, options) };
  });
}

/** This function routes a graph. A graph that the library refuses gives a `VALIDATION_ERROR` with the path of the field. */
function routed(router: Pick<Router, "route">, graph: Graph): Result {
  try {
    return router.route(graph);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    const { field, reason } = graphFault(graph);
    throw refusal("route", field, reason);
  }
}

/** A strategy that is ready to route a graph. */
export interface ReadyRoute {
  /** The key of the strategy. */
  readonly key: string;
  /** This method routes the edges of the graph. */
  route(graph: Graph): RouteOutput;
}

/**
 * This function makes a route from the key of a strategy and its options. A key or an option that the library does not
 * have gives a `VALIDATION_ERROR` with the path of the field.
 */
export function readyRoute(key: string, given: JsonOptions = {}): ReadyRoute {
  const strategy = strategyAt(key, "strategy");
  const options = optionsAt(strategy, given, "options");
  const { step } = strategy;
  const carrier = CARRIERS[step];
  const runner = carrier === undefined ? strategy : strategyAt(carrier.key, "strategy");
  const router = asRouter(
    runner.step === "router" ? (runner as Strategy<"router">) : stepRouterStrategy(runner as Parameters<typeof stepRouterStrategy>[0]),
    carrier === undefined ? options : carrier.option === undefined ? {} : { [carrier.option]: strategy, [carrier.optionsKey!]: options },
  );
  return {
    key,
    route: (graph) => {
      const result = routed(router, graph);
      const board = wholeBoard(result);
      return {
        ...result,
        ...(board === undefined ? {} : { board }),
        ...(step === "curve" ? { curves: curvesOf(graph, result, strategy as Strategy<"curve">, options) } : {}),
      };
    },
  };
}
