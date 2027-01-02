/**
 * The procedure geo.addressPoint: one GET to the Census Geocoder, at the pace of its host.
 */
import { InvocationError, createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it, vi } from "vitest";
import { recordingFetch, testPace } from "../test/support.js";
import { CENSUS_BENCHMARK_2020, CENSUS_GEOCODER_ATTRIBUTION, CENSUS_GEOCODER_HOST } from "./census.js";
import { createGeoModule } from "./module.js";
import type { GeoFetch } from "./polite.js";
import { geoAddressPoint } from "./procedures/geo/addressPoint.js";

const userAgent = "test-app/1.0 (test@example.org)";
const address = { street: "12 Made Up Rd", city: "Sometown", state: "VT", userAgent };
const answer = { result: { addressMatches: [{ tigerLine: { side: "L", tigerLineId: "99" }, coordinates: { x: -72.5, y: 44.25 }, matchedAddress: "12 MADE UP RD, SOMETOWN, VT, 05000" }] } };

describe("geo.addressPoint", () => {
  it("sends one GET of the address to the Census Geocoder, and gives the matches", async () => {
    const { fetch, requests } = recordingFetch(answer);
    const output = await geoAddressPoint(address, { fetch, pace: testPace() });
    expect(requests).toHaveLength(1);
    const url = new URL(requests[0]?.url ?? "");
    expect(url.hostname).toBe(CENSUS_GEOCODER_HOST);
    expect(url.searchParams.get("street")).toBe("12 Made Up Rd");
    expect(requests[0]?.method ?? "GET").toBe("GET");
    expect(requests[0]?.headers).toMatchObject({ "user-agent": userAgent });
    expect(output).toEqual({ matches: [{ lat: 44.25, lon: -72.5, matchedAddress: "12 MADE UP RD, SOMETOWN, VT, 05000", side: "L", tigerLineId: "99" }], attribution: CENSUS_GEOCODER_ATTRIBUTION });
  });

  it("gives no match for an address with no range, and fails for a status other than 200", async () => {
    expect((await geoAddressPoint(address, { fetch: recordingFetch({ result: { addressMatches: [] } }).fetch, pace: testPace() })).matches).toEqual([]);
    await expect(geoAddressPoint(address, { fetch: recordingFetch("Bad request", 400).fetch, pace: testPace() })).rejects.toThrow(/Census Geocoder gave 400/);
  });

  it("is a procedure of the module that reads the network, and keeps the refusal of the host policy", async () => {
    const registry = createRegistry(createGeoModule({ fetch: recordingFetch(answer).fetch, pace: testPace() }));
    const path = ["geo", "addressPoint"];
    expect(registry.get(path)?.metadata.effects).toEqual({ reads: ["network"], writes: [] });
    const output = (await outputValue(await invokePath(path, address, { registry }), path)) as { matches: unknown[] };
    expect(output.matches).toHaveLength(1);
    const refusal = new InvocationError("FORBIDDEN", "the host is not allowed", ["http", "request"], "host-not-allowed");
    const refused = createRegistry(createGeoModule({ fetch: vi.fn<GeoFetch>(async () => Promise.reject(refusal)), pace: testPace() }));
    await expect(invokePath(path, address, { registry: refused }).then((result) => outputValue(result, path))).rejects.toMatchObject({ code: "FORBIDDEN", reason: "host-not-allowed" });
  });

  it("accepts a ZIP code of five or nine digits in the place of the city, and sends it", async () => {
    const path = ["geo", "addressPoint"];
    for (const [zip, sent] of [["05000", "05000"], ["05000-1234", "05000-1234"], ["050001234", "05000-1234"]]) {
      const { fetch, requests } = recordingFetch(answer);
      const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
      const output = (await outputValue(await invokePath(path, { street: "12 Made Up Rd", zip, userAgent }, { registry }), path)) as { matches: unknown[] };
      expect(output.matches).toHaveLength(1);
      expect(new URL(requests[0]?.url ?? "").searchParams.get("zip")).toBe(sent);
    }
  });

  it("sends the benchmark of the input, and refuses a text that is not a name or an id", async () => {
    const path = ["geo", "addressPoint"];
    const { fetch, requests } = recordingFetch(answer);
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    await outputValue(await invokePath(path, { ...address, benchmark: CENSUS_BENCHMARK_2020 }, { registry }), path);
    expect(new URL(requests[0]?.url ?? "").searchParams.get("benchmark")).toBe(CENSUS_BENCHMARK_2020);
    await expect(invokePath(path, { ...address, benchmark: "a&b" }, { registry }).then((result) => outputValue(result, path))).rejects.toThrow(/benchmark/);
    expect(requests).toHaveLength(1);
  });

  it("refuses a text that is not a ZIP code before a request", async () => {
    const fetch = vi.fn<GeoFetch>();
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "addressPoint"];
    for (const zip of ["ddddd", "5000", "050001", "05000-12", "05000 1234"]) {
      await expect(invokePath(path, { street: "12 Made Up Rd", zip, userAgent }, { registry }).then((result) => outputValue(result, path))).rejects.toThrow(/zip/i);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses an address with no city and no ZIP code before a request", async () => {
    const fetch = vi.fn<GeoFetch>();
    const registry = createRegistry(createGeoModule({ fetch, pace: testPace() }));
    const path = ["geo", "addressPoint"];
    await expect(invokePath(path, { street: "12 Made Up Rd", state: "VT", userAgent }, { registry }).then((result) => outputValue(result, path))).rejects.toThrow(/city/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
