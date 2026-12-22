/**
 * The procedure `sink.traceql`: the query `GET /api/traceql` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkTraceqlInput, SinkTraceqlOutput } from "../../types.js";

/**
 * This function gives the answer of a TraceQL query: the traces with a span set, the newest first, and the counts of
 * the scan. The input `hidden` is the access rule of the caller: the query does not see the spans of these services.
 */
export async function sinkTraceql(input: SinkTraceqlInput, context: SinkContext): Promise<SinkTraceqlOutput> {
  return querySink(
    context.fetch,
    { route: "traceql", window: windowOf(input), query: input.query, spans: input.spans, hidden: input.hidden },
    { ...input, signal: context.signal },
  );
}
