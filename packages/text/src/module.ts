/**
 * The procedures of `@procedures/text` as data. An import of this file registers nothing.
 *
 * - `text.search` ranks the passages of a set of texts for a question with BM25. It has no effects.
 * - `text.load` reads the text files of a folder, as sources for `text.search`.
 *
 * Scaffold a procedure with: `mark procedure new <name> --path packages/text`
 */

import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry, createProcedure } from "@procedures/client";
import { textLoad } from "./procedures/text/load.js";
import { textSearch } from "./procedures/text/search.js";
import {
  TextLoadInputSchema,
  TextLoadOutputSchema,
  TextSearchInputSchema,
  TextSearchOutputSchema,
  type TextLoadOutput,
  type TextSearchOutput,
} from "./types.js";

const textSearchProcedure = createProcedure()
  .path(["text", "search"])
  .input(TextSearchInputSchema)
  .output(TextSearchOutputSchema)
  .meta({
    description: "Rank the passages of a set of texts for a question with BM25, and give the best passages as numbered context for a prompt",
    output: "json",
    effects: { reads: [], writes: [], idempotent: true, destructive: false },
    untrusted: ["hits", "context"],
  })
  .handler(async (input): Promise<TextSearchOutput> => textSearch(input))
  .build();

const textLoadProcedure = createProcedure()
  .path(["text", "load"])
  .input(TextLoadInputSchema)
  .output(TextLoadOutputSchema)
  .meta({
    description: "Read the text files of a folder that match the glob patterns, as sources for text.search",
    output: "json",
    effects: { reads: ["fs"], writes: [], idempotent: true, destructive: false },
    fsRoot: { paths: ["folder"] },
    untrusted: ["sources"],
  })
  .handler(async (input): Promise<TextLoadOutput> => textLoad(input))
  .build();

export const textModule: ProcedureModule = defineModule("@procedures/text", [textSearchProcedure, textLoadProcedure]);

export default textModule;

/**
 * This function registers the procedures of `@procedures/text` in a registry. The default is the
 * global registry.
 */
export function registerTextProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [textModule]);
}
