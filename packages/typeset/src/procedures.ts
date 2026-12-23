/**
 * The hand-written procedure of `@procedures/typeset`: `typeset.breaking.breaks`. The home gives a
 * line breaker as an object with the method `breaks`. Here the breaker has its name, and its options
 * are data.
 */

import { balancedBreaker, greedy, totalFit, type Breaker, type Paragraph } from "@mark1russell7/typeset/breaking";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const text = z.string().describe("The text of the item.");
const width = z.number().describe("The width of the item, in the unit of the paragraph.");

const ItemSchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("box"), text, width }),
    z.object({
      type: z.literal("glue"),
      text,
      width,
      stretch: z.number().optional().describe("The width that the glue can gain."),
      shrink: z.number().optional().describe("The width that the glue can lose."),
    }),
    z.object({ type: z.literal("penalty"), text, width, cost: z.number().describe("The cost of a break here."), flagged: z.boolean().describe("True for a hyphen.") }),
  ])
  .describe("A box, a glue or a penalty.");

/** The input of `typeset.breaking.breaks`. */
const BreaksInputSchema = z.object({
  paragraph: z.object({ items: z.array(ItemSchema).describe("The items in order.") }).describe("The paragraph, as typeset.breaking.paragraphOf gives it."),
  width: z.number().describe("The width of a line, in the unit of the paragraph."),
  breaker: z.enum(["greedy", "total-fit", "balanced"]).optional().describe("The breaker. The default is total-fit, the breaker of Knuth and Plass."),
  linePenalty: z.number().optional().describe("The cost of each line, for the breaker total-fit."),
  flaggedCost: z.number().optional().describe("The cost of two hyphens in sequence, for the breaker total-fit."),
  steps: z.number().optional().describe("The number of steps of the search, for the breaker balanced."),
});

/** The output of `typeset.breaking.breaks`. */
const BreaksOutputSchema = z.array(z.number()).describe("The index of the item at the end of each line. The procedure typeset.breaking.linesOf gives the lines of these breaks.");

type BreaksInput = z.infer<typeof BreaksInputSchema>;

/** This function gives the breaker of a call. A field with no value takes the default of the home. */
function breakerOf({ breaker = "total-fit", linePenalty, flaggedCost, steps }: BreaksInput): Breaker {
  switch (breaker) {
    case "greedy":
      return greedy;
    case "balanced":
      return balancedBreaker(steps === undefined ? {} : { steps });
    case "total-fit":
      return totalFit({ ...(linePenalty === undefined ? {} : { linePenalty }), ...(flaggedCost === undefined ? {} : { flaggedCost }) });
  }
}

const breaksProcedure: AnyProcedure = createProcedure()
  .path(["typeset", "breaking", "breaks"])
  .input(BreaksInputSchema)
  .output(BreaksOutputSchema)
  .meta({ description: "Give the breaks of a paragraph at a width, with the greedy, the total fit or the balanced breaker", output: "json", effects: { reads: [], writes: [] } })
  .handler(async (input: BreaksInput) => breakerOf(input).breaks(input.paragraph as Paragraph, input.width))
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [breaksProcedure];
