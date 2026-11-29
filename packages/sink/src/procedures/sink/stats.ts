/**
 * The procedure `sink.stats`: the query `GET /api/stats` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkStatsInput, SinkStatsOutput } from "../../types.js";

/** This function gives the rows and the bytes of each signal, the bytes of the file and the retention rules. */
export async function sinkStats(input: SinkStatsInput, context: SinkContext): Promise<SinkStatsOutput> {
  return querySink(context.fetch, { route: "stats" }, { ...input, signal: context.signal });
}
