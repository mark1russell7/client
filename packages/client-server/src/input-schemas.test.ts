/**
 * The server.* procedures validate their input (before, the schemas passed anything through).
 * The schemas of server.start, server.stop and server.status are in @procedures/server, with
 * their tests.
 */

import { describe, it, expect } from "vitest";
import {
  serverCallInputSchema,
  serverConnectInputSchema,
  serverCreateInputSchema,
} from "./input-schemas.js";

describe("server input schemas", () => {
  it("accept valid input", () => {
    expect(serverCallInputSchema.parse({ address: "http://127.0.0.1:3000", path: "git.status" })).toEqual({
      address: "http://127.0.0.1:3000",
      path: "git.status",
    });
    expect(
      serverCreateInputSchema.parse({
        transports: [
          { type: "http", port: 3000, host: "127.0.0.1", basePath: "/api" },
          { type: "websocket", port: 3001, host: "127.0.0.1", path: "/ws" },
        ],
        autoRegister: true,
        token: "secret",
      })
    ).toEqual({
      transports: [
        { type: "http", port: 3000, host: "127.0.0.1", basePath: "/api" },
        { type: "websocket", port: 3001, host: "127.0.0.1", path: "/ws" },
      ],
      autoRegister: true,
      token: "secret",
    });
  });

  it("keep each option of a transport, and the port 0", () => {
    const input = {
      transports: [
        { type: "http", port: 0, host: "::1", basePath: "/a", cors: true, corsOrigins: ["https://a.example"], urlStrategy: "rpc", token: "t", bodyLimit: 10 },
        { type: "websocket", port: 0, host: "::1", path: "/w", origins: [], token: "t" },
        { type: "local" },
      ],
      expose: ["git.*"],
    };
    expect(serverCreateInputSchema.parse(input)).toEqual(input);
  });

  it("reject an unknown option, for example a wrong name of the token", () => {
    expect(() => serverCreateInputSchema.parse({ tokn: "x" })).toThrow(/tokn/);
    for (const type of ["http", "websocket", "local"]) expect(() => serverCreateInputSchema.parse({ transports: [{ type, tokn: "x" }] }), type).toThrow(/tokn/);
    expect(() => serverConnectInputSchema.parse({ address: "http://a", tokn: "x" })).toThrow(/tokn/);
    expect(() => serverCallInputSchema.parse({ address: "http://a", path: "a.b", tokn: "x" })).toThrow(/tokn/);
  });

  it("take a token only with an address", () => {
    expect(serverCallInputSchema.parse({ address: "http://a", path: "a.b", token: "t" })).toMatchObject({ token: "t" });
    expect(() => serverCallInputSchema.parse({ connectionId: "c", path: "a.b", token: "t" })).toThrow("Give token only with address");
  });

  it("reject an invalid transport or call target", () => {
    expect(() => serverCallInputSchema.parse({ path: "git.status" })).toThrow("Give connectionId or address");
    expect(() => serverCreateInputSchema.parse({ transports: [{ type: "ftp" }] })).toThrow();
  });
});
