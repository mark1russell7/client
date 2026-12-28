/**
 * The procedure `sink.flameSpans`: the query `GET /api/flame/spans` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkFlameSpansInput, SinkFlameSpansOutput } from "../../types.js";

/** This function gives the spans of one function of the flame graph of the window. */
export async function sinkFlameSpans(input: SinkFlameSpansInput, context: SinkContext): Promise<SinkFlameSpansOutput> {
  const { type, unit, name, file, trace, span } = input;
  return querySink(context.fetch, { route: "flameSpans", window: windowOf(input), type, unit, name, file, trace, span }, { ...input, signal: context.signal });
}
