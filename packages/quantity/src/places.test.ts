/** The limit of the count of decimal places in each input. */

import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { manifest as made } from "./manifest.js";
import { quantityManifest, quantityModule } from "./module.js";

const client = new Client({ transport: new LocalTransport({ registry: createRegistry(quantityModule) }) });
const call = (name: string, input: unknown): Promise<unknown> => client.call(pathToMethod(["quantity", name]), input);

const amount = { value: 1234.5678, unit: "m" };

/** One call for each input with a count of places: an option, a step of a scale, and a parameter. */
const CALLS: ReadonlyArray<readonly [string, (places: number) => unknown]> = [
  ["format", (digits) => ({ amount, options: { digits } })],
  ["formatOnScale", (digits) => ({ amount, scale: { steps: [{ unit: "m", digits }] } })],
  ["round", (decimals) => ({ amount, decimals })],
];

/** This function gives each schema of a field `decimals` or `digits` in a value, at each depth. */
function places(value: unknown): unknown[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => [...((key === "decimals" || key === "digits") && typeof child === "object" ? [child] : []), ...places(child)]);
}

describe("the count of decimal places", () => {
  it.each(CALLS)("of quantity.%s is 100 at most, and a whole number", async (name, input) => {
    expect(await call(name, input(100))).toBeDefined();
    for (const count of [101, 3_000_000, 1.5]) {
      // A library that refuses the count gives HANDLER_ERROR. This code comes from the schema, before the function starts.
      await expect(call(name, input(count)), `${String(count)} places`).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
  });

  it("has the limit in each schema of a field decimals or digits", () => {
    const schemas = places([quantityManifest.$defs, quantityManifest.procedures]);
    expect(schemas.length).toBe(places([made.$defs, made.procedures]).length);
    expect(schemas.length).toBeGreaterThanOrEqual(4);
    for (const schema of schemas) expect(schema).toMatchObject({ type: "integer", maximum: 100 });
  });

  it("rounds to tens and hundreds with a negative count, and -100 is the least", async () => {
    expect(await call("round", { amount, decimals: -2 })).toEqual({ value: 1200, unit: "m" });
    await expect(call("round", { amount, decimals: -101 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
