/**
 * The procedure `sink.slo`: the query `GET /api/slo` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkSloInput, SinkSloOutput } from "../../types.js";

/** This function gives the error budget and the burn rates of each SLO of the sink. */
export async function sinkSlo(input: SinkSloInput, context: SinkContext): Promise<SinkSloOutput> {
  return querySink(context.fetch, { route: "slo" }, { ...input, signal: context.signal });
}
