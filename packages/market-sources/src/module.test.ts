/**
 * The tests of the procedures of `@procedures/market-sources`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/market-sources";
import { blsAnswer, azurePage, AT } from "../test/fixtures/answers.js";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { marketSourcesManifest, marketSourcesModule } from "./module.js";

const registry = createRegistry(marketSourcesModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["market", "sources", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`market-sources: ${name}`), numRuns });

describe("the generated procedures of market-sources", () => {
  it("gives the address of a read of the home for generated filters", async () => {
    const fields = fc.constantFrom(...home.AZURE_FILTER_FIELDS);
    const value = fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ']{0,20}[A-Za-z0-9]$/);
    await fc.assert(
      fc.asyncProperty(fc.dictionary(fields, value, { minKeys: 1, maxKeys: 4 }), async (filter) => {
        const url = await call<string>("azurePricesUrl", { filter });
        expect(url).toBe(home.azurePricesUrl(filter));
        expect(await call("isAzurePricesUrl", { link: url })).toBe(true);
      }),
      params("azurePricesUrl"),
    );
  });

  it("reads each unit of measure as the home reads it", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 1000 }), fc.constantFrom("", "K", "M"), fc.constantFrom("", " Hour", " GB", " GB/Month", "/Month", " apples"), async (count, scale, word) => {
        const unitOfMeasure = `${count}${scale}${word}`;
        expect((await call("azureUnit", { unitOfMeasure })) ?? undefined).toEqual(home.azureUnit(unitOfMeasure));
      }),
      params("azureUnit"),
    );
  });

  it("reads the answers of the services", async () => {
    const answer = azurePage([0.096]);
    const prices = await call<{ ok: boolean; observations: unknown[] }>("parseAzureRetailPrices", { answer, at: AT });
    expect(prices).toEqual(json(home.parseAzureRetailPrices(answer, AT)));
    expect(prices.observations).toHaveLength(1);
    const averages = await call<{ ok: boolean; prices: unknown[] }>("parseBlsSeries", { json: blsAnswer, at: AT });
    expect(averages).toEqual(json(home.parseBlsSeries(blsAnswer, AT)));
    expect(averages.prices).toHaveLength(1);
  });

  it("gives the problems of an answer with a different shape", async () => {
    expect(await call("parseAzureRetailPrices", { answer: {}, at: AT })).toMatchObject({ ok: false });
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("azureUnit", { unitOfMeasure: 7 })).rejects.toThrow();
    await expect(call("azurePricesUrl", { filter: {} })).rejects.toThrow();
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[marketSourcesManifest, home]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["market", "sources", "azureVmOs"];
  const NAME = PATH.join(".");
  const INPUT = { productName: SECRET };
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual("linux");
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === NAME);
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe(NAME);
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
