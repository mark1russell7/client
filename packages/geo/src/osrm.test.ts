/**
 * The drive-time matrix and the trip of OSRM: the requests, the answers, and the procedures geo.table and geo.trip.
 */
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import type { Reply } from "polite-crawler/api";
import { describe, expect, it } from "vitest";
import { recordingFetch, testPace } from "../test/support.js";
import { OSRM_URL } from "./geo.js";
import { createGeoModule } from "./module.js";
import { OSRM_ATTRIBUTION, osrmAnswer, osrmTable, osrmTableExchange, osrmTrip, osrmTripExchange } from "./osrm.js";
import { geoTable } from "./procedures/geo/table.js";
import { geoTrip } from "./procedures/geo/trip.js";

const userAgent = "test-app/1.0 (test@example.org)";
const points = [
  { lat: 52.5163, lon: 13.3777 },
  { lat: 52.5219, lon: 13.4132 },
  { lat: 52.5096, lon: 13.3759 },
];

const reply = (body: unknown, status = 200): Reply => ({ status, body: typeof body === "string" ? body : JSON.stringify(body) }) as Reply;

const waypoint = (lon: number, lat: number, name = "Unter den Linden", distance = 3.5) => ({ location: [lon, lat], distance, name, hint: "x" });

const tableAnswer = {
  code: "Ok",
  durations: [
    [0, 812.4, 420.1],
    [790.2, 0, 505.9],
    [415.7, 520.3, 0],
  ],
  distances: [
    [0, 7031.2, 3120.8],
    [6950.1, 0, 4002.3],
    [3101.4, 4100.9, 0],
  ],
  sources: points.map((p) => waypoint(p.lon, p.lat)),
  destinations: points.map((p) => waypoint(p.lon, p.lat)),
};

/** A round trip 0 → 2 → 1 → 0: input 1 is at place 2 of the trip, input 2 at place 1. */
const tripAnswer = {
  code: "Ok",
  waypoints: points.map((p, input) => ({ ...waypoint(p.lon, p.lat), waypoint_index: [0, 2, 1][input], trips_index: 0 })),
  trips: [
    {
      duration: 1716.3,
      distance: 14073.5,
      legs: [
        { duration: 420.1, distance: 3120.8 },
        { duration: 520.3, distance: 4100.9 },
        { duration: 775.9, distance: 6851.8 },
      ],
    },
  ],
};

describe("osrmTableExchange and osrmTripExchange", () => {
  it("put the points in the path as lon,lat with 6 decimals, and the User-Agent in the headers", () => {
    const exchange = osrmTableExchange(points, { userAgent });
    expect(exchange.method).toBe("GET");
    const url = new URL(exchange.url);
    expect(`${url.origin}${url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1)}`).toBe(`${OSRM_URL}/table/v1/driving/`);
    expect(url.search).toBe("?annotations=duration,distance");
    // Each point is lon then lat, with 6 decimals
    expect(decodeURIComponent(url.pathname.slice(url.pathname.lastIndexOf("/") + 1)).split(";").map((pair) => pair.split(","))).toEqual([
      ["13.377700", "52.516300"],
      ["13.413200", "52.521900"],
      ["13.375900", "52.509600"],
    ]);
    expect(exchange.headers).toMatchObject({ "user-agent": userAgent });
    const trip = osrmTripExchange(points, { userAgent, baseUrl: "https://osrm.example.org//", profile: "walking" });
    expect(trip.url.startsWith("https://osrm.example.org/trip/v1/walking/")).toBe(true);
    expect(new URL(trip.url).searchParams.get("roundtrip")).toBe("true");
    expect(new URL(trip.url).searchParams.get("destination")).toBe("any");
    const open = new URL(osrmTripExchange(points, { userAgent, roundtrip: false, fixedEnd: true }).url);
    expect([open.searchParams.get("roundtrip"), open.searchParams.get("source"), open.searchParams.get("destination")]).toEqual(["false", "first", "last"]);
  });

  it("refuse fewer than 2 points, a point off the map, and the ends that OSRM does not support", () => {
    expect(() => osrmTableExchange([points[0]!], { userAgent })).toThrow(RangeError);
    expect(() => osrmTableExchange([points[0]!, { lat: 91, lon: 0 }], { userAgent })).toThrow(/Point 1 is not on the map/);
    expect(() => osrmTableExchange([points[0]!, { lat: Number.NaN, lon: 0 }], { userAgent })).toThrow(RangeError);
    expect(() => osrmTableExchange(Array.from({ length: 101 }, () => points[0]!), { userAgent })).toThrow(/at most 100/);
    expect(() => osrmTripExchange(points, { userAgent, roundtrip: false })).toThrow(/fixed end/);
    expect(() => osrmTripExchange(points, { userAgent, fixedEnd: true })).toThrow(/round trip/);
  });
});

describe("osrmAnswer, osrmTable and osrmTrip", () => {
  it("read the matrices without rounding, with null for a pair with no route", () => {
    const answer = { ...tableAnswer, durations: tableAnswer.durations.map((row, i) => (i === 1 ? [null, 0, 505.9] : row)) };
    const table = osrmTable(reply(answer), 3);
    expect(table.seconds[0]?.[1]).toBe(812.4);
    expect(table.seconds[1]?.[0]).toBeNull();
    expect(table.meters[2]?.[1]).toBe(4100.9);
    expect(table.snapped[1]).toEqual({ point: { lat: 52.5219, lon: 13.4132 }, meters: 3.5, road: "Unter den Linden" });
  });

  it("read the order of the trip from the place of each waypoint, and the input indexes of each leg", () => {
    const trip = osrmTrip(reply(tripAnswer), 3, true);
    expect(trip.order).toEqual([0, 2, 1]);
    expect(trip.legs.map((leg) => [leg.from, leg.to])).toEqual([
      [0, 2],
      [2, 1],
      [1, 0],
    ]);
    expect(trip.seconds).toBeCloseTo(1716.3, 6);
    expect(trip.meters).toBeCloseTo(14073.5, 6);
    // A trip to a fixed end has one leg fewer, and no leg back to the start
    const inOrder = tripAnswer.waypoints.map((each, index) => ({ ...each, waypoint_index: index }));
    const open = { ...tripAnswer, waypoints: inOrder, trips: [{ ...tripAnswer.trips[0], legs: tripAnswer.trips[0]!.legs.slice(0, 2) }] };
    expect(osrmTrip(reply(open), 3, false).legs.map((leg) => leg.to)).toEqual([1, 2]);
  });

  it("refuse a trip with a different start or end than the request, and a waypoint with no trip or no distance", () => {
    const placed = (places: readonly number[]) => ({ ...tripAnswer, waypoints: tripAnswer.waypoints.map((each, index) => ({ ...each, waypoint_index: places[index] })) });
    expect(() => osrmTrip(reply(placed([1, 0, 2])), 3, true)).toThrow("starts at point 1, not at the first point");
    expect(() => osrmTrip(reply(tripAnswer), 3, false)).toThrow("ends at point 1, not at the last point");
    const without = (name: string) => ({ ...tripAnswer, waypoints: tripAnswer.waypoints.map((each, index) => Object.fromEntries(Object.entries(each).filter(([key]) => index !== 2 || key !== name))) });
    expect(() => osrmTrip(reply(without("trips_index")), 3, true)).toThrow("Waypoint 2 of OSRM has no trips_index");
    expect(() => osrmTrip(reply(without("distance")), 3, true)).toThrow("Waypoint 2 of OSRM has no distance to the road");
  });

  it("give the code and the message of an error of OSRM, and refuse an answer of the wrong size", () => {
    expect(() => osrmAnswer(reply({ code: "NoTrips", message: "No trip visiting all destinations possible." }, 400))).toThrow(
      "OSRM gave the code NoTrips: No trip visiting all destinations possible."
    );
    expect(() => osrmAnswer(reply("<html>busy</html>", 503))).toThrow("OSRM gave HTTP 503");
    expect(() => osrmAnswer(reply("not json", 400))).toThrow(/not JSON/);
    expect(() => osrmTable(reply(tableAnswer), 4)).toThrow(/3 waypoints for 4 points/);
    expect(() => osrmTable(reply({ ...tableAnswer, durations: [[0, -1, 2], ...tableAnswer.durations.slice(1)] }), 3)).toThrow(/not a number from 0/);
    const split = { ...tripAnswer, waypoints: tripAnswer.waypoints.map((w, i) => (i === 2 ? { ...w, trips_index: 1 } : w)) };
    expect(() => osrmTrip(reply(split), 3, true)).toThrow(/more than one trip/);
    const twice = { ...tripAnswer, waypoints: tripAnswer.waypoints.map((w, i) => (i === 2 ? { ...w, waypoint_index: 2 } : w)) };
    expect(() => osrmTrip(reply(twice), 3, true)).toThrow(/no valid place/);
    const forward = { ...tripAnswer, waypoints: tripAnswer.waypoints.map((each, index) => ({ ...each, waypoint_index: index })) };
    expect(() => osrmTrip(reply(forward), 3, false)).toThrow(/3 legs for a trip of 2 legs/);
  });
});

describe("geo.table and geo.trip", () => {
  it("send one GET to OSRM with the User-Agent of the input, and give the attribution", async () => {
    const table = recordingFetch(tableAnswer);
    const output = await geoTable({ points, userAgent }, { fetch: table.fetch, pace: testPace() });
    expect(table.requests).toHaveLength(1);
    expect(new URL(table.requests[0]?.url ?? "").pathname.startsWith("/table/v1/driving/")).toBe(true);
    expect(table.requests[0]?.method ?? "GET").toBe("GET");
    expect(table.requests[0]?.headers).toMatchObject({ "user-agent": userAgent });
    expect(output.seconds[2]?.[0]).toBe(415.7);
    expect(output.attribution).toBe(OSRM_ATTRIBUTION);
    const trip = recordingFetch(tripAnswer);
    const ordered = await geoTrip({ points, userAgent }, { fetch: trip.fetch, pace: testPace() });
    expect(ordered.order).toEqual([0, 2, 1]);
    expect(ordered.attribution).toBe(OSRM_ATTRIBUTION);
  });

  it("are procedures of the module that read the network, and the schema refuses bad input before a request", async () => {
    const { fetch, requests } = recordingFetch(tripAnswer);
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const call = (path: string[], input: unknown) => invokePath(path, input, { registry }).then((result) => outputValue(result, path));
    expect(registry.get(["geo", "table"])?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    expect(registry.get(["geo", "trip"])?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    await expect(call(["geo", "trip"], { points, userAgent, roundtrip: false })).rejects.toThrow(/fixedEnd/);
    await expect(call(["geo", "table"], { points: [points[0]], userAgent })).rejects.toThrow(/points/);
    expect(requests).toHaveLength(0);
    const output = (await call(["geo", "trip"], { points, userAgent })) as { order: number[] };
    expect(output.order).toEqual([0, 2, 1]);
    const tables = recordingFetch(tableAnswer);
    const tableRegistry = createRegistry(createGeoModule({ fetch: tables.fetch, pace: testPace() }));
    const matrix = (await invokePath(["geo", "table"], { points, userAgent }, { registry: tableRegistry }).then((result) => outputValue(result, ["geo", "table"]))) as {
      seconds: (number | null)[][];
    };
    expect(matrix.seconds[2]?.[0]).toBe(415.7);
    expect(tables.requests).toHaveLength(1);
  });
});
