/**
 * The wraps gate: the pure functions, and the gate of one package on its files. The package of the
 * files tests wraps its own source, as a package of the template does.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkWrap,
  coverageKey,
  coverageOf,
  countFell,
  declarationsOf,
  entryFileOf,
  importOf,
  itemOf,
  manifestSource,
  parseUnwrapped,
  prunedUnwrapped,
  raisedRatchet,
  typesFileOf,
  typesOf,
  unwrappedProblems,
  wrapEntriesOf,
  wrapEntryState,
  readWrapPackage,
  writeWrap,
  writeWrapEntry,
  type HomeExempt,
  type UnwrappedList,
} from "./wraps.js";
import { checkWrapInTurns, writeWrapInTurns } from "./exports/wrap-files.js";
import { WRAPS_USAGE, runWrapsCli, type WrapsCliIo } from "./wraps-cli.js";
import { NO_TYPESCRIPT, isMissingTypeScript } from "./wraps-module.js";

/** The inputs of a run of the command line, and the lines that it writes, each with its stream. */
function cliIo(cwd: string, load?: WrapsCliIo["load"]): { io: WrapsCliIo; lines: string[] } {
  const lines: string[] = [];
  return { lines, io: { cwd, load, out: (text) => void lines.push(`out ${text}`), err: (text) => void lines.push(`err ${text}`) } };
}

/** The line of a run with no `--package`: it names the working folder. */
const WORKING_FOLDER = (cwd: string): string => `out The package is the working folder ${cwd}, because the command has no --package.\n`;

// One run of the generator builds a TypeScript program: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

describe("typesOf", () => {
  it("takes the types condition, then the types of import or default", () => {
    expect(typesOf({ types: "./a.d.ts", import: "./a.js" })).toBe("./a.d.ts");
    expect(typesOf({ import: { types: "./b.d.mts", default: "./b.mjs" } })).toBe("./b.d.mts");
    expect(typesOf({ default: { types: "./c.d.ts" } })).toBe("./c.d.ts");
    expect(typesOf("./d.d.ts")).toBe("./d.d.ts");
  });

  it("knows the three endings of a declaration file, and the node condition as importOf does", () => {
    expect(typesOf({ require: "./a.cjs", types: "./a.d.cts" })).toBe("./a.d.cts");
    expect(typesOf({ node: { types: "./b.d.ts", import: "./b.js" } })).toBe("./b.d.ts");
    expect(importOf("./c.d.cts")).toBe(undefined);
  });

  it("gives nothing for a target with no declaration file", () => {
    expect(typesOf("./a.js")).toBe(undefined);
    expect(typesOf({ import: "./a.js" })).toBe(undefined);
    expect(typesOf(null)).toBe(undefined);
    expect(typesOf(3)).toBe(undefined);
  });
});

describe("declarationsOf", () => {
  it("reads the entry of the exports map", () => {
    const manifest = { exports: { ".": { types: "./build/index.d.ts" }, "./extra": { types: "./build/extra.d.ts" } } };
    expect(declarationsOf(manifest, ".")).toBe("./build/index.d.ts");
    expect(declarationsOf(manifest, "./extra")).toBe("./build/extra.d.ts");
    expect(declarationsOf(manifest, "./absent")).toBe(undefined);
  });

  it("reads an exports map of conditions as the entry .", () => {
    expect(declarationsOf({ exports: { types: "./index.d.ts", default: "./index.js" } }, ".")).toBe("./index.d.ts");
    expect(declarationsOf({ exports: { types: "./index.d.ts" } }, "./extra")).toBe(undefined);
  });

  it("does not read the field types for an entry of the exports map with no declaration file", () => {
    expect(declarationsOf({ exports: { ".": "./index.js" }, types: "./index.d.ts" }, ".")).toBe(undefined);
  });

  it("reads the field types or typings when the package has no exports map", () => {
    expect(declarationsOf({ types: "./index.d.ts" }, ".")).toBe("./index.d.ts");
    expect(declarationsOf({ typings: "./typings.d.ts" }, ".")).toBe("./typings.d.ts");
    expect(declarationsOf({ types: "./index.d.ts" }, "./extra")).toBe(undefined);
    expect(declarationsOf({}, ".")).toBe(undefined);
  });
});

describe("the ratchet", () => {
  it("keys a home by its package, and by its entry when the entry is not .", () => {
    expect(coverageKey({ home: "@scope/home" })).toBe("@scope/home");
    expect(coverageKey({ home: "@scope/home", entry: "./extra" })).toBe("@scope/home/extra");
  });

  it("fails when the count of the functions with a procedure falls", () => {
    expect(countFell({ procedures: 8, functions: 26 }, { procedures: 9, functions: 26 })).toBe(true);
    expect(countFell({ procedures: 72, functions: 72 }, { procedures: 74, functions: 82 })).toBe(true);
    expect(countFell({ procedures: 9, functions: 9 }, { procedures: 9, functions: 9 })).toBe(false);
  });

  it("compares the counts, not the shares", () => {
    // A new function with no procedure lowers the share, but the count stays: the list gates it
    expect(countFell({ procedures: 9, functions: 26 }, { procedures: 9, functions: 25 })).toBe(false);
    // A procedure that goes lowers the count, though the share grows
    expect(countFell({ procedures: 8, functions: 8 }, { procedures: 9, functions: 10 })).toBe(true);
  });

  it("raises the ratchet to the coverage of now, and never lowers its count", () => {
    expect(raisedRatchet(undefined, { procedures: 3, functions: 4 })).toEqual({ procedures: 3, functions: 4 });
    expect(raisedRatchet({ procedures: 3, functions: 4 }, { procedures: 4, functions: 4 })).toEqual({ procedures: 4, functions: 4 });
    // The same count with a new function with no procedure records the count of functions of now
    expect(raisedRatchet({ procedures: 9, functions: 25 }, { procedures: 9, functions: 26 })).toEqual({ procedures: 9, functions: 26 });
    expect(raisedRatchet({ procedures: 9, functions: 25 }, { procedures: 8, functions: 25 })).toEqual({ procedures: 9, functions: 25 });
  });

  it("counts each procedure and each exemption as a function", () => {
    expect(coverageOf({ procedures: [1, 2, 3], exempt: [4] })).toEqual({ procedures: 3, functions: 4 });
  });
});

describe("the list of the functions with no procedure", () => {
  const kinds = { callback: { item: "callback-inputs", reason: "It needs a function." } };
  const home = (exempt: readonly string[], key = "@scope/home"): HomeExempt => ({
    dir: "packages/home",
    key,
    exempt: exempt.map((name) => ({ name, reason: "function-parameter", detail: "fn: () => void" })),
  });
  const list = (entries: UnwrappedList["homes"][string], more: Partial<UnwrappedList> = {}): UnwrappedList => ({
    kinds,
    homes: { "@scope/home": entries },
    ...more,
  });

  it("passes when each function with no procedure has an entry with an item or a kind", () => {
    const entries = { a: { item: "wrap-a", reason: "An item wraps it." }, b: { kind: "callback", reason: "It needs fn." } };
    expect(unwrappedProblems(list(entries), [home(["a", "b"])], true)).toEqual([]);
  });

  it("fails for a new export with no procedure and no entry", () => {
    const problems = unwrappedProblems(list({ a: { kind: "callback", reason: "It needs fn." } }), [home(["a", "b"])], true);
    expect(problems).toEqual([
      "packages/home: @scope/home exports b with no procedure (function-parameter: fn: () => void), and wraps.unwrapped.json has no entry for it. Wrap it, or add an entry with the item that wraps it or keeps it unwrapped",
    ]);
  });

  it("fails for a stale entry: the function has a procedure now, or the home does not export it", () => {
    const problems = unwrappedProblems(list({ a: { kind: "callback", reason: "It needs fn." }, gone: { item: "wrap-gone", reason: "An item wraps it." } }), [home(["a"])], true);
    expect(problems.length).toBe(1);
    expect(problems[0]!).toMatch(/^wraps\.unwrapped\.json: the entry @scope\/home gone is stale/);
  });

  it("gives no free pass: each entry names an item id and a reason", () => {
    const problems = unwrappedProblems(
      list({
        a: { reason: "No item." },
        b: { item: "wrap-b", reason: " " },
        c: { item: "TODO", reason: "Not an item id." },
        d: { kind: "absent", reason: "An unknown kind." },
        e: { item: "wrap-e", kind: "callback", reason: "Two decisions." },
      }),
      [home(["a", "b", "c", "d", "e"])],
      false,
    );
    expect(problems).toEqual([
      "wraps.unwrapped.json: the entry @scope/home a has no item and no kind",
      "wraps.unwrapped.json: the entry @scope/home b has no reason",
      'wraps.unwrapped.json: the entry @scope/home c has the item "TODO", which is not an item id',
      "wraps.unwrapped.json: the entry @scope/home d has the kind absent, which is not in kinds",
      "wraps.unwrapped.json: the entry @scope/home e has an item and a kind. Give one of the two",
    ]);
  });

  it("checks the kinds and the homes only with all the wraps", () => {
    const bad = list(
      { a: { item: "wrap-a", reason: "An item wraps it." } },
      { kinds: { ...kinds, unused: { item: "none", reason: "" } }, homes: { "@scope/home": { a: { item: "wrap-a", reason: "It." } }, "@scope/gone": { x: { kind: "callback", reason: "It." } } } },
    );
    expect(unwrappedProblems(bad, [home(["a"])], false)).toEqual([]);
    expect(unwrappedProblems(bad, [home(["a"])], true)).toEqual([
      "wraps.unwrapped.json: the home @scope/gone has no wrap package. Remove its entries",
      "wraps.unwrapped.json: no entry has the kind callback. Remove the kind",
      "wraps.unwrapped.json: no entry has the kind unused. Remove the kind",
      "wraps.unwrapped.json: the kind unused has no reason",
      'wraps.unwrapped.json: the kind unused has the item "none", which is not an item id',
    ]);
  });

  it("fails for a function, a home and a kind with the name of a member of Object.prototype", () => {
    for (const name of ["toString", "constructor", "hasOwnProperty"]) {
      expect(unwrappedProblems(list({}), [home([name])], true), name).toEqual(
        expect.arrayContaining([expect.stringContaining(`@scope/home exports ${name} with no procedure`)]),
      );
    }
    expect(unwrappedProblems(list({}), [home(["a"], "constructor")], true)).toEqual(
      expect.arrayContaining([expect.stringContaining("constructor exports a with no procedure")]),
    );
    expect(unwrappedProblems(list({ a: { kind: "toString", reason: "It." } }), [home(["a"])], true)).toEqual(
      expect.arrayContaining([expect.stringContaining("has the kind toString, which is not in kinds")]),
    );
  });

  it("takes the item of an entry, or the item of its kind", () => {
    const value = list({});
    expect(itemOf(value, { item: "wrap-a", reason: "It." })).toBe("wrap-a");
    expect(itemOf(value, { kind: "callback", reason: "It." })).toBe("callback-inputs");
    expect(itemOf(value, { kind: "absent", reason: "It." })).toBe(undefined);
  });

  it("removes the stale entries for generate, and adds no entry", () => {
    const value = list(
      { a: { kind: "callback", reason: "It." }, gone: { item: "wrap-gone", reason: "It." } },
      { kinds: { ...kinds, unused: { item: "unused-kind", reason: "It." } } },
    );
    const withGone: UnwrappedList = { ...value, homes: { ...value.homes, "@scope/gone": { x: { kind: "unused", reason: "It." } } } };
    const pruned = prunedUnwrapped(withGone, [home(["a", "b"])], true);
    expect(pruned.list).toEqual({ kinds, homes: { "@scope/home": { a: { kind: "callback", reason: "It." } } } });
    expect(pruned.removed).toEqual(["@scope/gone (the home has no wrap package)", "@scope/home gone", "the kind unused"]);
    // With one wrap, the other homes and the kinds stay
    const one = prunedUnwrapped(withGone, [home(["a"])], false);
    expect(Object.keys(one.list.homes)).toEqual(["@scope/gone", "@scope/home"]);
    expect(Object.keys(one.list.kinds)).toEqual(["callback", "unused"]);
    expect(one.removed).toEqual(["@scope/home gone"]);
  });
});


describe("manifestSource", () => {
  it("gives a typed module with a header that names the package, the version and the command", () => {
    const source = manifestSource({ package: "@scope/home", version: "1.2.3", procedures: [], exempt: [] });
    const lines = source.split("\n");
    expect(lines[0]!).toMatch(/^\/\/ The manifest of @scope\/home 1\.2\.3, made from its types by `procedures-wraps generate`\. Do not edit it\.$/);
    expect(lines[1]).toBe(`import type { ExportsManifest } from "@procedures/compiler";`);
    expect(source.includes(`export const manifest: ExportsManifest = {\n  "package": "@scope/home",`)).toBe(true);
    expect(source.endsWith("};\n")).toBe(true);
  });

  it("names the command of the caller", () => {
    const source = manifestSource({ package: "home", procedures: [], exempt: [] }, "node scripts/wraps.ts generate");
    expect(source.split("\n")[0]).toBe("// The manifest of home, made from its types by `node scripts/wraps.ts generate`. Do not edit it.");
  });

  it("gives no version when the manifest has none", () => {
    expect(manifestSource({ package: "home", procedures: [], exempt: [] })).toMatch(/^\/\/ The manifest of home, made/);
  });
});

describe("importOf and entryFileOf", () => {
  it("take the import condition, then node, then default, and skip a declaration file", () => {
    expect(importOf({ types: "./a.d.ts", import: "./a.js", default: "./a.cjs" })).toBe("./a.js");
    expect(importOf({ node: { import: "./b.mjs" }, default: "./b.cjs" })).toBe("./b.mjs");
    expect(importOf({ types: "./c.d.ts", default: "./c.js" })).toBe("./c.js");
    expect(importOf("./d.d.mts")).toBe(undefined);
    expect(importOf({ types: "./e.d.ts" })).toBe(undefined);
    expect(importOf(null)).toBe(undefined);
  });

  it("read the entry of the exports map, an exports map of conditions, and the fields module or main", () => {
    const keyed = { exports: { ".": { types: "./build/index.d.ts", import: "./build/index.js" }, "./fast": "./build/fast.js" } };
    expect(entryFileOf(keyed, ".")).toBe("./build/index.js");
    expect(entryFileOf(keyed, "./fast")).toBe("./build/fast.js");
    expect(entryFileOf(keyed, "./none")).toBe(undefined);
    expect(entryFileOf({ exports: { import: "./i.js" } }, ".")).toBe("./i.js");
    expect(entryFileOf({ exports: { import: "./i.js" } }, "./other")).toBe(undefined);
    expect(entryFileOf({ module: "./m.js", main: "./c.js" }, ".")).toBe("./m.js");
    expect(entryFileOf({ main: "./c.js" }, ".")).toBe("./c.js");
    expect(entryFileOf({ main: "./c.js" }, "./other")).toBe(undefined);
  });
});

describe("typesFileOf", () => {
  it("takes the declaration file, or else a TypeScript source file of the entry", () => {
    expect(typesFileOf({ types: "./build/index.d.ts", main: "./build/index.js" }, ".")).toBe("./build/index.d.ts");
    expect(typesFileOf({ main: "./src/index.ts" }, ".")).toBe("./src/index.ts");
    expect(typesFileOf({ exports: { ".": "./src/index.ts", "./extra": "./src/extra.mts" } }, "./extra")).toBe("./src/extra.mts");
    // The condition types can name the source file
    expect(typesFileOf({ exports: { ".": { types: "./src/index.ts", default: "./build/index.js" } } }, ".")).toBe("./src/index.ts");
    expect(typesFileOf({ main: "./index.js" }, ".")).toBe(undefined);
    expect(typesFileOf({}, ".")).toBe(undefined);
  });
});

describe("parseUnwrapped", () => {
  it("gives the empty list for no file, and fills a missing field", () => {
    expect(parseUnwrapped(undefined)).toEqual({ kinds: {}, homes: {} });
    expect(parseUnwrapped(`{ "homes": { "a": {} } }`)).toEqual({ kinds: {}, homes: { a: {} } });
  });

  it("names the file for a text that is not JSON, and for a part that is not an object", () => {
    expect(() => parseUnwrapped("{ kinds")).toThrow(/^The file wraps\.unwrapped\.json is not JSON: /);
    expect(() => parseUnwrapped("[]")).toThrow("The file wraps.unwrapped.json does not have a JSON object");
    expect(() => parseUnwrapped(`{ "kinds": [] }`)).toThrow("The file wraps.unwrapped.json needs an object at kinds");
    expect(() => parseUnwrapped(`{ "homes": { "a": 1 } }`)).toThrow("The file wraps.unwrapped.json needs an object at a");
  });
});

describe("wrapEntriesOf", () => {
  const effects = { reads: [], writes: [] };
  const wrap = { home: "@demo/home", namespace: ["home"], manifest: "src/manifest.ts", overlay: { effects, functions: { a: { exempt: "No." } } }, pure: true };

  it("gives the wrap itself for a file with no list of entries", () => {
    expect(wrapEntriesOf(wrap)).toEqual([wrap]);
  });

  it("gives one wrap for each entry, with the home, the effects and the purity of the file", () => {
    const words = { entry: "./words", namespace: ["home", "words"], manifest: "src/words.ts" };
    const files = { entry: "./files", namespace: ["home", "files"], manifest: "src/files.ts", overlay: { effects: { reads: ["fs"], writes: [] } } };
    expect(wrapEntriesOf({ ...wrap, entries: [words, files] })).toEqual([
      wrap,
      // The overlay of the functions is for one entry, so another entry does not take it
      { home: "@demo/home", ...words, overlay: { effects }, pure: true },
      { home: "@demo/home", ...files, pure: true },
    ]);
  });

  it("refuses an entry with no field, and an entry or a manifest file that repeats", () => {
    const words = { entry: "./words", namespace: ["home", "words"], manifest: "src/words.ts" };
    expect(() => wrapEntriesOf({ ...wrap, entries: [{ entry: "./words" } as never] })).toThrow(/each entry of entries needs the fields entry, namespace and manifest/);
    expect(() => wrapEntriesOf({ ...wrap, entries: [{ ...words, entry: "." }] })).toThrow("@demo/home: wrap.json has the entry . two times");
    expect(() => wrapEntriesOf({ ...wrap, entries: [{ ...words, manifest: "src/manifest.ts" }] })).toThrow(
      "@demo/home: wrap.json has the manifest file src/manifest.ts two times",
    );
    // Two paths of one file
    for (const manifest of ["./src/manifest.ts", "src//manifest.ts", "src/lib/../manifest.ts"]) {
      expect(() => wrapEntriesOf({ ...wrap, entries: [{ ...words, manifest }] }), manifest).toThrow(`@demo/home: wrap.json has the manifest file ${manifest} two times`);
    }
  });
});

describe("the command line of the wraps gate", () => {
  it("gives the usage for --help, -h and help, and loads no gate", async () => {
    const load = (): Promise<never> => Promise.reject(new Error("The help loads no gate."));
    for (const help of ["--help", "-h", "help"]) {
      const { io, lines } = cliIo("/", load);
      expect(await runWrapsCli([help], io)).toBe(0);
      expect(lines).toEqual([`out ${WRAPS_USAGE}\n`]);
    }
  });

  it("gives the usage and 2 for no command, a wrong command, and --package with no folder", async () => {
    for (const [args, errors] of [
      [[], []],
      [["publish"], ["The command publish is not check or generate"]],
      [["check", "--package"], ["--package needs a value"]],
    ] as const) {
      const { io, lines } = cliIo("/");
      expect(await runWrapsCli(args, io)).toBe(2);
      expect(lines).toEqual([...errors.map((error) => `err procedures-wraps: ${error}\n`), `err ${WRAPS_USAGE}\n`]);
    }
  });

  it("tells how to install typescript-api when the gate cannot load it, and gives 2", async () => {
    const missing = Object.assign(new Error("Cannot find package 'typescript-api' imported from /x/wrap-files.js"), { code: "ERR_MODULE_NOT_FOUND" });
    expect(isMissingTypeScript(missing)).toBe(true);
    const { io, lines } = cliIo("/", () => Promise.reject(missing));
    expect(await runWrapsCli(["check"], io)).toBe(2);
    expect(lines).toEqual([WORKING_FOLDER("/"), `err ${NO_TYPESCRIPT}\n`]);
  });

  it("gives the message of another failed load, and 2", async () => {
    const other = Object.assign(new Error("Cannot find package 'left-pad'"), { code: "ERR_MODULE_NOT_FOUND" });
    expect(isMissingTypeScript(other)).toBe(false);
    expect(isMissingTypeScript({ code: "ERR_MODULE_NOT_FOUND", message: "typescript-api" })).toBe(false);
    expect(isMissingTypeScript(null)).toBe(false);
    for (const [error, text] of [
      [other, "Cannot find package 'left-pad'"],
      ["a text", "a text"],
    ] as const) {
      const { io, lines } = cliIo("/", () => Promise.reject(error));
      expect(await runWrapsCli(["generate"], io)).toBe(2);
      expect(lines).toEqual([WORKING_FOLDER("/"), `err ${text}\n`]);
    }
  });
});

describe("the gate of one package", () => {
  let dir: string;
  const label = "packages/lib";
  const write = (file: string, text: string): void => writeFileSync(join(dir, file), text);
  const SOURCE = [
    "/** The greeting of a name. */",
    "export function greet(name: string): string {",
    "  return `Hello, ${name}`;",
    "}",
    "",
  ].join("\n");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "wraps-"));
    mkdirSync(join(dir, "src"));
    write("package.json", JSON.stringify({ name: "@demo/lib", version: "1.0.0", main: "./src/index.ts" }));
    write("wrap.json", JSON.stringify({ home: "@demo/lib", namespace: ["lib"], manifest: "src/manifest.ts" }));
    write("src/index.ts", SOURCE);
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("writes the manifest of its own source with no version, and then the check passes", () => {
    expect(checkWrap(dir, { label })).toEqual([`${label}: src/manifest.ts is not the manifest of @demo/lib now. Start procedures-wraps generate`]);
    const written = writeWrap(dir, { label });
    expect(written).toEqual({ problems: [], removed: [], coverage: { procedures: 1, functions: 1 } });
    const source = readFileSync(join(dir, "src/manifest.ts"), "utf8");
    expect(source.split("\n")[0]).toBe("// The manifest of @demo/lib, made from its types by `procedures-wraps generate`. Do not edit it.");
    expect(source).toContain(`"path": [\n        "lib",\n        "greet"\n      ]`);
    expect(checkWrap(dir, { label })).toEqual([]);
    // A folder with end slashes is the same folder
    expect(checkWrap(`${dir}${"/".repeat(3)}`, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("fails a new export that has no procedure and no list entry, and passes with an entry that names an item", () => {
    write("src/index.ts", `${SOURCE}\n/** The length of a pattern. */\nexport function day(when: RegExp): number {\n  return when.source.length;\n}\n`);
    expect(writeWrap(dir, { label }).problems).toEqual([
      `${label}: @demo/lib exports day with no procedure (input-not-json: when: RegExp), and wraps.unwrapped.json has no entry for it. Wrap it, or add an entry with the item that wraps it or keeps it unwrapped`,
    ]);
    expect(checkWrap(dir, { label })).toHaveLength(1);
    write("wraps.unwrapped.json", JSON.stringify({ kinds: {}, homes: { "@demo/lib": { day: { item: "demo-day-pattern", reason: "A RegExp has no codec." } } } }));
    expect(checkWrap(dir, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("fails a new export that the manifest does not have", () => {
    writeWrap(dir, { label });
    write("src/index.ts", `${SOURCE}\n/** The length of a name. */\nexport function size(name: string): number {\n  return name.length;\n}\n`);
    expect(checkWrap(dir, { label })).toEqual([`${label}: src/manifest.ts is not the manifest of @demo/lib now. Start procedures-wraps generate`]);
  }, GENERATE_TIMEOUT);

  it("reads the list of the option list, and names it with its path in the problems", () => {
    writeWrap(dir, { label });
    mkdirSync(join(dir, "lists"));
    write("lists/wraps.json", JSON.stringify({ kinds: {}, homes: { "@demo/lib": { greet: { item: "demo-greet", reason: "Old." } } } }));
    const list = join(dir, "lists/wraps.json");
    const problems = checkWrap(dir, { label, list });
    expect(problems).toHaveLength(1);
    expect(problems[0]?.startsWith(`${list}: the entry @demo/lib greet is stale`)).toBe(true);
    expect(checkWrap(dir, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("removes a stale list entry on a write", () => {
    write("wraps.unwrapped.json", JSON.stringify({ kinds: {}, homes: { "@demo/lib": { greet: { item: "demo-greet", reason: "Old." } } } }));
    expect(checkWrap(dir, { label })[1]).toMatch(/^wraps\.unwrapped\.json: the entry @demo\/lib greet is stale/);
    const written = writeWrap(dir, { label });
    expect(written.removed).toEqual(["@demo/lib greet"]);
    expect(JSON.parse(readFileSync(join(dir, "wraps.unwrapped.json"), "utf8"))).toEqual({ kinds: {}, homes: {} });
    expect(checkWrap(dir, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("reads the version of a home in node_modules", () => {
    const home = join(dir, "node_modules", "@demo", "home");
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, "package.json"), JSON.stringify({ name: "@demo/home", version: "2.0.0", types: "./index.d.ts" }));
    writeFileSync(join(home, "index.d.ts"), "/** The double. */\nexport declare function double(value: number): number;\n");
    write("wrap.json", JSON.stringify({ home: "@demo/home", namespace: ["home"], manifest: "src/manifest.ts" }));
    writeWrap(dir, { label });
    expect(readFileSync(join(dir, "src/manifest.ts"), "utf8").split("\n")[0]).toBe(
      "// The manifest of @demo/home 2.0.0, made from its types by `procedures-wraps generate`. Do not edit it.",
    );
    expect(checkWrap(dir, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("finds a home that the workspace installs at its root", () => {
    const home = join(dir, "node_modules", "@demo", "home");
    const wrap = join(dir, "packages", "wrap");
    mkdirSync(home, { recursive: true });
    mkdirSync(join(wrap, "src"), { recursive: true });
    writeFileSync(join(home, "package.json"), JSON.stringify({ name: "@demo/home", version: "2.0.0", types: "./index.d.ts" }));
    writeFileSync(join(home, "index.d.ts"), "/** The double. */\nexport declare function double(value: number): number;\n");
    writeFileSync(join(wrap, "package.json"), JSON.stringify({ name: "@demo/wrap" }));
    writeFileSync(join(wrap, "wrap.json"), JSON.stringify({ home: "@demo/home", namespace: ["home"], manifest: "src/manifest.ts" }));
    expect(writeWrap(wrap, { label })).toEqual({ problems: [], removed: [], coverage: { procedures: 1, functions: 1 } });
    // The home in the package itself comes first, and a home that is in no folder has its place in the message
    writeFileSync(join(wrap, "wrap.json"), JSON.stringify({ home: "@demo/absent", namespace: ["home"], manifest: "src/manifest.ts" }));
    expect(() => checkWrap(wrap)).toThrow("packages/wrap/node_modules/@demo/absent/package.json is not readable");
  }, GENERATE_TIMEOUT);

  it("takes a manifest file with CRLF line ends as the same manifest", () => {
    writeWrap(dir, { label });
    const source = readFileSync(join(dir, "src/manifest.ts"), "utf8");
    write("src/manifest.ts", source.replace(/\n/g, "\r\n"));
    expect(checkWrap(dir, { label })).toEqual([]);
  }, GENERATE_TIMEOUT);

  it("names the file of a wrap.json, a package.json or a list that is not JSON or has no object", () => {
    write("wraps.unwrapped.json", "{ kinds");
    expect(() => checkWrap(dir)).toThrow(`The file ${dir}/wraps.unwrapped.json is not JSON: `);
    write("package.json", "[]");
    expect(() => checkWrap(dir)).toThrow(`The file ${dir}/package.json does not have a JSON object`);
    write("wrap.json", "{ home: 1 }");
    expect(() => checkWrap(dir)).toThrow(`The file ${dir}/wrap.json is not JSON: `);
  }, GENERATE_TIMEOUT);

  /** This function gives the package a second entry. With `types` false, the second entry has no types. */
  const twoEntries = (types: boolean): void => {
    write("package.json", JSON.stringify({ name: "@demo/lib", exports: { ".": "./src/index.ts", "./days": types ? "./src/days.ts" : "./src/days.js" } }));
    write("src/days.ts", "/** The next day. */\nexport function next(day: number): number {\n  return (day + 1) % 7;\n}\n");
    const days = { entry: "./days", namespace: ["lib", "days"], manifest: "src/days.manifest.ts" };
    write("wrap.json", JSON.stringify({ home: "@demo/lib", namespace: ["lib"], manifest: "src/manifest.ts", entries: [days] }));
  };
  const isWritten = (file: string): boolean => {
    try {
      return readFileSync(join(dir, file), "utf8") !== "";
    } catch {
      return false;
    }
  };

  it("writes no manifest when a later entry or the list gives an error", () => {
    twoEntries(false);
    expect(() => writeWrap(dir, { label })).toThrow(/has no file of types for the entry \.\/days/);
    expect(isWritten("src/manifest.ts")).toBe(false);
    twoEntries(true);
    write("wraps.unwrapped.json", "{ kinds");
    expect(() => writeWrap(dir, { label })).toThrow(/wraps\.unwrapped\.json is not JSON/);
    expect([isWritten("src/manifest.ts"), isWritten("src/days.manifest.ts")]).toEqual([false, false]);
  }, GENERATE_TIMEOUT * 2);

  it("gives the state of one entry, and writes its manifest into a new folder", () => {
    write("wrap.json", JSON.stringify({ home: "@demo/lib", namespace: ["lib"], manifest: "src/made/by/manifest.ts" }));
    const options = { label, command: "node tool.ts" };
    const state = wrapEntryState(readWrapPackage(dir), options);
    expect(state).toMatchObject({
      key: "@demo/lib",
      coverage: { procedures: 1, functions: 1 },
      problem: `${label}: src/made/by/manifest.ts is not the manifest of @demo/lib now. Start node tool.ts`,
    });
    writeWrapEntry(state);
    expect(readFileSync(join(dir, "src/made/by/manifest.ts"), "utf8")).toBe(state.source);
    expect(wrapEntryState(readWrapPackage(dir), options).problem).toBe(undefined);
  }, GENERATE_TIMEOUT);

  it("gives the loop a turn between two entries, and a signal that aborts there stops the run with no write", async () => {
    twoEntries(true);
    const written = await writeWrapInTurns(dir, { label });
    expect(written).toEqual({ problems: [], removed: [], coverage: { procedures: 2, functions: 2 } });
    expect(await checkWrapInTurns(dir, { label })).toEqual([]);
    rmSync(join(dir, "src/manifest.ts"));
    const reason = new Error("The caller stopped");
    const signal = { aborted: false, reason };
    // The package has no types of Node.js. The timer can run only when the gate gives the loop a turn
    const setTimer = Reflect.get(globalThis, "setTimeout") as (run: () => void, ms: number) => unknown;
    setTimer(() => void (signal.aborted = true), 0);
    await expect(writeWrapInTurns(dir, { label, signal })).rejects.toBe(reason);
    expect(isWritten("src/manifest.ts")).toBe(false);
  }, GENERATE_TIMEOUT * 2);

  it("holds many entries of one home: a manifest, a key and list entries for each", () => {
    write("package.json", JSON.stringify({ name: "@demo/lib", exports: { ".": "./src/index.ts", "./days": "./src/days.ts" } }));
    write("src/days.ts", "/** The day of a pattern. */\nexport function day(when: RegExp): number {\n  return when.source.length % 7;\n}\n/** The next day. */\nexport function next(day: number): number {\n  return (day + 1) % 7;\n}\n");
    write(
      "wrap.json",
      JSON.stringify({ home: "@demo/lib", namespace: ["lib"], manifest: "src/manifest.ts", entries: [{ entry: "./days", namespace: ["lib", "days"], manifest: "src/days.manifest.ts" }] }),
    );
    const noEntry = `${label}: @demo/lib/days exports day with no procedure`;
    expect(checkWrap(dir, { label })).toEqual([
      `${label}: src/manifest.ts is not the manifest of @demo/lib now. Start procedures-wraps generate`,
      `${label}: src/days.manifest.ts is not the manifest of @demo/lib/days now. Start procedures-wraps generate`,
      expect.stringContaining(noEntry),
    ]);
    const written = writeWrap(dir, { label });
    expect(written.coverage).toEqual({ procedures: 2, functions: 3 });
    expect(written.problems).toEqual([expect.stringContaining(noEntry)]);
    expect(readFileSync(join(dir, "src/days.manifest.ts"), "utf8")).toContain(`"path": [\n        "lib",\n        "days",\n        "next"\n      ]`);
    write("wraps.unwrapped.json", JSON.stringify({ kinds: {}, homes: { "@demo/lib/days": { day: { item: "demo-day-codec", reason: "A RegExp has no codec." } } } }));
    expect(checkWrap(dir, { label })).toEqual([]);
    // A new function of the second entry fails the check too
    write("src/days.ts", "/** The next day. */\nexport function next(day: number, step: number): number {\n  return (day + step) % 7;\n}\n");
    expect(checkWrap(dir, { label })).toEqual([
      `${label}: src/days.manifest.ts is not the manifest of @demo/lib/days now. Start procedures-wraps generate`,
      expect.stringMatching(/the entry @demo\/lib\/days day is stale/),
    ]);
  }, GENERATE_TIMEOUT * 2);

  it("is the bin procedures-wraps: the exit code is 1 for problems, 0 after generate, and 2 for an error", async () => {
    const { io, lines } = cliIo(dir);
    write("src/index.ts", `${SOURCE}\n/** The length of a pattern. */\nexport function day(when: RegExp): number {\n  return when.source.length;\n}\n`);
    expect(await runWrapsCli(["check"], io)).toBe(1);
    expect(await runWrapsCli(["generate"], io)).toBe(1);
    write("src/index.ts", SOURCE);
    write("wraps.unwrapped.json", JSON.stringify({ kinds: {}, homes: { "@demo/lib": { greet: { item: "demo-greet", reason: "Old." } } } }));
    expect(await runWrapsCli(["generate"], io)).toBe(0);
    // The folder of --package comes before the working folder, in each of the two forms
    expect(await runWrapsCli(["check", "--package", dir], { ...io, cwd: join(dir, "no-such-folder") })).toBe(0);
    expect(await runWrapsCli(["check", `--package=${dir}`], { ...io, cwd: join(dir, "no-such-folder") })).toBe(0);
    write("wrap.json", JSON.stringify({ home: "@demo/lib" }));
    expect(await runWrapsCli(["check"], io)).toBe(2);
    // The two runs with the new export write its problem to err
    expect(lines.filter((line) => line.startsWith("err ") && line.includes("exports day with no procedure"))).toHaveLength(2);
    expect(lines.slice(-6)).toEqual([
      "out wraps.unwrapped.json: removed the stale entry @demo/lib greet\n",
      "out 1 of 1 functions have a procedure\n",
      "out The manifest is current, and each function with no procedure names an item.\n",
      "out The manifest is current, and each function with no procedure names an item.\n",
      WORKING_FOLDER(dir),
      expect.stringMatching(/^err .*needs the fields home, namespace and manifest/),
    ]);
  }, GENERATE_TIMEOUT * 2);

  it("refuses a wrap.json with no home, namespace or manifest, and a home with no types", () => {
    write("wrap.json", JSON.stringify({ home: "@demo/lib" }));
    expect(() => checkWrap(dir)).toThrow(/needs the fields home, namespace and manifest/);
    write("wrap.json", JSON.stringify({ home: "@demo/lib", namespace: ["lib"], manifest: "src/manifest.ts" }));
    write("package.json", JSON.stringify({ name: "@demo/lib", main: "./index.js" }));
    expect(() => checkWrap(dir)).toThrow(/has no file of types for the entry \./);
  });
});
