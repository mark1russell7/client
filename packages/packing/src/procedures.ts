/**
 * The hand-written procedure of `@procedures/packing`: `packing.strategies`. The home gives a
 * strategy as an object with the method `pack`. A caller needs only its id for `packing.packWith`,
 * so the procedure lists the strategies as data.
 */

import { allStrategies, cellOf, strategy, supportsCell } from "@mark1russell7/packing";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const kind = z.enum(["single", "shape", "composite"]);

/** The input of `packing.strategies`. */
const StrategiesInputSchema = z.object({
  kind: kind.optional().describe("Only the strategies of this kind. A single strategy places boxes, a shape strategy places circles, and a composite calls other strategies."),
  input: z
    .looseObject({
      items: z.array(z.looseObject({ id: z.string(), w: z.number(), h: z.number() })).describe("The items, each with its id, its width and its height."),
      container: z.looseObject({}).describe('The container, for example { "fixed": "width", "w": 400 }.'),
    })
    .optional()
    .describe("Only the strategies that support this input of packing.packWith."),
});

/** The output of `packing.strategies`. */
const StrategiesOutputSchema = z.object({
  strategies: z
    .array(
      z.object({
        id: z.string().describe("The id. Give it to packing.packWith."),
        family: z.string().describe("The family of the strategy, for example shelf."),
        kind: kind.describe("The kind of the strategy."),
        deterministic: z.boolean().describe("True when the result depends only on the input, the options and the seed."),
        supports: z.record(z.string(), z.array(z.string())).describe("The values that the strategy supports, for each dimension of an input."),
        defaults: z.unknown().describe("The default options."),
      }),
    )
    .describe("The strategies, in the order of the library."),
});

type Listing = (typeof allStrategies)[number];

const strategiesProcedure: AnyProcedure = createProcedure()
  .path(["packing", "strategies"])
  .input(StrategiesInputSchema)
  .output(StrategiesOutputSchema)
  .meta({ description: "List the packing strategies with their default options, or only those that support an input", output: "json", effects: { reads: [], writes: [] } })
  .handler(async (filter: z.infer<typeof StrategiesInputSchema>) => {
    const cell = filter.input === undefined ? {} : cellOf(filter.input as unknown as Parameters<typeof cellOf>[0]);
    const listed = allStrategies.filter((one: Listing) => (filter.kind === undefined || one.kind === filter.kind) && supportsCell(one.supports, { ...cell }));
    return { strategies: listed.map(({ id, family, kind: own, deterministic, supports }: Listing) => ({ id, family, kind: own, deterministic, supports, defaults: strategy(id).defaults ?? {} })) };
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [strategiesProcedure];
