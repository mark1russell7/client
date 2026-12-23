/**
 * A constructed input whose factory gives a `Result`: the value of an `Ok` goes to the function,
 * and an `Err` refuses the call.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Client, ProcedureRegistry, registerModules } from "@procedures/client/browser";
import { exportsModule, type ExportsFunctions } from "./load.js";
import { generateExportsManifest } from "./generate.js";
import { CONSTRUCT_KEYWORD, type ExportsManifest } from "./types.js";
import { stubTransport } from "../../test/harness.js";

const declarations = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports", "checked.d.ts");
const manifest: ExportsManifest = generateExportsManifest({ declarations, package: "checked", namespace: ["checked"], overlay: { effects: { reads: [], writes: [] } } });

interface Menu {
  readonly dishes: readonly string[];
  price(dish: string): number;
}

const functions: ExportsFunctions = {
  menuOf: (prices: Record<string, number>) => {
    const problems = Object.entries(prices).flatMap(([dish, price]) => (price < 0 ? [`${dish} has the price ${price}`] : []));
    return problems.length > 0 ? { tag: "err", error: problems } : { tag: "ok", value: { dishes: Object.keys(prices), price: (dish: string) => prices[dish] ?? 0 } satisfies Menu };
  },
  total: (menu: Menu) => menu.dishes.reduce((sum, dish) => sum + menu.price(dish), 0),
  clockAt: (ms: number) => ({ now: () => ms }),
  clockFrom: () => ({ tag: "err", error: "not used" }),
  read: (clock: { now(): number }) => clock.now(),
  lampOf: () => ({ tag: "off", error: "" }),
  shines: () => true,
};

function client(): Client {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifest, functions)]);
  return new Client({ transport: stubTransport }).useRegistry(registry);
}

const constructOf = (name: string, input: string): unknown =>
  (manifest.procedures.find((procedure) => procedure.name === name)?.input["properties"] as Record<string, Record<string, unknown>> | undefined)?.[input]?.[CONSTRUCT_KEYWORD];

describe("a factory that gives a Result", () => {
  it("makes the value of the parameter from the value of an Ok", async () => {
    expect(constructOf("total", "menu")).toEqual({ function: "menuOf", params: ["prices"], result: true });
    expect(await client().exec(["checked", "total"], { menu: { prices: { soup: 4, bread: 2 } } })).toBe(6);
  });

  it("refuses the call with the error of an Err", async () => {
    await expect(client().exec(["checked", "total"], { menu: { prices: { soup: -4 } } })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: expect.stringContaining('The function menuOf refuses the input menu: ["soup has the price -4"]'),
    });
  });

  it("keeps the factory that gives the type itself, and needs no name in the overlay", async () => {
    expect(constructOf("read", "clock")).toEqual({ function: "clockAt", params: ["ms"] });
    expect(await client().exec(["checked", "read"], { clock: { ms: 5 } })).toBe(5);
  });

  it("does not take a union with another tag as a Result", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "shines")?.detail).toBe("lamp: an object with the method lit");
  });
});
