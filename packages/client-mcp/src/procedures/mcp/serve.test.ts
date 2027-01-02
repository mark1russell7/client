/** `mcp.serve` exposes only a tool surface: the given namespaces, or the surface of its bundles. */

import { afterEach, describe, it, expect, vi } from "vitest";
import { createRegistry, defineProcedure, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { log } from "../../log.js";
import { mcpServeProcedure, prepareServe } from "./serve.js";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** A registry with a procedure for each key. */
const registryOf = (...keys: string[]): ProcedureRegistry =>
  createRegistry({
    name: "serve-test",
    procedures: keys.map((key) =>
      defineProcedure({
        path: key.split("."),
        input: z.object({}),
        output: z.string(),
        metadata: { description: `The procedure ${key}.`, effects: { reads: [], writes: [] } },
        handler: () => key,
      }),
    ),
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("mcp.serve tool surface", () => {
  it("exposes the given namespaces, less the excluded keys", async () => {
    const { expose, warning } = await prepareServe({ namespaces: ["docker", "lib"], exclude: ["lib.new"] }, process.cwd(), registryOf("docker.ps", "lib.scan", "lib.new", "shell.exec"));
    expect(warning).toBeUndefined();
    expect(expose(["docker", "ps"])).toBe(true);
    expect(expose(["lib", "scan"])).toBe(true);
    expect(expose(["lib", "new"])).toBe(false);
    expect(expose(["shell", "exec"])).toBe(false);
  });

  it("names each namespace that gives no tool, and each excluded key that hides nothing", async () => {
    const warn = vi.spyOn(log, "warn");
    const { host, warning } = await prepareServe({ namespaces: ["docker", "dokcer", "lib"], exclude: ["docker.rm", "docker.ps"] }, process.cwd(), registryOf("docker.ps", "docker.up"));
    expect(warning).toBe("No procedure of the registry is in dokcer, lib, so these namespaces give no tool.");
    expect(host.tools().map((tool) => tool.name)).toEqual(["docker.up"]);
    expect(warn.mock.calls).toEqual([["An excluded key matches no procedure, so it hides nothing", { "mcp.exclude": "docker.rm" }]]);
  });

  it("has an output schema, and its descriptions give the defaults and no history", () => {
    const output = z.toJSONSchema(mcpServeProcedure.output as z.ZodType) as unknown as { required?: string[] };
    expect(output.required).toEqual(["success", "transport", "toolCount", "serverName"]);
    const input = z.toJSONSchema(mcpServeProcedure.input as z.ZodType, { io: "input" }) as unknown as { properties: Record<string, { description: string }> };
    expect(input.properties["transport"]?.description).toBe("The transport. Only stdio is possible.");
    expect(input.properties["name"]?.description).toContain('"procedure-server"');
    expect(input.properties["toolTimeoutMs"]?.description).toContain("600000");
  });

  it("exposes nothing, with a warning, when no bundle can be loaded and no namespaces are given", async () => {
    const empty = mkdtempSync(join(tmpdir(), "mcp-serve-"));
    try {
      const { expose, warning } = await prepareServe({}, empty);
      expect(expose(["shell", "exec"])).toBe(false);
      expect(expose(["client", "chain"])).toBe(false);
      expect(warning).toContain("cannot be loaded");
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  // The mutation tests run in a copy of this one package, so impl-mcp-dev is not next to it
  it.skipIf(process.env["STRYKER_MUTATOR_WORKER"] !== undefined)("takes the surface of the bundles of a project", async () => {
    // impl-mcp-dev depends on bundle-mcp, so the bundle resolves from its folder
    const { expose, warning } = await prepareServe({}, join(packageDir, "..", "impl-mcp-dev"));
    expect(warning).toBeUndefined();
    expect(expose(["docker", "ps"])).toBe(true);
    expect(expose(["vitest", "watch"])).toBe(false);
    expect(expose(["shell", "exec"])).toBe(false);
  }, 60_000);
});
