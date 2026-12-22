/**
 * The procedure `sink.events`: the query `GET /api/events` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkEventsInput, SinkEventsOutput } from "../../types.js";

/**
 * This function gives the event records of the window whose name matches, the newest first. With `order`, the events
 * with the largest numbers of that attribute come first.
 */
export async function sinkEvents(input: SinkEventsInput, context: SinkContext): Promise<SinkEventsOutput> {
  return querySink(
    context.fetch,
    { route: "events", window: windowOf(input), name: input.name, distinct: input.distinct, order: input.order },
    { ...input, signal: context.signal },
  );
}
