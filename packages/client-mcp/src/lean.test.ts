/**
 * The lean server: its configuration, its bundles and its start under `run()`. The module files of
 * the test import nothing, so a file stands for the tools of another repository.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema, CreateTaskResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { fakeProcess } from "@mark1russell7/service/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LEAN_SERVER_HELP } from "./lean-help.js";
import { createLeanHost, FULL_SERVER_SETTINGS, leanConfig, runLeanServer, type LeanServerConfig } from "./lean.js";
import { log } from "./log.js";
import { loadBundleModule } from "./module-file.js";

const module = (name: string, writes: string): string => `
const any = { "~standard": { version: 1, vendor: "probe", validate: (value) => ({ value }) } };
const helper = { name: "${name}-helper", procedures: [{ path: ["${name}helper", "run"], input: any, output: any, metadata: { description: "A helper.", effects: { reads: [], writes: [] } }, handler: () => "helper" }] };
export default {
  name: "${name}",
  requires: [helper],
  procedures: [
    { path: ["${name}", "echo"], input: any, output: any, metadata: { description: "Gives its input.", effects: { reads: [], writes: [] } }, handler: (input) => input },
    { path: ["${name}", "save"], input: any, output: any, metadata: { description: "Writes.", effects: { reads: [], writes: ["${writes}"] } }, handler: () => "saved" },
  ],
};
export const mcpInstructions = "Read ${name}.echo first.";
`;

const config: LeanServerConfig = { bundles: [], serverName: "lean-test", serverVersion: "0", toolTimeoutMs: 0, readOnly: false, debug: false };
let folder: string;
let probe: string;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "lean-server-"));
  probe = join(folder, "probe.mjs");
  writeFileSync(probe, module("probe", "fs"));
  const bundle = join(folder, "node_modules", "lean-bundle");
  mkdirSync(bundle, { recursive: true });
  writeFileSync(join(bundle, "package.json"), JSON.stringify({ name: "lean-bundle", type: "module", exports: { ".": "./index.js", "./module": "./module.js" } }));
  writeFileSync(join(bundle, "module.js"), module("bundled", "fs"));
  const broken = join(folder, "node_modules", "broken-bundle");
  mkdirSync(broken, { recursive: true });
  writeFileSync(join(broken, "package.json"), JSON.stringify({ name: "broken-bundle", type: "module", exports: { "./module": "./module.js" } }));
  writeFileSync(join(broken, "module.js"), 'throw new Error("the bundle stops");\n');
});

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe("the configuration of the lean server", () => {
  it("has no default bundle: with no entry, the start is an error that names the variable", () => {
    for (const MCP_BUNDLES of [undefined, "", " , "]) expect(() => leanConfig({ MCP_BUNDLES })).toThrow(/MCP_BUNDLES names no bundle/);
  });

  it("has each setting in the text of --help", () => {
    const settings = ["MCP_BUNDLES", "MCP_LISTING", "MCP_READ_ONLY", "MCP_TOOL_TIMEOUT_MS", "MCP_SERVER_NAME", "MCP_SERVER_VERSION", "MCP_DEBUG"];
    expect(LEAN_SERVER_HELP.match(/MCP_[A-Z_]+/g)).toEqual(settings);
  });

  it("gives the default of each setting in the text of --help, and the values of the listing", () => {
    const { serverName, serverVersion, toolTimeoutMs, readOnly, debug } = leanConfig({ MCP_BUNDLES: "a" });
    const line = (name: string): string => LEAN_SERVER_HELP.split("\n").find((text) => text.includes(name)) ?? "";
    for (const [name, value] of Object.entries({ MCP_SERVER_NAME: serverName, MCP_SERVER_VERSION: serverVersion, MCP_TOOL_TIMEOUT_MS: toolTimeoutMs, MCP_READ_ONLY: readOnly, MCP_DEBUG: debug })) {
      expect(line(name)).toMatch(new RegExp(`Default: ${String(value).replaceAll(".", "\\.")}$`));
    }
    for (const listing of ["each", "search"]) expect(line("MCP_LISTING")).toContain(`${listing}: `);
  });

  it("uses the default for an empty text, and no space at the ends of a text", () => {
    for (const empty of ["", "  "]) {
      expect(leanConfig({ MCP_BUNDLES: "a", MCP_SERVER_NAME: empty, MCP_SERVER_VERSION: empty, MCP_TOOL_TIMEOUT_MS: empty, MCP_READ_ONLY: empty })).toEqual(leanConfig({ MCP_BUNDLES: "a" }));
    }
    expect(leanConfig({ MCP_BUNDLES: "a", MCP_SERVER_NAME: " vex ", MCP_READ_ONLY: " true " })).toMatchObject({ serverName: "vex", readOnly: true });
  });

  it("refuses a time limit that is not a number of zero or more", () => {
    for (const wrong of ["10m", "-1", "Infinity", "NaN"]) expect(() => leanConfig({ MCP_BUNDLES: "a", MCP_TOOL_TIMEOUT_MS: wrong }), wrong).toThrow(`not "${wrong}"`);
    expect(leanConfig({ MCP_BUNDLES: "a", MCP_TOOL_TIMEOUT_MS: "0" }).toolTimeoutMs).toBe(0);
  });

  it("knows each setting of the full server: it reads the setting, or it refuses it", () => {
    const full = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "impl-mcp-dev", "src", "config.ts"), "utf8");
    const names = new Set([...full.matchAll(/process\.env\["(MCP_[A-Z_]+)"\]/g)].map((match) => match[1]));
    expect(names.size).toBeGreaterThan(10);
    const known = new Set([...(LEAN_SERVER_HELP.match(/MCP_[A-Z_]+/g) ?? []), ...FULL_SERVER_SETTINGS]);
    expect([...names].filter((name) => !known.has(name!))).toEqual([]);
  });

  it("reads the bundles, the name, the listing, the time limit and the read-only rule", () => {
    expect(leanConfig({ MCP_BUNDLES: "a, ./b.mjs", MCP_SERVER_NAME: "vex", MCP_SERVER_VERSION: "2", MCP_LISTING: "search", MCP_TOOL_TIMEOUT_MS: "5", MCP_READ_ONLY: "1", MCP_DEBUG: "true" })).toEqual({
      bundles: ["a", "./b.mjs"],
      serverName: "vex",
      serverVersion: "2",
      listing: "search",
      toolTimeoutMs: 5,
      readOnly: true,
      debug: true,
    });
    expect(leanConfig({ MCP_BUNDLES: "a" })).toMatchObject({ serverName: "procedures-mcp", toolTimeoutMs: 600_000, readOnly: false, debug: false });
    expect(() => leanConfig({ MCP_BUNDLES: "a", MCP_LISTING: "all" })).toThrow(/MCP_LISTING/);
  });

  it("refuses each setting that only the full server has, so a root of the files is not silently absent", () => {
    for (const name of FULL_SERVER_SETTINGS) expect(() => leanConfig({ MCP_BUNDLES: "a", [name]: "" }), name).toThrow(`procedures-mcp does not have ${name}: start @procedures/mcp-dev-tools`);
  });
});

describe("the bundles of the lean server", () => {
  it("loads the module entry of a bundle from the packages of the folder that starts the server", async () => {
    const loaded = await loadBundleModule("lean-bundle", folder);
    expect([loaded.default.name, loaded.mcpNamespaces]).toEqual(["bundled", ["bundled"]]);
  });

  it("gives an error with the name of a bundle that is not there, and keeps the reason of a bundle that throws", async () => {
    await expect(loadBundleModule("no-such-bundle", folder)).rejects.toThrow(/the bundle no-such-bundle did not load its module entry: .*no-such-bundle/);
    await expect(loadBundleModule("broken-bundle", folder)).rejects.toThrow(/the bundle broken-bundle did not load its module entry: the bundle stops/);
  });

  it("gives an error with the name of a bundle whose load does not end", async () => {
    const slow = join(folder, "slow.mjs");
    writeFileSync(slow, "await new Promise(() => {});\n");
    // The slow bundle is the first one, so the limit of 20 ms does not depend on the load time of the other bundle.
    await expect(createLeanHost({ ...config, bundles: [slow, probe] }, {}, 20)).rejects.toThrow(`MCP_BUNDLES: the bundle ${slow} did not finish its load in 0.02 s`);
  });

  it("writes a warning for an excluded key that hides nothing", async () => {
    const warn = vi.spyOn(log, "warn");
    const file = join(folder, "exclude.mjs");
    writeFileSync(file, `${module("exclude", "fs")}export const mcpExclude = ["exclude.sav", "exclude.echo"];\n`);
    const host = await createLeanHost({ ...config, bundles: [file] }, {});
    expect(host.tools().map((tool) => tool.name)).toEqual(["exclude.save"]);
    expect(warn.mock.calls).toEqual([["An excluded key matches no procedure, so it hides nothing", { "mcp.exclude": "exclude.sav" }]]);
    warn.mockRestore();
  });

  it("refuses the call of a tool to a procedure that is not a tool, when the tool does not declare it", async () => {
    const file = join(folder, "strict.mjs");
    const call = (calls: string): string =>
      module("strict", "fs").replace("handler: (input) => input", 'handler: (input, ctx) => ctx.client.call(["stricthelper", "run"], {})').replace('description: "Gives its input."', `${calls}description: "Calls the helper."`);
    writeFileSync(file, call(""));
    const declared = join(folder, "declared.mjs");
    writeFileSync(declared, call('calls: ["stricthelper.run"], '));
    const answer = async (bundle: string): Promise<{ isError?: boolean; text: string }> => {
      const [near, far] = InMemoryTransport.createLinkedPair();
      const host = await createLeanHost({ ...config, bundles: [bundle] }, { sdk: far });
      await host.start();
      const client = new Client({ name: "lean-test", version: "0" });
      await client.connect(near);
      const result = await client.request({ method: "tools/call", params: { name: "strict.echo", arguments: {} } }, CallToolResultSchema);
      await host.stop();
      return { isError: result.isError === true, text: (result.content[0] as { text: string }).text };
    };
    const refused = await answer(file);
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("stricthelper");
    expect(await answer(declared)).toMatchObject({ isError: false, text: expect.stringContaining("helper") as string });
  });

  it("gives only the own procedures of a module as tools, and with read-only only those that change nothing", async () => {
    const all = await createLeanHost({ ...config, bundles: [probe] }, {});
    expect(all.tools().map((tool) => tool.name).sort()).toEqual(["probe.echo", "probe.save"]);
    const reads = await createLeanHost({ ...config, bundles: [probe], readOnly: true }, {});
    expect(reads.tools().map((tool) => tool.name)).toEqual(["probe.echo"]);
  });
});

describe("runLeanServer", () => {
  it("serves the tools and the instructions of a module file under the runner, and a signal stops it", async () => {
    const [near, far] = InMemoryTransport.createLinkedPair();
    const proc = fakeProcess();
    const { host, life } = await runLeanServer({ ...config, bundles: [probe] }, { process: proc }, { sdk: far });
    const client = new Client({ name: "lean-test", version: "0" });
    await client.connect(near);
    expect(client.getServerVersion()).toMatchObject({ name: "lean-test" });
    expect(client.getInstructions()).toBe("Read probe.echo first.");
    expect((await client.listTools()).tools.map((tool) => tool.name).sort()).toEqual(["probe.echo", "probe.save"]);
    const result = (await client.callTool({ name: "probe.echo", arguments: { a: 1 } })) as { content: { text: string }[] };
    expect(JSON.parse(result.content[0]?.text ?? "")).toEqual({ a: 1 });
    proc.signal("SIGTERM");
    await life.done;
    expect(host.state().running).toBe(false);
  });
});

describe("a long tool of a module file", () => {
  it("can run as a task on the lean server, as on its own server", async () => {
    const file = join(folder, "long.mjs");
    writeFileSync(file, module("long", "fs").replace('description: "Gives its input."', 'taskSupport: "optional", description: "Gives its input."'));
    const [near, far] = InMemoryTransport.createLinkedPair();
    const proc = fakeProcess();
    const { life } = await runLeanServer({ ...config, bundles: [file] }, { process: proc }, { sdk: far });
    const client = new Client({ name: "lean-test", version: "0" });
    await client.connect(near);
    expect((await client.listTools()).tools.map((tool) => [tool.name, tool.execution?.taskSupport]).sort()).toEqual([["long.echo", "optional"], ["long.save", undefined]]);
    const { task } = await client.request({ method: "tools/call", params: { name: "long.echo", arguments: { a: 1 }, task: {} } }, CreateTaskResultSchema);
    const result = await client.request({ method: "tasks/result", params: { taskId: task.taskId } }, CallToolResultSchema);
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({ a: 1 });
    proc.signal("SIGTERM");
    await life.done;
  });

  it.each([undefined, "search"] as const)("runs a tool that requires a task also as a normal call (listing: %s)", async (listing) => {
    const file = join(folder, `required-${listing}.mjs`);
    writeFileSync(file, module("long", "fs").replace('description: "Gives its input."', 'taskSupport: "required", description: "Gives its input."'));
    const [near, far] = InMemoryTransport.createLinkedPair();
    const proc = fakeProcess();
    const { life } = await runLeanServer({ ...config, bundles: [file], ...(listing !== undefined ? { listing } : {}) }, { process: proc }, { sdk: far });
    const client = new Client({ name: "lean-test", version: "0" });
    await client.connect(near);
    const params = listing === "search" ? { name: "call_tool", arguments: { name: "long.echo", input: { a: 1 } } } : { name: "long.echo", arguments: { a: 1 } };
    const result = await client.request({ method: "tools/call", params }, CallToolResultSchema);
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({ a: 1 });
    proc.signal("SIGTERM");
    await life.done;
  });
});

// The mutation tests run in a copy of this one package, so the other packages are not next to it
describe.skipIf(process.env["STRYKER_MUTATOR_WORKER"] !== undefined)("the install of the lean server", () => {
  const packages = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const manifest = (folder: string): { bin?: Record<string, string>; dependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; peerDependencies?: Record<string, string>; peerDependenciesMeta?: Record<string, { optional?: boolean }> } =>
    JSON.parse(readFileSync(join(packages, folder, "package.json"), "utf8")) as { dependencies?: Record<string, string> };

  it("needs only the host packages of the monorepo: no bundle and no compiler", () => {
    const own = manifest("client-mcp");
    expect(own.bin).toEqual({ "procedures-mcp": "./dist/bin.js" });
    // The closure over the packages of this monorepo. A new one here makes each first start from npm longer.
    const folders: Readonly<Record<string, string>> = { "@procedures/mcp": "mcp", "@procedures/client": "client" };
    const closure = new Set<string>();
    const add = (folder: string): void => {
      const { dependencies = {}, peerDependencies = {} } = manifest(folder);
      for (const name of [...Object.keys(dependencies), ...Object.keys(peerDependencies)].filter((name) => name.startsWith("@procedures/") && !closure.has(name))) {
        closure.add(name);
        const next = folders[name];
        if (next !== undefined) add(next);
      }
    };
    add("client-mcp");
    expect([...closure].sort()).toEqual(["@procedures/client", "@procedures/mcp"]);
  });

  it("brings no other package: npx installs each dependency and each peer that is not optional", () => {
    const { dependencies = {}, optionalDependencies = {}, peerDependencies = {}, peerDependenciesMeta = {} } = manifest("client-mcp");
    const installed = [...Object.keys(dependencies), ...Object.keys(optionalDependencies), ...Object.keys(peerDependencies).filter((name) => peerDependenciesMeta[name]?.optional !== true)];
    expect(installed).toEqual([]);
  });
});
