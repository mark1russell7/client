/**
 * The procedure `sink.services`: the query `GET /api/services` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkServicesInput, SinkServicesOutput } from "../../types.js";

/** This function gives the span counts of each service in the window, the most failed spans first. */
export async function sinkServices(input: SinkServicesInput, context: SinkContext): Promise<SinkServicesOutput> {
  return querySink(context.fetch, { route: "services", window: windowOf(input) }, { ...input, signal: context.signal });
}
