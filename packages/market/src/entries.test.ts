/**
 * The tests of the generated procedures of the entries `/plan` and `/supplies` of `@mark1russell7/market`. Each
 * procedure gives the value of the function of its entry, through JSON. A callback of the home is a sub-program: one
 * call of a pure procedure as data.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as plan from "@mark1russell7/market/plan";
import * as supplies from "@mark1russell7/market/supplies";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { marketModule, marketPlanManifest, marketSuppliesManifest } from "./module.js";

/** The value of a stage of an order: the count of units of the product `a`, to a limit of 2, and then of `b`. */
const lampValue = (units: Readonly<Record<string, number>>): number[] => [Math.min(units["a"] ?? 0, 2), units["b"] ?? 0];

/** A manifest with one pure procedure, `fixture.lampValue`. A sub-program of an order calls it. */
const fixtureManifest: ExportsManifest = {
  format: "procedures-exports/1",
  package: "fixture",
  version: "0.0.0",
  entry: ".",
  namespace: ["fixture"],
  $defs: {},
  procedures: [
    {
      name: "lampValue",
      path: ["fixture", "lampValue"],
      params: ["units"],
      input: { type: "object", properties: { units: { type: "object", additionalProperties: { type: "number" } } }, required: ["units"], additionalProperties: false },
      output: { type: "array", items: { type: "number" } },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};

const registry = createRegistry(marketModule, exportsModule(fixtureManifest, { lampValue }, { name: "fixture" }));
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["market", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const catalog = supplies.SUPPLY_CATALOG;
const productOf = (id: string): supplies.SupplyProduct => catalog.products.find((product) => product.id === id)!;
const resourceOf = (code: string): supplies.SupplyResource => catalog.resources.find((resource) => resource.code === code)!;
const beans = productOf("food.beans-dry-1kg");
const rice = productOf("food.rice-white-1kg");
const [foodPlan] = supplies.FOOD_PLANS as readonly [supplies.FoodPlan];
const members: readonly supplies.FoodPlanMember[] = [{ group: "male-20-50", count: 1 }, { group: "child-6-8", count: 2 }];

/** This function gives one live offer of a part, with a price in USD. */
const offerOf = (part: string, price: number) => ({
  offer: {
    id: `shop:${part}`,
    source: "shop",
    sourceId: part,
    title: `Part ${part}`,
    seller: { name: "Shop" },
    condition: "new" as const,
    format: "fixed-price" as const,
    gtins: [],
    partNumbers: [{ brand: "Acme", partNumber: part }],
    specs: [],
  },
  reading: { offerId: `shop:${part}`, at: "2026-12-01T00:00:00Z", price: { value: price, unit: "USD" }, shipping: { kind: "free" as const }, availability: "in-stock" as const },
});
const observations = [offerOf("A1", 10), offerOf("B2", 25)];
const partOf = (part: string) => ({ brands: ["Acme"], partNumbers: [part] });
const wants: readonly plan.ProductWant[] = [{ product: "a", want: partOf("A1"), max: 3 }, { product: "b", want: partOf("B2") }];
const CANDIDATES = plan.buyCandidates(wants, observations, { currency: "USD" });
const need: plan.BuyNeed = {
  format: plan.NEED_FORMAT,
  id: "desk",
  currency: "USD",
  slots: [{ name: "lamp", parts: [{ key: "a", want: partOf("A1") }, { key: "b", want: partOf("B2") }] }],
};

/** A series of average prices of the product `rice`. */
const riceAverage = rice.average as supplies.AverageJoin;
const averages = [
  {
    id: `${riceAverage.source}:${riceAverage.series}:2026-11`,
    source: riceAverage.source,
    series: riceAverage.series,
    item: "Rice",
    area: "U.S. city average",
    period: "2026-11",
    price: { value: 1.1, unit: `USD/${riceAverage.per.unit}` },
    at: "2026-12-10T00:00:00Z",
  },
];

/** The sub-program of the largest count of units of a product, for a household of 3 persons. */
const kitOfThree = { $proc: ["market", "supplies", "kitMax"], input: { people: 3, product: { $ref: "product" } }, $when: "$never" };
const units = { [rice.id]: 4, [beans.id]: 2 };

const lampStage = { $proc: ["fixture", "lampValue"], input: { units: { $ref: "units" } }, $when: "$never" };
/** The cook time of one pound of a dry food. */
const poundTime: supplies.CitedSpan = { ...beans.cook!.time!, per: { amount: 1, unit: "lb" } };
/** Beans with a water rate for a cook with no soak: no product of the catalog has one. */
const unsoaked: supplies.SupplyProduct = { ...beans, cook: { ...beans.cook, unsoakedWater: beans.cook!.water! } };

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "plan.buyCandidates": [{ wants, observations, options: { currency: "USD" } }, CANDIDATES],
  "plan.needProblems": [{ need: { ...need, slots: [need.slots[0], need.slots[0]] } }, plan.needProblems({ ...need, slots: [need.slots[0]!, need.slots[0]!] })],
  "plan.orderBuys": [
    { candidates: CANDIDATES.candidates, options: { budget: 50, stages: [{ name: "lamps", value: lampStage }] } },
    plan.orderBuys(CANDIDATES.candidates, { budget: 50, stages: [{ name: "lamps", value: lampValue }] }),
  ],
  "plan.planBuys": [{ need, observations }, plan.planBuys(need, observations)],
  "supplies.averageSupplyPrices": [{ catalog, prices: averages }, supplies.averageSupplyPrices(catalog, averages)],
  "supplies.buyListEnergy": [{ catalog, units }, supplies.buyListEnergy(catalog, units)],
  "supplies.checkSupplies": [{ catalog }, supplies.checkSupplies(catalog)],
  "supplies.cookTimeMass": [{ time: poundTime }, supplies.cookTimeMass(poundTime)],
  "supplies.cookWater": [{ product: rice }, supplies.cookWater(rice)],
  "supplies.eatenRaw": [{ resource: resourceOf("food.cabbage") }, supplies.eatenRaw(resourceOf("food.cabbage"))],
  "supplies.foodEnergyPerMass": [{ resource: resourceOf("food.rice-white-dry") }, supplies.foodEnergyPerMass(resourceOf("food.rice-white-dry"))],
  "supplies.foodPlanCheck": [{ cost: { value: 50, unit: "USD" }, plan: foodPlan, members, days: 7 }, supplies.foodPlanCheck({ value: 50, unit: "USD" }, foodPlan, members, 7)],
  "supplies.foodPlanCost": [{ plan: foodPlan, members, days: 7 }, supplies.foodPlanCost(foodPlan, members, 7)],
  "supplies.fuelEnergyPerMass": [{ resource: resourceOf("fuel.propane") }, supplies.fuelEnergyPerMass(resourceOf("fuel.propane"))],
  "supplies.giftsOf": [{ catalog, id: rice.id, units: 4 }, supplies.giftsOf(catalog, rice.id, 4)],
  "supplies.kitMax": [{ people: 3, product: productOf("heat.sleeping-bag") }, supplies.kitMax(3)(productOf("heat.sleeping-bag"))],
  "supplies.quickSoakWater": [{ product: beans }, supplies.quickSoakWater(beans)],
  "supplies.soakWater": [{ product: beans }, supplies.soakWater(beans)],
  "supplies.supplyCandidates": [
    { catalog, observations, options: { currency: "USD", max: kitOfThree, averages } },
    supplies.supplyCandidates(catalog, observations, { currency: "USD", max: supplies.kitMax(3), averages }),
  ],
  "supplies.supplyWants": [{ catalog, max: kitOfThree }, supplies.supplyWants(catalog, supplies.kitMax(3))],
  // No product of the catalog has a water rate with no soak, so the case makes one from the soaked rate
  "supplies.unsoakedCookWater": [{ product: unsoaked }, supplies.unsoakedCookWater(unsoaked)],
};

describe("the generated procedures of the entries of @mark1russell7/market", () => {
  it.each(Object.entries(CASES))("market.%s gives the value of its function", async (name, [input, value]) => {
    // A case with no value or an empty list proves nothing
    expect(value).toBeDefined();
    expect(value).not.toEqual([]);
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each function of the entries, no exemption and no effect", () => {
    const functions = Object.entries({ plan, supplies }).flatMap(([entry, exports]) =>
      Object.entries(exports).filter(([, value]) => typeof value === "function").map(([name]) => `${entry}.${name}`),
    );
    expect(Object.keys(CASES).sort()).toEqual(functions.sort());
    const manifests = [marketPlanManifest, marketSuppliesManifest];
    expect(manifests.flatMap((manifest) => manifest.procedures.map(({ path }) => path.slice(1).join("."))).sort()).toEqual(functions.sort());
    for (const manifest of manifests) {
      expect(manifest.exempt).toEqual([]);
      for (const procedure of manifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    }
  });

  it("buy with the value of a sub-program: two units of a, and then b with the rest", async () => {
    const { candidates } = await call<plan.BuyCandidates>("plan.buyCandidates", { wants, observations, options: { currency: "USD" } });
    const order = await call<plan.BuyOrder>("plan.orderBuys", { candidates, options: { budget: 50, stages: [{ name: "lamps", value: lampStage }] } });
    expect(order.units).toEqual({ a: 2, b: 1 });
    expect(order.spent).toBe(45);
  });

  it("give the cost of a food plan as the home does, for generated households", async () => {
    const member = fc.record({ group: fc.constantFrom(...supplies.FOOD_PLAN_GROUPS), count: fc.integer({ min: 1, max: 4 }) });
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(member, { minLength: 1, maxLength: 4, selector: ({ group }) => group }), fc.integer({ min: 1, max: 60 }), async (household, days) => {
        expect(await call("supplies.foodPlanCost", { plan: foodPlan, members: household, days })).toEqual(asJson(supplies.foodPlanCost(foodPlan, household, days)));
      }),
      { seed: seedOf("market: food plan"), numRuns: 60 },
    );
  });

  it("give null for a product with no water rate, and refuse an input that does not match the schema", async () => {
    expect(await call("supplies.unsoakedCookWater", { product: rice })).toBeNull();
    await expect(call("supplies.giftsOf", { catalog, id: rice.id, units: "4" })).rejects.toThrow(/units/);
    await expect(call("plan.needProblems", { need: "desk" })).rejects.toThrow(/need/);
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/market, the other entries",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["market", "supplies", "cookWater"], input: { product: { ...rice, title: "secret-title" } }, secret: "secret-title" },
      { path: ["market", "supplies", "giftsOf"], input: { catalog, id: "secret-product", units: "4" }, error: "VALIDATION_ERROR", secret: "secret-product" },
    ],
  },
);
