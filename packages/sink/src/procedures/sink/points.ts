/**
 * The procedure `sink.points`: the query `GET /api/points` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkPointsInput, SinkPointsOutput } from "../../types.js";

/** This function gives the metric points of the window whose name matches, the newest first. */
export async function sinkPoints(input: SinkPointsInput, context: SinkContext): Promise<SinkPointsOutput> {
  return querySink(context.fetch, { route: "points", window: windowOf(input), name: input.name }, { ...input, signal: context.signal });
}
