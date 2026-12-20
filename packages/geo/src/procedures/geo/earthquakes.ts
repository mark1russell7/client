/**
 * geo.earthquakes procedure
 *
 * Give the earthquakes around a point from the catalog of the U.S. Geological Survey
 */

import { callFeed, usgsEarthquake, USGS_ATTRIBUTION, USGS_EARTHQUAKES_OPERATION } from "../../hazards.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoEarthquakesInput, GeoEarthquakesOutput } from "../../types.js";

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * This function gives the earthquakes around a point, newest first. With no `since`, the service
 * gives the last 30 days.
 *
 * @throws HazardFeedError when the service gives a failure.
 */
export async function geoEarthquakes(input: GeoEarthquakesInput, context: MapDataContext): Promise<GeoEarthquakesOutput> {
  const limit = input.limit ?? 50;
  const answer = await callFeed(
    USGS_EARTHQUAKES_OPERATION,
    {
      lat: input.lat,
      lon: input.lon,
      radiusKm: input.radiusKm ?? 500,
      minMagnitude: input.minMagnitude ?? 2.5,
      limit,
      ...(input.since === undefined ? {} : { since: input.since }),
    },
    { source: "USGS earthquakes", userAgent: input.userAgent, timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS },
    context,
  );
  const earthquakes = (answer["features"] as unknown[]).map(usgsEarthquake);
  return { earthquakes, limitReached: earthquakes.length >= limit, attribution: USGS_ATTRIBUTION };
}
