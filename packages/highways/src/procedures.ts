/**
 * The hand-written procedures of `@procedures/highways`: `highways.route` and `highways.strategies`.
 * The home gives a router and a strategy as objects with methods. Here a strategy has its key, for
 * example `router/shared`, and the procedures find the strategy and run it.
 */

import { asRouter, checkOptions, isRoutedStep, keyOfStrategy, KEYED_STRATEGIES, listOptions, stepRouterStrategy, STEPS, strategyOfKey, type AnyStrategy, type Graph, type Step, type Strategy } from "@mark1russell7/highways";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const EFFECTS = { reads: [], writes: [] };
/** The strategy of a call that names none: the default router of the home. */
const DEFAULT_KEY = "router/shared";

const point = z.object({ x: z.number(), y: z.number() });
const end = z.looseObject({ node: z.string().describe("The id of the node."), port: z.string().optional().describe("The id of a port of the node.") });

/** The input of `highways.route`. */
const RouteInputSchema = z.object({
  graph: z
    .object({
      nodes: z
        .array(
          z.looseObject({
            id: z.string().describe("The id of the node."),
            box: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }).describe("The box of the node. The y axis points down."),
          }),
        )
        .describe("The nodes, each with its box and its ports."),
      edges: z
        .array(
          z.looseObject({
            id: z.string().describe("The id of the edge."),
            source: end.describe("The first end."),
            target: end.describe("The last end."),
            data: z.record(z.string(), z.unknown()).optional().describe("The data for the grouping rules. The edges with one value of the key collection share their ways."),
          }),
        )
        .describe("The edges."),
    })
    .describe("The graph."),
  strategy: z.string().default(DEFAULT_KEY).describe("The key of the strategy: its step, a slash and its name. The procedure highways.strategies gives the keys. The steps group, curve and room give no routes."),
  options: z.record(z.string(), z.unknown()).optional().describe("The options of the strategy. The procedure highways.strategies gives them."),
});

/** The output of `highways.route`. */
const RouteOutputSchema = z.looseObject({
  routes: z.array(z.looseObject({ edge: z.string().describe("The id of the edge."), points: z.array(point).describe("The points of the route, from the source to the target.") })).describe("The route of each edge."),
  levels: z.array(z.looseObject({})).optional().describe("The zoom levels, if the strategy gives them."),
  bundles: z.array(z.looseObject({})).optional().describe("The bundles: edges from one node that share one plug and one trunk."),
  runs: z.array(z.looseObject({})).optional().describe("The stretches of way that several routes share."),
});

/** This function gives the router of a key. A key with no strategy, or of a step with no routes, gives a `RangeError`. */
function routerOf(key: string): Strategy<"router"> {
  const found = strategyOfKey(key);
  if (!found.ok) throw new RangeError(found.reason);
  const { strategy } = found;
  if (strategy.step === "router") return strategy;
  if (isRoutedStep(strategy.step)) return stepRouterStrategy(strategy as Parameters<typeof stepRouterStrategy>[0]);
  throw new RangeError(`The strategies of the step ${strategy.step} give no routes.`);
}

const routeProcedure: AnyProcedure = createProcedure()
  .path(["highways", "route"])
  .input(RouteInputSchema)
  .output(RouteOutputSchema)
  .meta({ description: "Route the edges of a graph around its boxes with the strategy of a key", output: "json", effects: EFFECTS })
  .handler(async ({ graph, strategy, options }: z.infer<typeof RouteInputSchema>) => {
    const router = routerOf(strategy);
    const issues = checkOptions(router, options ?? {});
    if (issues.length > 0) throw new RangeError(issues.map(({ message }) => message).join(" "));
    return asRouter(router, options ?? {}).route(graph as unknown as Graph) as unknown as z.infer<typeof RouteOutputSchema>;
  })
  .build();

const step = z.enum(STEPS as unknown as [Step, ...Step[]]);

/** The input of `highways.strategies`. */
const StrategiesInputSchema = z.object({ step: step.optional().describe("Only the strategies of this step of the pipeline.") });

/** The output of `highways.strategies`. */
const StrategiesOutputSchema = z.object({
  strategies: z
    .array(
      z.object({
        key: z.string().describe("The key: the step, a slash and the name. Give it to highways.route."),
        step: step.describe("The step of the pipeline."),
        name: z.string().describe("The name of the strategy."),
        description: z.string().describe("What the strategy does."),
        routes: z.boolean().describe("True when highways.route takes the key."),
        options: z
          .array(z.object({ key: z.string().describe("The name of the option."), declaration: z.unknown().describe("The type, the range and the text of the option."), value: z.unknown().optional().describe("The default value.") }))
          .describe("The options of the strategy."),
      }),
    )
    .describe("The strategies, in the order of the registry of the library."),
});

const strategiesProcedure: AnyProcedure = createProcedure()
  .path(["highways", "strategies"])
  .input(StrategiesInputSchema)
  .output(StrategiesOutputSchema)
  .meta({ description: "List the strategies of the edge routing with their options and their default values", output: "json", effects: EFFECTS })
  .handler(async (filter: z.infer<typeof StrategiesInputSchema>) => {
    const steps = filter.step === undefined ? STEPS : [filter.step];
    // The type of the registry lets a step have no list. The registry of the library has a list for each step.
    const strategies = steps.flatMap((one) => KEYED_STRATEGIES[one] as readonly AnyStrategy[]);
    return {
      strategies: strategies.map((strategy) => ({
        key: keyOfStrategy(strategy),
        step: strategy.step,
        name: strategy.name,
        description: strategy.describe,
        routes: strategy.step === "router" || isRoutedStep(strategy.step),
        options: listOptions(strategy as Strategy).map(({ key, declaration, value }) => ({ key, declaration, value })),
      })),
    };
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [routeProcedure, strategiesProcedure];
