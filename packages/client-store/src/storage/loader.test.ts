/**
 * The handler loader imports only allowed modules (regression: BUGS-2026-07 M11, deep dive
 * CORE-7, DATA-11: a stored record could name `node:child_process` and run a shell command).
 */

import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createDynamicHandlerLoader } from "./serialization.js";
import { createSyncedRegistry } from "./factory.js";

describe("createDynamicHandlerLoader", () => {
  it("refuses URLs and paths, also when the allowlist would match them and the import works", async () => {
    const folder = mkdtempSync(join(tmpdir(), "handler-loader-"));
    try {
      const file = join(folder, "handler.mjs");
      writeFileSync(file, "export const run = 1;");
      const names: Array<[string, string]> = [
        ["node:child_process", "execSync"],
        ["data:text/javascript,export const run = 1", "run"],
        [pathToFileURL(file).href, "run"],
        [file, "run"],
        // The test and the loader are in one folder, so the name is the same module for the two
        ["./serialization.js", "getProcedureKey"],
      ];
      const loader = createDynamicHandlerLoader(["*", ...names.map(([module]) => module)]);
      for (const [module, name] of names) {
        // The export exists, so only the check of the loader can refuse it
        expect(((await import(/* @vite-ignore */ module)) as Record<string, unknown>)[name], module).toBeDefined();
        expect(await loader.load({ module, export: name }), module).toBeUndefined();
      }
      for (const module of ["C:\\temp\\x.js", "\\\\share\\x.js"]) expect(await loader.load({ module, export: "run" })).toBeUndefined();
    } finally {
      rmSync(folder, { recursive: true, force: true });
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

  it("is not the default of a synced registry", () => {
    const registry = createSyncedRegistry({ type: "memory" });
    expect(registry.getHandlerLoader()).toBeUndefined();
  });

  it("comes from registryOptions too, and the option of the top level wins", () => {
    const [one, two] = [createDynamicHandlerLoader([]), createDynamicHandlerLoader([])];
    const loaderOf = (config: object) => createSyncedRegistry({ type: "memory", ...config }).getHandlerLoader();
    expect(loaderOf({ registryOptions: { handlerLoader: one } })).toBe(one);
    expect(loaderOf({ registryOptions: { handlerLoader: one }, handlerLoader: two })).toBe(two);
  });
});
