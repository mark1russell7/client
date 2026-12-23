/**
 * The procedure `sink.tracesPage`: the query `GET /api/traces/page` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkTracesPageInput, SinkTracesPageOutput } from "../../types.js";

/** This function gives one page of a search of the traces of the window, with the count of all the matches. */
export async function sinkTracesPage(input: SinkTracesPageInput, context: SinkContext): Promise<SinkTracesPageOutput> {
  return querySink(
    context.fetch,
    { route: "tracesPage", window: windowOf(input), name: input.name, minMs: input.minMs, status: input.status, cursor: input.cursor },
    { ...input, signal: context.signal },
  );
}
