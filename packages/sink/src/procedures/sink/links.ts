/**
 * The procedure `sink.links`: the query `GET /api/links` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkLinksInput, SinkLinksOutput } from "../../types.js";

/** This function gives the links between the signals, with the key, the precision and the state of each link. */
export async function sinkLinks(input: SinkLinksInput, context: SinkContext): Promise<SinkLinksOutput> {
  return querySink(context.fetch, { route: "links" }, { ...input, signal: context.signal });
}
