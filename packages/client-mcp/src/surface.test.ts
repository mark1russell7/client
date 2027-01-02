/**
 * The joins of the exports of some bundles: the surfaces (`mergeSurfaces`), the content hooks
 * (`mergeContent`) and the instructions (`mergeInstructions`). A server gives the joined values to its MCP host.
 */

import { describe, it, expect } from "vitest";
import { surfaceRule } from "@procedures/client";
import { mergeContent, mergeInstructions, mergeSurfaces, type BundleSurfaceModule } from "./surface.js";
import type { McpToolContentInput } from "./types.js";

/** The input of a content hook for a tool of the path, with the value and the default text block. */
const resultOf = (path: string[], value: unknown): McpToolContentInput => ({
  tool: { name: path.join("."), inputSchema: { type: "object" }, procedurePath: path },
  value,
  content: [{ type: "text", text: JSON.stringify(value) }],
});

describe("mergeContent", () => {
  const hook = mergeContent([
    { mcpNamespaces: ["crawl"], mcpContent: ({ value }) => ({ content: [{ type: "text", text: `crawl: ${String(value)}` }] }) },
    { mcpNamespaces: ["docker"] },
    { mcpNamespaces: ["crawl"], mcpContent: () => ({ content: [{ type: "text", text: "second" }] }) },
    { mcpContent: ({ tool }) => (tool.procedurePath[0] === "vex" ? { content: [{ type: "text", text: "any" }] } : undefined) },
  ]);

  it("gives the hook of a bundle the tools of its namespaces only, and the first content counts", () => {
    expect(hook?.(resultOf(["crawl", "fetch"], 1))?.content).toEqual([{ type: "text", text: "crawl: 1" }]);
  });

  it("gives the hook of a bundle without mcpNamespaces each tool", () => {
    expect(hook?.(resultOf(["vex", "check"], 2))?.content).toEqual([{ type: "text", text: "any" }]);
  });

  it("gives undefined when no hook gives content, so the server keeps its default text block", () => {
    expect(hook?.(resultOf(["docker", "ps"], 3))).toBeUndefined();
    expect(hook?.(resultOf([], 4))).toBeUndefined();
  });

  it("gives no hook when no bundle has a hook", () => {
    expect(mergeContent([{ mcpNamespaces: ["docker"] }, {}])).toBeUndefined();
    expect(mergeContent([])).toBeUndefined();
  });
});

describe("mergeInstructions", () => {
  it("joins the texts in their order with a blank line, once each, and gives undefined without a text", () => {
    expect(mergeInstructions([{ mcpInstructions: "A." }, {}, { mcpInstructions: " B. " }, { mcpInstructions: "A." }])).toBe("A.\n\nB.");
    expect(mergeInstructions([{ mcpNamespaces: ["docker"] }])).toBeUndefined();
  });
});

describe("mergeSurfaces", () => {
  const NAMES = ["a", "b", "c"] as const;
  const KEYS = ["a.x", "b.x", "b.*"] as const;
  /** Each part of a list: one bit of `bits` for each item. */
  const part = (items: readonly string[], bits: number): string[] => items.filter((_item, index) => (bits & (1 << index)) !== 0);
  /** Each bundle of a small world: no list of namespaces, or each part of the names, with each part of the keys. */
  const bundles: BundleSurfaceModule[] = Array.from({ length: 72 }, (_, index) => {
    const names = index >> 3;
    const exclude = part(KEYS, index & 7);
    return names === 8 ? { mcpExclude: exclude } : { mcpNamespaces: part(NAMES, names), mcpExclude: exclude };
  });

  it("gives one surface for each order of the bundles, and for a bundle that comes two times", () => {
    for (const a of bundles) {
      expect(mergeSurfaces([a, a])).toEqual(mergeSurfaces([a]));
      for (const b of bundles) expect(mergeSurfaces([a, b])).toEqual(mergeSurfaces([b, a]));
    }
  });

  it("gives the union of the namespaces less each excluded key, and no surface without a list of namespaces", () => {
    for (const a of bundles) {
      for (const b of bundles) {
        const merged = mergeSurfaces([a, b]);
        if (!a.mcpNamespaces && !b.mcpNamespaces) {
          expect(merged).toBeUndefined();
          continue;
        }
        const names = new Set([...(a.mcpNamespaces ?? []), ...(b.mcpNamespaces ?? [])]);
        const hidden = new Set([...(a.mcpExclude ?? []), ...(b.mcpExclude ?? [])]);
        const rule = surfaceRule(merged!);
        const open = NAMES.flatMap((name) => [`${name}.x`, `${name}.y`]).filter((key) => rule(key.split(".")));
        const expected = NAMES.flatMap((name) => [`${name}.x`, `${name}.y`]).filter((key) => names.has(key[0]!) && !hidden.has(key) && !hidden.has(`${key[0]!}.*`));
        expect(open).toEqual(expected);
      }
    }
  });

  it("refuses a list that is not a list of texts: a text hides nothing, and it gives no surface", () => {
    for (const wrong of ["b.x", ["b.x", 1], null, { 0: "b.x" }]) {
      expect(() => mergeSurfaces([{ mcpNamespaces: ["b"], mcpExclude: wrong as never }])).toThrow(/^The mcpExclude of a bundle is a list of texts, and not /);
      expect(() => mergeSurfaces([{ mcpNamespaces: wrong as never }])).toThrow(/^The mcpNamespaces of a bundle is a list of texts, and not /);
    }
  });
});
