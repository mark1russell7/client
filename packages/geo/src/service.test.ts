/**
 * The parts that the requests to the services share, each with the edges that a service or a caller can give.
 */
import { describe, expect, it } from "vitest";
import { InvocationError } from "@procedures/client";
import { arcgisErrorText, checkPoint, feedErrorText, isHostRefusal, MAX_SERVER_TEXT, numberIn, osrmBody, serverText, serviceUrl, withoutPoints } from "./service.js";

describe("serviceUrl", () => {
  it("joins a base URL and a path, with each number of slashes at the end of the base", () => {
    for (const base of ["https://maps.example/osrm", "https://maps.example/osrm/", "https://maps.example/osrm//"]) expect(serviceUrl(base, "table/v1?a=1")).toBe("https://maps.example/osrm/table/v1?a=1");
  });

  it("refuses a base URL with a query or a fragment, and a base URL that is not HTTP", () => {
    for (const base of ["https://maps.example/osrm?key=1", "https://maps.example/#a", "ftp://maps.example", "maps.example", ""]) expect(() => serviceUrl(base, "search"), base).toThrow(RangeError);
  });
});

describe("numberIn and checkPoint", () => {
  it("reads a decimal number, and gives undefined for each value that Number() reads as another number", () => {
    expect([4, "4.5", " -3e2 ", ".5"].map(numberIn)).toEqual([4, 4.5, -300, 0.5]);
    expect([null, "", " ", "0x10", true, [], "1 2", "Infinity", Number.NaN].map(numberIn)).toEqual(Array.from({ length: 9 }, () => undefined));
  });

  it("refuses a point that is not on the map, and keeps the value out of the text", () => {
    checkPoint(-90, 180);
    for (const [lat, lon] of [[90.5, 0], [0, -180.5], [Number.NaN, 0], [0, Number.POSITIVE_INFINITY]] as const) expect(() => checkPoint(lat, lon)).toThrow("The point is not on the map: the latitude is from -90 to 90");
  });
});

describe("isHostRefusal", () => {
  it("knows the refusal of a second copy of @procedures/client, and no other error", () => {
    class SecondCopy extends Error {
      override readonly name = "InvocationError";
      readonly code = "FORBIDDEN";
    }
    expect(isHostRefusal(new InvocationError("FORBIDDEN", "no", ["http"]))).toBe(true);
    expect(isHostRefusal(new SecondCopy("no"))).toBe(true);
    expect(isHostRefusal(new InvocationError("NOT_FOUND", "no", ["http"]))).toBe(false);
    expect([new Error("FORBIDDEN"), { name: "InvocationError", code: "FORBIDDEN" }, null].map(isHostRefusal)).toEqual([false, false, false]);
  });
});

describe("the error texts of the servers", () => {
  it("reads the form of each server", () => {
    expect(serverText(JSON.stringify({ code: "InvalidParameterValue", description: "The bbox is not valid" }))).toBe("InvalidParameterValue: The bbox is not valid");
    expect(serverText(JSON.stringify({ title: "Bad Request", detail: "No such zone" }))).toBe("Bad Request: No such zone");
    expect(serverText(JSON.stringify({ error: { code: 400, message: "Invalid\nURL" } }))).toBe("400: Invalid URL");
    expect(serverText("<html>")).toBe("");
    expect(serverText(JSON.stringify({ message: "x".repeat(1000) }))).toHaveLength(MAX_SERVER_TEXT);
    expect(arcgisErrorText({ error: { code: 498, message: "Invalid Token" } })).toBe("498 Invalid Token");
    expect(arcgisErrorText({ features: [] })).toBeUndefined();
  });

  it("keeps the part of a plain text before the request, because the request has the point", () => {
    const plain = "Error 400: Bad Request\n\nBad maxradiuskm value.\n\nUsage details are available from https://usgs.example\n\nRequest:\n/query?latitude=39.04&longitude=-95.67";
    expect(feedErrorText(plain)).toBe("Error 400: Bad Request Bad maxradiuskm value.");
    expect(feedErrorText("<html><body>down</body></html>")).toBe("");
  });
});

describe("the requests of OSRM", () => {
  it("gives the URL for a span with no point", () => {
    expect(withoutPoints("https://osrm.example/table/v1/driving/13.37,52.51;13.41,52.52?annotations=duration")).toBe("https://osrm.example/table/v1/driving/{points}");
  });

  it("reads the body of a status 200 or 400, and refuses another status or a body that is not JSON", () => {
    const reply = (status: number, body: string) => ({ status, body, headers: {} }) as unknown as Parameters<typeof osrmBody>[0];
    expect(osrmBody(reply(400, '{"code":"NoRoute"}'))).toEqual({ code: "NoRoute" });
    expect(() => osrmBody(reply(502, "{}"))).toThrow("OSRM gave HTTP 502");
    expect(() => osrmBody(reply(200, "<html>"))).toThrow("OSRM gave HTTP 200 with a body that is not JSON");
  });
});
