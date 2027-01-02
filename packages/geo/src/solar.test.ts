/**
 * The request and the answer of the monthly radiation tool of PVGIS (MRcalc), with no network.
 */
import { describe, expect, it } from "vitest";
import { pvgisAnswer, pvgisPlaneAnswer } from "../test/fixtures/pvgis.js";
import { PVGIS_API_URL, PVGIS_HOST, pvgisHasDatabase, solarExchange, solarRadiation } from "./solar.js";

const userAgent = "test-app/1.0 (test@example.org)";

describe("solarExchange", () => {
  it("gives a GET of version 5.2 with PVGIS-NSRDB, the point with 6 decimals and the User-Agent", () => {
    const exchange = solarExchange(39.05, -95.68, userAgent);
    expect(exchange.method).toBe("GET");
    expect(exchange.body).toBeNull();
    expect(exchange.url).toBe(`${PVGIS_API_URL}/v5_2/MRcalc?lat=39.050000&lon=-95.680000&horirrad=1&optrad=1&outputformat=json&raddatabase=PVGIS-NSRDB`);
    expect(new URL(exchange.url).hostname).toBe(PVGIS_HOST);
    expect(exchange.headers).toMatchObject({ accept: "application/json", "user-agent": userAgent });
  });

  it("asks for the plane at an angle, and sends the version and the database of the options", () => {
    const url = new URL(solarExchange(39.05, -95.68, userAgent, { version: "5.3", database: "PVGIS-SARAH3", angle: 30 }, "https://example.org/api/").url);
    expect(url.origin).toBe("https://example.org");
    expect(url.pathname).toBe("/api/v5_3/MRcalc");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      lat: "39.050000",
      lon: "-95.680000",
      horirrad: "1",
      optrad: "1",
      selectrad: "1",
      angle: "30.00",
      outputformat: "json",
      raddatabase: "PVGIS-SARAH3",
    });
  });

  it("joins a base URL with a slash at its end, and refuses a base URL with a query", () => {
    expect(solarExchange(1, 2, userAgent, {}, "https://pvgis.example/api/").url).toMatch(/^https:\/\/pvgis\.example\/api\/v5_2\/MRcalc\?/);
    expect(() => solarExchange(1, 2, userAgent, {}, "https://pvgis.example/api?x=1")).toThrow(RangeError);
  });

  it("refuses a point off the map, a wrong angle and a database that the version does not have", () => {
    expect(() => solarExchange(91, 0, userAgent)).toThrow(RangeError);
    expect(() => solarExchange(0, -181, userAgent)).toThrow(RangeError);
    expect(() => solarExchange(Number.NaN, 0, userAgent)).toThrow(/not on the map/);
    expect(() => solarExchange(0, 0, userAgent, { angle: 91 })).toThrow(/angle/);
    expect(() => solarExchange(0, 0, userAgent, { version: "5.3" })).toThrow(/5\.3 of the PVGIS API has no database PVGIS-NSRDB/);
    expect(() => solarExchange(0, 0, userAgent, { database: "PVGIS-SARAH3" })).toThrow(RangeError);
    expect(pvgisHasDatabase("5.2", "PVGIS-ERA5") && pvgisHasDatabase("5.3", "PVGIS-ERA5")).toBe(true);
  });
});

describe("solarRadiation", () => {
  it("gives the rows, the 12 monthly means, the yearly total, the database and the years", () => {
    const radiation = solarRadiation(pvgisAnswer);
    expect(radiation.database).toBe("PVGIS-NSRDB");
    expect(radiation.years).toEqual({ first: 2005, last: 2006 });
    expect(radiation.optimalAngle).toBe(36);
    expect(radiation.planeAngle).toBeNull();
    expect(radiation.rows).toHaveLength(24);
    expect(radiation.rows[0]).toEqual({ year: 2005, month: 1, horizontal: 50.6, optimal: 80.01, plane: null });
    expect(radiation.means.map((month) => month.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // January: (50.6 + 75.01) / 2 = 62.805, and (80.01 + 131.86) / 2 = 105.935
    expect(radiation.means[0]).toEqual({ month: 1, horizontal: 62.81, optimal: 105.94, plane: null });
    expect(radiation.means.map((month) => month.horizontal)).toEqual([62.81, 87.87, 123.87, 161.47, 193.08, 208.1, 219.98, 173.63, 148.49, 107.2, 76.76, 61.83]);
    expect(radiation.yearly).toEqual({ horizontal: 1625.09, optimal: 1888.39, plane: null });
  });

  it("gives the plane at the angle of the request", () => {
    const radiation = solarRadiation(pvgisPlaneAnswer, true);
    expect(radiation.planeAngle).toBe(30);
    expect(radiation.rows[0]?.plane).toBe(76.7);
    expect(radiation.means.map((month) => month.plane)).toEqual([100.97, 126.96, 152.84, 175.3, 188.4, 196.55, 211.63, 179.1, 174.39, 146.97, 122.16, 106.82]);
    expect(radiation.yearly.plane).toBe(1882.09);
  });

  it("fails with a clear text for an answer that is not an answer of MRcalc", () => {
    expect(() => solarRadiation("<html>")).toThrow(/not an object/);
    expect(() => solarRadiation({ outputs: pvgisAnswer.outputs })).toThrow(/no radiation database/);
    expect(() => solarRadiation({ ...pvgisAnswer, outputs: {} })).toThrow(/no list of monthly rows/);
    expect(() => solarRadiation(pvgisAnswer, true)).toThrow(/row 0 .*H\(i\)_m/);
    const noJuly = { ...pvgisAnswer, outputs: { monthly: pvgisAnswer.outputs.monthly.filter((row) => row.month !== 7) } };
    expect(() => solarRadiation(noJuly)).toThrow(/no row for the month 7/);
    const badMonth = { ...pvgisAnswer, outputs: { monthly: [{ year: 2005, month: 13, "H(h)_m": 1, "H(i_opt)_m": 1 }] } };
    expect(() => solarRadiation(badMonth)).toThrow(/month 13/);
    const cut = { ...pvgisAnswer, outputs: { monthly: pvgisAnswer.outputs.monthly.filter((row) => row.year !== 2006) } };
    expect(() => solarRadiation(cut)).toThrow("The rows of the answer of PVGIS are from 2005 to 2005, and its metadata gives 2005 to 2006");
    const textValue = { ...pvgisAnswer, outputs: { monthly: [{ year: 2005, month: 1, "H(h)_m": "50", "H(i_opt)_m": 1 }] } };
    expect(() => solarRadiation(textValue)).toThrow(/H\(h\)_m/);
  });
});
