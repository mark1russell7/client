/**
 * The procedure `sink.logs`: the query `GET /api/logs` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkLogsInput, SinkLogsOutput } from "../../types.js";

/** This function gives the log records and the event records of the window, the newest first. */
export async function sinkLogs(input: SinkLogsInput, context: SinkContext): Promise<SinkLogsOutput> {
  return querySink(context.fetch, { route: "logs", window: windowOf(input), severity: input.severity, text: input.text }, { ...input, signal: context.signal });
}
