/**
 * The procedure `sink.cardinality`: the query `GET /api/cardinality` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkCardinalityInput, SinkCardinalityOutput } from "../../types.js";

/** This function gives the count of the series and the points of each metric of a window, the most series first. */
export async function sinkCardinality(input: SinkCardinalityInput, context: SinkContext): Promise<SinkCardinalityOutput> {
  return querySink(context.fetch, { route: "cardinality", window: windowOf(input) }, { ...input, signal: context.signal });
}
