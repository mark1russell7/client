/**
 * The README against the code: the list of the procedures, the exports of the entry `./root`, and the build example.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMainThread } from "node:worker_threads";
import { Client, createRegistry, LocalTransport, pathToKey } from "@procedures/client";
import { fsModule } from "./module.js";
import * as rootEntry from "./root.js";

const README = readFileSync(new URL("../README.md", import.meta.url), "utf8");

/** The text of the README from a heading to the next heading of the same level or a higher one. */
function sectionOf(heading: string): string {
  const start = README.indexOf(`${heading}\n`);
  expect(start).toBeGreaterThan(-1);
  const level = heading.indexOf(" ");
  const rest = README.slice(start + heading.length);
  const end = rest.search(new RegExp(`^#{1,${String(level)}} `, "m"));
  return end === -1 ? rest : rest.slice(0, end);
}

describe("the README", () => {
  it("lists each procedure of the module, and gives their count", () => {
    const keys = fsModule.procedures.map((procedure) => pathToKey(procedure.path));
    const overview = sectionOf("## Overview");
    expect(overview).toContain(`The package has ${String(keys.length)} procedures.`);
    expect([...overview.matchAll(/`(fs(?:\.[a-z]+)+)`(?=,|$)/gm)].map((match) => match[1]).sort()).toEqual(keys.sort());
    for (const key of keys) expect(README).toContain(`#### \`${key}\``);
  });

  it("names each export of the entry ./root", () => {
    const section = sectionOf("### The rules for other packages");
    expect(Object.keys(rootEntry).filter((name) => !section.includes(`\`${name}`))).toEqual([]);
  });
});

// The example reads the working folder, a worker thread has no `chdir`, and the mutation lane starts the tests in one
describe.skipIf(!isMainThread)("the build example of the README", () => {
  let folder: string;
  const start = process.cwd();
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "client-fs-readme-"));
    process.chdir(folder);
  });
  afterEach(() => {
    process.chdir(start);
    rmSync(folder, { recursive: true, force: true });
  });

  it("builds a source file in a subfolder", async () => {
    mkdirSync("src/deep/er", { recursive: true });
    mkdirSync("public");
    writeFileSync("public/logo.svg", "<svg/>");
    writeFileSync("src/main.ts", 'import "./deep/er/part.ts";');
    writeFileSync("src/deep/er/part.ts", "part");
    const [, code] = /```typescript\n([^]*?)```/.exec(sectionOf("### Build Script Example")) ?? [];
    const AsyncFunction = (async () => undefined).constructor as new (...args: string[]) => (client: Client) => Promise<void>;
    await new AsyncFunction("client", code!)(new Client(new LocalTransport({ registry: createRegistry(fsModule) })));
    expect(readFileSync("dist/main.js", "utf8")).toBe('import "./deep/er/part.js";');
    expect(readFileSync("dist/deep/er/part.js", "utf8")).toBe("part");
    expect(existsSync("dist/public/logo.svg")).toBe(true);
  });
});
