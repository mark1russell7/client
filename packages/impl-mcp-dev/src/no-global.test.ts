/**
 * The dev-tools host refuses `global: true` for the pnpm tools. A rule that allows `pnpm.add` for
 * the dependencies of one project must not allow a change of the global packages of the computer.
 *
 * 1. The interceptor refuses a `pnpm` call with `global: true`, and passes each other call.
 * 2. The host refuses it for `pnpm.add` and `pnpm.remove`, also inside a program of `client.chain`,
 *    with the bundle of all tools and with the bundle of only pnpm. The refused call starts no
 *    program: the lease of the test writes a line in a file for each command that it runs.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InvocationError, pathToMethod, type Invocation } from "@procedures/client";
import type { McpServerConfig } from "./config.js";
import { createDevToolsHost, type DevToolsHost } from "./host.js";
import { globalRefusalMessage, isPnpmGlobalCall, noPnpmGlobalInterceptor } from "./no-global.js";

describe("isPnpmGlobalCall", () => {
  const cases: Array<[string, string, unknown, boolean]> = [
    ["add with global true", "pnpm.add", { packages: ["zod"], global: true }, true],
    ["remove with global true", "pnpm.remove", { packages: ["zod"], global: true }, true],
    ["link with global true", "pnpm.link", { global: true }, true],
    ["add with global false", "pnpm.add", { packages: ["zod"], global: false }, false],
    ["add with no global", "pnpm.add", { packages: ["zod"] }, false],
    ["install with no input", "pnpm.install", undefined, false],
    ["input that is not an object", "pnpm.add", "global", false],
    ["null input", "pnpm.add", null, false],
    ["global as a text", "pnpm.add", { global: "true" }, false],
    ["global as a number", "pnpm.add", { global: 1 }, false],
    ["another namespace with global true", "docker.run", { global: true }, false],
    ["a name that only starts like pnpm", "pnpmx.add", { global: true }, false],
  ];
  it.each(cases)("%s", (_name, key, input, expected) => {
    expect(isPnpmGlobalCall(key, input)).toBe(expected);
  });
});

describe("noPnpmGlobalInterceptor", () => {
  const call = (path: string[], input: unknown): Invocation => ({ path, input, depth: 0, metadata: {} }) as unknown as Invocation;
  const interceptor = noPnpmGlobalInterceptor();

  it("refuses with FORBIDDEN, names the tool, and does not call next", async () => {
    let called = false;
    const error = await interceptor(call(["pnpm", "add"], { packages: ["zod"], global: true }), async () => {
      called = true;
      return undefined as never;
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(InvocationError);
    expect(error).toMatchObject({ code: "FORBIDDEN", path: ["pnpm", "add"], message: globalRefusalMessage("pnpm.add") });
    expect(called).toBe(false);
  });

  it("passes a call with no global change to next", async () => {
    const sentinel = Symbol("next") as never;
    expect(await interceptor(call(["pnpm", "add"], { packages: ["zod"] }), async () => sentinel)).toBe(sentinel);
    expect(await interceptor(call(["pnpm", "list"], { global: false }), async () => sentinel)).toBe(sentinel);
  });
});

describe.each([
  ["the bundle of all tools", "@procedures/bundle-mcp", true],
  ["the bundle of only pnpm", "@procedures/bundle-mcp/pnpm", false],
])("the dev-tools host with %s", (_name, bundle, hasPrograms) => {
  // The lease of the test is Node with a script that adds a line to a file for each command
  const savedExecPath = process.env["npm_execpath"];
  let folder: string;
  let marker: string;
  let script: string;
  let host: DevToolsHost;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "mcp-pnpm-global-"));
    marker = join(folder, "commands.txt");
    script = join(folder, "pnpm.cjs");
    writeFileSync(script, "");
    process.env["npm_execpath"] = script;
    const lease = [process.execPath, "-e", "require('node:fs').appendFileSync(process.argv[1], process.argv.slice(2).join(' ') + '\\n')", marker];
    const config: McpServerConfig = { bundles: [bundle], serverName: "test", serverVersion: "0", debug: false, toolTimeoutMs: 0, pnpmLease: lease };
    host = await createDevToolsHost(config);
  });

  afterAll(() => {
    if (savedExecPath === undefined) delete process.env["npm_execpath"];
    else process.env["npm_execpath"] = savedExecPath;
    rmSync(folder, { recursive: true, force: true });
  });

  async function handle(path: string[], payload: unknown): Promise<{ type: string; code?: string; message?: string }> {
    const response = await host.server.handle({ id: "no-global", method: pathToMethod(path), payload, metadata: {} });
    return response.status as { type: string; code?: string; message?: string };
  }

  /** The pnpm arguments of each command that the lease ran, one line each. */
  const commands = (): string => (existsSync(marker) ? readFileSync(marker, "utf8").replaceAll(`${process.execPath} ${script} `, "") : "");

  it("refuses pnpm.add and pnpm.remove with global: true, and runs no command", async () => {
    for (const name of ["add", "remove"]) {
      const status = await handle(["pnpm", name], { packages: ["zod"], global: true });
      expect(status, name).toMatchObject({ type: "error", code: "FORBIDDEN" });
      expect(JSON.stringify(status)).toContain(globalRefusalMessage(`pnpm.${name}`));
    }
    expect(commands()).toBe("");
  }, 60_000);

  it("still runs pnpm.add and pnpm.remove with global: false or no global option", async () => {
    expect(await handle(["pnpm", "add"], { packages: ["zod"], global: false })).toMatchObject({ type: "success" });
    expect(await handle(["pnpm", "remove"], { packages: ["zod"] })).toMatchObject({ type: "success" });
    expect(commands().trim().split("\n")).toEqual(["add zod", "remove zod"]);
  }, 60_000);

  it.runIf(hasPrograms)("refuses a global change inside a program, and no step starts", async () => {
    const before = commands();
    const status = await handle(["client", "chain"], {
      steps: [{ $proc: ["pnpm", "add"], input: { packages: ["left-pad"], global: true } }],
    });
    expect(status).toMatchObject({ type: "error" });
    expect(JSON.stringify(status)).toContain("global");
    expect(commands()).toBe(before);
  }, 60_000);

  it.skipIf(hasPrograms)("serves no program tool: client.chain is not a tool of the bundle of only pnpm", async () => {
    expect(await handle(["client", "chain"], { steps: [] })).toMatchObject({ type: "error" });
  });
});
