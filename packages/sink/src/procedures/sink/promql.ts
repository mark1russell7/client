/**
 * The procedure `sink.promql`: the query `GET /api/promql` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkPromqlInput, SinkPromqlOutput } from "../../types.js";

/** This function gives the answer of a PromQL query: the series of a range query, or one point for each series of an instant query. */
export async function sinkPromql(input: SinkPromqlInput, context: SinkContext): Promise<SinkPromqlOutput> {
  return querySink(
    context.fetch,
    { route: "promql", window: windowOf(input), query: input.query, step: input.step, time: input.time },
    { ...input, signal: context.signal },
  );
}
