/**
 * geo.archivedAlerts procedure
 *
 * Give the archived public alerts of FEMA IPAWS whose area has a point
 */

import { DEFAULT_ARCHIVE_DAYS, DEFAULT_ARCHIVE_TIMEOUT_MS, DEFAULT_LIMIT } from "../../defaults.js";
import { callFeedRows, ipawsAlert, IPAWS_ARCHIVE_OPERATION, IPAWS_ATTRIBUTION } from "../../hazards.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoArchivedAlertsInput, GeoArchivedAlertsOutput } from "../../types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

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
  const limit = input.limit ?? DEFAULT_LIMIT;
  const until = input.until === undefined ? context.pace.now() : Date.parse(input.until);
  const since = input.since === undefined ? until - DEFAULT_ARCHIVE_DAYS * DAY_MS : Date.parse(input.since);
  if (since > until) throw new RangeError("The time since is after the time until");
  const { rows: alerts, skipped } = await callFeedRows(
    IPAWS_ARCHIVE_OPERATION,
    {
      point: `${rounded(input.lon)} ${rounded(input.lat)}`,
      since: new Date(since).toISOString(),
      until: new Date(until).toISOString(),
      status: input.status ?? "Actual",
      limit,
    },
    { source: "OpenFEMA", userAgent: input.userAgent, timeoutMs: input.timeoutMs ?? DEFAULT_ARCHIVE_TIMEOUT_MS },
    context,
    "alerts",
    ipawsAlert,
  );
  return {
    alerts: [...alerts],
    limitReached: alerts.length + skipped.length >= limit,
    attribution: IPAWS_ATTRIBUTION,
    ...(skipped.length === 0 ? {} : { skipped: [...skipped] }),
  };
}
