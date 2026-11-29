/**
 * The procedure `sink.trace`: the query `GET /api/trace` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkTraceInput, SinkTraceOutput } from "../../types.js";

/** This function gives the spans and the logs of one trace, in the order of their times. */
export async function sinkTrace(input: SinkTraceInput, context: SinkContext): Promise<SinkTraceOutput> {
  return querySink(context.fetch, { route: "trace", id: input.id }, { ...input, signal: context.signal });
}
