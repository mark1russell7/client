/**
 * The options of the server CLI (deep dive CLI-16): invalid values are errors, and the order
 * of the options does not matter.
 */

import { describe, it, expect } from "vitest";
import { parseAllowedHosts, parseConfig } from "./config.js";

describe("parseConfig", () => {
  it("gives a loopback HTTP server by default", () => {
    expect(parseConfig([])).toEqual({
      procedures: [],
      transports: [{ type: "http", port: 3000, host: "127.0.0.1", basePath: "/api" }],
      verbose: false,
      token: undefined,
      expose: [],
      events: [],
    });
  });

  it("reads the token and the procedures to serve", () => {
    expect(parseConfig(["--token", "s3cret"]).token).toBe("s3cret");
    expect(parseConfig(["--no-token"]).token).toBeNull();
    expect(parseConfig(["--expose", "git.*,mongo.documents.find", "-e", "fs.read"]).expose).toEqual([
      "git.*",
      "mongo.documents.find",
      "fs.read",
    ]);
  });

  it("reads the topic patterns of --events, repeated or comma-separated, and --fs-root", () => {
    const config = parseConfig(["--events", "orders.*", "--events=audit.created, orders.*", "--fs-root", "./data"]);
    expect(config.events).toEqual(["orders.*", "audit.created"]);
    expect(config.fsRoot).toBe("./data");
    expect(parseConfig(["--events", "*"]).events).toEqual(["*"]);
    expect(parseConfig([]).fsRoot).toBeUndefined();
  });

  it("reads the names of --allowed-host, repeated or comma-separated, in lower case", () => {
    expect(parseConfig(["--allowed-host", "Box.LAN", "--allowed-host=api.example.com, box.lan"]).allowedHosts).toEqual([
      "box.lan",
      "api.example.com",
    ]);
    expect(parseConfig(["--allowed-host", "box.lan,*"]).allowedHosts).toBe("*");
    expect(parseConfig([]).allowedHosts).toBeUndefined();
    expect(parseAllowedHosts("my-server")).toEqual(["my-server"]);
  });

  it("reports an invalid name of --allowed-host", () => {
    expect(() => parseConfig(["--allowed-host", "box.lan:3000"])).toThrow('Invalid host name: "box.lan:3000"');
    expect(() => parseConfig(["--allowed-host", "http://box.lan"])).toThrow('Invalid host name: "http://box.lan"');
    expect(() => parseConfig(["--allowed-host=-box.lan"])).toThrow('Invalid host name: "-box.lan"');
    expect(() => parseConfig(["--allowed-host", "box..lan"])).toThrow('Invalid host name: "box..lan"');
    expect(() => parseConfig(["--allowed-host", " , "])).toThrow("--allowed-host needs a host name");
    expect(() => parseConfig(["--allowed-host"])).toThrow("--allowed-host needs a value");
  });

  it("reads the port of the probe server (CLI-9)", () => {
    expect(parseConfig(["--probe-port", "9090"]).probePort).toBe(9090);
    // test-ports: the parser reads this port, and no server binds it
    expect(parseConfig(["--probe-port=9091", "--port", "4000"]).probePort).toBe(9091);
    expect(parseConfig([]).probePort).toBeUndefined();
    expect(() => parseConfig(["--probe-port", "probes"])).toThrow('Invalid port: "probes"');
    expect(() => parseConfig(["--probe-port"])).toThrow("--probe-port needs a value");
  });

  it("reports an invalid topic pattern", () => {
    expect(() => parseConfig(["--events", "orders.*.created"])).toThrow('Invalid topic pattern: "orders.*.created"');
    expect(() => parseConfig(["--events", " , "])).toThrow("--events needs a topic pattern");
    expect(() => parseConfig(["--events", "x".repeat(257)])).toThrow("more than 256 characters");
    expect(() => parseConfig(["--events"])).toThrow("--events needs a value");
    expect(() => parseConfig(["--fs-root"])).toThrow("--fs-root needs a value");
  });

  it("reads the port 0 of the first transport and of the probes: each takes a free port", () => {
    const config = parseConfig(["--port", "0", "--probe-port", "0", "-t", "http,websocket"]);
    expect(config.transports).toEqual([
      { type: "http", port: 0, host: "127.0.0.1", basePath: "/api" },
      { type: "websocket", port: 3001, host: "127.0.0.1", path: "/ws" },
    ]);
    expect(config.probePort).toBe(0);
  });

  it("reads the options in any order", () => {
    // test-ports: the parser reads this port, and no server binds it
    const config = parseConfig(["--cors", "--port=4000", "-t", "http,websocket", "--host", "::1", "-p", "a,b"]);
    expect(config.procedures).toEqual(["a", "b"]);
    expect(config.transports).toEqual([
      { type: "http", port: 4000, host: "::1", basePath: "/api", cors: true },
      { type: "websocket", port: 3001, host: "::1", path: "/ws" },
    ]);
  });

  it("reports an invalid port, a missing value, an unknown transport and an unknown option", () => {
    expect(() => parseConfig(["--port", "abc"])).toThrow('Invalid port: "abc"');
    // test-ports: the parser reads this port, and no server binds it
    expect(() => parseConfig(["--port", "70000"])).toThrow('Invalid port: "70000"');
    expect(() => parseConfig(["--port=-1"])).toThrow('Invalid port: "-1"');
    expect(() => parseConfig(["--port"])).toThrow("--port needs a value");
    expect(() => parseConfig(["--host", "--verbose"])).toThrow("--host needs a value");
    expect(() => parseConfig(["-t", "udp"])).toThrow('Unknown transport: "udp"');
    expect(() => parseConfig(["--bogus"])).toThrow("Unknown option: --bogus");
  });
});
