/**
 * The procedure `sink.serviceGraph`: the query `GET /api/service-graph` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkServiceGraphInput, SinkServiceGraphOutput } from "../../types.js";

/** This function gives the service graph of a window: the services, and the calls between two services with their rate, errors and quantiles. */
export async function sinkServiceGraph(input: SinkServiceGraphInput, context: SinkContext): Promise<SinkServiceGraphOutput> {
  return querySink(context.fetch, { route: "serviceGraph", window: windowOf(input) }, { ...input, signal: context.signal });
}
