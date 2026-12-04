/**
 * The time zone of a gh child process: on Windows with no `TZ`, gh gets `TZ=UTC` and starts no `tzutil`.
 * The tests of the procedures set the platform of the process to `win32` and back.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell } from "@procedures/shell/testing";
import { ghModule } from "./module.js";
import { ghChildEnv, ghTimeZoneEnv } from "./time-zone.js";

describe("ghTimeZoneEnv", () => {
  it("gives TZ=UTC on Windows when the environment sets no TZ, or an empty TZ", () => {
    expect(ghTimeZoneEnv({ PATH: "C:\\bin" }, "win32")).toEqual({ TZ: "UTC" });
    expect(ghTimeZoneEnv({ TZ: "" }, "win32")).toEqual({ TZ: "UTC" });
    expect(ghTimeZoneEnv({ TZ: undefined }, "win32")).toEqual({ TZ: "UTC" });
  });

  it("keeps the time zone that the environment sets, in each case of the name on Windows", () => {
    expect(ghTimeZoneEnv({ TZ: "America/New_York" }, "win32")).toEqual({});
    expect(ghTimeZoneEnv({ tz: "Europe/Berlin" }, "win32")).toEqual({});
    expect(ghTimeZoneEnv({ Tz: "UTC" }, "win32")).toEqual({});
  });

  it("gives no variable on the other systems", () => {
    for (const platform of ["linux", "darwin", "freebsd"]) {
      expect(ghTimeZoneEnv({}, platform), platform).toEqual({});
      expect(ghTimeZoneEnv({ TZ: "" }, platform), platform).toEqual({});
    }
  });
});

describe("ghChildEnv", () => {
  it("adds TZ=UTC on Windows, and removes an empty TZ of each case, so the child gets one TZ", () => {
    expect(ghChildEnv({ PATH: "C:\\bin", tz: "" }, "win32")).toEqual({ PATH: "C:\\bin", TZ: "UTC" });
    expect(ghChildEnv({ PATH: "C:\\bin" }, "win32")).toEqual({ PATH: "C:\\bin", TZ: "UTC" });
  });

  it("gives a copy of the environment when it adds nothing", () => {
    const set = { PATH: "C:\\bin", TZ: "Asia/Tokyo" };
    const child = ghChildEnv(set, "win32");
    expect(child).toEqual(set);
    expect(child).not.toBe(set);
    expect(ghChildEnv({ PATH: "/usr/bin" }, "linux")).toEqual({ PATH: "/usr/bin" });
  });
});

describe("the gh procedures on Windows", () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;

  beforeEach(() => {
    Object.defineProperty(process, "platform", { ...platform, value: "win32" });
  });

  afterEach(() => {
    Object.defineProperty(process, "platform", platform);
    vi.unstubAllEnvs();
  });

  function fake() {
    const shell = fakeShell(() => ({ stdout: "[]" }));
    const registry = createRegistry(shell.module, ghModule);
    const call = async (key: string, input: unknown): Promise<unknown> => {
      const path = key.split(".");
      return outputValue(await invokePath(path, input, { registry }), path);
    };
    return { calls: shell.calls, call };
  }

  it("start gh with TZ=UTC when the host sets no TZ, and keep the variables of the procedure", async () => {
    vi.stubEnv("TZ", "");
    const { calls, call } = fake();
    await call("gh.pr.list", { repo: "owner/name" });
    await call("gh.api", { endpoint: "repos/{owner}/{repo}", repo: "owner/name" });
    expect(calls.map((each) => each.env)).toEqual([{ TZ: "UTC" }, { TZ: "UTC", GH_REPO: "owner/name" }]);
  });

  it("add no variable when the host sets TZ", async () => {
    vi.stubEnv("TZ", "America/Chicago");
    const { calls, call } = fake();
    await call("gh.pr.list", { repo: "owner/name" });
    expect(calls[0]?.env).toBeUndefined();
  });
});

describe("the entry ./time-zone", () => {
  // A script that starts gh imports this entry. An import here loads the procedures, zod and the client into each script.
  it("imports no module, and the package exports it", () => {
    const source = readFileSync(new URL("./time-zone.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/^\s*import[\s{*"']/mu);
    expect(source).not.toMatch(/^\s*export\s[^;]*\sfrom\s*["']/mu);
    expect(source).not.toMatch(/\bimport\s*\(/u);
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, { import: string }> };
    expect(pkg.exports["./time-zone"]?.import).toBe("./dist/time-zone.js");
  });
});
