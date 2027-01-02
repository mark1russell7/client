/**
 * mcp.serve exposes only a tool surface (architecture review 3.2). Before, it exposed every
 * procedure of the registry, shell.exec too.
 */

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PassThrough } from "node:stream";
import * as z from "zod";
import { ProcedureRegistry, createProcedure, createRegistry, type ProcedureContext } from "@procedures/client";
import { createMcpHost } from "../../host.js";
import { claimStdio, processStdioInUse } from "../../transport/stdio.js";
import { mcpServeProcedure, prepareServe } from "./serve.js";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

describe("mcp.serve tool surface", () => {
  it("exposes the given namespaces, less the excluded keys", async () => {
    const { expose, warning } = await prepareServe({ namespaces: ["docker", "lib"], exclude: ["lib.new"] });
    expect(warning).toBeUndefined();
    expect(expose(["docker", "ps"])).toBe(true);
    expect(expose(["lib", "scan"])).toBe(true);
    expect(expose(["lib", "new"])).toBe(false);
    expect(expose(["shell", "exec"])).toBe(false);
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

describe("the limits of the call of mcp.serve", () => {
  const step = (name: string, writes: string[]) =>
    createProcedure()
      .path(["app", name])
      .input(z.object({}))
      .output(z.string())
      .meta({ description: name, effects: { reads: [], writes } })
      .handler(async () => name)
      .build();
  const registry = (): ProcedureRegistry => createRegistry({ name: "serve-limits", procedures: [step("read", []), step("write", ["fs"]), step("secret", [])] });
  const serve = (context: Partial<ProcedureContext>): Promise<unknown> =>
    Promise.resolve(mcpServeProcedure.handler!({ transport: "stdio", namespaces: ["app"] } as never, { metadata: {}, ...context } as ProcedureContext));

  it("does not start from a tool call of MCP, and not on a stdio that a server uses", async () => {
    await expect(serve({ metadata: { transport: "mcp" } })).rejects.toMatchObject({ code: "FORBIDDEN", message: expect.stringContaining("from a tool call") as unknown });
    const free = claimStdio(process.stdin, process.stdout);
    try {
      await expect(serve({})).rejects.toMatchObject({ code: "FORBIDDEN", message: expect.stringContaining("already") as unknown });
    } finally {
      free();
    }
    expect(processStdioInUse()).toBe(false);
  });

  it("opens no procedure outside the expose rule and the capability of the call", async () => {
    const within = { expose: (path: readonly string[]) => path[1] !== "secret", capability: { effects: { writes: [] }, deadline: 1 } };
    const { host, expose } = await prepareServe({ namespaces: ["app"], strictCalls: false, within, faces: {} }, undefined, registry());
    expect(host.tools().map((tool) => tool.name)).toEqual(["app.read"]);
    expect([expose(["app", "write"]), expose(["app", "secret"]), expose(["other", "read"])]).toEqual([false, false, false]);
    expect(host.policy.strictCalls).toBe(true);
    // The deadline belongs to the call that starts the server, not to the calls of the server
    expect(host.policy.capabilityOf?.()).toEqual({ effects: { writes: [] } });
    const open = await prepareServe({ namespaces: ["app"], strictCalls: false, faces: {} }, undefined, registry());
    expect([open.host.tools().length, open.host.policy.strictCalls]).toEqual([3, false]);
  });

  it("gives one stdio to one server at a time", async () => {
    const stdio = { stdin: new PassThrough(), stdout: new PassThrough(), stopOnEnd: false };
    const hostOf = () => createMcpHost({ registry: registry(), surface: ["app.*"], faces: { stdio } });
    const first = hostOf();
    await first.start();
    await expect(hostOf().start()).rejects.toThrow("An MCP server uses this stdio already");
    await first.stop();
    const next = hostOf();
    await next.start();
    await next.stop();
  });
});
