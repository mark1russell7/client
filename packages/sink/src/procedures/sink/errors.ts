/**
 * The procedure `sink.errors`: the query `GET /api/errors` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkErrorsInput, SinkErrorsOutput } from "../../types.js";

/** This function gives the spans with the status error and the error logs of the window, the newest first. */
export async function sinkErrors(input: SinkErrorsInput, context: SinkContext): Promise<SinkErrorsOutput> {
  return querySink(context.fetch, { route: "errors", window: windowOf(input) }, { ...input, signal: context.signal });
}
