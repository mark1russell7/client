/**
 * The tests of `@procedures/generators`. Each procedure gives the value of the function of the home.
 * The property tests compare the two on generated inputs. Their seeds come from `rigor-generators`,
 * so each run checks the same cases. The telemetry test holds the span of a call.
 */

import * as generators from "@mark1russell7/rigor-generators";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { generatorsManifest, generatorsModule } from "./module.js";

const registry = createRegistry(generatorsModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["generators", name], input, { registry }), ["generators", name])) as T;

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: generators.seedOf(`generators: ${name}`), numRuns: RUNS });

/** A family of two dimensions: a number and an integer. */
const FAMILY = { name: "family", dimensions: [{ name: "x", min: 0, max: 10 }, { name: "n", min: 1, max: 100, integer: true }] } as const;

describe("@procedures/generators", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("sha256Hex", { value: "abc" })).toBe(generators.sha256Hex("abc"));
    expect(await call("canonicalJson", { value: { b: 1, a: [2, "x"] } })).toBe(generators.canonicalJson({ b: 1, a: [2, "x"] }));
    expect(await call("deriveSeed", { seed: 7, label: "run" })).toBe(generators.deriveSeed(7, "run"));
    expect(await call("seedOf", { seed: "a name" })).toBe(generators.seedOf("a name"));
    expect(await call("normalQuantile", { p: 0.975 })).toBe(generators.normalQuantile(0.975));
  });

  it("takes a distribution, a union that holds itself, and gives one", async () => {
    const spec = { family: "mixture", parts: [{ weight: 1, part: { family: "lognormal", mu: 0, sigma: [0.5, 1] } }] } as const;
    expect(await call("dependsOnLibm", { spec })).toBe(generators.dependsOnLibm(spec));
    const table = generators.RECORDED_TABLES[Object.keys(generators.RECORDED_TABLES)[0]!]!;
    expect(await call("recordedSpec", { table })).toEqual(generators.recordedSpec(table));
    await expect(call("dependsOnLibm", { spec: { family: "mixture", parts: [{ weight: 1, part: { family: "none" } }] } })).rejects.toThrow();
  });

  it("gives a function parameter of the home as a sub-program: one call of a procedure of the home", async () => {
    const items = ["b", "a", "c", "d"];
    const keyOf = { $proc: ["generators", "canonicalJson"], input: { value: { $ref: "item" } }, $when: "$never" };
    expect(await call("stablePick", { seed: 11, items, keyOf })).toBe(generators.stablePick(11, items, (item) => generators.canonicalJson(item)));
    const weights = [0.2, 0.9, 0.5];
    const logWeightOf = { $proc: ["generators", "normalQuantile"], input: { p: { $ref: "item" } } };
    expect(await call("plackettLuceOrder", { seed: "order", items: weights, logWeightOf })).toEqual(
      generators.plackettLuceOrder("order", weights, (item) => generators.normalQuantile(item)),
    );
  });

  it("makes the Random of a design from its seed before each call, so two calls give the same design", async () => {
    const expected = generators.latinHypercube(5, 3, generators.random(7));
    expect(await call("latinHypercube", { n: 5, d: 3, r: { seed: 7 } })).toEqual(expected);
    expect(await call("latinHypercube", { n: 5, d: 3, r: { seed: 7 } })).toEqual(expected);
    expect(await call("randomDesign", { n: 4, d: 2, r: { seed: "a name" } })).toEqual(generators.randomDesign(4, 2, generators.random("a name")));
    const source = { $proc: ["generators", "deriveSeed"], input: { seed: { $ref: "seed" }, label: "source" }, $when: "$never" };
    await expect(call("randomDesign", { n: 2, d: 2, r: { seed: 3, source } })).rejects.toThrow();
    await expect(call("latinHypercube", { n: 5, d: 3, r: generators.random(7) })).rejects.toThrow();
  });

  it("calls the function that a function of the home gives: the procedure takes the inputs of the two calls", async () => {
    expect(await call("mulberry32", { seed: 7 })).toBe(generators.mulberry32(7)());
    const spec = { family: "lognormal", mu: 0, sigma: 1 } as const;
    expect(await call("sampler", { spec, r: { seed: 3 } })).toBe(generators.sampler(spec, generators.random(3))());
    expect(await call("familyMap", { family: FAMILY, r: { seed: 5 }, unit: [0.5, 0.25] })).toEqual(generators.familyMap(FAMILY, generators.random(5))([0.5, 0.25]));
    await expect(call("familyMap", { family: FAMILY, r: { seed: 5 } })).rejects.toThrow();
  });

  it("gives the rows of a covering array: the schema of each value reads the constraint of the type parameter", async () => {
    const dimensions = { a: [1, 2], b: ["x", "y"], c: [true, false] };
    expect(await call("coveringRows", { dimensions, r: { seed: 9 } })).toEqual(generators.coveringRows(dimensions, generators.random(9)));
  });

  it("takes a text or a list of bytes for sha256Hex, the two members of string | Uint8Array", async () => {
    const input = generatorsManifest.procedures.find((procedure) => procedure.name === "sha256Hex")!.input;
    expect(input).toMatchObject({ properties: { value: { anyOf: [{ type: "string" }, { type: "array", items: { type: "integer", minimum: 0, maximum: 255 } }] } }, required: ["value"] });
    expect(await call("sha256Hex", { value: [97, 98, 99] })).toBe(generators.sha256Hex(new Uint8Array([97, 98, 99])));
    expect(await call("sha256Hex", { value: [97, 98, 99] })).toBe(await call("sha256Hex", { value: "abc" }));
    // A base64 text is a text: the procedure hashes its characters, not the bytes that it codes
    expect(await call("sha256Hex", { value: "YWJj" })).toBe(generators.sha256Hex("YWJj"));
    expect(await call("sha256Hex", { value: [] })).toBe(generators.sha256Hex(new Uint8Array()));
    await expect(call("sha256Hex", { value: [256] })).rejects.toThrow();
  });

  it("gives the rows of a full product, of a test matrix and of a covering subset, with the forbidden pairs of the home", async () => {
    const dimensions = { a: [1, 2], b: ["x", "y"], c: [true, false] };
    const forbid = [{ a: [1], b: ["y"] }];
    expect(await call("productRows", { dimensions })).toEqual(generators.productRows(dimensions));
    expect(await call("matrixRows", { dimensions, r: { seed: 9 }, options: { forbid } })).toEqual(generators.matrixRows(dimensions, generators.random(9), { forbid }));
    expect(await call("coveringRows", { dimensions, r: { seed: 9 }, options: { forbid } })).toEqual(generators.coveringRows(dimensions, generators.random(9), { forbid }));
    expect(await call("breaksRule", { row: { a: 1, b: "y", c: true }, forbid })).toBe(true);
    expect(await call("breaksRule", { row: { a: 2, b: "y", c: true }, forbid })).toBe(false);
    const candidates = generators.productRows(dimensions);
    expect(await call("coveringSubset", { candidates, dimensions, strength: 2 })).toEqual(generators.coveringSubset(candidates, dimensions, 2));
  });

  it("gives the Mills ratio of the home, also where the tail of the normal law is below the smallest double", async () => {
    for (const z of [0, 0.5, 2, 60]) expect(await call("millsRatio", { z })).toBe(generators.millsRatio(z));
    expect(generators.millsRatio(60)).toBeGreaterThan(0);
  });

  it("gives the log gamma, the log beta and the beta shares of the home", async () => {
    expect(await call("logGamma", { x: 5 })).toBe(generators.logGamma(5));
    expect(await call("logBeta", { a: 2, b: 3 })).toBe(generators.logBeta(2, 3));
    expect(await call("betaShares", { x: 0.25, y: 0.75, a: 2, b: 3 })).toEqual(generators.betaShares(0.25, 0.75, 2, 3));
  });

  it("gives the points of a one-at-a-time design from the seed of its Random", async () => {
    const base = { x: 5, n: 50 };
    expect(await call("oneAtATimePoints", { family: FAMILY, n: 3, base, r: { seed: 4 } })).toEqual(generators.oneAtATimePoints(FAMILY, 3, base, generators.random(4)));
  });

  it("gives a sub-program to the check of shrinkPointAsync, which can give a promise or a value", async () => {
    const point = { x: 7, n: 60 };
    const fails = { $proc: ["generators", "dependsOnLibm"], input: { spec: { family: "lognormal", mu: { $ref: "point.x" }, sigma: 1 } }, $when: "$never" };
    const expected = await generators.shrinkPointAsync(FAMILY, point, (at) => generators.dependsOnLibm({ family: "lognormal", mu: at["x"]!, sigma: 1 }));
    expect(await call("shrinkPointAsync", { family: FAMILY, point, fails })).toEqual(expected);
  });

  it("refuses an input that does not match the schema", async () => {
    await expect(call("deriveSeed", { seed: 7, label: 3 })).rejects.toThrow();
  });

  it("has one procedure or one exemption for each function of the home", () => {
    const functions = Object.entries(generators)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name)
      .sort();
    const named = [...generatorsManifest.procedures.map((p) => p.name), ...generatorsManifest.exempt.map((e) => e.name)].sort();
    expect(named).toEqual(functions);
  });

  it("declares each procedure as pure", () => {
    for (const procedure of generatorsManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });

  it("registers each procedure of the manifest in the namespace generators", () => {
    expect(generatorsModule.procedures).toHaveLength(generatorsManifest.procedures.length);
    expect(generatorsManifest.procedures.every((p) => p.path[0] === "generators")).toBe(true);
  });
});

describe("the properties of the procedures", () => {
  it("gives the seeds and the hashes of the home for each seed and text", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.string(), async (seed, text) => {
        expect(await call("deriveSeed", { seed, label: text })).toBe(generators.deriveSeed(seed, text));
        expect(await call("seedOf", { seed: text })).toBe(generators.seedOf(text));
        expect(await call("sha256Hex", { value: text })).toBe(generators.sha256Hex(text));
      }),
      params("seeds and hashes"),
    );
  });

  it("gives the hash of the home for each list of bytes", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 256 }), async (bytes) => {
        expect(await call("sha256Hex", { value: [...bytes] })).toBe(generators.sha256Hex(bytes));
      }),
      params("hashes of bytes"),
    );
  });

  it("gives the canonical JSON of the home for each JSON value", async () => {
    await fc.assert(
      fc.asyncProperty(fc.jsonValue(), async (value) => {
        expect(await call("canonicalJson", { value })).toBe(generators.canonicalJson(value));
      }),
      params("canonical JSON"),
    );
  });

  it("gives the log gamma of the home for each positive number", async () => {
    await fc.assert(
      fc.asyncProperty(fc.double({ min: 0.01, max: 100, noNaN: true }), async (x) => {
        expect(await call("logGamma", { x })).toBe(generators.logGamma(x));
      }),
      params("log gamma"),
    );
  });

  it("gives the first value of the stream and the first point of the map of each seed", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 2 ** 32 - 1 }), fc.tuple(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true })), async (seed, unit) => {
        expect(await call("mulberry32", { seed })).toBe(generators.mulberry32(seed)());
        expect(await call("familyMap", { family: FAMILY, r: { seed }, unit })).toEqual(generators.familyMap(FAMILY, generators.random(seed))(unit));
      }),
      params("streams and maps"),
    );
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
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

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const out = await client.call<unknown, unknown>(pathToMethod(["generators", "sha256Hex"]), { value: SECRET });
    expect(out).toBe(generators.sha256Hex(SECRET));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const hashes = spans.filter((span) => span.name === "generators.sha256Hex" && span.kind === SpanKind.CLIENT);
    expect(hashes).toHaveLength(1);
    expect(hashes[0]?.attributes["rpc.method"]).toBe("generators.sha256Hex");
    expect(hashes[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
