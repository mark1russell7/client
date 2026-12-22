/**
 * The procedure `sink.stitchedTrace`: the query `GET /api/trace/stitched` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkStitchedTraceInput, SinkStitchedTraceOutput } from "../../types.js";

/**
 * This function gives one trace with each trace that continues its work, and the junctions between them. The input
 * `hidden` is the access rule of the caller: the answer has no span and no log record of these services.
 */
export async function sinkStitchedTrace(input: SinkStitchedTraceInput, context: SinkContext): Promise<SinkStitchedTraceOutput> {
  return querySink(context.fetch, { route: "stitchedTrace", id: input.id, hidden: input.hidden }, { ...input, signal: context.signal });
}
