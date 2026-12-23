/**
 * The hand-written procedure of `@procedures/layout-contract`: `layout.text.layout`. The home reads
 * the width of a text from a measurer, an object with methods. Here the input has the width of each
 * character as data, and the procedure makes the measurer.
 */

import { createMeasurer, layoutText, type TextLayoutOptions } from "@mark1russell7/layout-contract/text";
import { createProcedure, type AnyProcedure } from "@procedures/client";
import * as z from "zod";

const width = z.number().nonnegative();

/** The input of `layout.text.layout`. */
const TextLayoutInputSchema = z.object({
  text: z.string().describe("The text."),
  advances: z
    .object({
      characters: z.record(z.string(), width).optional().describe('The width of each character in pixels, for example { "i": 3, "m": 11 }.'),
      other: width.describe("The width in pixels of each character that is not in the field characters."),
    })
    .describe("The widths of the characters in the font. The width of a segment is their sum, with no kerning."),
  options: z
    .object({
      lineHeight: z.number().positive().describe("The height of a line in pixels."),
      wrapWidth: z.number().positive().optional().describe("The width of the lines of a text that does not fit on one line. With no value, the text stays on one line."),
      maxLines: z.int().positive().optional().describe("The largest number of lines. The last line that stays gets the ellipsis."),
      maxChars: z.int().positive().optional().describe("The largest number of grapheme clusters."),
      ellipsis: z.string().optional().describe("The text at the end of a cut text."),
      padding: z.number().nonnegative().optional().describe("The space in pixels that the box adds to the width of the text."),
      minWidth: z.number().nonnegative().optional().describe("The smallest width of a box with one line."),
      maxWidth: z.number().positive().optional().describe("The largest width of a box with one line."),
      wordBreak: z.enum(["keep", "anywhere"]).optional().describe("The break of a word that is wider than a line. The default is keep."),
      breaker: z.enum(["greedy", "total-fit", "balanced"]).optional().describe("The line breaker. The default is greedy."),
    })
    .describe("The options of the layout."),
});

/** The output of `layout.text.layout`. */
const TextLayoutOutputSchema = z.object({
  lines: z.array(z.string()).describe("The lines of the text."),
  widths: z.array(z.number()).describe("The width of each line in pixels."),
  lineCount: z.number().describe("The number of lines."),
  width: z.number().describe("The width of the box: the text and the padding."),
  height: z.number().describe("The height of the box."),
  wrapWidth: z.number().optional().describe("The width of the lines. A text on one line does not have it."),
  truncated: z.boolean().describe("True when maxChars or maxLines cut the text."),
});

/** The measurer has one font: the widths of the input. */
const FONT = "advances";

const textLayoutProcedure: AnyProcedure = createProcedure()
  .path(["layout", "text", "layout"])
  .input(TextLayoutInputSchema)
  .output(TextLayoutOutputSchema)
  .meta({ description: "Break a text into lines and give its box, from the width of each character", output: "json", effects: { reads: [], writes: [] } })
  .handler(async ({ text, advances, options }: z.infer<typeof TextLayoutInputSchema>) => {
    const widths = new Map(Object.entries(advances.characters ?? {}));
    const measurer = createMeasurer((segment) => [...segment].reduce((sum, character) => sum + (widths.get(character) ?? advances.other), 0));
    const set = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Pick<TextLayoutOptions, "lineHeight">;
    return layoutText(text, { ...set, font: FONT, measurer }) as unknown as z.infer<typeof TextLayoutOutputSchema>;
  })
  .build();

/** The hand-written procedures of the package. */
export const handWrittenProcedures: readonly AnyProcedure[] = [textLayoutProcedure];
