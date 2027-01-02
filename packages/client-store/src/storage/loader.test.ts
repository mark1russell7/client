/**
 * The handler loader imports only allowed modules (regression: BUGS-2026-07 M11, deep dive
 * CORE-7, DATA-11: a stored record could name `node:child_process` and run a shell command).
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { describe, it, expect } from "vitest";
import { createDynamicHandlerLoader } from "./serialization.js";
import { createSyncedRegistry } from "./factory.js";

describe("createDynamicHandlerLoader", () => {
  it("refuses URLs and paths, also when the allowlist would match them", async () => {
    const loader = createDynamicHandlerLoader(["*"]);
    for (const module of [
      "node:child_process",
      "data:text/javascript,export const run = 1",
      "file:///tmp/x.js",
      "C:\\temp\\x.js",
      "./local.js",
      "/abs/x.js",
      "\\\\share\\x.js",
    ]) {
      expect(await loader.load({ module, export: "execSync" })).toBeUndefined();
    }
  });

  it("imports only the listed modules", async () => {
    const loader = createDynamicHandlerLoader(["zod"]);
    expect(await loader.load({ module: "zod", export: "z" })).toBeDefined();
    expect(await loader.load({ module: "vitest", export: "describe" })).toBeUndefined();
  });

  it("matches a prefix that ends with *", async () => {
    const loader = createDynamicHandlerLoader(["zo*"]);
    expect(await loader.load({ module: "zod", export: "z" })).toBeDefined();
  });

  it("does not leave the package of a prefix", async () => {
    // A package without an exports field, next to a folder that is not in the allowlist
    const modules = join(import.meta.dirname, "../../node_modules");
    const open = await mkdtemp(join(modules, "loader-test-open-"));
    const other = await mkdtemp(join(modules, "loader-test-other-"));
    try {
      await writeFile(join(open, "package.json"), '{ "name": "open", "version": "1.0.0" }');
      await writeFile(join(open, "in.mjs"), 'export const run = () => "inside";');
      await writeFile(join(other, "evil.mjs"), 'export const run = () => "outside";');
      const [name, evil] = [basename(open), `${basename(other)}/evil.mjs`];
      const loader = createDynamicHandlerLoader([`${name}/*`]);
      expect(await loader.load({ module: `${name}/in.mjs`, export: "run" })).toBeDefined();
      for (const module of [
        `${name}/../${evil}`,
        `${name}/./../${evil}`,
        `${name}/.\t./${evil}`,
        `${name}/.\n./${evil}`,
        `${name}/%2e%2e/${evil}`,
        `${name}/..\\${evil}`,
        `${name}//in.mjs`,
      ]) {
        expect(await loader.load({ module, export: "run" }), JSON.stringify(module)).toBeUndefined();
      }
    } finally {
      await rm(open, { recursive: true, force: true });
      await rm(other, { recursive: true, force: true });
    }
  });

  it("is not the default of a synced registry", () => {
    const registry = createSyncedRegistry({ type: "memory" });
    expect(registry.getHandlerLoader()).toBeUndefined();
  });
});
