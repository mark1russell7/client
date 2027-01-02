/**
 * The generator on a TypeScript source entry: a source package can be the input of a bundler, and its
 * imports can have no file extension. A declaration file keeps the resolution of Node.js.
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateExportsManifest } from "../generate.js";
import type { ExportsManifest } from "./types.js";

// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

describe("generateExportsManifest on the entry of a source package", () => {
  let folder = "";
  const manifestOf = (entry: string): ExportsManifest =>
    generateExportsManifest({ declarations: join(folder, entry), package: "source", namespace: ["source"], overlay: { effects: { reads: [], writes: [] } } });

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "procedures-source-entry-"));
    const files = {
      "package.json": '{ "name": "source", "type": "module" }',
      "bare.ts": "export function half(value: number): number { return value / 2; }\n",
      "script.ts": "export function twice(value: number): number { return value * 2; }\n",
      "typed.ts": "export function next(value: number): number { return value + 1; }\n",
      "index.ts": 'export * from "./bare";\nexport { twice } from "./script.js";\nexport { next } from "./typed.ts";\n',
      "index.d.ts": 'export { half } from "./bare";\nexport { twice } from "./script.js";\n',
    };
    for (const [name, text] of Object.entries(files)) writeFileSync(join(folder, name), text);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("reads an import with no extension, with .js and with .ts", () => {
    const manifest = manifestOf("index.ts");
    expect(manifest.procedures.map((procedure) => procedure.name)).toEqual(["half", "next", "twice"]);
    expect(manifest.exempt).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("keeps the resolution of Node.js for a declaration file, which needs the extension", () => {
    const manifest = manifestOf("index.d.ts");
    expect(manifest.procedures.map((procedure) => procedure.name)).toEqual(["twice"]);
    expect(manifest.exempt.map((entry) => entry.name)).toEqual(["half"]);
  }, GENERATE_TIMEOUT);

  it("names the package that owns the class of a handle, also through the link of a workspace", () => {
    const owner = join(folder, "packages", "pool");
    const user = join(folder, "packages", "user");
    mkdirSync(join(owner, "types"), { recursive: true });
    mkdirSync(join(user, "node_modules", "@own"), { recursive: true });
    const named = (name: string): string => JSON.stringify({ name, type: "module", types: "./types/index.d.ts" });
    writeFileSync(join(owner, "package.json"), named("@own/pool"));
    // A package.json with no name gives only the module type of its folder
    writeFileSync(join(owner, "types", "package.json"), '{ "type": "module" }');
    writeFileSync(join(owner, "types", "index.d.ts"), "export declare class Pool {\n  #size: number;\n  take(): number;\n}\nexport declare function makePool(size: number): Pool;\n");
    writeFileSync(join(user, "package.json"), named("@own/user"));
    writeFileSync(join(user, "index.d.ts"), 'import type { Pool } from "@own/pool";\nexport declare function pooled(size: number): Pool;\nexport declare function drain(pool: Pool): number;\n');
    symlinkSync(owner, join(user, "node_modules", "@own", "pool"), "dir");
    const kinds = (folderOf: string, entry: string, name: string): string[] => {
      const text = JSON.stringify(generateExportsManifest({ declarations: join(folderOf, entry), package: name, namespace: ["pool"], overlay: { effects: { reads: [], writes: [] } } }));
      return [...new Set(text.match(/@own\/[a-z]+#Pool/g))];
    };
    expect(kinds(user, "index.d.ts", "@own/user")).toEqual(["@own/pool#Pool"]);
    expect(kinds(owner, "types/index.d.ts", "@own/pool")).toEqual(["@own/pool#Pool"]);
  }, GENERATE_TIMEOUT);
});
