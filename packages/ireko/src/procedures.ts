/**
 * The hand-written procedure of `@procedures/ireko`: `ireko.strategies.layout`. The home adds the
 * strategy `force` to an engine, and an engine is an object with methods. Here the input has the
 * layout of the graph, and the procedure makes the engine.
 */

import { createEngine, type LayoutInput, type LayoutOptions } from "ireko";
import { forceStrategy } from "ireko/strategies/force";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

/** The input of `ireko.strategies.layout`. */
const StrategiesLayoutInputSchema = z.object({
  input: z
    .object({
      root: z.looseObject({ id: z.string().describe("The id of the node.") }).describe("The root of the tree of nodes. The field layout of a node names its strategy, for example force."),
      edges: z.array(z.looseObject({ source: z.string().describe("The id of the first node."), target: z.string().describe("The id of the last node.") })).optional().describe("The extra edges."),
    })
    .describe("The graph, as ireko.layout takes it."),
  options: z
    .object({
      spacing: z.number().optional().describe("The base distance in pixels. The default is 24."),
      nodeSize: z.object({ width: z.number(), height: z.number() }).optional().describe("The size of a leaf with no size. The default is 120 by 48."),
      header: z.number().optional().describe("The smallest space above the content of a nested container."),
      router: z.enum(["straight", "orthogonal", "avoid"]).optional().describe("The router of the edges. The default is straight."),
      treeEdges: z.enum(["linked", "all", "none"]).optional().describe("The tree edges of the output. The default is linked."),
      strict: z.boolean().optional().describe("True to throw at the first issue of the layout."),
    })
    .optional()
    .describe("The options of the layout."),
  limits: z
    .object({
      maxNodes: z.number().optional().describe("The largest number of nodes."),
      maxDepth: z.number().optional().describe("The largest depth of a node."),
      maxChildren: z.number().optional().describe("The largest number of children of one node."),
    })
    .optional()
    .describe("The limits of the engine. The default is the limits of the home."),
});

const point = z.object({ x: z.number(), y: z.number() });

/** The output of `ireko.strategies.layout`. */
const StrategiesLayoutOutputSchema = z.looseObject({
  nodes: z
    .array(z.looseObject({ id: z.string(), x: z.number().describe("The left side of the box."), y: z.number().describe("The top of the box."), width: z.number(), height: z.number() }))
    .describe("The box of each node."),
  edges: z.array(z.looseObject({ source: z.string(), target: z.string(), points: z.array(point).describe("The points of the route.") })).describe("The route of each edge."),
  issues: z.array(z.looseObject({ code: z.string(), message: z.string() })).describe("The findings of the audit of the layout."),
});

/** This function gives the fields that have a value. */
function given(record: Readonly<Record<string, unknown>> = {}): object {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}

const strategiesLayoutProcedure: AnyProcedure = createProcedure()
  .path(["ireko", "strategies", "layout"])
  .input(StrategiesLayoutInputSchema)
  .output(StrategiesLayoutOutputSchema)
  .meta({ description: "Give the layout of a graph with an engine that also has the strategy force", output: "json", effects: { reads: [], writes: [] } })
  .handler(async ({ input, options, limits }: z.infer<typeof StrategiesLayoutInputSchema>) => {
    const engine = createEngine({ strategies: [forceStrategy], limits: given(limits) });
    return engine.layout(input as unknown as LayoutInput, given(options) as LayoutOptions) as unknown as z.infer<typeof StrategiesLayoutOutputSchema>;
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [strategiesLayoutProcedure];
