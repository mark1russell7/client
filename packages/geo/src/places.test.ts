/**
 * The places of a kind or a brand near a point: the box of the search, the place records, and the procedure geo.places.
 */
import { distanceKm } from "@mark1russell7/geo";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import { describe, expect, it } from "vitest";
import { OVERPASS_URL, osmFeatures } from "./features.js";
import { createGeoModule } from "./module.js";
import { MAX_PLACES_RADIUS_KM, osmPlaces, placesBox } from "./places.js";
import type { GeoFetch } from "./polite.js";
import { geoPlaces } from "./procedures/geo/places.js";

const userAgent = "test-app/1.0 (test@example.org)";
/** The Brandenburg Gate, Berlin. */
const center = { lat: 52.5163, lon: 13.3777 };

/** A pace on a test clock: each rest moves the clock, and no test waits. */
function testPace(): Pace {
  let time = 1_000_000;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** A fetch that records each request, and gives one answer. */
function recordingFetch(body: unknown, status = 200) {
  const requests: { url: string; headers: Record<string, string> }[] = [];
  const fetch: GeoFetch = async (url, init) => {
    requests.push({ url, headers: init.headers });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return { ok: status === 200, status, headers: { "content-type": "application/json" }, text: async () => text, json: async () => JSON.parse(text) as unknown };
  };
  return { fetch, requests };
}

/** A square way around a point, about 20 m on each side. */
const square = (lat: number, lon: number) => [
  { lat: lat - 0.0001, lon: lon - 0.0001 },
  { lat: lat - 0.0001, lon: lon + 0.0001 },
  { lat: lat + 0.0001, lon: lon + 0.0001 },
  { lat: lat + 0.0001, lon: lon - 0.0001 },
  { lat: lat - 0.0001, lon: lon - 0.0001 },
];

const answer = {
  osm3s: { timestamp_osm_base: "2026-12-01T20:00:00Z", copyright: "The data included in this document is from www.openstreetmap.org. The data is made available under ODbL." },
  elements: [
    // About 2.5 km east, a node with full tags
    {
      type: "node",
      id: 2,
      lat: 52.5219,
      lon: 13.4132,
      tags: { shop: "jewelry", brand: "Pandora", name: "Pandora", "addr:housenumber": "1", "addr:street": "Example Strasse", "addr:city": "Berlin", "addr:postcode": "10178", opening_hours: "Mo-Sa 10:00-20:00", phone: "+49 30 0000000" },
    },
    // About 0.5 km away, a building with the shop: its point is the center of its box
    { type: "way", id: 7, tags: { shop: "jewelry", brand: "Pandora", building: "retail" }, geometry: square(52.5163, 13.385) },
    // About 20 km away: outside a radius of 10 km
    { type: "node", id: 9, lat: 52.6963, lon: 13.3777, tags: { shop: "jewelry", brand: "Pandora" } },
    // A relation with no member geometry: skipped by osmFeatures
    { type: "relation", id: 11, tags: { type: "multipolygon", shop: "mall" }, members: [] },
  ],
};

describe("placesBox", () => {
  it("holds the circle of the search, and refuses a radius out of range", () => {
    const box = placesBox(center, 10);
    expect(box.south).toBeLessThan(center.lat);
    expect(box.north).toBeGreaterThan(center.lat);
    expect(distanceKm(center, { lat: box.north, lon: center.lon })).toBeCloseTo(10, 3);
    expect(distanceKm(center, { lat: center.lat, lon: box.east })).toBeCloseTo(10, 1);
    expect(() => placesBox(center, 0)).toThrow(RangeError);
    expect(() => placesBox(center, MAX_PLACES_RADIUS_KM + 1)).toThrow(/at most 50/);
    expect(() => placesBox({ lat: 95, lon: 0 }, 1)).toThrow(/not on the map/);
  });

  it("gives a box that crosses the antimeridian for a center near it", () => {
    const box = placesBox({ lat: -17.7, lon: 179.95 }, 20);
    expect(box.west).toBeGreaterThan(box.east);
    expect(box.west).toBeLessThan(180);
    expect(box.east).toBeGreaterThan(-180);
  });
});

describe("osmPlaces", () => {
  it("gives the places in the radius nearest first, with their kind, address, hours and point", () => {
    const found = osmPlaces(osmFeatures(answer), center, 10);
    expect(found.places.map((place) => place.id)).toEqual(["way/7", "node/2"]);
    const [building, node] = found.places;
    expect(building?.point.lat).toBeCloseTo(52.5163, 6);
    expect(building?.point.lon).toBeCloseTo(13.385, 6);
    expect(building?.km).toBeGreaterThan(0.4);
    expect(building?.address.text).toBe("");
    expect(node).toMatchObject({
      name: "Pandora",
      brand: "Pandora",
      kind: "shop=jewelry",
      openingHours: "Mo-Sa 10:00-20:00",
      phone: "+49 30 0000000",
      address: { housenumber: "1", street: "Example Strasse", city: "Berlin", postcode: "10178", text: "1 Example Strasse, Berlin, 10178" },
    });
    expect(found.skipped.map((element) => element.id)).toEqual(["relation/11"]);
    expect(found.truncated).toBe(false);
    expect(found.dataAt).toBe("2026-12-01T20:00:00Z");
    expect(found.attribution).toMatch(/ODbL/);
  });

  it("keeps the nearest places within the limit, and tells that the limit cut the list", () => {
    const found = osmPlaces(osmFeatures(answer), center, 50, 2);
    expect(found.places.map((place) => place.id)).toEqual(["way/7", "node/2"]);
    expect(found.truncated).toBe(true);
    expect(osmPlaces(osmFeatures(answer), center, 50).places).toHaveLength(3);
  });

  it("gives distance 0 when the center is in the area of the place", () => {
    const inside = { elements: [{ type: "way", id: 1, tags: { shop: "mall" }, geometry: square(center.lat, center.lon) }] };
    expect(osmPlaces(osmFeatures(inside), center, 1).places[0]?.km).toBe(0);
  });
});

describe("geo.places", () => {
  it("sends one Overpass query of the selectors in the box of the circle, and gives the places", async () => {
    const { fetch, requests } = recordingFetch(answer);
    const output = await geoPlaces({ center, radiusKm: 10, selectors: [{ key: "brand", values: ["Pandora"] }], userAgent }, { fetch, pace: testPace() });
    expect(requests).toHaveLength(1);
    const url = new URL(requests[0]?.url ?? "");
    expect(`${url.origin}${url.pathname}`).toBe(OVERPASS_URL);
    const query = url.searchParams.get("data") ?? "";
    expect(query).toContain('nwr["brand"="Pandora"]');
    expect(query).toContain("out geom;");
    expect(requests[0]?.headers).toMatchObject({ "user-agent": userAgent });
    expect(output.places.map((place) => place.id)).toEqual(["way/7", "node/2"]);
  });

  it("is a procedure of the module that reads the network, and refuses a radius over 50 km before a request", async () => {
    const { fetch, requests } = recordingFetch(answer);
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "places"];
    const call = (input: unknown) => invokePath(path, input, { registry }).then((result) => outputValue(result, path));
    expect(registry.get(path)?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    await expect(call({ center, radiusKm: 60, selectors: [{ key: "shop" }], userAgent })).rejects.toThrow(/radiusKm/);
    await expect(call({ center, radiusKm: 5, selectors: [], userAgent })).rejects.toThrow(/selectors/);
    expect(requests).toHaveLength(0);
    const output = (await call({ center, radiusKm: 5, selectors: [{ key: "shop", values: ["jewelry"] }], userAgent, limit: 1 })) as { places: { id: string }[]; truncated: boolean };
    expect(output.places.map((place) => place.id)).toEqual(["way/7"]);
    expect(output.truncated).toBe(true);
  });
});
