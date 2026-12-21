/**
 * The procedure `sink.alerts`: the query `GET /api/alerts` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkAlertsInput, SinkAlertsOutput } from "../../types.js";

/** This function gives the alert rules of the sink with the state of each instance, the silences, the contact points and the policy tree. */
export async function sinkAlerts(input: SinkAlertsInput, context: SinkContext): Promise<SinkAlertsOutput> {
  return querySink(context.fetch, { route: "alerts" }, { ...input, signal: context.signal });
}
