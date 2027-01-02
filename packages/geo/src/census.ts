/**
 * The point of a street address of the United States, from the Census Geocoder of the U.S. Census Bureau.
 * The geocoder finds the address range of the street line that holds the house number (TIGER/Line).
 * Then it gives a point on that range, at the place of the number between the two ends.
 * So the point is on the street line, near the road. It is not in the lot, and a lot can be far from it.
 *
 * These functions make the request and read the answer. They use no network, so a browser bundle can use them.
 */
import { isRecord } from "@mark1russell7/optional/read";
import type { Exchange } from "polite-crawler/api";
import { isOnMap, numberIn } from "./service.js";
import { zip5 } from "./zcta.js";

/** The host of the Census Geocoder. */
export const CENSUS_GEOCODER_HOST = "geocoding.geo.census.gov";

/** The endpoint of the Census Geocoder for one address in parts (a street, a city, a state and a ZIP code). */
export const CENSUS_GEOCODER_URL = "https://geocoding.geo.census.gov/geocoder/locations/address";

/** The benchmark of the address ranges that the geocoder reads: the current public ranges. */
export const CENSUS_BENCHMARK = "Public_AR_Current";

/**
 * The benchmark of the address ranges of the 2020 Census. The current ranges do not hold some addresses that it holds.
 * A caller can try it after the current ranges give no match.
 */
export const CENSUS_BENCHMARK_2020 = "Public_AR_Census2020";

/** The citation of the data of the Census Geocoder. */
export const CENSUS_GEOCODER_ATTRIBUTION = "U.S. Census Bureau, Census Geocoder (TIGER/Line address ranges).";

/** This record is one address of the United States in parts. The street holds the house number and the street name. */
export interface CensusAddress {
  readonly street: string;
  readonly city?: string | undefined;
  /** The state, as a code (for example VT) or as a name. */
  readonly state?: string | undefined;
  readonly zip?: string | undefined;
}

/** This record is one match of the geocoder: the point on the address range, and the address that the geocoder matched. */
export interface CensusMatch {
  readonly lat: number;
  readonly lon: number;
  readonly matchedAddress: string;
  /** The side of the street line that holds the number: `L` (left) or `R` (right), or `null` when the answer does not tell. */
  readonly side: "L" | "R" | null;
  /** The id of the TIGER/Line edge of the address range, or `null`. */
  readonly tigerLineId: string | null;
}

/** This function gives the GET exchange of the geocoder for one address. */
export function censusAddressExchange(address: CensusAddress, userAgent: string, benchmark: string = CENSUS_BENCHMARK, baseUrl: string = CENSUS_GEOCODER_URL): Exchange {
  const url = new URL(baseUrl);
  url.searchParams.set("street", address.street);
  if (address.city) url.searchParams.set("city", address.city);
  if (address.state) url.searchParams.set("state", address.state);
  // Nine digits with no hyphen are the same ZIP code as in `zip5`. The geocoder gets the form with the hyphen
  if (address.zip) url.searchParams.set("zip", address.zip.replace(/^(\d{5})(\d{4})$/, "$1-$2"));
  url.searchParams.set("benchmark", benchmark);
  url.searchParams.set("format", "json");
  return { method: "GET", url: url.toString(), headers: { accept: "application/json", "user-agent": userAgent }, body: null };
}

/**
 * This function gives the matches of an answer of `censusAddressExchange`, in the order of the answer.
 * An empty list tells that the geocoder found no address range for the address. A match with no correct point is skipped.
 *
 * @throws Error when the answer is not an answer of the geocoder (it has no `result.addressMatches` list).
 */
export function censusMatches(answer: unknown): CensusMatch[] {
  const result = isRecord(answer) ? answer["result"] : undefined;
  const matches = isRecord(result) ? result["addressMatches"] : undefined;
  if (!Array.isArray(matches)) throw new Error("The Census Geocoder gave an answer with no list of address matches");
  const out: CensusMatch[] = [];
  for (const match of matches) {
    if (!isRecord(match)) continue;
    const coordinates = match["coordinates"];
    const lon = isRecord(coordinates) ? numberIn(coordinates["x"]) : undefined;
    const lat = isRecord(coordinates) ? numberIn(coordinates["y"]) : undefined;
    if (lat === undefined || lon === undefined || !isOnMap(lat, lon)) continue;
    const line = match["tigerLine"];
    const side = isRecord(line) ? line["side"] : undefined;
    const id = isRecord(line) ? line["tigerLineId"] : undefined;
    out.push({
      lat,
      lon,
      matchedAddress: typeof match["matchedAddress"] === "string" ? match["matchedAddress"] : "",
      side: side === "L" || side === "R" ? side : null,
      tigerLineId: typeof id === "string" && id !== "" ? id : null,
    });
  }
  return out;
}

/** This function gives the five digits of the ZIP code at the end of an address, or `undefined` when the address has no ZIP code there. */
function zipOf(address: string): string | undefined {
  return zip5(address.trim().split(/[\s,]+/).at(-1) ?? "");
}

/**
 * This function gives the matches whose matched address has the ZIP code of the input, in the order of the matches.
 * The geocoder can match a near street name in another town, for example "SPRING ST" in place of "SPRINGS ROAD".
 * Such a match is far from the input address. A ZIP code with more than five digits uses its first five.
 * An input with no ZIP code, or a matched address with no ZIP code at its end, gives no match.
 */
export function censusMatchesInZip(matches: readonly CensusMatch[], zip: string): CensusMatch[] {
  const want = zip5(zip);
  if (want === undefined) return [];
  return matches.filter((match) => zipOf(match.matchedAddress) === want);
}
