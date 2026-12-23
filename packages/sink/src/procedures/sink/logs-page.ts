/**
 * The procedure `sink.logsPage`: the query `GET /api/logs/page` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkLogsPageInput, SinkLogsPageOutput } from "../../types.js";

/** This function gives one page of the log records and the event records of the window, with the count of all the matches. */
export async function sinkLogsPage(input: SinkLogsPageInput, context: SinkContext): Promise<SinkLogsPageOutput> {
  return querySink(
    context.fetch,
    { route: "logsPage", window: windowOf(input), severity: input.severity, text: input.text, cursor: input.cursor },
    { ...input, signal: context.signal },
  );
}
