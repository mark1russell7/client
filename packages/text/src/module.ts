/**
 * The procedures of `@procedures/text` as data. An import of this file registers nothing.
 *
 * The module has two parts. The hand-written procedures work on sets of texts:
 *
 * - `text.search` ranks the passages of a set of texts for a question with BM25. It has no effects.
 * - `text.load` reads the text files of a folder, as sources for `text.search`.
 * - `text.wordIndex.open`, `.set`, `.delete` and `.search` keep a word index behind a handle.
 *
 * The generated procedures come from the types of `@mark1russell7/text`. The functions of the root entry are
 * `text.<function>`: the escapes, the word forms, the word search and the text of a thrown value. The functions
 * of each other entry are `text.<entry>.<function>` (`src/entries.ts`). `node scripts/wraps.ts generate`
 * writes the manifests, so no generated procedure can drift from its function.
 */

import * as text from "@mark1russell7/text";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry, createProcedure } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { textEntryManifests, textEntryProcedures } from "./entries.js";
import { manifest } from "./manifest.js";
import { textLoad } from "./procedures/text/load.js";
import { textSearch } from "./procedures/text/search.js";
import { wordIndexProcedures } from "./procedures/text/word-index.js";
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

export { textEntryManifests, textEntryProcedures };

/** The manifest of the generated procedures of the root entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as textManifest };

/** The generated procedures `text.*`: one for each function of the root entry of the home with JSON inputs and a JSON output. */
export const textHomeProcedures: readonly AnyProcedure[] = exportsModule(manifest, text, { name: "@procedures/text" }).procedures;

export const textModule: ProcedureModule = defineModule("@procedures/text", [textSearchProcedure, textLoadProcedure, ...wordIndexProcedures, ...textHomeProcedures, ...textEntryProcedures]);

export default textModule;

/**
 * This function registers the procedures of `@procedures/text` in a registry. The default is the
 * global registry.
 */
export function registerTextProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [textModule]);
}
