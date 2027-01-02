/**
 * The types of `jsonSchemaToTs`, with the type check of TypeScript: each value that a schema accepts has the type of that schema.
 * The test makes schemas with values, writes them to one file, and starts `tsc` one time.
 */

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { jsonSchemaOf } from "@procedures/client";
import { jsonSchemaToTs } from "./typescript.js";

/** A schema, and a value that it accepts. */
interface Case {
  readonly schema: unknown;
  readonly value: unknown;
}

/** The schemas that a reference names. The first one names itself, and the name of the second has the signs that a pointer escapes. */
const DEFINITIONS = {
  Row: { type: "object", properties: { v: { type: "number" }, next: { $ref: "#/definitions/Row" } }, required: ["v"], additionalProperties: false },
  "a/b~c": { anyOf: [{ type: "string" }, { type: "null" }] },
};

const some = <T>(...values: readonly T[]): fc.Arbitrary<T> => fc.constantFrom(...values);

/** This function gives an object with the given names, where each member is a case of its own. */
function objectOf(names: readonly string[], member: fc.Arbitrary<Case>, additional: fc.Arbitrary<Case | boolean | undefined>): fc.Arbitrary<Case> {
  return fc.record({ members: fc.array(fc.tuple(member, fc.boolean(), fc.boolean()), { minLength: names.length, maxLength: names.length }), additional }).map(({ members, additional: extra }) => {
    const entries = members.map(([one, required, given], index) => ({ name: names[index]!, one, required, given: required || given }));
    const more = extra === true ? { zz: [1, "x"] } : typeof extra === "object" ? { zz: extra.value } : {};
    return {
      schema: {
        type: "object",
        properties: Object.fromEntries(entries.map(({ name, one }) => [name, one.schema])),
        required: entries.filter(({ required }) => required).map(({ name }) => name),
        ...(extra === undefined ? {} : { additionalProperties: typeof extra === "object" ? extra.schema : extra }),
      },
      value: { ...Object.fromEntries(entries.filter(({ given }) => given).map(({ name, one }) => [name, one.value])), ...more },
    };
  });
}

const { node } = fc.letrec<{ node: Case }>((tie) => {
  const next = tie("node");
  const leaf: fc.Arbitrary<Case> = fc.oneof(
    some("a", "b").map((value) => ({ schema: { type: "string" }, value })),
    fc.integer({ min: -9, max: 9 }).map((value) => ({ schema: { type: "integer" }, value })),
    fc.boolean().map((value) => ({ schema: { type: ["boolean", "null"] }, value })),
    some<string | number | null>("x", 1, null).map((value) => ({ schema: { enum: ["x", 1, null] }, value })),
    some({ schema: { const: { k: [1, "two"] } }, value: { k: [1, "two"] } }),
    some({ v: 1 }, { v: 1, next: { v: 2, next: { v: 3 } } }).map((value) => ({ schema: { $ref: "#/definitions/Row" }, value })),
    some<string | null>("text", null).map((value) => ({ schema: { $ref: "#/definitions/a~1b~0c" }, value })),
  );
  const list = fc.tuple(next, fc.nat(2)).map(([one, count]) => ({ schema: { type: "array", items: one.schema }, value: Array.from({ length: count }, () => one.value) }));
  const tuple = fc
    .record({ first: fc.array(next, { minLength: 1, maxLength: 3 }), least: fc.nat(3), rest: fc.option(next, { nil: undefined }), closed: fc.boolean(), length: fc.nat(3), newer: fc.boolean() })
    .map(({ first, least, rest, closed, length, newer }) => {
      const min = Math.min(least, first.length);
      const count = Math.max(min, Math.min(length, first.length));
      const after = rest?.schema ?? (closed ? false : undefined);
      const more = count === first.length && rest !== undefined ? [rest.value] : [];
      return {
        schema: { type: "array", minItems: min, [newer ? "prefixItems" : "items"]: first.map((one) => one.schema), ...(after === undefined ? {} : { [newer ? "items" : "additionalItems"]: after }) },
        value: [...first.slice(0, count).map((one) => one.value), ...more],
      };
    });
  const additional = fc.oneof(some(true, false, undefined), next);
  const object = objectOf(["a", "x-y"], next, additional);
  const union = fc.tuple(next, next, fc.boolean(), some("anyOf", "oneOf")).map(([one, two, first, sign]) => ({ schema: { [sign]: [one.schema, two.schema] }, value: (first ? one : two).value }));
  const open = some(undefined);
  const both = fc
    .tuple(objectOf(["p"], next, open), objectOf(["q"], next, open), objectOf(["r"], next, open), fc.boolean())
    .map(([p, q, r, first]) => ({ schema: { allOf: [{ anyOf: [p.schema, q.schema] }, r.schema] }, value: { ...((first ? p : q).value as object), ...(r.value as object) } }));
  return { node: fc.oneof({ maxDepth: 3, depthIdentifier: "schema" }, leaf, list, tuple, object, union, both) };
});

describe("the types of JSON Schemas", () => {
  it("puts a union in parentheses in an intersection", () => {
    const schema = { allOf: [{ anyOf: [{ type: "string" }, { type: "number" }] }, { enum: ["a", 1] }] };
    expect(jsonSchemaToTs(schema)).toBe('(string | number) & ("a" | 1)');
  });

  it("reads the tuples, the references and the rest of an object that zod writes", () => {
    const typeOf = (schema: z.ZodType): string => jsonSchemaToTs(jsonSchemaOf(schema)).replaceAll(/\s+/g, " ");
    expect(typeOf(z.tuple([z.string(), z.number()]))).toBe("[string, number]");
    expect(typeOf(z.tuple([z.string()], z.number()))).toBe("[string, ...Array<number>]");
    expect(typeOf(z.object({ a: z.string() }).catchall(z.boolean()))).toBe("{ a: string; [key: string]: boolean | string; }");
    expect(typeOf(z.looseObject({ a: z.string() }))).toBe("{ a: string; [key: string]: unknown; }");
    expect(typeOf(z.strictObject({}))).toBe("Record<string, never>");
    expect(typeOf(z.never())).toBe("never");
    expect(typeOf(z.object({ id: z.string().meta({ id: "schema-types-test-id" }).nullable() }))).toBe("{ id: string | null; }");
  });

  it("gives unknown for a schema that contains itself, for a reference that it cannot read, and for no reference", () => {
    const row = { $ref: "#/$defs/Row", $defs: { Row: { type: "object", properties: { next: { $ref: "#/$defs/Row" } } } } };
    expect(jsonSchemaToTs(row)).toBe("{\n  next?: unknown;\n}");
    for (const $ref of ["#/$defs/none", "#/%", "https://example.com/row.json", "#row"]) expect(jsonSchemaToTs({ $ref, $defs: {} }), $ref).toBe("unknown");
  });

  describe("with the type check", () => {
    let folder: string;
    beforeAll(() => void (folder = mkdtempSync(join(tmpdir(), "schema-types-"))));
    afterAll(() => rmSync(folder, { recursive: true, force: true }));

    it("gives a type that each accepted value has (property)", async () => {
      const cases = fc.sample(node, { seed: seedOf("schema-types"), numRuns: 400 });
      const lines = cases.map(({ schema, value }, index) => `export const v${index}: ${jsonSchemaToTs({ definitions: DEFINITIONS, ...(schema as object) })} = ${JSON.stringify(value)};`);
      // A wrong value shows that the check looks at the types
      lines.push(`// @ts-expect-error a number is not a text`, `export const wrong: ${jsonSchemaToTs({ type: "array", items: { type: "string" } })} = [1];`);
      writeFileSync(join(folder, "package.json"), '{"type":"module"}');
      writeFileSync(join(folder, "values.ts"), lines.join("\n"));
      // TypeScript 7 exports no "./bin/tsc", so the path comes from its package.json
      const manifest = createRequire(import.meta.url).resolve("typescript/package.json");
      const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin: Record<string, string> };
      const args = [join(dirname(manifest), bin["tsc"]!), "--noEmit", "--strict", "--target", "es2023", "--module", "nodenext", "--types", "", "--pretty", "false", join(folder, "values.ts")];
      const output = await promisify(execFile)(process.execPath, args, { cwd: folder, timeout: 100_000 }).catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? String(error) }));
      expect(output.stdout.slice(0, 2_000)).toBe("");
      expect(cases.length).toBe(400);
    }, 120_000);
  });
});
