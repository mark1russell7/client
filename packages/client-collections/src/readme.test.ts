/**
 * The code of the README against the package. Each name that a block imports must exist, and each
 * block that needs only this package and the client runs. A line with the comment `// gives <value>`
 * must give that value. The block of the contract must have the methods of its source.
 */

import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { describe, expect, it } from "vitest";
import * as client from "@procedures/client";
import * as root from "./index.js";
import * as collectionsModule from "./module.js";
import * as testing from "./testing/index.js";

const MODULES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "@procedures/client": client,
  "@procedures/collections": root,
  "@procedures/collections/module": collectionsModule,
  "@procedures/collections/testing": testing,
};

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

/** One block of TypeScript: its heading, its text, and its imports. */
interface Block {
  readonly title: string;
  readonly text: string;
  readonly imports: ReadonlyArray<{ readonly from: string; readonly names: readonly string[] }>;
}

const IMPORT = /^import \{([^}]*)\} from "([^"]+)";$/gm;

const blocks: readonly Block[] = [...readme.matchAll(/^```(?:ts|typescript)\n([\s\S]*?)^```$/gm)].map((match) => {
  const text = match[1]!;
  const heading = readme.slice(0, match.index).match(/^#{2,4} .*$/gm)?.at(-1) ?? "";
  const line = readme.slice(0, match.index).split("\n").length;
  const imports = [...text.matchAll(IMPORT)].map(([, names, from]) => ({
    from: from!,
    names: names!.split(",").map((name) => name.trim()).filter((name) => name !== "" && !name.startsWith("type ")),
  }));
  return { title: `${heading.replace(/^#+ /, "")} (line ${line})`, text, imports };
});

/** True for a block that has all it needs: each import is a module of the table. */
const isWhole = ({ imports }: Block): boolean => imports.length > 0 && imports.every(({ from }) => from in MODULES);

describe("the code of the README", () => {
  it("imports only names that the package has", () => {
    const missing = blocks.flatMap(({ title, imports }) =>
      imports.flatMap(({ from, names }) => (from in MODULES ? names.filter((name) => !(name in MODULES[from]!)).map((name) => `${title}: ${name}`) : [])),
    );
    expect(missing).toEqual([]);
  });

  it.each(blocks.filter(isWhole).map((block) => [block.title, block] as const))("runs: %s", async (_title, { text, imports }) => {
    const code = stripTypeScriptTypes(text.replace(IMPORT, "")).replace(/^(\s*)(.+); \/\/ gives (.+)$/gm, "$1$check(($2), ($3));");
    const names = imports.flatMap(({ from, names: list }) => list.map((name) => [name, MODULES[from]![name]] as const));
    const wanted = (text.match(/; \/\/ gives /g) ?? []).length;
    let checks = 0;
    const check = (value: unknown, expected: unknown): void => {
      checks++;
      expect(value).toEqual(expected);
    };
    const run = new Function("$check", ...names.map(([name]) => name), `return (async () => {${code}\n})();`) as (...values: unknown[]) => Promise<void>;
    await run(check, ...names.map(([, value]) => value));
    expect(checks).toBe(wanted);
  });

  it("shows each method of CollectionStorage as its source has it", () => {
    const methods = (text: string, start: string): string[] => {
      const body = text.slice(text.indexOf(start));
      return (body.slice(0, body.indexOf("\n}")).match(/^ {2}\w+\??\(.*\).*;$/gm) ?? []).map((line) => line.trim()).sort();
    };
    const source = methods(readFileSync(new URL("./storage/interface.ts", import.meta.url), "utf8"), "export interface CollectionStorage<T>");
    expect(source.length).toBeGreaterThan(15);
    expect(methods(readme, "interface CollectionStorage<T> {")).toEqual(source);
  });
});
