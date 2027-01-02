/**
 * geo.earthquakes procedure
 *
 * Give the earthquakes around a point from the catalog of the U.S. Geological Survey
 */

import { DEFAULT_EARTHQUAKE_RADIUS_KM, DEFAULT_LIMIT, DEFAULT_MIN_MAGNITUDE, DEFAULT_SHORT_TIMEOUT_MS } from "../../defaults.js";
import { callFeedRows, usgsEarthquake, USGS_ATTRIBUTION, USGS_EARTHQUAKES_OPERATION } from "../../hazards.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoEarthquakesInput, GeoEarthquakesOutput } from "../../types.js";

/**
 * This function gives the earthquakes around a point, newest first. With no `since`, the service
 * gives the last 30 days.
 *
 * @throws HazardFeedError when the service gives a failure.
 */
export async function geoEarthquakes(input: GeoEarthquakesInput, context: MapDataContext): Promise<GeoEarthquakesOutput> {
  const limit = input.limit ?? DEFAULT_LIMIT;
  const { rows: earthquakes, skipped } = await callFeedRows(
    USGS_EARTHQUAKES_OPERATION,
    {
      lat: input.lat,
      lon: input.lon,
      radiusKm: input.radiusKm ?? DEFAULT_EARTHQUAKE_RADIUS_KM,
      minMagnitude: input.minMagnitude ?? DEFAULT_MIN_MAGNITUDE,
      limit,
      ...(input.since === undefined ? {} : { since: input.since }),
    },
    { source: "USGS earthquakes", userAgent: input.userAgent, timeoutMs: input.timeoutMs ?? DEFAULT_SHORT_TIMEOUT_MS },
    context,
    "features",
    usgsEarthquake,
  );
  return {
    earthquakes: [...earthquakes],
    limitReached: earthquakes.length + skipped.length >= limit,
    attribution: USGS_ATTRIBUTION,
    ...(skipped.length === 0 ? {} : { skipped: [...skipped] }),
  };
}
