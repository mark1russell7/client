/** The entries of the package: what each one loads, and the examples of the README against the types of the sources. */

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scratch } from "../test/scratch.js";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));

/** This function gives each module that a source file loads at its start, through the sources of this package. A type loads nothing. */
function staticImports(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(join(PACKAGE, "src", file), "utf8");
  for (const [, types, name] of source.matchAll(/^(?:import|export)\s+(type\s)?(?:[^"';]*?\sfrom\s+)?"([^"]+)";/gm)) {
    if (types !== undefined || name === undefined) continue;
    if (name.startsWith("./")) staticImports(name.slice(2).replace(/\.js$/, ".ts"), seen);
    else seen.add(name);
  }
  return seen;
}

describe("the modules that an entry loads", () => {
  it("loads no HTTP package for the search of a browser, and none for a render with no host policy", () => {
    const find = staticImports("browser.ts");
    expect([...find].filter((name) => name.endsWith(".ts")).sort()).toEqual(["browser.ts", "browsers.ts", "env-folder.ts"]);
    expect([...find]).not.toContain("@procedures/http");
    const root = staticImports("index.ts");
    expect(root.has("run.ts")).toBe(true);
    expect([...root]).not.toContain("@procedures/http");
  });

  it("loads no module of Node.js for the bookmarks, because a page uses that entry", () => {
    expect([...staticImports("bookmarks.ts")].filter((name) => name.startsWith("node:"))).toEqual([]);
  });
});

describe("the README", () => {
  it("has examples that compile", () => {
    const folder = scratch();
    const readme = readFileSync(join(PACKAGE, "README.md"), "utf8");
    const examples = [...readme.matchAll(/^```ts\n([\s\S]*?)^```$/gm)].map(([, code]) => code!);
    expect(examples.length).toBeGreaterThan(5);
    for (const [index, code] of examples.entries()) writeFileSync(join(folder, `example-${index}.ts`), `${code}\nexport {};\n`);
    // The values that an example takes from its reader: an installed Playwright, a page of it and a chosen file
    writeFileSync(
      join(folder, "given.d.ts"),
      `declare module "playwright" { export const chromium: { executablePath(): string; launch(options?: object): Promise<import("@procedures/browser").ShotBrowser> }; }
declare const page: import("@procedures/browser").QuietPage & { goto(url: string): Promise<unknown> };
declare const watchNetwork: typeof import("@procedures/browser").watchNetwork;
declare const chosenFile: File;`,
    );
    const modules = join(PACKAGE, "node_modules");
    const compilerOptions = {
      target: "es2024",
      module: "nodenext",
      moduleResolution: "nodenext",
      lib: ["es2024", "dom", "dom.iterable"],
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      types: ["node"],
      typeRoots: [join(modules, "@types")],
      paths: {
        "@procedures/browser": [join(PACKAGE, "src", "index.ts")],
        "@procedures/browser/bookmarks": [join(PACKAGE, "src", "bookmarks.ts")],
        "@procedures/browser/find": [join(PACKAGE, "src", "browser.ts")],
        "@procedures/http": [join(modules, "@procedures", "http", "dist", "index.d.ts")],
      },
    };
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({ compilerOptions, include: ["*.ts"] }));
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "lib", "tsc.js");
    const { stdout, status } = spawnSync(process.execPath, [tsc, "-p", folder], { encoding: "utf8" });
    expect(stdout).toBe("");
    expect(status).toBe(0);
  }, 60_000);
});
