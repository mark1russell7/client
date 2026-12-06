/**
 * The procedure `sink.logql`: the query `GET /api/logql` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkLogqlInput, SinkLogqlOutput } from "../../types.js";

/** This function gives the answer of a LogQL query: the log records of a log query, or the series of a metric query. */
export async function sinkLogql(input: SinkLogqlInput, context: SinkContext): Promise<SinkLogqlOutput> {
  return querySink(context.fetch, { route: "logql", window: windowOf(input), query: input.query, step: input.step }, { ...input, signal: context.signal });
}
