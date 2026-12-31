/**
 * The hand-written procedures of `@procedures/highways`: `highways.route`, `highways.strategies`, `highways.families` and
 * `highways.board`. The library gives a router, a strategy and a family as objects with methods. Here each of them has
 * a key or a name, and the procedures find the object and run it.
 */

import { keyOfStrategy, KEYED_STRATEGIES, listOptions, STEPS, type AnyOption, type AnyStrategy, type Graph, type HighwaysBoard, type Step, type Strategy } from "@mark1russell7/highways";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";
import { boardOf, familyRecords, type Dims } from "./families.js";
import { carrierOf, readyRoute, type JsonOptions, type RouteOutput } from "./route.js";
import { extended, list, object, ref, schemaOf } from "./schemas.js";
import { HIGHWAYS_ATTRIBUTES as ATTRIBUTES, telemetry } from "./telemetry.js";

const EFFECTS = { reads: [], writes: [] };
/** The strategy of a call that names none: the default router of the home. */
const DEFAULT_KEY = "router/shared";

/** The input of `highways.route`. */
interface RouteInput {
  readonly graph: Graph;
  readonly strategy: string;
  readonly options?: JsonOptions;
}

const routeInput = schemaOf<RouteInput>(
  object(
    {
      graph: { ...ref("Graph"), description: "The graph: the boxes, and the edges between them. The y axis points down." },
      strategy: { type: "string", default: DEFAULT_KEY, description: "The key of the strategy: its step, a slash and its name. The procedure highways.strategies gives the keys." },
      options: { type: "object", additionalProperties: {}, description: "The options of the strategy. The procedure highways.strategies gives them. An option that takes a strategy takes its key." },
    },
    ["strategy", "options"],
  ),
);

const routeOutput = schemaOf<RouteOutput>(
  extended("Result", {
    board: { ...ref("Graph"), description: "The graph with its boxes after the call. A strategy of the step whole or room gives it, because it can move the boxes. The routes are on this board." },
    curves: list(object({ edge: { type: "string", description: "The id of the edge." }, segments: list(ref("CurveSegment"), "The segments of the curve.") }), "The curve of each route, from a strategy of the step curve."),
  }),
);

const routeProcedure: AnyProcedure = createProcedure()
  .path(["highways", "route"])
  .input(routeInput)
  .output(routeOutput)
  .meta({ description: "Route the edges of a graph around its boxes with the strategy of a key", output: "json", effects: EFFECTS })
  .handler(({ graph, strategy, options }: RouteInput) =>
    telemetry.observed("highways.route", (note) => {
      note({ [ATTRIBUTES.boxes]: graph.nodes.length, [ATTRIBUTES.edges]: graph.edges.length });
      const ready = readyRoute(strategy, options);
      note({ [ATTRIBUTES.strategy]: ready.key });
      const result = ready.route(graph);
      note({ [ATTRIBUTES.routes]: result.routes.length });
      return result;
    }),
  )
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
        carrier: z.string().optional().describe("The key of the strategy that gives the routes for this one in highways.route. It is absent when the strategy gives the routes."),
        maxNodes: z.number().optional().describe("The largest count of boxes that the benchmark of the library gives to the strategy."),
        options: z
          .array(
            z.object({
              key: z.string().describe("The name of the option."),
              declaration: z.unknown().describe("The type, the range and the text of the option."),
              value: z.unknown().optional().describe("The default value. The default of an option that takes a strategy is its key."),
            }),
          )
          .describe("The options of the strategy."),
      }),
    )
    .describe("The strategies, in the order of the registry of the library."),
});

/** This function gives the default of an option as data: the key of a strategy, and the named value of the declaration for a function. */
function defaultOf(declaration: AnyOption, value: unknown): unknown {
  if (typeof value === "function") return "default" in declaration ? declaration.default : undefined;
  return declaration.type === "strategy" && value !== undefined ? keyOfStrategy(value as AnyStrategy) : value;
}

/** This function gives the record of a strategy: its fields that are data. */
function strategyRecord(strategy: AnyStrategy): z.infer<typeof StrategiesOutputSchema>["strategies"][number] {
  const carrier = carrierOf(strategy.step);
  return {
    key: keyOfStrategy(strategy),
    step: strategy.step,
    name: strategy.name,
    description: strategy.describe,
    ...(carrier === undefined ? {} : { carrier }),
    ...(strategy.maxNodes === undefined ? {} : { maxNodes: strategy.maxNodes }),
    options: listOptions(strategy as Strategy).map(({ key, declaration, value }) => ({
      key,
      declaration,
      value: defaultOf(declaration, value),
    })),
  };
}

const strategiesProcedure: AnyProcedure = createProcedure()
  .path(["highways", "strategies"])
  .input(StrategiesInputSchema)
  .output(StrategiesOutputSchema)
  .meta({ description: "List the strategies of the edge routing with their options and their default values", output: "json", effects: EFFECTS })
  .handler((filter: z.infer<typeof StrategiesInputSchema>) =>
    telemetry.observed("highways.strategies", () => {
      const steps = filter.step === undefined ? STEPS : [filter.step];
      // The type of the registry lets a step have no list. The registry of the library has a list for each step.
      return { strategies: steps.flatMap((one) => KEYED_STRATEGIES[one] as readonly AnyStrategy[]).map(strategyRecord) };
    }),
  )
  .build();

const text = (description: string): { type: string; description: string } => ({ type: "string", description });

const familiesProcedure: AnyProcedure = createProcedure()
  .path(["highways", "families"])
  .input(z.object({}))
  .output(
    schemaOf<{ families: object[] }>(
      object({
        families: list(
          object({
            name: text("The name of the family. Give it to highways.board."),
            version: { type: "number", description: "The version of the family." },
            owner: text("The engine that owns the family."),
            meaning: text("The meaning of the family."),
            seeding: text("The rule that gives the random numbers from the seed and the dimensions."),
            crossEngine: { enum: ["exact", "libm-dependent"], description: "Whether each JavaScript engine gives the same board." },
            dimensions: list(ref("CorpusDimension"), "The dimensions of the family, with their ranges and their defaults."),
          }),
          "The families, in the order of the library.",
        ),
      }),
    ),
  )
  .meta({ description: "List the families of generated boards with their dimensions", output: "json", effects: EFFECTS })
  .handler(() => telemetry.observed("highways.families", () => ({ families: familyRecords() })))
  .build();

/** The input of `highways.board`. */
interface BoardInput {
  readonly family: string;
  readonly seed: number;
  readonly dims?: Dims;
}

const boardProcedure: AnyProcedure = createProcedure()
  .path(["highways", "board"])
  .input(
    schemaOf<BoardInput>(
      object(
        {
          family: text("The name of the family. The procedure highways.families gives the names."),
          seed: { type: "integer", default: 1, description: "The seed of the board. One seed gives one board." },
          dims: { type: "object", additionalProperties: { type: ["string", "number", "boolean"] }, description: "The values of the dimensions of the family. A missing dimension has its default." },
        },
        ["seed", "dims"],
      ),
    ),
  )
  .output(
    schemaOf<HighwaysBoard>(
      object(
        {
          graph: { ...ref("Graph"), description: "The graph. Give it to highways.route." },
          generator: { ...ref("LayoutGenerator"), description: "The record of the family, its version, its values and its seed." },
          obstacles: list({ type: "string" }, "The ids of the boxes that are obstacles: boxes with no edge."),
        },
        ["obstacles"],
      ),
    ),
  )
  .meta({ description: "Make the board of a family from a seed and the values of its dimensions", output: "json", effects: EFFECTS })
  .handler(({ family, seed, dims }: BoardInput) =>
    telemetry.observed("highways.board", (note) => {
      const board = boardOf(family, seed, dims ?? {});
      note({ [ATTRIBUTES.family]: family, [ATTRIBUTES.boxes]: board.graph.nodes.length, [ATTRIBUTES.edges]: board.graph.edges.length });
      return board;
    }),
  )
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [routeProcedure, strategiesProcedure, familiesProcedure, boardProcedure];
