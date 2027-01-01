/**
 * The entries `./module` and `./register` do not load the `yaml` package at import (roadmap O50).
 *
 * esbuild bundles each entry from its source file and writes a metafile. The test follows the
 * static imports of the entry and collects the packages that they name. A dynamic `import()` does
 * not count: the YAML procedures load `yaml` when they first start. The root still loads `yaml`,
 * because it exports the synchronous functions `parseYaml` and `stringifyYaml`.
 *
 * The light entries `./csv`, `./value`, `./pointer`, `./patch` and `./yaml` have the plain functions. They reach no
 * `@procedures/client` and no `zod`. A limit holds the minified size of each one, with its packages.
 */

import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };

/** This function gives the package of an import: `@scope/name` or `name`, without a subpath. */
function packageOf(specifier: string): string {
  return specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
}

/**
 * This function gives the packages that the static imports of a source file reach, and the number
 * of files that it follows. The path of the file is relative to the folder of the package: vitest
 * starts in that folder. The package has no Node types, so the test does not read `import.meta.url`.
 */
async function staticImports(entry: string): Promise<{ packages: Set<string>; files: number }> {
  const { metafile } = await build({ entryPoints: [entry], bundle: true, write: false, metafile: true, platform: "node", format: "esm", packages: "external", logLevel: "silent" });
  expect(metafile.inputs[entry], `the metafile has the entry ${entry}`).toBeDefined();
  const packages = new Set<string>();
  const seen = new Set([entry]);
  const queue = [entry];
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    for (const imported of metafile.inputs[file]?.imports ?? []) {
      if (imported.kind === "dynamic-import") continue;
      if (imported.external) packages.add(packageOf(imported.path));
      else if (!seen.has(imported.path)) {
        seen.add(imported.path);
        queue.push(imported.path);
      }
    }
  }
  return { packages, files: seen.size };
}

/** The modules of the light entries. */
const ENTRIES = {
  csv: () => import("./csv-entry.js"),
  value: () => import("./value-entry.js"),
  pointer: () => import("./pointer-entry.js"),
  patch: () => import("./patch-entry.js"),
  yaml: () => import("./yaml-entry.js"),
} as const;

/** The light entries: the packages that each one reaches, and the limit of its minified size in bytes, without `yaml`. */
const LIGHT: readonly { name: keyof typeof ENTRIES; packages: string[]; limit: number }[] = [
  // About 3,700 bytes are parts of `@mark1russell7/optional/read` that a bundler keeps although this entry does not use them
  { name: "csv", packages: ["@mark1russell7/optional"], limit: 8_500 },
  { name: "value", packages: ["@mark1russell7/optional"], limit: 6_400 },
  { name: "pointer", packages: ["@mark1russell7/optional"], limit: 8_200 },
  { name: "patch", packages: ["@mark1russell7/optional"], limit: 12_700 },
  { name: "yaml", packages: ["@mark1russell7/optional", "yaml"], limit: 11_300 },
];

/** This function gives the size of an entry in bytes: one minified file with its packages. The package `yaml` stays outside, because its size is not ours. */
async function bundleSize(entry: string): Promise<number> {
  const { outputFiles } = await build({ entryPoints: [entry], bundle: true, write: false, minify: true, platform: "node", format: "esm", external: ["yaml"], logLevel: "silent" });
  return outputFiles[0]!.contents.length;
}

describe("the start of @procedures/json (O50)", () => {
  it.each(["src/module.ts", "src/register.ts"])("%s does not load yaml at import", async (entry) => {
    const { packages, files } = await staticImports(entry);
    expect(files, "the check follows the imports of the entry").toBeGreaterThan(1);
    expect(packages.has("@procedures/client"), "the check sees the packages of the entry").toBe(true);
    expect(packages.has("yaml")).toBe(false);
  });

  it("the check finds the static import of yaml in src/yaml.ts", async () => {
    expect((await staticImports("src/yaml.ts")).packages.has("yaml")).toBe(true);
  });

  it.each(LIGHT)("./$name reaches only the packages $packages", async ({ name, packages }) => {
    const reached = await staticImports(`src/${name}-entry.ts`);
    expect(reached.files, "the check follows the imports of the entry").toBeGreaterThan(1);
    expect([...reached.packages].sort()).toEqual(packages);
  });

  it.each(LIGHT)("./$name has at most $limit bytes", async ({ name, limit }) => {
    const size = await bundleSize(`src/${name}-entry.ts`);
    expect(size, "the bundle has the functions of the entry").toBeGreaterThan(limit / 2);
    expect(size).toBeLessThanOrEqual(limit);
  });

  it("the limits are far below the size of the root", async () => {
    expect(await bundleSize("src/index.ts")).toBeGreaterThan(5 * Math.max(...LIGHT.map(({ limit }) => limit)));
  });

  it.each(LIGHT)("./$name exports only functions of the root", async ({ name }) => {
    const root = (await import("./index.js")) as Record<string, unknown>;
    const entry = Object.entries((await ENTRIES[name]()) as Record<string, unknown>);
    expect(entry.length).toBeGreaterThan(1);
    for (const [key, value] of entry) expect(value, key).toBe(root[key]);
  });

  it("the package gives each light entry, and no entry without a gate", () => {
    const entries = Object.entries(manifest.exports).filter(([, target]) => target.default.endsWith("-entry.js"));
    expect(entries.map(([path, target]) => [path, target.default]).sort()).toEqual(LIGHT.map(({ name }) => [`./${name}`, `./dist/${name}-entry.js`]).sort());
  });
});
