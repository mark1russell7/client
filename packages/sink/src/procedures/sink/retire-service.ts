/**
 * The procedure `sink.retireService`: the write `POST /api/trace-shape/retired` of the sink.
 */

import type { SinkCallOptions, SinkWriteFetch } from "../../call.js";
import { retireService } from "../../retire.js";
import type { SinkRetireServiceInput, SinkRetireServiceOutput } from "../../types.js";

/** This function retires a service from the checks of the shape of the traces, and gives the record. */
export async function sinkRetireService(
  input: SinkRetireServiceInput,
  context: { readonly fetch: SinkWriteFetch; readonly signal?: SinkCallOptions["signal"] },
): Promise<SinkRetireServiceOutput> {
  const { baseUrl, timeoutMs, service, reason } = input;
  return retireService(context.fetch, { service, reason }, { baseUrl, timeoutMs, signal: context.signal });
}
