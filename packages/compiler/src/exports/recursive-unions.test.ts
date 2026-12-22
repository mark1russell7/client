/**
 * The generator on named unions that hold themselves, with the fixture `test/exports/recursive.d.ts`.
 * TypeScript makes one flat union of `Term | undefined` and of `Paper | Term`. The name of `Term` is
 * the end of the cycle, so the schema keeps that name.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { generateExportsManifest } from "../generate.js";
import type { ExportsJsonSchema, ExportsManifest } from "./types.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports");
// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

const ref = (name: string): ExportsJsonSchema => ({ $ref: `#/$defs/${name}` });

describe("generateExportsManifest on unions that hold themselves", () => {
  let cached: ExportsManifest | undefined;
  const manifestOf = (): ExportsManifest => {
    cached ??= generateExportsManifest({
      declarations: join(fixtureDir, "recursive.d.ts"),
      package: "recursive",
      version: "1.0.0",
      namespace: ["recursive"],
      overlay: { effects: { reads: [], writes: [] } },
    });
    return cached;
  };
  const inputOf = (name: string): Record<string, unknown> => manifestOf().procedures.find((procedure) => procedure.name === name)!.input["properties"] as Record<string, unknown>;

  it("gives a procedure for each function, and one definition for the recursive union", () => {
    const manifest = manifestOf();
    expect(manifest.exempt).toEqual([]);
    expect(manifest.procedures.map((procedure) => procedure.name)).toEqual(["countNumbers", "firstLeaf", "firstNode", "termOf"]);
    expect(manifest.$defs["Term"]).toMatchObject({ anyOf: [ref("Num"), ref("Sum")] });
  }, GENERATE_TIMEOUT);

  it("keeps the name of the union in an optional field, an optional parameter and an output", () => {
    const sum = manifestOf().$defs["Sum"]!["properties"] as Record<string, unknown>;
    expect(sum["left"]).toEqual(ref("Term"));
    expect(sum["right"]).toMatchObject(ref("Term"));
    expect(manifestOf().$defs["Sum"]!["required"]).toEqual(["kind", "left"]);
    expect(inputOf("countNumbers")["limit"]).toMatchObject(ref("Term"));
    expect(manifestOf().procedures.find((procedure) => procedure.name === "termOf")!.output).toEqual({ anyOf: [ref("Term"), { type: "null" }] });
  }, GENERATE_TIMEOUT);

  it("keeps the name of the union in a union with other members, with each member one time", () => {
    const body = (manifestOf().$defs["Paper"]!["properties"] as Record<string, unknown>)["body"] as { anyOf: unknown[] };
    expect(body.anyOf).toHaveLength(2);
    expect(body.anyOf).toEqual(expect.arrayContaining([ref("Term"), ref("Note")]));
    const source = inputOf("countNumbers")["source"] as { anyOf: unknown[] };
    expect(source.anyOf).toHaveLength(2);
    expect(source.anyOf).toEqual(expect.arrayContaining([ref("Paper"), ref("Term")]));
  }, GENERATE_TIMEOUT);

  it("leaves out an optional field that is only undefined, in an input and in an output", () => {
    // The compiler decides the order of the members
    const members = (manifestOf().$defs["TreeNode"]!["anyOf"] as { properties: object; required: string[] }[]).toSorted((a, b) => b.required.join().localeCompare(a.required.join()));
    expect(members).toEqual([
      { type: "object", properties: { id: { type: "string" }, weight: { type: "number" } }, required: ["id", "weight"] },
      { type: "object", properties: { id: { type: "string" }, children: { type: "array", items: ref("TreeNode") } }, required: ["id", "children"] },
    ]);
    expect(manifestOf().procedures.find((procedure) => procedure.name === "firstNode")!.output).toEqual(ref("TreeNode"));
  }, GENERATE_TIMEOUT);

  it("gives the members of a named union that does not hold itself, as before", () => {
    const output = manifestOf().procedures.find((procedure) => procedure.name === "firstLeaf")!.output as { anyOf: unknown[] };
    expect(output.anyOf).toEqual(expect.arrayContaining([ref("Num"), ref("Note"), { type: "null" }]));
    expect(manifestOf().$defs).not.toHaveProperty("Leaf");
  }, GENERATE_TIMEOUT);
});
