/**
 * The bundle with only pnpm: the same six pnpm tools as the full bundle, the same exclusions, and
 * none of the other modules. The memory of its server at start is in the README.
 */

import { describe, it, expect } from "vitest";
import { createRegistry, pathToKey, type ProcedureModule } from "@procedures/client";
import { mcpNamespaces as fullNamespaces, mcpExclude as fullExclude, bundleMcpModules } from "../module.js";
import { bundlePnpmModules, mcpExclude, mcpNamespaces } from "./module.js";

const toolKeys = (modules: readonly ProcedureModule[], namespaces: readonly string[], exclude: readonly string[]): string[] =>
  createRegistry(...modules)
    .getAll()
    .filter((procedure) => procedure.handler && namespaces.includes(procedure.path[0] ?? "") && !exclude.includes(pathToKey(procedure.path)))
    .map((procedure) => pathToKey(procedure.path))
    .sort();

describe("bundle-mcp/pnpm", () => {
  it("has the namespace pnpm and no other", () => {
    expect(mcpNamespaces).toEqual(["pnpm"]);
    expect(fullNamespaces).toContain("pnpm");
  });

  it("has the same tools as the pnpm namespace of the full bundle", () => {
    const narrow = toolKeys(bundlePnpmModules, mcpNamespaces, mcpExclude);
    const full = toolKeys(bundleMcpModules, ["pnpm"], fullExclude);
    expect(narrow).toEqual(["pnpm.add", "pnpm.install", "pnpm.list", "pnpm.outdated", "pnpm.remove", "pnpm.why"]);
    expect(narrow).toEqual(full);
  });

  it("has the same exclusions: each one is in the list of the full bundle, and each pnpm exclusion of the full bundle is here", () => {
    expect(mcpExclude.length).toBeGreaterThan(0);
    for (const key of mcpExclude) expect(fullExclude, key).toContain(key);
    expect(fullExclude.filter((key) => key.startsWith("pnpm."))).toEqual([...mcpExclude]);
  });

  it("registers pnpm.*, the shell.* procedures that pnpm calls, and the core procedures of each registry", () => {
    const namespaces = new Set(
      createRegistry(...(bundlePnpmModules))
        .getAll()
        .map((procedure) => procedure.path[0]),
    );
    expect([...namespaces].sort()).toEqual(["client", "pnpm", "procedure", "shell"]);
  });
});
