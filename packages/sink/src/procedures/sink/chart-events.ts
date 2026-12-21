/**
 * The procedure `sink.chartEvents`: the query `GET /api/chart-events` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkChartEventsInput, SinkChartEventsOutput } from "../../types.js";

/** This function gives the events of the charts in the window: the event records and the notes, the newest first. */
export async function sinkChartEvents(input: SinkChartEventsInput, context: SinkContext): Promise<SinkChartEventsOutput> {
  return querySink(
    context.fetch,
    { route: "chartEvents", window: windowOf(input), names: input.names, notes: input.notes, tags: input.tags, matchAny: input.matchAny },
    { ...input, signal: context.signal },
  );
}
