/**
 * The procedure `sink.exemplars`: the query `GET /api/exemplars` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkExemplarsInput, SinkExemplarsOutput } from "../../types.js";

/** This function gives the exemplars of the series that a PromQL query reads, each with its trace and its span. */
export async function sinkExemplars(input: SinkExemplarsInput, context: SinkContext): Promise<SinkExemplarsOutput> {
  return querySink(context.fetch, { route: "exemplars", window: windowOf(input), query: input.query, step: input.step, time: input.time }, { ...input, signal: context.signal });
}
