/**
 * geo.weatherAlerts procedure
 *
 * Give the active alerts of the US National Weather Service at a point
 */

import { DEFAULT_SHORT_TIMEOUT_MS } from "../../defaults.js";
import { callFeedRows, nwsAlert, NWS_ALERTS_OPERATION, NWS_ATTRIBUTION } from "../../hazards.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoWeatherAlertsInput, GeoWeatherAlertsOutput } from "../../types.js";

/** This function gives a coordinate with at most 4 decimals. The NWS API takes no more. */
const rounded = (degrees: number): number => Math.round(degrees * 10_000) / 10_000;

/**
 * This function gives the active alerts at a point. The NWS has alerts only for the United States
 * and its waters and territories, so another point gives no alert or a refusal.
 *
 * @throws HazardFeedError when the service gives a failure.
 */
export async function geoWeatherAlerts(input: GeoWeatherAlertsInput, context: MapDataContext): Promise<GeoWeatherAlertsOutput> {
  const { answer, rows, skipped } = await callFeedRows(
    NWS_ALERTS_OPERATION,
    { point: `${rounded(input.lat)},${rounded(input.lon)}` },
    { source: "NWS API", userAgent: input.userAgent, timeoutMs: input.timeoutMs ?? DEFAULT_SHORT_TIMEOUT_MS },
    context,
    "features",
    nwsAlert,
  );
  const updated = answer["updated"] as string | undefined;
  return {
    alerts: [...rows],
    ...(updated === undefined ? {} : { updated }),
    ...(skipped.length === 0 ? {} : { skipped: [...skipped] }),
    attribution: NWS_ATTRIBUTION,
  };
}
