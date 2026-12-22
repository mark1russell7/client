/**
 * The procedure `sink.retiredServices`: the query `GET /api/trace-shape/retired` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkRetiredServicesInput, SinkRetiredServicesOutput } from "../../types.js";

/** This function gives the services that a person retired from the checks of the shape of the traces. */
export async function sinkRetiredServices(input: SinkRetiredServicesInput, context: SinkContext): Promise<SinkRetiredServicesOutput> {
  return querySink(context.fetch, { route: "retiredServices" }, { ...input, signal: context.signal });
}
