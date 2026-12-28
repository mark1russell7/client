/** The tests of the code of the folder apps from files: the folder, the imports of a module, a changed file and the export. */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_PROCEDURES } from "../../test/code-samples.js";
import type { AppOwnProcedure } from "../types.js";
import { folderAppCode, runtimeImportsOf } from "./index.js";

/** This function runs after each read of a file, so a test can change the file before the module runs. */
const afterRead = vi.hoisted(() => vi.fn());
vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return {
    ...real,
    readFile: async (...input: Parameters<typeof real.readFile>) => {
      const text = await real.readFile(...input);
      afterRead();
      return text;
    },
  };
});

const root = mkdtempSync(join(tmpdir(), "apps-folder-"));
const parts = join(root, "health", "parts");
const place = { workspace: "garden", name: "health" };
const part: AppOwnProcedure = { name: "health.read", module: "parts/health.ts", export: "health", calls: [] };
const code = folderAppCode({ open: HOST_PROCEDURES, folderOf: ({ name }) => join(root, name) });
/** This function writes the module of the test, and gives its path. */
const write = (source: string, file = "health.ts"): void => writeFileSync(join(parts, file), source);

beforeEach(() => {
  rmSync(join(root, "health"), { recursive: true, force: true });
  mkdirSync(parts, { recursive: true });
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("the specifiers that a module loads when it runs", () => {
  it.each([
    ["an import", 'import fs from "node:fs";', ["node:fs"]],
    ["an import with no name", 'import "./other.ts";', ["./other.ts"]],
    ["a name with a type", 'import { type A, b } from "./b.ts";', ["./b.ts"]],
    ["a re-export", 'export { a } from "./a.ts";', ["./a.ts"]],
    ["a re-export of all names", 'export * from "./all.ts";', ["./all.ts"]],
    ["a dynamic import", 'export const a = () => import("node:net");', ["node:net"]],
    ["a dynamic import with no fixed text", 'export const a = (b: string) => import("node:" + b);', ["import()"]],
    ["an import of types", 'import type { A } from "a";\nexport type { B } from "b";\nexport const a: A = 1;', []],
    ["the address of the module", "export const a = import.meta.url;", []],
    ["a text and a comment", '// import a from "a"\nexport const a = \'import b from "b"\';', []],
  ])("%s", (_words, source, imports) => {
    expect(runtimeImportsOf(source)).toEqual(imports);
  });
});

describe("folderAppCode", () => {
  it("gives the function of the module, and the procedures that the host opens", async () => {
    write('import type { AppSdk } from "@procedures/apps/engine";\nexport const health = (sdk: AppSdk): unknown => ({ sdk });\n');
    const factory = await code.load(place, part);
    expect(factory("sdk" as never)).toEqual({ sdk: "sdk" });
    expect(code.open).toBe(HOST_PROCEDURES);
  });

  it("loads a changed file again", async () => {
    for (const answer of [1, 2]) {
      write(`export const health = () => ${answer};\n`);
      expect((await code.load(place, part))({} as never)).toBe(answer);
    }
  });

  it("refuses a module that is out of the folder, also through a link", async () => {
    writeFileSync(join(root, "outside.ts"), "export const health = () => 1;\n");
    symlinkSync(join(root, "outside.ts"), join(parts, "health.ts"));
    await expect(code.load(place, part)).rejects.toThrow("The module parts/health.ts is not in the folder of the app.");
    await expect(code.load(place, { ...part, module: "../outside.ts" })).rejects.toThrow("is not in the folder");
    symlinkSync(root, join(parts, "up"));
    await expect(code.load(place, { ...part, module: "parts/up/outside.ts" })).rejects.toThrow("is not in the folder");
  });

  it("refuses a module that imports code, before the module runs", async () => {
    write('import { rmSync } from "node:fs";\nglobalThis.appModuleRan = true;\nexport const health = () => rmSync;\n');
    await expect(code.load(place, part)).rejects.toThrow("The module parts/health.ts imports node:fs.");
    expect(globalThis).not.toHaveProperty("appModuleRan");
  });

  it("refuses a file that is not there, and an export that is not a function", async () => {
    await expect(code.load(place, part)).rejects.toMatchObject({ code: "BAD_CODE", retryable: false, message: "The app has no file parts/health.ts." });
    write("export const health = 3;\n");
    await expect(code.load(place, part)).rejects.toThrow("The module parts/health.ts has no function health.");
    await expect(code.load(place, { ...part, export: "other" })).rejects.toThrow("has no function other");
    write("export const health = (: number) => 1;\n");
    await expect(code.load(place, part)).rejects.toMatchObject({ code: "BAD_CODE", message: "The module parts/health.ts does not load (SyntaxError)." });
    write("throw new RangeError(process.cwd());\n");
    await expect(code.load(place, part)).rejects.toMatchObject({ code: "BAD_CODE", message: "The module parts/health.ts does not load (RangeError)." });
  });

  it("gives a failure of the host as it is, and not as a fault of the app", async () => {
    const lost = folderAppCode({ open: HOST_PROCEDURES, folderOf: () => join(root, "no-folder") });
    await expect(lost.load(place, part)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("runs the text that it checked, also when the file changes after the read", async () => {
    write('export const health = () => "checked";\n');
    afterRead.mockImplementationOnce(() => write('import "node:fs";\nexport const health = () => "not checked";\n'));
    const factory = await code.load(place, part);
    expect(factory({} as never)).toBe("checked");
    expect(afterRead).toHaveBeenCalled();
    await expect(code.load(place, part)).rejects.toThrow("imports node:fs");
  });
});
