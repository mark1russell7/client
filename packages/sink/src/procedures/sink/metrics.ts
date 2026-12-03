/**
 * The procedure `sink.metrics`: the query `GET /api/metrics` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkMetricsInput, SinkMetricsOutput } from "../../types.js";

/** This function gives the readings of the metrics of the sink itself. */
export async function sinkMetrics(input: SinkMetricsInput, context: SinkContext): Promise<SinkMetricsOutput> {
  return querySink(context.fetch, { route: "metrics" }, { ...input, signal: context.signal });
}
