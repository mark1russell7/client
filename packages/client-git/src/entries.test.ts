/** The rules of the entry points: what they export, and what they load. The tests read the source. */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as handlers from "./procedures/git/index.js";

const src = dirname(fileURLToPath(import.meta.url));

describe("the list of the handlers", () => {
  it("has each handler of the module", () => {
    const names = [...readFileSync(join(src, "module.ts"), "utf8").matchAll(/^import \{([^}]+)\} from "\.\/procedures\/git\//gm)]
      .flatMap(([, list = ""]) => list.split(","))
      .map((name) => name.trim())
      .filter((name) => /^git[A-Z]/.test(name));
    expect(names.length).toBeGreaterThan(50);
    expect(names.filter((name) => !(name in handlers))).toEqual([]);
  });
});

describe("the entry points for a small program", () => {
  /** This function gives the packages that a file loads at its start, through the files of this package. */
  function loadedBy(file: string, seen = new Set<string>()): Set<string> {
    const packages = new Set<string>();
    if (seen.has(file)) return packages;
    seen.add(file);
    for (const [, kind = "", from = ""] of readFileSync(file, "utf8").matchAll(/^(?:import|export)( type)? [^;"]*?from "([^"]+)";/gm)) {
      if (kind !== "") continue;
      if (!from.startsWith(".")) packages.add(from);
      else for (const name of loadedBy(join(dirname(file), from.replace(/\.js$/, ".ts")), seen)) packages.add(name);
    }
    return packages;
  }

  it("load no procedure, no schema and no rule of a root", () => {
    // The whole procedure stack took four times the start time of the rest. Import the rules with `import()`, or read context.ts
    for (const entry of ["push-remote.ts", "ask.ts"]) {
      const packages = loadedBy(join(src, entry));
      expect(packages, entry).toContain("@procedures/shell/command");
      expect([...packages].filter((name) => /^(?:zod|@procedures\/(?!shell\/command$))/.test(name)), entry).toEqual([]);
    }
  });
});
