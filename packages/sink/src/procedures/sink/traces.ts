/**
 * The procedure `sink.traces`: the query `GET /api/traces` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkTracesInput, SinkTracesOutput } from "../../types.js";

/** This function gives the traces of the window with a span that matches each filter, the newest first. */
export async function sinkTraces(input: SinkTracesInput, context: SinkContext): Promise<SinkTracesOutput> {
  return querySink(
    context.fetch,
    { route: "traces", window: windowOf(input), name: input.name, minMs: input.minMs, status: input.status },
    { ...input, signal: context.signal },
  );
}
