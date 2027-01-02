/**
 * The time limit of a tool call comes from MCP_TOOL_TIMEOUT_MS (roadmap 1.2).
 */

import { describe, it, expect } from "vitest";
import { DEFAULT_TOOL_TIMEOUT_MS, loadConfig, parseListing, parseMaxSessions, parsePnpmLease, parseTimeout } from "./config.js";

describe("parseTimeout", () => {
  it("reads milliseconds, and 0 turns the limit off", () => {
    expect(parseTimeout("30000")).toBe(30000);
    expect(parseTimeout("0")).toBe(0);
  });

  it("gives the default for a missing or invalid value", () => {
    expect(parseTimeout(undefined)).toBe(DEFAULT_TOOL_TIMEOUT_MS);
    expect(parseTimeout("")).toBe(DEFAULT_TOOL_TIMEOUT_MS);
    expect(parseTimeout("ten")).toBe(DEFAULT_TOOL_TIMEOUT_MS);
    expect(parseTimeout("-5")).toBe(DEFAULT_TOOL_TIMEOUT_MS);
  });
});

describe("MCP_HTTP_MAX_SESSIONS (CLI-51)", () => {
  it("reads the session limit, and Infinity turns it off", () => {
    expect(parseMaxSessions("64")).toBe(64);
    expect(parseMaxSessions(" 512 ")).toBe(512);
    expect(parseMaxSessions("Infinity")).toBe(Number.POSITIVE_INFINITY);
  });

  it("gives undefined for a missing value, so the face keeps its default of 256", () => {
    expect(parseMaxSessions(undefined)).toBeUndefined();
    expect(parseMaxSessions("  ")).toBeUndefined();
  });

  it("refuses an empty MCP_HTTP_TOKEN on the HTTP face, and only there", () => {
    const before = { port: process.env["MCP_HTTP_PORT"], token: process.env["MCP_HTTP_TOKEN"] };
    try {
      process.env["MCP_HTTP_TOKEN"] = "";
      delete process.env["MCP_HTTP_PORT"];
      expect(loadConfig().http).toBeUndefined();
      process.env["MCP_HTTP_PORT"] = "3003";
      expect(() => loadConfig()).toThrow(/MCP_HTTP_TOKEN is set and empty/);
      delete process.env["MCP_HTTP_TOKEN"];
      expect(loadConfig().http).not.toHaveProperty("token");
      process.env["MCP_HTTP_TOKEN"] = "s3cret";
      expect(loadConfig().http).toMatchObject({ token: "s3cret" });
    } finally {
      if (before.port === undefined) delete process.env["MCP_HTTP_PORT"];
      else process.env["MCP_HTTP_PORT"] = before.port;
      if (before.token === undefined) delete process.env["MCP_HTTP_TOKEN"];
      else process.env["MCP_HTTP_TOKEN"] = before.token;
    }
  });

  it("goes to the HTTP options of the configuration", () => {
    const before = { port: process.env["MCP_HTTP_PORT"], max: process.env["MCP_HTTP_MAX_SESSIONS"] };
    try {
      process.env["MCP_HTTP_PORT"] = "3003";
      delete process.env["MCP_HTTP_MAX_SESSIONS"];
      expect(loadConfig().http?.maxSessions).toBeUndefined();
      process.env["MCP_HTTP_MAX_SESSIONS"] = "32";
      expect(loadConfig().http).toMatchObject({ port: 3003, maxSessions: 32 });
    } finally {
      if (before.port === undefined) delete process.env["MCP_HTTP_PORT"];
      else process.env["MCP_HTTP_PORT"] = before.port;
      if (before.max === undefined) delete process.env["MCP_HTTP_MAX_SESSIONS"];
      else process.env["MCP_HTTP_MAX_SESSIONS"] = before.max;
    }
  });
});

describe("MCP_FS_ROOT (roadmap R33)", () => {
  it("gives the root of the fs procedures, and no root when it is empty or not set", () => {
    const before = process.env["MCP_FS_ROOT"];
    try {
      delete process.env["MCP_FS_ROOT"];
      expect(loadConfig().fsRoot).toBeUndefined();
      process.env["MCP_FS_ROOT"] = "  ";
      expect(loadConfig().fsRoot).toBeUndefined();
      process.env["MCP_FS_ROOT"] = " /work/data ";
      expect(loadConfig().fsRoot).toBe("/work/data");
    } finally {
      if (before === undefined) delete process.env["MCP_FS_ROOT"];
      else process.env["MCP_FS_ROOT"] = before;
    }
  });
});

describe("MCP_PROGRAM_CHECK (roadmap R22)", () => {
  it("is on by default, and false or 0 turns it off", () => {
    const before = process.env["MCP_PROGRAM_CHECK"];
    try {
      delete process.env["MCP_PROGRAM_CHECK"];
      expect(loadConfig().programCheck).toBe(true);
      for (const off of ["false", "0"]) {
        process.env["MCP_PROGRAM_CHECK"] = off;
        expect(loadConfig().programCheck).toBe(false);
      }
      process.env["MCP_PROGRAM_CHECK"] = "true";
      expect(loadConfig().programCheck).toBe(true);
    } finally {
      if (before === undefined) delete process.env["MCP_PROGRAM_CHECK"];
      else process.env["MCP_PROGRAM_CHECK"] = before;
    }
  });
});

describe("the switches", () => {
  it.each([
    ["MCP_READ_ONLY", "readOnly", false],
    ["MCP_DEBUG", "debug", false],
    ["MCP_PROGRAM_CHECK", "programCheck", true],
  ] as const)("reads %s in each case, and refuses a value that is no switch", (name, field, fallback) => {
    const before = process.env[name];
    try {
      process.env[name] = "";
      expect(loadConfig()[field]).toBe(fallback);
      for (const on of ["true", "TRUE", "1", "yes", " on "]) {
        process.env[name] = on;
        expect(loadConfig()[field], on).toBe(true);
      }
      for (const off of ["false", "False", "0", "no", "off"]) {
        process.env[name] = off;
        expect(loadConfig()[field], off).toBe(false);
      }
      process.env[name] = "ture";
      expect(() => loadConfig()).toThrow(name);
    } finally {
      if (before === undefined) delete process.env[name];
      else process.env[name] = before;
    }
  });
});

describe("MCP_LISTING", () => {
  it("is each tool by default, and search gives the three search tools", () => {
    expect(parseListing(undefined)).toBeUndefined();
    expect(parseListing(" ")).toBeUndefined();
    expect(parseListing("each")).toBe("each");
    expect(parseListing(" search ")).toBe("search");
  });

  it("refuses a value that is not a listing, so a mistake does not list each tool", () => {
    expect(() => parseListing("serch")).toThrow(/each" or "search/);
  });

  it("goes into the configuration", () => {
    const before = process.env["MCP_LISTING"];
    try {
      delete process.env["MCP_LISTING"];
      expect(loadConfig().listing).toBeUndefined();
      process.env["MCP_LISTING"] = "search";
      expect(loadConfig().listing).toBe("search");
    } finally {
      if (before === undefined) delete process.env["MCP_LISTING"];
      else process.env["MCP_LISTING"] = before;
    }
  });
});

describe("MCP_PNPM_LEASE", () => {
  it("is no lease by default, and a JSON array gives the program and its first arguments", () => {
    expect(parsePnpmLease(undefined)).toBeUndefined();
    expect(parsePnpmLease("  ")).toBeUndefined();
    expect(parsePnpmLease('["lease","run","--mem","auto","--"]')).toEqual(["lease", "run", "--mem", "auto", "--"]);
    // A word with a space stays one argument: no shell rule splits the value
    expect(parsePnpmLease(' ["C:/Program Files/lease.exe", "a b"] ')).toEqual(["C:/Program Files/lease.exe", "a b"]);
  });

  it("refuses a value that is not such an array, so a mistake does not start an install with no lease", () => {
    for (const wrong of ["lease run --", "[]", '["lease", 8]', '["lease", ""]', '{"program":"lease"}', '"lease"', "[", "null"]) {
      expect(() => parsePnpmLease(wrong), wrong).toThrow(/MCP_PNPM_LEASE is a JSON array of strings/);
    }
  });

  it("goes into the configuration", () => {
    const before = process.env["MCP_PNPM_LEASE"];
    try {
      delete process.env["MCP_PNPM_LEASE"];
      expect(loadConfig()).not.toHaveProperty("pnpmLease");
      process.env["MCP_PNPM_LEASE"] = '["lease","run","--"]';
      expect(loadConfig().pnpmLease).toEqual(["lease", "run", "--"]);
      process.env["MCP_PNPM_LEASE"] = "lease run --";
      expect(() => loadConfig()).toThrow(/MCP_PNPM_LEASE/);
    } finally {
      if (before === undefined) delete process.env["MCP_PNPM_LEASE"];
      else process.env["MCP_PNPM_LEASE"] = before;
    }
  });
});
