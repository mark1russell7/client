/**
 * The procedure `sink.names`: the query `GET /api/names` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkNamesInput, SinkNamesOutput } from "../../types.js";

/** This function gives the names of the metrics, the spans or the events of the window, in the order of the names. */
export async function sinkNames(input: SinkNamesInput, context: SinkContext): Promise<SinkNamesOutput> {
  return querySink(context.fetch, { route: "names", window: windowOf(input), of: input.of }, { ...input, signal: context.signal });
}
