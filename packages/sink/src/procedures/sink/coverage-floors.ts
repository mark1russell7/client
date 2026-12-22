/**
 * The procedure `sink.coverageFloors`: the query `GET /api/coverage/floors` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkCoverageFloorsInput, SinkCoverageFloorsOutput } from "../../types.js";

/** This function gives the floors of the coverage, the budgets of the series, and the newest check. */
export async function sinkCoverageFloors(input: SinkCoverageFloorsInput, context: SinkContext): Promise<SinkCoverageFloorsOutput> {
  return querySink(context.fetch, { route: "coverageFloors" }, { ...input, signal: context.signal });
}
