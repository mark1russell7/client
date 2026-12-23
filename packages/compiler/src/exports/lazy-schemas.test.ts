/**
 * The module of a manifest builds the schemas of a procedure at its first use. The
 * gate counts the calls of `z.fromJSONSchema`, so it does not depend on the speed of the machine.
 */

import { describe, expect, it, vi } from "vitest";
import { Client, jsonSchemaOf, ProcedureRegistry, registerModules } from "@procedures/client/browser";
import { stubTransport } from "../../test/harness.js";
import { EXPORTS_MANIFEST_FORMAT, type ExportsManifest } from "./types.js";

const built = vi.hoisted(() => ({ schemas: [] as unknown[] }));

vi.mock("zod", async (original) => {
  const zod = await original<typeof import("zod")>();
  const fromJSONSchema = (...args: Parameters<typeof zod.fromJSONSchema>): ReturnType<typeof zod.fromJSONSchema> => {
    built.schemas.push(args[0]);
    return zod.fromJSONSchema(...args);
  };
  return { ...zod, fromJSONSchema };
});

const { exportsModule } = await import("./load.js");

const number = { type: "number", description: "A number" };
const manifest = {
  format: EXPORTS_MANIFEST_FORMAT,
  package: "sums",
  entry: ".",
  procedures: ["add", "scale"].map((name) => ({
    name,
    path: ["sums", name],
    effects: { reads: [], writes: [] },
    params: ["a", "b"],
    input: { type: "object", properties: { a: number, b: number }, required: ["a", "b"], additionalProperties: false },
    output: number,
  })),
  exempt: [],
} as unknown as ExportsManifest;

describe("exportsModule", () => {
  it("builds no schema at the load and the registration, and builds each schema of a called procedure one time", async () => {
    const module = exportsModule(manifest, { add: (a: number, b: number) => a + b, scale: (a: number, b: number) => a * b });
    const registry = new ProcedureRegistry();
    registerModules(registry, [module]);
    expect(built.schemas).toEqual([]);

    const client = new Client({ transport: stubTransport }).useRegistry(registry);
    expect(await client.exec(["sums", "add"], { a: 1, b: 2 })).toBe(3);
    expect(await client.exec(["sums", "add"], { a: 3, b: 4 })).toBe(7);
    await expect(client.exec(["sums", "add"], { a: "1", b: 2 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    // The input and the output of `sums.add`, and nothing of `sums.scale`
    expect(built.schemas).toHaveLength(2);

    const scale = registry.get(["sums", "scale"]);
    expect(jsonSchemaOf(scale?.input)).toMatchObject({ properties: { a: number }, required: ["a", "b"] });
    expect(built.schemas).toHaveLength(3);
  });
});
