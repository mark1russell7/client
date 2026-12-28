/**
 * The lazy schemas: the first use builds the schema one time, and the load, the
 * registration and a copy of a procedure build nothing.
 */

import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { zodAdapter } from "./core/schemas.js";
import { namespace, defineProcedure } from "./define.js";
import { invokeProcedure, outputValue } from "./invoke.js";
import { builtSchema, lazySchema } from "./lazy-schema.js";
import { describeProcedure } from "./manifest.js";
import { createRegistry, defineModule } from "./module.js";
import { isStandardSchema, jsonSchemaOf, validateSchema } from "./schema.js";

const user = () => z.object({ id: z.string().describe("The id of the user"), age: z.number().int().optional() }).describe("One user");

describe("lazySchema", () => {
  it("builds nothing for a definition, a copy, a namespace, a module and a registration", async () => {
    const input = vi.fn(user);
    const output = vi.fn(() => z.string());
    const procedure = defineProcedure({
      path: ["get"],
      input: lazySchema(input),
      output: lazySchema(output),
      handler: async ({ id }) => id,
    });
    const [named] = namespace(["users"], [procedure] as never) as unknown as [typeof procedure];
    const registry = createRegistry(defineModule("users", [{ ...named }] as never));
    expect(registry.get(["users", "get"])).toBeDefined();
    expect([input.mock.calls.length, output.mock.calls.length]).toEqual([0, 0]);

    const entry = registry.get(["users", "get"]) as typeof procedure;
    expect(await outputValue(await invokeProcedure(entry, { id: "a" }), ["users", "get"])).toBe("a");
    await invokeProcedure(entry, { id: "b" });
    describeProcedure(entry as never, { schemas: true } as never);
    expect(input).toHaveBeenCalledTimes(1);
  });

  it("stays lazy in zodAdapter, for a zod schema and for an object with only a parse method", () => {
    const build = vi.fn(user);
    const adapted = zodAdapter(lazySchema(build));
    expect(build).not.toHaveBeenCalled();
    expect(adapted.parse({ id: "a" })).toEqual({ id: "a" });
    expect(validateSchema(adapted, { id: 1 })).toMatchObject({ ok: false });
    expect(jsonSchemaOf(adapted)).toEqual(jsonSchemaOf(user()));
    expect(build).toHaveBeenCalledTimes(1);
    expect(builtSchema(adapted)).toBe(build.mock.results[0]!.value);

    const plain = vi.fn(() => ({ parse: (data: unknown) => String(data) }));
    const text = zodAdapter(lazySchema(plain));
    expect(plain).not.toHaveBeenCalled();
    expect(text.safeParse(5)).toEqual({ success: true, data: "5" });
    expect(plain).toHaveBeenCalledTimes(1);
  });

  it("gives the JSON Schema of the built schema, with the descriptions of its metadata", () => {
    const json = jsonSchemaOf(lazySchema(user));
    expect(json).toEqual(jsonSchemaOf(user()));
    expect(json).toMatchObject({ description: "One user", properties: { id: { description: "The id of the user" } } });
  });

  it("is a Standard Schema with the methods, the fields and the class of the built schema", () => {
    const schema = lazySchema(user);
    expect(isStandardSchema(schema)).toBe(true);
    expect(schema.parse({ id: "a" })).toEqual({ id: "a" });
    expect(schema.safeParse).toBe(schema.safeParse);
    expect(Object.keys(schema.shape)).toEqual(["id", "age"]);
    expect(schema instanceof z.ZodObject).toBe(true);
    expect("parse" in schema).toBe(true);
    expect(Object.keys(schema)).toEqual(Object.keys(builtSchema(schema)));
    expect(schema.optional().parse(undefined)).toBeUndefined();
    expect(schema.description).toBe("One user");
  });

  it("refuses a change of the built schema", () => {
    const schema = lazySchema(user) as unknown as Record<string, unknown>;
    expect(() => (schema["extra"] = 1)).toThrow(TypeError);
    expect(() => Object.defineProperty(schema, "extra", { value: 1 })).toThrow(TypeError);
    expect(() => delete schema["parse"]).toThrow(TypeError);
  });

  it("gives the error of the builder at the use, and builds again at the next use", () => {
    let fails = true;
    const build = vi.fn(() => {
      if (fails) throw new Error("no schema");
      return z.number();
    });
    const schema = lazySchema(build);
    expect(() => validateSchema(schema, 1)).toThrow("no schema");
    expect(() => jsonSchemaOf(schema)).toThrow("no schema");
    fails = false;
    expect(validateSchema(schema, 1)).toEqual({ ok: true, value: 1 });
    expect(build).toHaveBeenCalledTimes(3);
  });

  it("gives the result of the built schema for each value", () => {
    const known = fc.record({ id: fc.oneof(fc.string(), fc.integer()), age: fc.oneof(fc.integer(), fc.double(), fc.constant(undefined)) });
    fc.assert(
      fc.property(fc.oneof(known, fc.anything()), (value) => {
        expect(validateSchema(lazySchema(user), value)).toEqual(validateSchema(user(), value));
      }),
    );
  });
});

describe("builtSchema", () => {
  it("gives the one built schema of a lazy schema, and each other value unchanged", () => {
    const real = user();
    expect(builtSchema(lazySchema(() => real))).toBe(real);
    expect(builtSchema(real)).toBe(real);
    expect(builtSchema(undefined)).toBeUndefined();
    expect(builtSchema(null)).toBeNull();
  });
});
