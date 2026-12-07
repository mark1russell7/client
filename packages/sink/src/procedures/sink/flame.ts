/**
 * The procedure `sink.flame`: the query `GET /api/flame` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkFlameInput, SinkFlameOutput } from "../../types.js";

/** This function gives the flame graph of the profiles of the window with the type and the unit. */
export async function sinkFlame(input: SinkFlameInput, context: SinkContext): Promise<SinkFlameOutput> {
  return querySink(context.fetch, { route: "flame", window: windowOf(input), type: input.type, unit: input.unit }, { ...input, signal: context.signal });
}
