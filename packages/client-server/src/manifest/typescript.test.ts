/**
 * The TypeScript manifest gives the types of the JSON Schemas (roadmap 2.1). Before, every
 * input and output was `unknown`.
 */

import { describe, it, expect } from "vitest";
import * as z from "zod";
import { jsonSchemaOf } from "@procedures/client";
import { generateTypeScript, jsonSchemaToTs } from "./typescript.js";

describe("jsonSchemaToTs", () => {
  it("writes objects, optional fields, arrays, records, enums and unions", () => {
    const schema = jsonSchemaOf(
      z.object({
        collection: z.string(),
        limit: z.number().optional(),
        ids: z.array(z.string()),
        env: z.record(z.string(), z.string()),
        mode: z.enum(["write", "append"]),
        target: z.union([z.string(), z.number()]),
        "x-key": z.boolean(),
      })
    );
    expect(jsonSchemaToTs(schema)).toBe(
      [
        "{",
        "  collection: string;",
        "  limit?: number;",
        "  ids: Array<string>;",
        "  env: Record<string, string>;",
        '  mode: "write" | "append";',
        "  target: string | number;",
        '  "x-key": boolean;',
        "}",
      ].join("\n")
    );
  });

  it("gives unknown for a schema it cannot read", () => {
    expect(jsonSchemaToTs(undefined)).toBe("unknown");
    expect(jsonSchemaToTs({})).toBe("unknown");
  });
});

describe("generateTypeScript", () => {
  it("uses the input and output schemas of a procedure", () => {
    const text = generateTypeScript([
      { path: ["users", "get"], inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
    ]);
    expect(text).toContain("input: {\n      id: string;\n    };");
    expect(text).toContain("output: unknown;");
  });

  it("gives each procedure its exact path as a quoted key, so no name changes and no two paths share one", () => {
    const paths = [["apps", "rightsOfCall"], ["client", "tryCatch"], ["a", "b", "c"], ["a", "b-c"], ["a", "b_c"], ["a", "bC"]];
    const text = generateTypeScript(paths.map((path) => ({ path })));
    expect(text).toContain("export interface Procedures {");
    const keys = [...text.matchAll(/^ {2}("[^"]+"): \{$/gm)].map((match) => JSON.parse(match[1]!) as string);
    expect(keys).toEqual(paths.map((path) => path.join(".")));
  });

  it("gives two keys for two paths that differ only in the place of a dot", () => {
    const text = generateTypeScript([{ path: ["a.b", "c"] }, { path: ["a", "b.c"] }]);
    expect([...text.matchAll(/^ {2}"([^"]+)": \{$/gm)].map((match) => match[1])).toEqual(["a%2Eb.c", "a.b%2Ec"]);
  });

  it("keeps the comment of a description closed at its own end", () => {
    const text = generateTypeScript([{ path: ["files", "glob"], description: "Find src/*/index.ts" }]);
    expect(text).toContain("/** Find src/*\\/index.ts */");
  });
});
