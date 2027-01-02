/**
 * geo.solarAtPoint procedure
 *
 * Give the monthly solar radiation at a point, from the monthly radiation tool of PVGIS
 */

import { DEFAULT_TIMEOUT_MS } from "../../defaults.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import { PVGIS_ATTRIBUTION, solarExchange, solarRadiation } from "../../solar.js";
import type { GeoSolarAtPointInput, GeoSolarAtPointOutput } from "../../types.js";

/**
 * This function gives the monthly irradiation at a point, in kWh/m², on a horizontal plane and on the plane
 * at the optimal angle. With an angle, it also gives the plane at that angle. It also gives the 12 monthly means
 * and the yearly total. The request is one GET to the documented PVGIS API, at the pace of its host.
 *
 * @throws RangeError when the point is not on the map, or when the version has no such database.
 * @throws Error when PVGIS gives a status other than 200, or an answer that is not an answer of `MRcalc`.
 */
export async function geoSolarAtPoint(input: GeoSolarAtPointInput, context: MapDataContext): Promise<GeoSolarAtPointOutput> {
  const exchange = solarExchange(input.lat, input.lon, input.userAgent, { version: input.version, database: input.database, angle: input.angle });
  const reply = await geoSend(context, {
    source: "PVGIS",
    what: "the monthly radiation at the point",
    exchange,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  });
  return { ...solarRadiation(answerJson(reply, "PVGIS"), input.angle !== undefined), attribution: PVGIS_ATTRIBUTION };
}
