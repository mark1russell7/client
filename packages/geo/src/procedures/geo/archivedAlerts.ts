/**
 * geo.archivedAlerts procedure
 *
 * Give the archived public alerts of FEMA IPAWS whose area has a point
 */

import { callFeed, ipawsAlert, IPAWS_ARCHIVE_OPERATION, IPAWS_ATTRIBUTION } from "../../hazards.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoArchivedAlertsInput, GeoArchivedAlertsOutput } from "../../types.js";

// The archive holds some million rows, and a query on an area takes longer than a query of a live feed
const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_RANGE_MS = 30 * 24 * 60 * 60 * 1000;

/** This function gives a coordinate with at most 4 decimals, about 11 metres. */
const rounded = (degrees: number): number => Math.round(degrees * 10_000) / 10_000;

/**
 * This function gives the archived alerts whose polygon or circle has the point, newest first. The
 * archive gets a message 24 hours after its sent time. An alert that names its area only by codes has
 * no shape, so a point does not find it.
 *
 * @throws HazardFeedError when the service gives a failure.
 * @throws RangeError when `since` is after `until`.
 */
export async function geoArchivedAlerts(input: GeoArchivedAlertsInput, context: MapDataContext): Promise<GeoArchivedAlertsOutput> {
  const limit = input.limit ?? 50;
  const until = input.until === undefined ? context.pace.now() : Date.parse(input.until);
  const since = input.since === undefined ? until - DEFAULT_RANGE_MS : Date.parse(input.since);
  if (since > until) throw new RangeError("The time since is after the time until");
  const answer = await callFeed(
    IPAWS_ARCHIVE_OPERATION,
    {
      point: `${rounded(input.lon)} ${rounded(input.lat)}`,
      since: new Date(since).toISOString(),
      until: new Date(until).toISOString(),
      status: input.status ?? "Actual",
      limit,
    },
    { source: "OpenFEMA", userAgent: input.userAgent, timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS },
    context,
  );
  const alerts = (answer["alerts"] as unknown[]).map(ipawsAlert);
  return { alerts, limitReached: alerts.length >= limit, attribution: IPAWS_ATTRIBUTION };
}
