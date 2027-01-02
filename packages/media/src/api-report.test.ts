// The report of the public API: a base with no declaration in it hides a break of each type that extends the base.
/// <reference types="node" />

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const report = readFileSync(new URL("../test/api/public-api.txt", import.meta.url), "utf8");

/** The bases that TypeScript declares. */
const BUILT_IN = new Set(["Error", "Omit", "Pick", "Partial", "Required", "Readonly"]);

/** The name of each type after `extends` of an interface or a class, with the type that `Omit` and its group take. */
function basesOf(text: string): string[] {
  const names = new Set<string>();
  for (const [, clause] of text.matchAll(/^export (?:declare )?(?:interface|(?:abstract )?class) \w+(?:<[^{]*?>)? extends ([^{]+)\{$/gm)) {
    // The names in quotes are keys of `Omit`, not types.
    for (const [name] of clause!.replace(/"[^"]*"/g, "").matchAll(/\b[A-Z]\w*/g)) if (!BUILT_IN.has(name)) names.add(name);
  }
  return [...names].sort();
}

describe("the report of the public API", () => {
  it("has a declaration or a source of each type that a public type extends", () => {
    const bases = basesOf(report);
    expect(bases).toEqual(expect.arrayContaining(["IndexedDbOptions", "KeptOptions", "UploadMediaOptions"]));
    const unknown = bases.filter((name) => !new RegExp(`^### \\S+#${name}$|^type ${name}: .*\\(external\\)$`, "m").test(report));
    expect(unknown).toEqual([]);
  });
});
