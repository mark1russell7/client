/**
 * The entries of `@procedures/client` other than `./node` do not load `ws` or `express` at import
 * (roadmap O50). CLI-6 step 2 moved the server transports to `./node`. This test keeps it so.
 *
 * esbuild bundles each entry from its source file and writes a metafile. The test follows the
 * static imports of the entry and collects the packages that they name. A dynamic `import()` does
 * not count, because it loads a package only at its first use.
 *
 * The same walk examines the server engine. The engine does not reach the texts of the error codes,
 * so a bundle of the engine does not get them (roadmap O95).
 *
 * The engine also does not reach the publisher of the remote events or the collection procedures
 * (roadmap O121). Two checks keep it so: the walk of the imports, and a bundle of a small server
 * from the browser entry after esbuild removes the unused code.
 *
 * Some modules load at their first use: the subscriber of the remote events, the routes, the rules
 * of the narrowing, the search and the manifest. The engine reads the limits through an interface. The last group
 * keeps them out of the static imports, because a browser worker pays for each static import.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));

/** The exports map of the package: each subpath and its file for the condition `import`. */
const EXPORTS = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, { import: string }> }).exports;

/** This function gives the source file of an entry: `./dist/x/index.js` becomes `src/x/index.ts`. */
function sourceOf(subpath: string): string {
  return EXPORTS[subpath]!.import.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts");
}

/** This function gives the package of an import: `@scope/name` or `name`, without a subpath. */
function packageOf(specifier: string): string {
  return specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
}

/** This function gives the packages that the static imports of a source file reach, and the files that it follows. */
async function staticImports(entry: string): Promise<{ packages: Set<string>; files: number; sources: Set<string> }> {
  const { metafile } = await build({ absWorkingDir: PACKAGE, entryPoints: [entry], bundle: true, write: false, metafile: true, platform: "node", format: "esm", packages: "external", logLevel: "silent" });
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
  return { packages, files: seen.size, sources: seen };
}

const ENTRIES = Object.keys(EXPORTS).filter((subpath) => subpath !== "./node");

describe("the start of @procedures/client (O50)", () => {
  it("examines the root and the other entries", () => {
    expect(ENTRIES).toContain(".");
    expect(ENTRIES.length).toBeGreaterThan(5);
  });

  it.each(ENTRIES)("%s does not load ws or express at import", async (subpath) => {
    const { packages, files } = await staticImports(sourceOf(subpath));
    // An entry of one file, for example ./observed, imports only packages. The walk then follows no other file.
    expect(files - 1 + packages.size, "the check follows the imports of the entry: a file or a package").toBeGreaterThan(0);
    expect(packages.has("ws")).toBe(false);
    expect(packages.has("express")).toBe(false);
  });

  // ./node loads ws at its first use since roadmap O93, so the control is a package that ./node imports at its start
  it("the check finds @mark1russell7/service in ./node", async () => {
    expect((await staticImports(sourceOf("./node"))).packages.has("@mark1russell7/service")).toBe(true);
  });
});

describe("the server engine (O95)", () => {
  it.each(["src/server/server-engine.ts", "src/server/procedure-server.ts", "src/procedures/interceptors.ts"])("%s does not reach the texts of the error codes", async (entry) => {
    const { sources } = await staticImports(entry);
    expect([...sources], "the check follows the imports to the known codes").toContain("src/client/errors/known-codes.ts");
    expect([...sources].filter((file) => /client\/errors\/(http-errors|registry)\.ts$/.test(file))).toEqual([]);
  });
});

/** This function gives the files with code in the bundle of a small server: the class comes from the browser entry. */
async function serverBundle(server: "ServerEngine" | "ProcedureServer"): Promise<string[]> {
  const contents = `import { ${server}, ProcedureRegistry } from "./src/browser.ts";
export const server = new ${server}({ registry: new ProcedureRegistry(), autoRegister: true });`;
  const { metafile } = await build({ absWorkingDir: PACKAGE, stdin: { contents, resolveDir: PACKAGE, loader: "ts" }, bundle: true, write: false, metafile: true, platform: "browser", format: "esm", packages: "external", logLevel: "silent" });
  const [output] = Object.values(metafile.outputs);
  return Object.entries(output!.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([file]) => file);
}

/** The modules of the two folders that each call uses: the bus, its types, and the precondition of a call. */
const EACH_SERVER = new Set(["src/events/bus.ts", "src/events/types.ts", "src/procedures/collection/precondition.ts"]);

/** This function keeps the files of the remote events and of the collection procedures that only some servers use. */
function optionalParts(files: Iterable<string>): string[] {
  return [...files].filter((file) => /^src\/(events|procedures\/collection)\//.test(file) && !EACH_SERVER.has(file)).sort();
}

describe("a server with no remote events (O121)", () => {
  it("the engine imports no module of the events other than the bus, and no collection procedure", async () => {
    const { sources } = await staticImports("src/server/server-engine.ts");
    expect([...sources], "the check follows the imports to the bus").toContain("src/events/bus.ts");
    expect(optionalParts(sources)).toEqual([]);
  });

  it("the bundle of a small server from the browser entry has none of them", async () => {
    const files = await serverBundle("ServerEngine");
    expect(files, "the bundle has the engine").toContain("src/server/server-engine.ts");
    expect(files, "the bundle has the bus").toContain("src/events/bus.ts");
    expect(optionalParts(files)).toEqual([]);
  });

  it("the same checks find them in ProcedureServer, which takes the options of a publisher", async () => {
    const expected = ["publisher", "live-state", "remote", "recheck", "rows"].map((name) => `src/events/${name}.ts`);
    const { sources } = await staticImports("src/server/procedure-server.ts");
    expect(optionalParts(sources)).toEqual(expect.arrayContaining(expected));
    expect(optionalParts(await serverBundle("ProcedureServer"))).toEqual(expect.arrayContaining(expected));
  });
});

/** The modules that load at their first use, and the module of the limits, which only a host with limits loads. */
const ON_DEMAND = [
  "src/client/batch-executor.ts",
  "src/client/route-resolver.ts",
  "src/client/routes.ts",
  "src/events/remote.ts",
  "src/procedures/manifest.ts",
  "src/procedures/narrowing.ts",
  "src/procedures/search.ts",
  "src/server/limits.ts",
];

describe("the modules that load at their first use", () => {
  it.each(["src/client/client.ts", "src/server/server-engine.ts", "src/procedures/define-procedure.ts"])("%s imports none of them", async (entry) => {
    const { sources } = await staticImports(entry);
    expect(sources.size, "the check follows the imports").toBeGreaterThan(5);
    // The engine reaches the rules of the narrowing through one function of face-rules.ts. A bundler drops the rest of that module
    const free = entry.endsWith("server-engine.ts") ? ON_DEMAND.filter((file) => file !== "src/procedures/narrowing.ts") : ON_DEMAND;
    expect(free.filter((file) => sources.has(file))).toEqual([]);
  });

  it("the check finds the limits and the subscriber in ProcedureServer", async () => {
    const { sources } = await staticImports("src/server/procedure-server.ts");
    expect([...sources]).toEqual(expect.arrayContaining(["src/events/remote.ts", "src/server/limits.ts"]));
  });

  it("the bundle of a small server has no code of the limits", async () => {
    expect(await serverBundle("ServerEngine")).not.toContain("src/server/limits.ts");
    expect(await serverBundle("ProcedureServer")).toContain("src/server/limits.ts");
  });
});
