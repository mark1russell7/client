/** The entry `./rights`: the same engine as the package root, and no procedure with it. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../package.json" with { type: "json" };
import * as root from "./index.js";
import * as rights from "./rights.js";

describe("the entry ./rights", () => {
  it("gives the values of the package root, not copies of them", () => {
    const names = Object.keys(rights);
    expect(names).toContain("Access");
    expect(names.filter((name) => (rights as Record<string, unknown>)[name] !== (root as Record<string, unknown>)[name])).toEqual([]);
  });

  it("loads only the engine, so a browser gets no procedure and no schema", () => {
    const source = readFileSync(new URL("rights.ts", import.meta.url), "utf8");
    expect([...source.matchAll(/from "([^"]+)"/g)].map(([, from]) => from)).toEqual(["./access.js"]);
    expect(Object.keys(manifest.exports)).toContain("./rights");
  });
});
