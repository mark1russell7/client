import { describe, expect, it } from "vitest";
import { headerRefusal, isLoopbackPeer, localRefusal, NODE_FETCH_HEADER, refusedHeader } from "./local-caller.js";

const local = { remoteAddress: "127.0.0.1" };
const host = "127.0.0.1:3000";

describe("the check of a local caller", () => {
  it("passes a local program with a loopback name", () => {
    for (const remoteAddress of ["127.0.0.1", "127.8.0.1", "::1", "::ffff:127.0.0.1"]) expect(isLoopbackPeer({ remoteAddress }), remoteAddress).toBe(true);
    for (const name of [host, "localhost:3000", "[::1]:3000"]) expect(localRefusal({ connection: local, headers: { host: name, "user-agent": "tool" } }), name).toBeNull();
  });

  it("refuses a peer on a different computer, and a request with no connection", () => {
    for (const connection of [{ remoteAddress: "192.168.1.2" }, {}, undefined]) expect(localRefusal({ connection, headers: { host } })).toBe("the caller is not on this computer");
  });

  it("refuses a name that is not a loopback name, and no name", () => {
    for (const name of ["example.com", "localhost.example.com", undefined, ["localhost"]]) expect(headerRefusal({ host: name })).toBe("the Host header is not 127.0.0.1 or localhost");
    expect(localRefusal({ connection: local })).toBe("the Host header is not 127.0.0.1 or localhost");
  });

  it("refuses each header of a browser or a proxy, in each case of its name", () => {
    for (const header of ["Origin", "referer", "Cookie", "Forwarded", "X-Forwarded-For", "tailscale-user-login", "Sec-Fetch-Site", "Via", "X-Real-IP", "True-Client-IP", "CF-Connecting-IP", "X-Envoy-External-Address", "CDN-Loop"])
      expect(localRefusal({ connection: local, headers: { host, [header]: "x" } }), header).toBe(`the request has the header ${header.toLowerCase()}`);
    expect(refusedHeader({ "x-forwarded-for": "x", "sec-fetch-site": "x", cookie: "x" })).toBe("cookie");
    expect(refusedHeader({ "x-forwarded-for": "x", "sec-fetch-site": "x" })).toBe("sec-fetch-site");
  });

  it("lets only the one header of the fetch of Node.js pass with the option", () => {
    const headers = { host, [NODE_FETCH_HEADER]: "cors" };
    expect(localRefusal({ connection: local, headers })).toBe("the request has the header sec-fetch-mode");
    expect(localRefusal({ connection: local, headers }, { nodeFetch: true })).toBeNull();
    expect(localRefusal({ connection: local, headers: { ...headers, "sec-fetch-site": "same-origin" } }, { nodeFetch: true })).toBe("the request has the header sec-fetch-site");
  });
});
