/** The tests of the store of parsed files: what it gives again, what it reads again, and what the generator parses. */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ts from "typescript-api";
import { SOURCE_FILES, generateExportsManifest } from "./generate.js";
import { SourceFileStore } from "./source-files.js";
import type { ExportsManifest } from "./types.js";

let folder: string;
let declarations: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "source-files-"));
  declarations = join(folder, "index.d.ts");
  writeFileSync(declarations, "export declare function first(value: string): string;\n");
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** The manifest of the declaration file of the test. */
function manifest(): ExportsManifest {
  return generateExportsManifest({ declarations, package: "demo", namespace: ["demo"] });
}

// The first manifest of a process parses the library of TypeScript. It runs here, so no test pays for it
generateExportsManifest({ declarations: join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports", "forms.d.ts"), package: "forms", namespace: ["forms"] });

describe("the store of parsed files", () => {
  it("gives the same parsed file to two hosts, and parses it one time", () => {
    const store = new SourceFileStore({});
    const first = store.hostIn(folder).getSourceFile(declarations, ts.ScriptTarget.ESNext);
    const second = store.hostIn(folder).getSourceFile(declarations, ts.ScriptTarget.ESNext);
    expect(first?.text).toContain("first");
    expect(second).toBe(first);
    expect(store.parsed).toBe(1);
  });

  it("gives a new parsed file after a change of the text, and no file after a removal", () => {
    const store = new SourceFileStore({});
    const read = () => store.hostIn(folder).getSourceFile(declarations, ts.ScriptTarget.ESNext);
    const first = read();
    writeFileSync(declarations, "export declare function second(value: string): string;\n");
    const second = read();
    expect(second).not.toBe(first);
    expect(second?.text).toContain("second");
    rmSync(declarations);
    expect(read()).toBeUndefined();
    expect(store.parsed).toBe(2);
  });

  it("keeps one parsed file for each module format", () => {
    const store = new SourceFileStore({});
    const read = (impliedNodeFormat: ts.ResolutionMode) =>
      store.hostIn(folder).getSourceFile(declarations, { languageVersion: ts.ScriptTarget.ESNext, impliedNodeFormat });
    const module = read(ts.ModuleKind.ESNext);
    const common = read(ts.ModuleKind.CommonJS);
    expect(module?.impliedNodeFormat).toBe(ts.ModuleKind.ESNext);
    expect(common?.impliedNodeFormat).toBe(ts.ModuleKind.CommonJS);
    expect(read(ts.ModuleKind.ESNext)).toBe(module);
  });

  it("keeps no more files than its limit, and the file with the oldest use goes first", () => {
    const store = new SourceFileStore({}, 2);
    const read = (name: string) => store.hostIn(folder).getSourceFile(join(folder, name), ts.ScriptTarget.ESNext);
    for (const name of ["a.ts", "b.ts", "c.ts"]) writeFileSync(join(folder, name), `export const ${name[0]} = 1;\n`);
    const first = read("a.ts");
    read("b.ts");
    // The use of a makes b the oldest file
    expect(read("a.ts")).toBe(first);
    read("c.ts");
    expect(store.size).toBe(2);
    expect(read("a.ts")).toBe(first);
    expect(store.parsed).toBe(3);
    read("b.ts");
    expect(store.parsed).toBe(4);
  });

  it("gives a host with the folder of the program as its current folder", () => {
    expect(new SourceFileStore({}).hostIn(folder).getCurrentDirectory()).toBe(folder);
  });
});

describe("the generator with the store", () => {
  it("parses no file for a second manifest of the same package, and gives the same manifest", () => {
    const first = manifest();
    const parsed = SOURCE_FILES.parsed;
    expect(manifest()).toEqual(first);
    expect(SOURCE_FILES.parsed).toBe(parsed);
  });

  it("parses only the file that changed, and the manifest follows the change", () => {
    expect(manifest().procedures.map(({ name }) => name)).toEqual(["first"]);
    const parsed = SOURCE_FILES.parsed;
    writeFileSync(declarations, "export declare function second(value: number): number;\n");
    const changed = manifest();
    expect(changed.procedures.map(({ name, output }) => ({ name, output }))).toEqual([{ name: "second", output: { type: "number" } }]);
    expect(SOURCE_FILES.parsed).toBe(parsed + 1);
  });
});
