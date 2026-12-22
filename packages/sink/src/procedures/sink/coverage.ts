/**
 * The procedure `sink.coverage`: the query `GET /api/coverage` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkCoverageInput, SinkCoverageOutput } from "../../types.js";

/** This function gives the count and the share of the records with each key, for each service and signal of a window. */
export async function sinkCoverage(input: SinkCoverageInput, context: SinkContext): Promise<SinkCoverageOutput> {
  return querySink(context.fetch, { route: "coverage", window: windowOf(input), keys: input.keys }, { ...input, signal: context.signal });
}
