/**
 * The procedure `sink.profiles`: the query `GET /api/profiles` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkProfilesInput, SinkProfilesOutput } from "../../types.js";

/** This function gives the profiles that start in the window, the newest first. */
export async function sinkProfiles(input: SinkProfilesInput, context: SinkContext): Promise<SinkProfilesOutput> {
  return querySink(context.fetch, { route: "profiles", window: windowOf(input) }, { ...input, signal: context.signal });
}
