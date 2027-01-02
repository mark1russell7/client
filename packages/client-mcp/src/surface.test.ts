/**
 * The joins of the exports of some bundles: the content hooks (`mergeContent`) and the instructions
 * (`mergeInstructions`). The dev-tools server gives the joined values to its MCP host.
 */

import { describe, it, expect } from "vitest";
import { mergeContent, mergeInstructions, mergeSurfaces } from "./surface.js";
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

describe("mergeSurfaces", () => {
  it("joins the lists, and refuses a list with a wrong type", () => {
    expect(mergeSurfaces([{ mcpNamespaces: ["b"] }, {}, { mcpNamespaces: ["a"], mcpExclude: ["a.x"] }])).toEqual({ namespaces: ["a", "b"], exclude: ["a.x"] });
    expect(mergeSurfaces([{}])).toBeUndefined();
    expect(() => mergeSurfaces([{ mcpNamespaces: "app" as never }])).toThrow("mcpNamespaces of a bundle must be a list of texts");
    expect(() => mergeSurfaces([{ mcpNamespaces: ["app"], mcpExclude: [1] as never }])).toThrow("mcpExclude of a bundle must be a list of texts");
  });
});

describe("mergeInstructions", () => {
  it("joins the texts in their order with a blank line, once each, and gives undefined without a text", () => {
    expect(mergeInstructions([{ mcpInstructions: "A." }, {}, { mcpInstructions: " B. " }, { mcpInstructions: "A." }])).toBe("A.\n\nB.");
    expect(mergeInstructions([{ mcpNamespaces: ["docker"] }])).toBeUndefined();
  });
});
