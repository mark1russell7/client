/** The file of an entry of a bundle: the forms of an `exports` map, and the two loaders that use it. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { exportTarget } from "./bundle-files.js";
import { loadBundleModule } from "./module-file.js";
import { importBundles, resolveBundleRegister } from "./surface.js";

let project: string;

/** This function writes a package into a folder: its `exports` map and its files. */
function packageAt(folder: string, name: string, exports: unknown, files: Readonly<Record<string, string>>): void {
  for (const [file, text] of Object.entries({ "package.json": JSON.stringify({ name, type: "module", exports }), ...files })) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), text);
  }
}

const bundle = (name: string, exports: unknown, files: Readonly<Record<string, string>>): void => packageAt(join(project, "node_modules", ...name.split("/")), name, exports, files);
const fileOf = (name: string, file: string): string => pathToFileURL(join(project, "node_modules", ...name.split("/"), file)).href;
const surface = (namespace: string): string => `export const mcpNamespaces = ["${namespace}"];\n`;
const moduleText = (name: string): string => `export default { name: "${name}", procedures: [{ path: ["${name}", "run"] }] };\n`;

beforeAll(() => {
  project = mkdtempSync(join(tmpdir(), "bundle-files-"));
});

afterAll(() => {
  rmSync(project, { recursive: true, force: true });
});

describe("exportTarget", () => {
  it.each<[string, unknown, string | undefined]>([
    ["a text", { "./register": "./a.js" }, "./a.js"],
    ["a condition", { "./register": { types: "./a.d.ts", import: "./a.js" } }, "./a.js"],
    ["conditions in a condition", { "./register": { node: { types: "./a.d.ts", import: "./a.js" }, default: "./b.js" } }, "./a.js"],
    ["a condition with no file for an import, and then the default", { "./register": { node: { require: "./a.cjs" }, default: "./b.js" } }, "./b.js"],
    ["a list", { "./register": [{ require: "./a.cjs" }, "./b.js"] }, "./b.js"],
    ["a pattern", { "./*": "./dist/*.js" }, "./dist/register.js"],
    ["the longest pattern", { "./*": "./dist/*.js", "./reg*": "./lib/*.js" }, "./lib/ister.js"],
    ["a key of its own before a pattern", { "./*": "./dist/*.js", "./register": "./a.js" }, "./a.js"],
    ["an entry that the map closes", { "./*": "./dist/*.js", "./register": null }, undefined],
    ["only a require condition", { "./register": { require: "./a.cjs" } }, undefined],
    ["an inherited name", {}, undefined],
    ["no map", undefined, undefined],
    ["a map of one text", "./index.js", undefined],
  ])("reads %s", (_name, exports, target) => {
    expect(exportTarget(exports, "./register")).toBe(target);
  });
});

describe("the register entry of a bundle", () => {
  it("is ./register, else ./register.js, else the file dist/register.js", () => {
    bundle("both", { "./register": { node: { import: "./new.js" } }, "./register.js": "./old.js" }, {});
    bundle("@scope/old", { "./register.js": "./old.js" }, {});
    bundle("no-map", undefined, { "dist/register.js": "" });
    expect(resolveBundleRegister("both", project)).toBe(fileOf("both", "new.js"));
    expect(resolveBundleRegister("@scope/old", join(project, "deep", "folder"))).toBe(fileOf("@scope/old", "old.js"));
    expect(resolveBundleRegister("no-map", project)).toBe(fileOf("no-map", "dist/register.js"));
  });

  it("is an error that names the bundle and the two entries, or the folder with no such package", () => {
    bundle("no-register", { ".": "./index.js" }, {});
    expect(() => resolveBundleRegister("no-register", project)).toThrow(/^no-register in .* has no export "\.\/register" or "\.\/register\.js"/);
    expect(() => resolveBundleRegister("not-there", project)).toThrow(`Cannot find not-there from ${project}`);
  });

  it("gives the surface of each bundle in the order of the list", async () => {
    bundle("first", { "./register": "./r.js" }, { "r.js": surface("one") });
    bundle("second", { "./register.js": { import: "./r.js" } }, { "r.js": surface("two") });
    expect((await importBundles(["second", "first"], project)).map((module) => module.mcpNamespaces)).toEqual([["two"], ["one"]]);
  });

  it("comes from the packages of this package without a folder, and the error names the bundle", async () => {
    await expect(importBundles(["not-there"])).rejects.toThrow(/not-there/);
    // The package is there, and it has no register entry
    await expect(importBundles(["vitest"])).rejects.toThrow(/register\.js.*vitest/);
  });
});

describe("the module entry of a bundle", () => {
  it("loads from a package that has only an import condition", async () => {
    bundle("import-only", { "./module": { import: "./m.js" } }, { "m.js": moduleText("only") });
    expect((await loadBundleModule("import-only", project)).mcpNamespaces).toEqual(["only"]);
  });

  it("says that the package has no module entry when the package is there", async () => {
    bundle("no-module", { ".": "./index.js" }, {});
    await expect(loadBundleModule("no-module", project)).rejects.toThrow(/no-module in .* has no export "\.\/module" for an import/);
  });

  it("loads from the package that holds the folder itself", async () => {
    const own = join(project, "own");
    packageAt(own, "own-bundle", { "./module": "./m.js" }, { "m.js": moduleText("own") });
    expect((await loadBundleModule("own-bundle", own)).default.name).toBe("own");
  });

  it("refuses a list of tools that is not a list of texts, and names the bundle", async () => {
    for (const line of ['export const mcpExclude = "text.run";', "export const mcpNamespaces = [1];"]) {
      const name = `wrong-${String(line.length)}`;
      bundle(name, { "./module": "./m.js" }, { "m.js": moduleText("text") + line });
      await expect(loadBundleModule(name, project)).rejects.toThrow(new RegExp(`MCP_BUNDLES: the bundle ${name}: The mcp\\w+ of a bundle is a list of texts`));
    }
  });
});
