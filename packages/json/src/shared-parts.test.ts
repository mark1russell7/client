/** One object at two places of a value is not a cycle: each procedure takes it. An object inside itself is refused. */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { jsonModule } from "./module.js";
import { assertJson, cloneJson, type JsonValue } from "./value.js";

const registry = createRegistry(jsonModule);
const exec = async (path: string, input: unknown): Promise<unknown> => outputValue(await invokePath<unknown>(path.split("."), input, { registry }), path.split("."));

/** The inputs of the procedures that take a JSON value, with the value at each place that has one. */
const INPUTS: readonly (readonly [string, string, (value: unknown) => unknown])[] = [
  ["json.query", "value", (value) => ({ value, path: "$" })],
  ["json.patch", "value", (value) => ({ value, patch: [] })],
  ["json.patch", "a value of an operation", (value) => ({ value: {}, patch: [{ op: "add", path: "/a", value }] })],
  ["json.diff", "from", (value) => ({ from: value, to: 1 })],
  ["json.diff", "to", (value) => ({ from: 1, to: value })],
  ["json.merge", "target", (value) => ({ target: value, patch: {} })],
  ["json.merge", "patch", (value) => ({ target: {}, patch: value })],
  ["json.validate", "value", (value) => ({ value, schema: true })],
  ["json.validate", "schema", (value) => ({ value: 1, schema: { $defs: { value } } })],
  ["yaml.stringify", "value", (value) => ({ value })],
];

/** A JSON value with no prototype key: `json.merge` refuses such a key in a patch. */
const PART = fc.jsonValue({ maxDepth: 2 }).filter((part) => !/"(?:__proto__|constructor|prototype)":/.test(JSON.stringify(part)));

describe("a shared part", () => {
  it.each(INPUTS)("%s takes it in %s, with the result of a copy", async (path, _place, input) => {
    await fc.assert(
      fc.asyncProperty(PART, async (part) => {
        const shared = { part };
        const value = { a: shared, b: [shared, { c: shared }] };
        expect(await exec(path, input(value))).toEqual(await exec(path, input(cloneJson(value as JsonValue))));
      }),
      { numRuns: 100 },
    );
  });

  it("takes linear time: 60 levels where each level has the level below two times", () => {
    let value: JsonValue = 1;
    for (let level = 0; level < 60; level += 1) value = { a: value, b: value };
    expect(() => assertJson(value, "value")).not.toThrow();
  });
});

describe("a real cycle", () => {
  it.each(INPUTS)("%s refuses it in %s", async (path, _place, input) => {
    const value: Record<string, unknown> = { a: { b: [1] } };
    (value["a"] as Record<string, unknown>)["back"] = value;
    await expect(exec(path, input(value))).rejects.toMatchObject({ code: "NOT_JSON" });
  });

  it("names the place of the cycle", () => {
    const value: Record<string, unknown> = { shared: {} };
    value["a"] = [value["shared"], value];
    expect(() => assertJson(value, "value")).toThrow(expect.objectContaining({ code: "NOT_JSON", message: expect.stringContaining("refers to itself") }));
  });
});
