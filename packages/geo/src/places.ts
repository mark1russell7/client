/**
 * The places of a kind or a brand near a point, from OpenStreetMap: for example each shop of a brand within 10 km.
 *
 * These functions make the Overpass query and read the answer into place records. They use no network, so a browser
 * bundle can use them. The query and the features come from `overpassQuery` and `osmFeatures`. The procedure
 * `geo.places` sends the query through `polite-crawler/api`, at the pace of the host.
 */

import { bboxCenter, bboxOfGeoJson, bboxOfPoints, destinationKm, distanceToGeometryKm, type BBox } from "@mark1russell7/geo";
import type { OsmFeature, OsmFeatures, SkippedElement } from "./features.js";
import type { Point } from "./geo.js";

/** The largest radius of a search of places, in kilometres. A larger area makes a slow Overpass query. */
export const MAX_PLACES_RADIUS_KM = 50;

/** The tag keys that give the kind of a place, in the order of their weight. */
export const PLACE_KIND_KEYS: readonly string[] = ["shop", "amenity", "craft", "office", "tourism", "leisure", "healthcare"];

/** The address of a place, from its `addr:*` tags. Each part is absent when the place has no such tag. */
export interface PlaceAddress {
  readonly housenumber?: string | undefined;
  readonly street?: string | undefined;
  readonly city?: string | undefined;
  readonly state?: string | undefined;
  readonly postcode?: string | undefined;
  /** The parts in one line, for example `12 Main Street, Springfield, VT 05156`. An empty text when the place has no address tag. */
  readonly text: string;
}

/** A place of OpenStreetMap near the center of a search. */
export interface Place {
  /** The OpenStreetMap id, for example `node/123` or `way/456`. */
  readonly id: string;
  readonly name?: string | undefined;
  readonly brand?: string | undefined;
  /** The kind of the place: the key and the value of its first tag of `PLACE_KIND_KEYS`, for example `shop=cosmetics`. */
  readonly kind?: string | undefined;
  /** A point of the place: the node, or the center of the box of a building or an area. */
  readonly point: Point;
  /** The distance from the center of the search to the place, in kilometres: 0 when the center is in the area of the place. */
  readonly km: number;
  readonly address: PlaceAddress;
  /** The `opening_hours` tag as the map has it, for example `Mo-Sa 10:00-21:00; Su 11:00-18:00`. Not parsed. */
  readonly openingHours?: string | undefined;
  readonly phone?: string | undefined;
  readonly website?: string | undefined;
  /** Each tag of the element. */
  readonly tags: Readonly<Record<string, string>>;
}

/** The places of a search, nearest first, and the facts of the data. */
export interface Places {
  readonly places: readonly Place[];
  /** The elements with no place, and the reason. */
  readonly skipped: readonly SkippedElement[];
  /** True when more places were in the radius than the limit. */
  readonly truncated: boolean;
  readonly dataAt?: string | undefined;
  readonly attribution: string;
}

/** This function examines the center and the radius of a search. */
function checkSearch(center: Point, radiusKm: number): void {
  const { lat, lon } = center;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) throw new RangeError("The center is not on the map");
  if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > MAX_PLACES_RADIUS_KM) throw new RangeError(`The radius is not more than 0 and at most ${MAX_PLACES_RADIUS_KM} km`);
}

/**
 * This function gives the box that holds the circle of the search: the points at the radius to the north, east, south
 * and west of the center. Near a pole or across the antimeridian, the box can be wider than the circle.
 *
 * @throws RangeError when the center is not on the map, or the radius is not more than 0 and at most `MAX_PLACES_RADIUS_KM`.
 */
export function placesBox(center: Point, radiusKm: number): BBox {
  checkSearch(center, radiusKm);
  const box = bboxOfPoints([0, 90, 180, 270].map((bearing) => destinationKm(center, bearing, radiusKm)));
  if (box === undefined) throw new RangeError("The circle of the search has no box");
  // The east point can be west of the west point across the antimeridian: the box of the four points then crosses it
  const east = destinationKm(center, 90, radiusKm).lon;
  const west = destinationKm(center, 270, radiusKm).lon;
  return west > east ? { ...box, west, east } : box;
}

/** This function gives the address of a place from its tags. */
function addressOf(tags: Readonly<Record<string, string>>): PlaceAddress {
  const part = (key: string): string | undefined => {
    const value = tags[`addr:${key}`]?.trim();
    return value === undefined || value === "" ? undefined : value;
  };
  const housenumber = part("housenumber");
  const street = part("street");
  const city = part("city");
  const state = part("state");
  const postcode = part("postcode");
  const line = [housenumber, street].filter(Boolean).join(" ");
  const region = [state, postcode].filter(Boolean).join(" ");
  const text = [line, city, region].filter((value) => value !== undefined && value !== "").join(", ");
  return {
    ...(housenumber !== undefined ? { housenumber } : {}),
    ...(street !== undefined ? { street } : {}),
    ...(city !== undefined ? { city } : {}),
    ...(state !== undefined ? { state } : {}),
    ...(postcode !== undefined ? { postcode } : {}),
    text,
  };
}

/** This function gives the first tag of `PLACE_KIND_KEYS` of a place, as `key=value`. */
function kindOf(tags: Readonly<Record<string, string>>): string | undefined {
  for (const key of PLACE_KIND_KEYS) {
    const value = tags[key];
    if (value !== undefined && value !== "" && value !== "no") return `${key}=${value}`;
  }
  return undefined;
}

/** This function gives a point of a feature: the node, or the center of the box of its geometry. */
function pointOf(feature: OsmFeature): Point | undefined {
  const { geometry } = feature;
  if (geometry.type === "Point") {
    const [lon, lat] = geometry.coordinates;
    return lon === undefined || lat === undefined ? undefined : { lat, lon };
  }
  const box = bboxOfGeoJson(geometry);
  return box === undefined ? undefined : bboxCenter(box);
}

/** This function gives the tag value, or undefined for an absent or empty value. */
function tagOf(tags: Readonly<Record<string, string>>, ...keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = tags[key]?.trim();
    if (value !== undefined && value !== "") return value;
  }
  return undefined;
}

/**
 * This function gives the places of the features of an Overpass answer within the radius of the center, nearest first.
 * A place at the same distance as another comes in the order of its id, so the order does not depend on the answer.
 *
 * @param features - The features of `osmFeatures`.
 * @param limit - The largest number of places. The default is no limit.
 * @throws RangeError when the center is not on the map, or the radius is not more than 0 and at most `MAX_PLACES_RADIUS_KM`.
 */
export function osmPlaces(features: OsmFeatures, center: Point, radiusKm: number, limit: number = Number.POSITIVE_INFINITY): Places {
  checkSearch(center, radiusKm);
  const skipped: SkippedElement[] = [...features.skipped];
  const near: Place[] = [];
  for (const feature of features.collection.features) {
    const point = pointOf(feature);
    if (point === undefined) {
      skipped.push({ id: feature.id, reason: "it has no point" });
      continue;
    }
    const km = distanceToGeometryKm(center, feature.geometry);
    if (!(km <= radiusKm)) continue;
    const tags = feature.properties;
    const name = tagOf(tags, "name");
    const brand = tagOf(tags, "brand");
    const kind = kindOf(tags);
    const openingHours = tagOf(tags, "opening_hours");
    const phone = tagOf(tags, "phone", "contact:phone");
    const website = tagOf(tags, "website", "contact:website");
    near.push({
      id: feature.id,
      ...(name !== undefined ? { name } : {}),
      ...(brand !== undefined ? { brand } : {}),
      ...(kind !== undefined ? { kind } : {}),
      point,
      km,
      address: addressOf(tags),
      ...(openingHours !== undefined ? { openingHours } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(website !== undefined ? { website } : {}),
      tags,
    });
  }
  near.sort((a, b) => a.km - b.km || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const places = near.slice(0, limit);
  return {
    places,
    skipped,
    truncated: near.length > places.length,
    ...(features.dataAt !== undefined ? { dataAt: features.dataAt } : {}),
    attribution: features.attribution,
  };
}
