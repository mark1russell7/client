/** The tests of `quantity.schema.*`. Each procedure gives the JSON Schema of the schema of the home, and the two accept the same values. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { KIND_NAMES } from "@mark1russell7/quantity";
import * as schema from "@mark1russell7/quantity/schema";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { quantityModule, quantitySchemaManifest } from "./module.js";

const registry = createRegistry(quantityModule);
type Json = Record<string, unknown>;
const call = async (name: string, input: unknown): Promise<Json> => {
  const path = ["quantity", "schema", name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as Json;
};

describe("the procedures quantity.schema.*", () => {
  it("give the JSON Schema of each schema of the home", async () => {
    expect(await call("unitSchema", { kinds: "time" })).toEqual({ ...z.toJSONSchema(schema.unitSchema("time")) });
    expect(await call("unitSchema", {})).toEqual({ ...z.toJSONSchema(schema.unitSchema()) });
    expect(await call("quantitySchema", { kinds: ["time", "money"], options: { positive: true } })).toEqual({
      ...z.toJSONSchema(schema.quantitySchema(["time", "money"], { positive: true })),
    });
    expect(await call("quantitySchema", { options: { nonnegative: true } })).toMatchObject({ properties: { value: { minimum: 0 } }, quantity: "any" });
    expect(await call("extentSchema", { kinds: "data" })).toEqual({ ...z.toJSONSchema(schema.extentSchema("data")) });
  });

  it("take each kind of the home, and refuse another name", async () => {
    for (const kinds of [...KIND_NAMES, "derived"]) expect(await call("unitSchema", { kinds })).toMatchObject({ type: "string", unit: kinds });
    for (const input of [{ kinds: "no-kind" }, { kinds: [] }, { kinds: "time", other: 1 }]) {
      await expect(call("quantitySchema", input), JSON.stringify(input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
  });

  it("give a limit that a validator of JSON Schema applies", async () => {
    const positive = z.fromJSONSchema((await call("quantitySchema", { kinds: "time", options: { positive: true } })) as never);
    const extent = z.fromJSONSchema((await call("extentSchema", { kinds: "time" })) as never);
    expect([1, 0, -1].map((value) => positive.safeParse({ value, unit: "s" }).success)).toEqual([true, false, false]);
    expect([1, "infinite", "more"].map((value) => extent.safeParse({ value, unit: "s" }).success)).toEqual([true, true, false]);
  });

  it("have a procedure or a decision for each function of the entry", () => {
    const decisions = unwrapped.homes["@mark1russell7/quantity/schema"];
    const functions = Object.entries(schema).filter(([, value]) => typeof value === "function").map(([name]) => name);
    expect(Object.keys(decisions).sort()).toEqual(functions.sort());
    expect(quantitySchemaManifest.exempt.map(({ name }) => name).sort()).toEqual(functions.sort());
    const paths = quantityModule.procedures.map(({ path }) => path.join("."));
    for (const decision of Object.values(decisions)) if ("procedure" in decision) expect(paths).toContain(decision.procedure);
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/quantity, the schemas",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["quantity", "schema", "unitSchema"], input: { kinds: "specific-power" }, secret: "specific-power" },
      { path: ["quantity", "schema", "extentSchema"], input: { kinds: "secret-kind" }, error: "VALIDATION_ERROR", secret: "secret-kind" },
    ],
  },
);
