/**
 * The procedure `sink.slowest`: the query `GET /api/slowest` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkSlowestInput, SinkSlowestOutput } from "../../types.js";

/** This function gives the slowest spans that start in the window, the slowest first. */
export async function sinkSlowest(input: SinkSlowestInput, context: SinkContext): Promise<SinkSlowestOutput> {
  return querySink(context.fetch, { route: "slowest", window: windowOf(input) }, { ...input, signal: context.signal });
}
