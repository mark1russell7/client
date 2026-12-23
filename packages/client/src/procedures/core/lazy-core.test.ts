/**
 * The load of the core procedures builds no schema. The gate counts the builders of
 * zod that the module calls, so it does not depend on the speed of the machine.
 */

import { describe, expect, it, vi } from "vitest";

const built = vi.hoisted(() => ({ names: [] as string[] }));

vi.mock("zod", async (original) => {
  const zod = await original<Record<string, unknown>>();
  const counted = ["object", "looseObject", "strictObject", "array", "record", "custom", "union", "enum", "string", "number", "boolean", "unknown"];
  const wrapped = Object.fromEntries(
    counted.map((name) => [
      name,
      (...args: unknown[]) => {
        built.names.push(name);
        return (zod[name] as (...given: unknown[]) => unknown)(...args);
      },
    ]),
  );
  return { ...zod, ...wrapped };
});

describe("the core procedures", () => {
  it("build no schema at their load, and the first validation builds the schema of its procedure", async () => {
    const { allCoreProcedures } = await import("./index.js");
    expect(allCoreProcedures.length).toBeGreaterThan(100);
    expect(built.names).toEqual([]);

    const { validateSchema } = await import("../schema.js");
    const first = allCoreProcedures.find((procedure) => procedure.path.join(".") === "client.first");
    expect(validateSchema(first!.input, { items: [1] })).toEqual({ ok: true, value: { items: [1] } });
    expect([...built.names].sort()).toEqual(["array", "object", "unknown"]);
  });
});
