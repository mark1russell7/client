/**
 * The exports generator and its loader. The fixture `test/exports/fixture.d.ts` has one function
 * for each case of a type, and `functions.ts` is its implementation. The manifest of the fixture is
 * a golden file: a change of the generator shows in its diff.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  Client,
  HANDLE_KEYWORD,
  HandleScope,
  ProcedureRegistry,
  handleModule,
  handleSchema,
  invokePath,
  invokeProcedure,
  isHandleRef,
  registerModules,
  type HandleRef,
  type ProcedureContext,
} from "@procedures/client/browser";
import { generateExportsManifest } from "./generate.js";
import { exportInputSchema, exportOutputSchema, exportsModule, jsonValue } from "./exports/load.js";
import { codecDecoder } from "./exports/codecs.js";
import { CODEC_KEYWORD, CONSTRUCT_KEYWORD, PROGRAM_KEYWORD, TYPED_ARRAY_KEYWORD, type ExportsManifest, type ExportsProgram } from "./exports/types.js";
import { stubTransport } from "../test/harness.js";
import * as fixture from "../test/exports/functions.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "test", "exports");
const PURE = { reads: [], writes: [] };
// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

function manifestOfFixture(): ExportsManifest {
  return generateExportsManifest({
    declarations: join(fixtureDir, "fixture.d.ts"),
    package: "fixture",
    version: "1.0.0",
    namespace: ["fixture"],
    overlay: { effects: PURE, functions: { add: { effects: { reads: [], writes: [], idempotent: true } } } },
  });
}

function clientOf(manifest: ExportsManifest): Client {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifest, fixture)]);
  return new Client({ transport: stubTransport }).useRegistry(registry);
}

const manifest = manifestOfFixture();

describe("generateExportsManifest", () => {
  it(
    "gives the record Handler of a package with effects that are not pure two forms: a handle or the inline object with a sub-program",
    async () => {
      const effectful = generateExportsManifest({
        declarations: join(fixtureDir, "fixture.d.ts"),
        package: "fixture",
        namespace: ["effectful"],
        overlay: { effects: { reads: ["fs"], writes: [] }, fsRoot: {} },
      });
      const useHandler = effectful.procedures.find((procedure) => procedure.name === "useHandler")!;
      const members = (useHandler.input["properties"] as Record<string, { anyOf: Record<string, unknown>[] }>)["handler"]!.anyOf;
      // The handle first, then the inline object: its field run is a sub-program
      expect(members).toHaveLength(2);
      expect(members[0]).toEqual(handleSchema("fixture#Handler"));
      expect(JSON.stringify(effectful.$defs[String(members[1]!["$ref"]).replace("#/$defs/", "")])).toContain(PROGRAM_KEYWORD);
      // A package with no effects keeps its constructed form: one inline object, with no handle
      const pure = manifestOfFixture().procedures.find((procedure) => procedure.name === "useHandler")!;
      expect(JSON.stringify(pure.input)).not.toContain(HANDLE_KEYWORD);

      // Each form opens. The sub-program calls the operator of the pure manifest of the same package
      const registry = new ProcedureRegistry();
      // The two modules have the package name fixture, so the first gets a name of its own
      registerModules(registry, [exportsModule(effectful, fixture, { name: "fixture-effectful" }), exportsModule(manifestOfFixture(), fixture)]);
      const scope = new HandleScope();
      const call = async (name: string, input: unknown): Promise<unknown> =>
        ((await invokePath(["effectful", name], input, { registry, handles: scope })) as { value: unknown }).value;
      const ref = (await call("handlerOf", { name: "h" })) as HandleRef;
      expect(isHandleRef(ref)).toBe(true);
      expect(await call("useHandler", { handler: ref, value: 41 })).toBe(42);
      const inline = { name: "h", run: { $proc: ["fixture", "add"], input: { a: { $ref: "value" }, b: 10 }, $when: "$never" } };
      expect(await call("useHandler", { handler: inline, value: 41 })).toBe(51);
      expect(scope.size).toBe(1);
      // An inline form with no function in place of the sub-program is refused
      await expect(call("useHandler", { handler: { name: "h", run: 3 }, value: 1 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    },
    GENERATE_TIMEOUT * 2,
  );

  it("carries the root rules of the overlay to the metadata of each procedure, and throws on a rule for an unknown input", () => {
    const options = { declarations: join(fixtureDir, "fixture.d.ts"), package: "fixture", namespace: ["fixture"] };
    const rules = { paths: ["name"], values: [":memory:"] };
    const ruled = generateExportsManifest({ ...options, overlay: { effects: { reads: ["fs"], writes: [] }, fsRoot: {}, functions: { greet: { fsRoot: rules } } } });
    const byName = (name: string) => ruled.procedures.find((procedure) => procedure.name === name)!;
    expect(byName("greet").fsRoot).toEqual(rules);
    // The rules of the package confine a procedure that names no path
    expect(byName("add").fsRoot).toEqual({});
    const greet = exportsModule(ruled, fixture).procedures.find((procedure) => procedure.path[1] === "greet")!;
    expect(greet.metadata.fsRoot).toEqual(rules);
    // Effects that are not pure make no factory, so the record Handler is a handle
    expect(byName("handlerOf").output).toEqual(handleSchema("fixture#Handler"));
    expect(() => generateExportsManifest({ ...options, overlay: { functions: { greet: { fsRoot: { paths: ["file"] } } } } })).toThrow(
      "The root rules of greet name the inputs file, but the function has no parameters with these names",
    );
  }, GENERATE_TIMEOUT * 2);

  it("gives the golden manifest of the fixture", async () => {
    await expect(`${JSON.stringify(manifest, null, 2)}\n`).toMatchFileSnapshot("../test/exports/fixture.manifest.json");
  });

  it("gives a procedure for each function with JSON inputs and a JSON output", () => {
    expect(manifest.procedures.map((procedure) => procedure.name)).toEqual([
      "above", "add", "adder", "adderLater", "anything", "apply", "big", "brandLength", "bump", "byteSum", "bytesOf", "chain", "choose", "countOf", "counter",
      "dateOf", "deal", "definite", "depth", "distinct", "drain", "draw", "exactly", "findIndex", "first", "firstOf", "flip", "greet", "halves", "identity", "instantOf",
      "keptLater", "keys", "kindOf", "known", "latestOf", "lengthOf", "listOf", "lookup", "maybeCounter", "maybeRoll", "millisecondsOf", "minus", "naturals", "norm", "nothing",
      "packedSum", "pair", "peek", "pick", "present", "read", "reelOf", "reset", "rolls", "rowsOf", "scale", "sideOf", "sizeOf", "sizes", "sortBy", "spanOf", "squares",
      "stamp", "step", "streamOf", "strict", "sumOf", "tally", "textOrBytes", "timeOf", "toggle", "total", "useHandler", "valueAt", "weight",
    ]);
  });

  it("gives each other function an exemption with its reason", () => {
    expect(manifest.exempt.map(({ name, reason }) => [name, reason])).toEqual([
      ["bag", "output-not-json"],
      ["boxed", "output-not-json"],
      ["broken", "input-not-json"],
      ["coin", "output-not-json"],
      ["curried", "function-parameter"],
      ["deck", "output-not-json"],
      ["deeper", "output-not-json"],
      ["die", "output-not-json"],
      ["each", "function-parameter"],
      ["either", "input-not-json"],
      ["fail", "output-not-json"],
      ["fairCoin", "output-not-json"],
      ["feed", "function-parameter"],
      ["flips", "input-not-json"],
      ["grow", "input-not-json"],
      ["handlerOf", "output-not-json"],
      ["later", "function-parameter"],
      ["lock", "input-not-json"],
      ["measure", "input-not-json"],
      ["opens", "input-not-json"],
      ["parse", "overload"],
      ["shadow", "output-not-json"],
      ["sourceOf", "output-not-json"],
      ["spreader", "output-not-json"],
      ["twice", "function-parameter"],
      ["unset", "input-not-json"],
      ["vanished", "unresolved"],
    ]);
  });

  it("fails closed on a type that does not resolve", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "broken")?.detail).toBe("value: a type that does not resolve");
  });

  it("counts the classes, the values and the types", () => {
    expect(manifest.others).toEqual({ classes: ["Counter", "Reel"], values: 1, types: 19 });
  });

  it("takes the description from the first paragraph of the doc comment, and of each parameter", () => {
    const add = manifest.procedures.find((procedure) => procedure.name === "add")!;
    expect(add.description).toBe("The sum of two numbers.");
    expect(add.input).toMatchObject({ properties: { a: { type: "number", description: "The first number." } } });
  });

  it("applies the effects of the overlay: the package, then the function", () => {
    expect(manifest.procedures.find((procedure) => procedure.name === "add")!.effects).toEqual({ reads: [], writes: [], idempotent: true });
    expect(manifest.procedures.find((procedure) => procedure.name === "depth")!.effects).toEqual(PURE);
  });

  it("exempts a function that the overlay names, with its reason", () => {
    const exempted = generateExportsManifest({
      declarations: join(fixtureDir, "fixture.d.ts"),
      package: "fixture",
      namespace: ["fixture"],
      overlay: { functions: { add: { exempt: "a test of the overlay" } } },
    });
    expect(exempted.exempt).toContainEqual({ name: "add", reason: "overlay", detail: "a test of the overlay" });
    expect(exempted.procedures.find((procedure) => procedure.name === "add")).toBeUndefined();
  }, GENERATE_TIMEOUT);

  it("gives a recursive type one definition that refers to itself", () => {
    const depth = manifest.procedures.find((procedure) => procedure.name === "depth")!;
    expect(exportInputSchema(manifest, depth)).toEqual({
      type: "object",
      properties: { tree: { $ref: "#/$defs/Tree" } },
      required: ["tree"],
      additionalProperties: false,
      $defs: {
        Tree: {
          type: "object",
          properties: { name: { type: "string" }, children: { type: "array", items: { $ref: "#/$defs/Tree" } } },
          required: ["name", "children"],
        },
      },
    });
  });

  it("gives a named union one definition, also when a member of the union holds the union again", async () => {
    const weight = manifest.procedures.find((procedure) => procedure.name === "weight")!;
    expect(weight.input).toMatchObject({ properties: { spec: { $ref: "#/$defs/Spec" } } });
    const [fixed, mix] = (manifest.$defs["Spec"] as { anyOf: Record<string, unknown>[] }).anyOf;
    expect(fixed).toMatchObject({ properties: { kind: { const: "fixed" } } });
    expect(mix).toMatchObject({ properties: { parts: { type: "array", items: { $ref: "#/$defs/Spec" } } } });
    const client = clientOf(manifest);
    const spec = { kind: "mix", parts: [{ kind: "fixed", value: 1 }, { kind: "mix", parts: [{ kind: "fixed", value: 2 }] }] };
    expect(await client.exec(["fixture", "weight"], { spec })).toBe(2);
    await expect(client.exec(["fixture", "weight"], { spec: { kind: "mix", parts: [{ kind: "none" }] } })).rejects.toThrow();
  });

  it("gives null for the undefined member of a named union in an output, and keeps it out of the definition", async () => {
    expect(manifest.$defs["MaybeSide"]).toEqual({ enum: ["greater", "less", "two-sided"] });
    expect(manifest.procedures.find((procedure) => procedure.name === "sideOf")!.output).toEqual({ anyOf: [{ $ref: "#/$defs/MaybeSide" }, { type: "null" }] });
    const client = clientOf(manifest);
    expect(await client.exec(["fixture", "sideOf"], { sign: -2 })).toBe("less");
    expect(await client.exec(["fixture", "sideOf"], { sign: 0 })).toBeNull();
  });

  it("fails closed on a type that grows at each level", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "grow")?.detail).toMatch(/^value\.next\.next\..*: the recursive type Grow, which grows at each level$/);
    expect(Object.keys(manifest.$defs).filter((name) => name.startsWith("Grow"))).toEqual([]);
  });

  it("makes a constructed input from the one pure function that gives its type", async () => {
    const rolls = manifest.procedures.find((procedure) => procedure.name === "rolls")!;
    expect((rolls.input as { properties: Record<string, unknown> }).properties["die"]).toEqual({
      type: "object",
      properties: {
        seed: { type: "number" },
        faces: { type: "array", items: { type: "array", prefixItems: [{ type: "number" }, { type: "number" }], minItems: 2, maxItems: 2 }, [CODEC_KEYWORD]: "map" },
      },
      required: ["seed"],
      additionalProperties: false,
      description: "The input of die: the procedure makes the Die with die(seed, faces) before the call.",
      [CONSTRUCT_KEYWORD]: { function: "die", params: ["seed", "faces"] },
    });
    const client = clientOf(manifest);
    // Each call makes a new die, so two calls give the same rolls
    const expected = fixture.rolls(4, fixture.die(7));
    expect(await client.exec(["fixture", "rolls"], { count: 4, die: { seed: 7 } })).toEqual(expected);
    expect(await client.exec(["fixture", "rolls"], { count: 4, die: { seed: 7 } })).toEqual(expected);
    expect(await client.exec(["fixture", "maybeRoll"], {})).toBe(0);
    expect(await client.exec(["fixture", "maybeRoll"], { die: { seed: 2 } })).toBe(fixture.maybeRoll(fixture.die(2)));
    await expect(client.exec(["fixture", "rolls"], { count: 1, die: { seed: "seven" } })).rejects.toThrow();
    await expect(client.exec(["fixture", "rolls"], { count: 1, die: { seed: 7, faces: {} } })).rejects.toThrow();
  });

  it("takes the inputs of the two calls of a function that gives a function", async () => {
    const adder = manifest.procedures.find((procedure) => procedure.name === "adder")!;
    expect(adder).toMatchObject({ params: ["base"], secondCall: ["step"], input: { required: ["base", "step"] }, output: { type: "number" } });
    expect(adder.description).toBe("An adder from a base: the procedure takes the inputs of the two calls. The procedure calls the function that it gives with the inputs step, and gives the result.");
    expect(manifest.procedures.find((procedure) => procedure.name === "adderLater")).toMatchObject({ secondCall: ["step"], async: true });
    expect(manifest.procedures.find((procedure) => procedure.name === "streamOf")).toMatchObject({ params: ["seed"], secondCall: [] });
    const client = clientOf(manifest);
    expect(await client.exec(["fixture", "adder"], { base: 2, step: 3 })).toBe(5);
    expect(await client.exec(["fixture", "adderLater"], { base: 2, step: 3 })).toBe(5);
    // Each call makes a new stream, so each call gives its first value
    expect(await client.exec(["fixture", "streamOf"], { seed: 4 })).toBe(5);
    expect(await client.exec(["fixture", "streamOf"], { seed: 4 })).toBe(5);
    await expect(client.exec(["fixture", "adder"], { base: 2 })).rejects.toThrow();
  });

  it("exempts a function that gives a function with a rest parameter, a parameter name of the first call, or a function result", () => {
    const detail = (name: string) => manifest.exempt.find((exemption) => exemption.name === name)?.detail;
    expect(detail("shadow")).toBe("the function that it gives: the parameter value, which has the name of a parameter of the function");
    expect(detail("spreader")).toBe("the function that it gives: the rest parameter steps");
    expect(detail("deeper")).toBe("the result of the function that it gives: (more: number) => number");
  });

  it("reads the constraint of a type that a type parameter decides", async () => {
    expect(manifest.procedures.find((procedure) => procedure.name === "rowsOf")!.output).toEqual({
      type: "array",
      items: { type: "object", properties: {}, additionalProperties: { type: "number" } },
    });
    expect(await clientOf(manifest).exec(["fixture", "rowsOf"], { dimensions: { a: [1, 2], b: [3] } })).toEqual([{ a: 1, b: 3 }]);
  });

  it("gives a sub-program to a callback whose result is a promise or a value", async () => {
    const keep = manifest.procedures.find((procedure) => procedure.name === "keptLater")!.input["properties"] as Record<string, Record<string, unknown>>;
    expect(keep["keep"]?.[PROGRAM_KEYWORD]).toMatchObject({ params: ["value"], output: { type: "boolean" } });
    const test = { $proc: ["fixture", "above"], input: { value: { $ref: "value" }, limit: 2 }, $when: "$never" };
    expect(await clientOf(manifest).exec(["fixture", "keptLater"], { values: [1, 2, 3, 4], keep: test })).toBe(2);
  });

  it("makes a constructed input in a sub-program", async () => {
    const client = clientOf(manifest);
    const fn = { $proc: ["fixture", "maybeRoll"], input: { die: { seed: { $ref: "value" } } }, $when: "$never" };
    expect(await client.exec(["fixture", "apply"], { values: [1, 2, 3], fn })).toEqual([1, 2, 3].map((seed) => fixture.maybeRoll(fixture.die(seed))));
  });

  it("names the factories when more than one gives the type, and takes the factory of overlay.constructors", async () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "flips")?.detail).toBe(
      "coin: an object with the method flip. The functions coin, fairCoin give Coin: overlay.constructors names one",
    );
    const chosen = generateExportsManifest({
      declarations: join(fixtureDir, "fixture.d.ts"),
      package: "fixture",
      namespace: ["fixture"],
      overlay: { effects: PURE, constructors: { Coin: "fairCoin" } },
    });
    expect(chosen.procedures.find((procedure) => procedure.name === "flips")?.input).toMatchObject({
      properties: { coin: { [CONSTRUCT_KEYWORD]: { function: "fairCoin", params: ["seed"] } } },
    });
    expect(await clientOf(chosen).exec(["fixture", "flips"], { coin: { seed: 3 } })).toBe(true);
  }, GENERATE_TIMEOUT);

  it("makes no constructed input from a function with an effect, or from a name of the overlay that is not a factory", () => {
    const refused = generateExportsManifest({
      declarations: join(fixtureDir, "fixture.d.ts"),
      package: "fixture",
      namespace: ["fixture"],
      overlay: { effects: PURE, functions: { die: { effects: { reads: ["clock"], writes: [] } } }, constructors: { Coin: "nope" } },
    });
    const detail = (name: string) => refused.exempt.find((exemption) => exemption.name === name)?.detail;
    // The record of a function with an effect is a handle in the scope of the caller
    expect(detail("rolls")).toBeUndefined();
    expect(refused.procedures.find((procedure) => procedure.name === "rolls")?.input).toMatchObject({ properties: { die: { [HANDLE_KEYWORD]: "fixture#Die" } } });
    expect(detail("flips")).toBe("coin: an object with the method flip. overlay.constructors names nope for Coin, but nope is not a pure function that gives it from JSON");
  }, GENERATE_TIMEOUT);

  it("refuses a sub-program for a function whose result is a function", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "curried")?.detail).toBe("make: (seed: number) => () => number");
  });

  it("stops the input of a factory at a rest parameter, and makes no input for a union or a factory with no JSON input", async () => {
    expect(manifest.procedures.find((procedure) => procedure.name === "deal")?.input).toMatchObject({
      properties: { deck: { [CONSTRUCT_KEYWORD]: { function: "deck", params: ["seed"] } } },
    });
    expect(await clientOf(manifest).exec(["fixture", "deal"], { deck: { seed: 4 } })).toBe(4);
    const detail = (name: string) => manifest.exempt.find((exemption) => exemption.name === name)?.detail;
    expect(detail("opens")).toBe("lock: an object with the method open");
    expect(detail("either")).toMatch(/^value: /);
  });

  it("throws when the package does not export the factory of a constructed input", () => {
    expect(() => exportsModule(manifest, { ...fixture, die: undefined })).toThrow(/does not export the functions die of its manifest/);
  });

  it("gives each type of a union, and an enum for a union of literals", () => {
    const pick = manifest.procedures.find((procedure) => procedure.name === "pick")!;
    expect(pick.input).toMatchObject({ properties: { value: { anyOf: [{ type: "string" }, { type: "number" }] }, when: { enum: [true, "auto"] } } });
    expect(manifest.procedures.find((procedure) => procedure.name === "identity")!.input).toMatchObject({ properties: { value: {} } });
  });

  it("refuses a named type with a method, and keeps no definition of it", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "measure")?.detail).toBe("shape: an object with the method area");
    expect(manifest.$defs).not.toHaveProperty("Shape");
  });

  it("makes a property with an undefined member optional, and gives null for an undefined item of an output", () => {
    expect(manifest.$defs["Note"]).toMatchObject({ required: ["text"] });
    expect(manifest.procedures.find((procedure) => procedure.name === "lookup")!.output).toMatchObject({
      prefixItems: [{ type: "string" }, { type: "null" }],
    });
  });

  it("throws on a declaration file that is not readable, or that is not a module", () => {
    const of = (file: string) => () => generateExportsManifest({ declarations: join(fixtureDir, file), package: "fixture", namespace: ["fixture"] });
    expect(of("absent.d.ts")).toThrow(/is not readable/);
    expect(of("script.d.ts")).toThrow(/is not a module/);
  }, GENERATE_TIMEOUT * 2);

  it("gives the same manifest on each run", () => {
    expect(manifestOfFixture()).toEqual(manifest);
  }, GENERATE_TIMEOUT);
});

describe("exportsModule", () => {
  it("calls each function with the properties of the input, in the order of its parameters", async () => {
    const client = clientOf(manifest);
    expect(await client.exec(["fixture", "add"], { a: 2, b: 3 })).toBe(5);
    expect(await client.exec(["fixture", "norm"], { point: { x: 3, y: 4 } })).toBe(5);
    expect(await client.exec(["fixture", "norm"], { point: { x: 3, y: 4 }, options: { level: 2, side: "less" } })).toBe(10);
    expect(await client.exec(["fixture", "total"], { values: [1, 2, 3] })).toBe(6);
    expect(await client.exec(["fixture", "total"], {})).toBe(0);
    expect(await client.exec(["fixture", "depth"], { tree: { name: "a", children: [{ name: "b", children: [] }] } })).toBe(2);
    expect(await client.exec(["fixture", "pair"], { word: "four" })).toEqual(["four", 4]);
    expect(await client.exec(["fixture", "greet"], { name: "Ada", loud: true })).toBe("HELLO ADA");
    expect(await client.exec(["fixture", "flip"], { side: null })).toBeNull();
    expect(await client.exec(["fixture", "strict"], { flag: true, mode: 2 })).toBe("yes");
    expect(await client.exec(["fixture", "identity"], { value: { any: ["value"] } })).toEqual({ any: ["value"] });
    expect(await client.exec(["fixture", "toggle"], { on: true })).toBe(false);
    expect(await client.exec(["fixture", "pick"], { value: 7, when: "auto" })).toBe("7");
    expect(await client.exec(["fixture", "read"], { note: { text: "a" } })).toBe("a");
    expect(await client.exec(["fixture", "read"], { note: { text: "a", extra: "b" } })).toBe("a b");
    expect(await client.exec(["fixture", "lookup"], { key: "k" })).toEqual(["k", null]);
  });

  it("gives null for an absent output", async () => {
    const client = clientOf(manifest);
    expect(await client.exec(["fixture", "nothing"], {})).toBeNull();
    expect(await client.exec(["fixture", "first"], { items: [] })).toBeNull();
    expect(await client.exec(["fixture", "first"], { items: [{ any: "value" }] })).toEqual({ any: "value" });
  });

  it("refuses an input that does not agree with the types", async () => {
    const client = clientOf(manifest);
    await expect(client.exec(["fixture", "add"], { a: 2 })).rejects.toThrow();
    await expect(client.exec(["fixture", "add"], { a: 2, b: "3" })).rejects.toThrow();
    await expect(client.exec(["fixture", "add"], { a: 2, b: 3, c: 4 })).rejects.toThrow();
    await expect(client.exec(["fixture", "flip"], { side: "up" })).rejects.toThrow();
    await expect(client.exec(["fixture", "strict"], { flag: false, mode: 2 })).rejects.toThrow();
  });

  it("throws when the package does not export a function of the manifest", () => {
    const { add: _add, ...rest } = fixture;
    expect(() => exportsModule(manifest, rest)).toThrow(/does not export the functions add/);
  });

  it("takes a loader in place of the functions: the first call loads them one time, and checks them then", async () => {
    let loads = 0;
    const lazy = new ProcedureRegistry();
    registerModules(lazy, [
      exportsModule(manifest, async () => {
        loads++;
        return fixture;
      }),
    ]);
    const client = new Client({ transport: stubTransport }).useRegistry(lazy);
    expect(loads).toBe(0);
    expect(await client.exec(["fixture", "add"], { a: 2, b: 3 })).toBe(5);
    expect(await client.exec(["fixture", "total"], { values: [1, 2] })).toBe(3);
    expect(loads).toBe(1);
    // A package without a function of the manifest fails at the first call, not when the module is made
    const { add: _add, ...rest } = fixture;
    const partial = new ProcedureRegistry();
    registerModules(partial, [exportsModule(manifest, async () => rest)]);
    await expect(new Client({ transport: stubTransport }).useRegistry(partial).exec(["fixture", "add"], { a: 2, b: 3 })).rejects.toThrow(/does not export the functions add/);
  });

  it("loads the functions again after a failed load", async () => {
    let loads = 0;
    const lazy = new ProcedureRegistry();
    registerModules(lazy, [
      exportsModule(manifest, async () => {
        loads++;
        if (loads === 1) throw new Error("The package is not there yet");
        return fixture;
      }),
    ]);
    const client = new Client({ transport: stubTransport }).useRegistry(lazy);
    await expect(client.exec(["fixture", "add"], { a: 2, b: 3 })).rejects.toThrow("The package is not there yet");
    expect(await client.exec(["fixture", "add"], { a: 2, b: 3 })).toBe(5);
    expect(loads).toBe(2);
  });

  it("gives the JSON form of an output, and copies only what changes", () => {
    const same = { list: [1, 2], nested: { word: "a" } };
    expect(jsonValue(same)).toBe(same);
    expect(jsonValue([1, undefined, [undefined]])).toEqual([1, null, [null]]);
    expect(jsonValue({ a: 1, b: undefined, c: { d: undefined, e: [undefined] } })).toEqual({ a: 1, c: { e: [null] } });
    expect(jsonValue(undefined)).toBeNull();
    // A Date is its text in UTC, and a Date that is not valid is null, as in JSON.stringify
    expect(jsonValue(new Date(0))).toBe("1970-01-01T00:00:00.000Z");
    expect(jsonValue(new Date(Number.NaN))).toBeNull();
    expect(jsonValue({ at: [new Date(1_000)] })).toEqual({ at: ["1970-01-01T00:00:01.000Z"] });
  });

  it("throws on a manifest of another format", () => {
    expect(() => exportsModule({ ...manifest, format: "procedures-exports/0" as ExportsManifest["format"] }, fixture)).toThrow("this loader reads procedures-exports/1");
  });

  it("gives the output schema with its definitions, and throws on a definition that the manifest does not have", () => {
    const depth = manifest.procedures.find((procedure) => procedure.name === "depth")!;
    expect(exportOutputSchema(manifest, depth)).toEqual({ type: "number" });
    expect(() => exportInputSchema({ ...manifest, $defs: {} }, depth)).toThrow(/the definition Tree, which the manifest does not have/);
  });

  it("gives the procedures their descriptions and effects", () => {
    const module = exportsModule(manifest, fixture);
    const add = module.procedures.find((procedure) => procedure.path.join(".") === "fixture.add")!;
    expect(add.metadata).toMatchObject({ description: "The sum of two numbers.", effects: { idempotent: true } });
    expect(module.name).toBe("fixture");
  });
});

describe("sub-programs", () => {
  /** A call. In a program, a call with `$when: "$never"` is data: a sub-program. */
  const op = (path: string[], input: unknown) => ({ $proc: path, input });
  const program = (root: object, when: unknown = "$never") => ({ ...root, $when: when });
  const ref = (name: string) => ({ $ref: name });
  const sum = (a: unknown, b: unknown) => op(["fixture", "add"], { a, b });
  const programOf = (name: string, ...at: string[]): ExportsProgram => {
    let schema = manifest.procedures.find((procedure) => procedure.name === name)!.input as Record<string, unknown>;
    for (const key of at) {
      schema = (schema["properties"] as Record<string, Record<string, unknown>>)[key]!;
      const target = typeof schema["$ref"] === "string" ? manifest.$defs[(schema["$ref"] as string).slice("#/$defs/".length)] : undefined;
      if (target) schema = target as Record<string, unknown>;
    }
    return schema[PROGRAM_KEYWORD] as ExportsProgram;
  };

  it("gives a function parameter the schema of one call, with the names and the schemas of its parameters", () => {
    expect(programOf("apply", "fn")).toEqual({ params: ["value"], inputs: [{ type: "number" }], output: { type: "number" } });
    expect(programOf("findIndex", "predicate")).toEqual({ params: ["value", "index"], inputs: [{ type: "number" }, { type: "number" }], output: { type: "boolean" } });
    expect(programOf("sortBy", "options", "compare").params).toEqual(["a", "b"]);
    expect(programOf("useHandler", "handler", "run").params).toEqual(["value"]);
    expect(programOf("choose", "score")).toMatchObject({ output: { type: "number" }, undefinedForNull: true });
    const fn = (manifest.procedures.find((procedure) => procedure.name === "apply")!.input["properties"] as Record<string, Record<string, unknown>>)["fn"]!;
    expect(fn).toMatchObject({ type: "object", required: ["$proc"] });
    expect(fn["description"]).toContain('It reads each parameter as {"$ref": "<name>"}: value.');
  });

  it("calls a procedure with an iterable input as an operator on a list, and refuses a handle in a sub-program", async () => {
    const client = clientOf(manifest);
    // sumOf takes a handle of a Reel or a list. A sub-program has no handle scope, so it gives the list
    expect(await client.exec(["fixture", "apply"], { values: [1, 2], fn: program(sum(ref("value"), op(["fixture", "sumOf"], { values: { $literal: [3, 4] } }))) })).toEqual([8, 9]);
    await expect(client.exec(["fixture", "apply"], { values: [1], fn: program(op(["fixture", "sumOf"], { values: { $literal: { handle: "h_1" } } })) })).rejects.toThrow(
      "The sub-program at fn gives fixture.sumOf an input that its schema refuses",
    );
  });

  it("keeps the exemption of a callback that a sub-program cannot give, and of a function in an output", () => {
    const detail = (name: string) => manifest.exempt.find((exemption) => exemption.name === name)?.detail;
    expect(detail("later")).toBe("fn: (value: number) => Promise<number>");
    expect(detail("each")).toBe("fn: (value: number) => void");
    expect(detail("twice")).toBe("fn: <T>(value: T) => T");
    expect(detail("feed")).toBe("fn: (values: Iterable<number>) => number");
    expect(detail("handlerOf")).toBe("run: a function");
  });

  it("calls the function of the package with a function that starts the operators", async () => {
    const client = clientOf(manifest);
    expect(await client.exec(["fixture", "apply"], { values: [1, 2, 3], fn: program(sum(ref("value"), 10)) })).toEqual([11, 12, 13]);
    expect(await client.exec(["fixture", "sortBy"], { values: [2, 3, 1], options: { compare: program(op(["fixture", "minus"], { a: ref("b"), b: ref("a") })) } })).toEqual([3, 2, 1]);
    expect(await client.exec(["fixture", "findIndex"], { values: [1, 5, 9], predicate: program(op(["fixture", "above"], { value: ref("value"), limit: 4 })) })).toBe(1);
    expect(await client.exec(["fixture", "useHandler"], { handler: { name: "h", run: program(sum(ref("value"), 1)) }, value: 41 })).toBe(42);
    // Nested calls, and a literal that looks like a call
    expect(await client.exec(["fixture", "apply"], { values: [1], fn: program(sum(sum(ref("value"), ref("value")), { $literal: 5 })) })).toEqual([7]);
    // The result null of a sub-program is undefined for a function whose result can be undefined
    expect(await client.exec(["fixture", "choose"], { a: 2, b: 3, score: program(sum(ref("a"), ref("b"))) })).toBe(5);
    expect(await client.exec(["fixture", "choose"], { a: 2, b: 3, score: program(op(["fixture", "first"], { items: [] })) })).toBe(-1);
    expect(await client.exec(["fixture", "choose"], { a: 2, b: 3 })).toBe(-1);
  });

  it("binds a sub-program in a union, in an array, and in an array of the body", async () => {
    const client = clientOf(manifest);
    // A union: a call goes to the branch of the sub-program, a number stays a number
    expect(await client.exec(["fixture", "scale"], { values: [1, 2], factor: 3 })).toEqual([3, 6]);
    expect(await client.exec(["fixture", "scale"], { values: [1, 2], factor: program(sum(ref("value"), 1)) })).toEqual([2, 3]);
    // An array of sub-programs: each item is a function
    expect(await client.exec(["fixture", "chain"], { value: 1, steps: [program(sum(ref("value"), 1)), program(sum(ref("value"), 10))] })).toBe(12);
    expect(await client.exec(["fixture", "chain"], { value: 1, steps: [] })).toBe(1);
    // An array in the body of a sub-program, with a reference in it
    expect(await client.exec(["fixture", "apply"], { values: [1, 2], fn: program(op(["fixture", "total"], { values: [ref("value"), 10] })) })).toEqual([11, 12]);
  });

  it("reads the own fields of a parameter with dots in a $ref", async () => {
    const client = clientOf(manifest);
    const items = [{ name: "a", size: 2 }, { name: "bb", size: 5 }];
    expect(await client.exec(["fixture", "sizes"], { items, key: program(sum(ref("item.size"), 1)) })).toEqual([3, 6]);
    // The length of a string is not an own field, so the reference gives undefined, and add refuses it
    await expect(client.exec(["fixture", "sizes"], { items, key: program(sum(ref("item.name.length"), 1)) })).rejects.toThrow("gives fixture.add an input that its schema refuses");
    await expect(client.exec(["fixture", "sizes"], { items, key: program(sum(ref("item.none"), 1)) })).rejects.toThrow("gives fixture.add an input that its schema refuses");
  });

  it("gives a string for an intersection with string: a key of a record and a branded text", async () => {
    const client = clientOf(manifest);
    const schemaOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!;
    expect(schemaOf("valueAt").input).toMatchObject({ properties: { key: { type: "string" } } });
    expect(schemaOf("brandLength").input).toMatchObject({ properties: { id: { type: "string" } } });
    expect(await client.exec(["fixture", "valueAt"], { record: { a: 1, b: 2 }, key: "b" })).toBe("2");
    expect(await client.exec(["fixture", "brandLength"], { id: "abc" })).toBe(3);
    await expect(client.exec(["fixture", "valueAt"], { record: { a: 1 }, key: 1 })).rejects.toThrow();
  });

  it("takes each value but null for {} and for NonNullable of a type parameter", async () => {
    const client = clientOf(manifest);
    const notNull = { type: ["boolean", "number", "string", "array", "object"] };
    const schemaOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!;
    expect(schemaOf("anything").output).toEqual(notNull);
    expect(schemaOf("definite").input).toMatchObject({ properties: { value: { type: "string" } } });
    // The output check takes a number, a string, an array and an object, and refuses null
    for (const value of [1500, "a", [1], { a: 1 }, false]) {
      expect(await client.exec(["fixture", "present"], { value })).toEqual({ value });
      expect(await client.exec(["fixture", "anything"], { value })).toEqual(value);
    }
    expect(await client.exec(["fixture", "present"], { value: null })).toBeNull();
    await expect(client.exec(["fixture", "anything"], { value: null })).rejects.toThrow();
    expect(await client.exec(["fixture", "known"], { value: 7 })).toBe("7");
  });

  it("names the property that is not JSON in the detail of an exemption", () => {
    expect(manifest.exempt.find((exemption) => exemption.name === "sourceOf")?.detail).toBe("values: Iterable");
  });

  it("takes a call with no $when outside a program, as an MCP tool gets it", async () => {
    const registry = new ProcedureRegistry();
    registerModules(registry, [exportsModule(manifest, fixture)]);
    const apply = registry.get(["fixture", "apply"])!;
    const ctx = { registry } as unknown as ProcedureContext;
    expect(await apply.handler!({ values: [1, 2], fn: sum(ref("value"), 1) }, ctx)).toEqual([2, 3]);
    expect(await apply.handler!({ values: [1, 2], fn: program(sum(ref("value"), 1)) }, ctx)).toEqual([2, 3]);
  });

  it("finds the operators of each module of the registry of the caller", async () => {
    const other: ExportsManifest = {
      format: "procedures-exports/1",
      package: "other",
      entry: ".",
      namespace: ["other"],
      $defs: {},
      procedures: [
        {
          name: "double",
          path: ["other", "double"],
          params: ["x"],
          input: { type: "object", properties: { x: { type: "number" } }, required: ["x"] },
          output: { type: "number" },
          effects: PURE,
        },
      ],
      exempt: [],
      others: { classes: [], values: 0, types: 0 },
    };
    const registry = new ProcedureRegistry();
    registerModules(registry, [exportsModule(manifest, fixture), exportsModule(other, { double: (x: number) => 2 * x })]);
    const client = new Client({ transport: stubTransport }).useRegistry(registry);
    expect(await client.exec(["fixture", "apply"], { values: [1, 2, 3], fn: program(op(["other", "double"], { x: ref("value") })) })).toEqual([2, 4, 6]);
  });

  it("refuses a sub-program before the package starts", async () => {
    const client = clientOf({
      ...manifest,
      procedures: manifest.procedures.map((procedure) => (procedure.name === "minus" ? { ...procedure, effects: { reads: [], writes: ["store"] } } : procedure)),
    });
    const refusal = (root: object, when?: unknown) => client.exec(["fixture", "apply"], { values: [1], fn: program(root, when ?? "$never") });
    await expect(refusal(sum(ref("item"), 1))).rejects.toThrow('The sub-program at fn reads the unknown name "item" in "item". It reads the parameters value.');
    await expect(refusal(op(["fixture", "greet"], { name: "a" }))).rejects.toThrow("The sub-program at fn calls fixture.greet, which is not an operator that this caller reaches");
    await expect(refusal(op(["fixture", "nope"], {}))).rejects.toThrow("calls fixture.nope, which is not an operator");
    await expect(refusal(op(["fixture", "apply"], { values: [], fn: sum(1, 2) }))).rejects.toThrow("calls fixture.apply, which is not an operator");
    await expect(refusal(op(["fixture", "minus"], { a: 1, b: 2 }))).rejects.toThrow("calls fixture.minus, which is not an operator");
    await expect(refusal(sum(ref("value"), 1), "later")).rejects.toThrow('fn.$when: Invalid input: expected "$never"');
    const registry = new ProcedureRegistry();
    registerModules(registry, [exportsModule(manifest, fixture)]);
    const apply = registry.get(["fixture", "apply"])!;
    await expect(apply.handler!({ values: [1], fn: program(sum(ref("value"), 1), "later") }, {} as ProcedureContext)).rejects.toThrow('has the $when "later"');
    await expect(refusal(sum(program(sum(1, 2), "later"), 1))).rejects.toThrow("has a call with a $when in it");
    await expect(refusal(op(["fixture", "identity"], { value: [sum(1, 2), sum(3, 4)] }))).rejects.toThrow("has an array of calls");
  });

  it("refuses an input of an operator and a result that do not agree with their schemas", async () => {
    const client = clientOf(manifest);
    await expect(client.exec(["fixture", "apply"], { values: [1], fn: program(op(["fixture", "add"], { a: ref("value") })) })).rejects.toThrow(
      "The sub-program at fn gives fixture.add an input that its schema refuses",
    );
    await expect(client.exec(["fixture", "apply"], { values: [1], fn: program(op(["fixture", "pair"], { word: "a" })) })).rejects.toThrow(
      "The sub-program at fn gives a result that its function refuses",
    );
  });

  it("follows the expose rule of the caller", async () => {
    const registry = new ProcedureRegistry();
    registerModules(registry, [exportsModule(manifest, fixture)]);
    const apply = registry.get(["fixture", "apply"])!;
    const ctx = { registry, expose: (path: readonly string[]) => path[1] !== "add" } as unknown as ProcedureContext;
    await expect(apply.handler!({ values: [1], fn: sum(ref("value"), 1) }, ctx)).rejects.toThrow("calls fixture.add, which is not an operator that this caller reaches");
    expect(await apply.handler!({ values: [1], fn: op(["fixture", "minus"], { a: ref("value"), b: 1 }) }, ctx)).toEqual([0]);
  });
});

describe("codecs", () => {
  const client = clientOf(manifest);
  const inputOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!.input;

  it("gives a bigint its decimal string, in an input and in an output, also past the safe integers", async () => {
    expect(inputOf("big")).toMatchObject({ properties: { value: { type: "string", pattern: "^-?(0|[1-9][0-9]*)$", [CODEC_KEYWORD]: "bigint" } } });
    expect(await client.exec(["fixture", "big"], { value: "9007199254740993" })).toBe("18014398509481986");
    expect(await client.exec(["fixture", "big"], { value: "-21" })).toBe("-42");
    expect(await client.exec(["fixture", "stamp"], { record: { at: "5" } })).toBe(5);
    for (const value of [7, "1.5", "007", "+7", ""]) await expect(client.exec(["fixture", "big"], { value }), String(value)).rejects.toThrow();
  });

  it("gives a Date its ISO 8601 text, in an input and in an output", async () => {
    const date = { type: "string", format: "date-time", [CODEC_KEYWORD]: "date" };
    expect(inputOf("millisecondsOf")).toMatchObject({ properties: { at: date }, required: ["at"] });
    expect(manifest.procedures.find((procedure) => procedure.name === "dateOf")!.output).toEqual(date);
    // An input with the offset Z or a numeric offset gives the same instant
    expect(await client.exec(["fixture", "millisecondsOf"], { at: "1970-01-01T00:00:01Z" })).toBe(1_000);
    expect(await client.exec(["fixture", "millisecondsOf"], { at: "1970-01-01T01:00:01.500+01:00" })).toBe(1_500);
    // An output is in UTC with milliseconds
    expect(await client.exec(["fixture", "dateOf"], { milliseconds: 1_500 })).toBe("1970-01-01T00:00:01.500Z");
    expect(await client.exec(["fixture", "dateOf"], { milliseconds: -1 })).toBe("1969-12-31T23:59:59.999Z");
  });

  it("refuses a text that is not a date and time, and a Date that has no text", async () => {
    for (const at of ["", "yesterday", "1970-01-01", "1970-01-01T00:00:00", "1970-02-31T00:00:00Z", "1970-01-01T24:00:00Z", 0, null]) {
      await expect(client.exec(["fixture", "millisecondsOf"], { at }), String(at)).rejects.toThrow();
    }
    // A Date past the year 9999 has no text: the check of the output fails
    await expect(client.exec(["fixture", "dateOf"], { milliseconds: 253_402_300_800_000 })).rejects.toThrow();
  });

  it("decodes a Date in a list, in a union, and at an optional place", async () => {
    expect(await client.exec(["fixture", "latestOf"], { dates: ["1970-01-01T00:00:02Z", "1970-01-01T00:00:05Z"], floor: "1970-01-01T00:00:09Z" })).toEqual({
      latest: "1970-01-01T00:00:09.000Z",
      count: 3,
    });
    expect(await client.exec(["fixture", "latestOf"], { dates: [], floor: null })).toEqual({ latest: null, count: 0 });
    expect(await client.exec(["fixture", "latestOf"], { dates: ["1970-01-01T00:00:02+00:00"] })).toEqual({ latest: "1970-01-01T00:00:02.000Z", count: 1 });
    // In a union, a number stays a number and a text becomes a Date
    expect(await client.exec(["fixture", "instantOf"], { at: 7 })).toBe(7);
    expect(await client.exec(["fixture", "instantOf"], { at: "1970-01-01T00:00:00.007Z" })).toBe(7);
    await expect(client.exec(["fixture", "instantOf"], { at: "7" })).rejects.toThrow();
  });

  it("keeps the instant of each Date that has a text, through a call and back", async () => {
    // The range of a Date with a text in UTC: the year 0000 to the year 9999
    const range = { min: -62_167_219_200_000, max: 253_402_300_799_999 };
    await fc.assert(
      fc.asyncProperty(fc.integer(range), async (milliseconds) => {
        const text = (await client.exec(["fixture", "dateOf"], { milliseconds })) as string;
        expect(text).toBe(new Date(milliseconds).toISOString());
        expect(await client.exec(["fixture", "millisecondsOf"], { at: text })).toBe(milliseconds);
        expect(jsonValue(codecDecoder({ type: "string", format: "date-time", [CODEC_KEYWORD]: "date" }, {})!(text))).toBe(text);
      }),
      { numRuns: 200, seed: 20261221 },
    );
  });

  it("gives a bigint literal its decimal string", async () => {
    expect(await client.exec(["fixture", "exactly"], { value: "-7" })).toBe("-14");
    await expect(client.exec(["fixture", "exactly"], { value: "8" })).rejects.toThrow();
  });

  it("decodes a union with the first member that accepts the value", async () => {
    expect(await client.exec(["fixture", "kindOf"], { value: 3 })).toBe("number");
    expect(await client.exec(["fixture", "kindOf"], { value: { at: "3" } })).toBe("bigint");
  });

  it("gives a map the list of its entries, and a set the list of its values", async () => {
    expect(await client.exec(["fixture", "keys"], { map: [["a", 1], ["b", 2]] })).toBe(2);
    expect(await client.exec(["fixture", "tally"], { words: ["a", "b", "a"] })).toEqual([["a", 2], ["b", 1]]);
    expect(await client.exec(["fixture", "distinct"], { words: ["a", "b", "a"] })).toEqual(["a", "b"]);
    await expect(client.exec(["fixture", "keys"], { map: { a: 1 } })).rejects.toThrow();
    await expect(client.exec(["fixture", "keys"], { map: [["a"]] })).rejects.toThrow();
  });

  it("takes a list for an iterable input, and refuses an iterable inside an output", async () => {
    expect(await client.exec(["fixture", "sumOf"], { values: [1, 2, 3] })).toBe(6);
    expect(await client.exec(["fixture", "drain"], { source: { values: [1, 2] } })).toBe(3);
    const detail = (name: string) => manifest.exempt.find((exemption) => exemption.name === name)?.detail;
    expect(await client.exec(["fixture", "naturals"], { limit: 3 })).toEqual([0, 1, 2]);
    expect(detail("sourceOf")).toBe("values: Iterable");
    expect(detail("feed")).toBe("fn: (values: Iterable<number>) => number");
  });

  it("gives a typed array of numbers the list of its numbers in an input and in an output", async () => {
    const outputOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!.output;
    const int32 = { type: "integer", minimum: -(2 ** 31), maximum: 2 ** 31 - 1 };
    expect(outputOf("squares")).toEqual({ type: "array", items: int32, [CODEC_KEYWORD]: "typed-array", [TYPED_ARRAY_KEYWORD]: "Int32Array" });
    expect(await client.exec(["fixture", "squares"], { limit: 4 })).toEqual([0, 1, 4, 9]);
    // An ArrayLike is a list, so a list of an input is the value of the parameter
    const inputOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!.input;
    expect((inputOf("halves")["properties"] as Record<string, unknown>)["values"]).toEqual({ type: "array", items: { type: "number" } });
    expect(await client.exec(["fixture", "halves"], { values: [1, 3] })).toEqual({ halves: [0.5, 1.5] });
    // The loader makes the Int32Array of the input, and the range of the type holds each item
    expect(await client.exec(["fixture", "packedSum"], { values: [1, 2, 3] })).toBe(6);
    await expect(client.exec(["fixture", "packedSum"], { values: [2 ** 31] })).rejects.toThrow();
    await expect(client.exec(["fixture", "packedSum"], { values: [0.5] })).rejects.toThrow();
    expect(jsonValue({ packed: new Uint16Array([1, 2]), wide: new BigInt64Array([3n]) })).toEqual({ packed: [1, 2], wide: ["3"] });
  });

  it("gives a union parameter the schema of its JSON members, and refuses the values of the other members", async () => {
    const inputOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!.input;
    const dropped = (names: string) => `The procedure does not take the members of the type that are not JSON: ${names}.`;
    expect(await client.exec(["fixture", "timeOf"], { at: [1, 2] }).catch(() => "refused")).toBe("refused");
    // An optional union keeps its optional parameter: the input can have no value
    expect(inputOf("timeOf")).toMatchObject({ properties: { at: { type: "number", description: dropped("RegExp") } } });
    expect(inputOf("timeOf")["required"] ?? []).toEqual([]);
    expect(await client.exec(["fixture", "timeOf"], { at: 5 })).toBe(5);
    expect(await client.exec(["fixture", "timeOf"], {})).toBe(0);
    // A union with no JSON member stays exempt
    expect(manifest.exempt.find((exemption) => exemption.name === "either")?.reason).toBe("input-not-json");
  });

  it("keeps a member of a union that is an options object, without its option that is not JSON", async () => {
    const spanOf = manifest.procedures.find((procedure) => procedure.name === "spanOf")!;
    expect(spanOf.input).toMatchObject({
      properties: {
        plan: {
          anyOf: [
            { properties: { every: { type: "number" } } },
            { properties: { period: { type: "number" } }, required: ["period"], additionalProperties: false },
          ],
          description: "The procedure does not take Plan.calendar: it is not JSON.",
        },
      },
    });
    expect(spanOf.omitted).toEqual(["plan.calendar"]);
    expect(await client.exec(["fixture", "spanOf"], { plan: { every: 5 } })).toBe(5);
    expect(await client.exec(["fixture", "spanOf"], { plan: { period: 7 } })).toBe(7);
    await expect(client.exec(["fixture", "spanOf"], { plan: { period: 7, calendar: null } })).rejects.toThrow();
  });

  it("gives bytes the list of their integers from 0 to 255, in an input, an output and a union with a string", async () => {
    const bytes = { type: "array", items: { type: "integer", minimum: 0, maximum: 255 }, [CODEC_KEYWORD]: "typed-array", [TYPED_ARRAY_KEYWORD]: "Uint8Array" };
    const procedureOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!;
    expect(procedureOf("bytesOf").output).toEqual(bytes);
    expect(await client.exec(["fixture", "bytesOf"], { text: "Hi" })).toEqual([72, 105]);
    // The union keeps its two members: a string is a text, and a list is bytes
    expect(procedureOf("lengthOf").input).toEqual({ type: "object", properties: { value: { anyOf: [{ type: "string" }, bytes] } }, required: ["value"], additionalProperties: false });
    expect(await client.exec(["fixture", "lengthOf"], { value: "abc" })).toBe(3);
    expect(await client.exec(["fixture", "lengthOf"], { value: [1, 2] })).toBe(2);
    expect(await client.exec(["fixture", "textOrBytes"], { value: "AQI=" })).toBe("text");
    expect(await client.exec(["fixture", "textOrBytes"], { value: [1, 2] })).toBe("bytes");
    expect(await client.exec(["fixture", "textOrBytes"], { value: [] })).toBe("bytes");
    // The loader makes a Uint8Array at each depth of the input
    expect(await client.exec(["fixture", "byteSum"], { record: { parts: [[1, 2], [255]] } })).toBe(258);
    // A value out of the range of a byte fails the check of the input: a Uint8Array would change it
    await expect(client.exec(["fixture", "lengthOf"], { value: [256] })).rejects.toThrow();
    await expect(client.exec(["fixture", "byteSum"], { record: { parts: [[-1]] } })).rejects.toThrow();
    await expect(client.exec(["fixture", "byteSum"], { record: { parts: [[0.5]] } })).rejects.toThrow();
    expect(jsonValue({ bytes: new Uint8Array([0, 255]) })).toEqual({ bytes: [0, 255] });
  });

  it("refuses the schema of a typed array whose type has no codec", () => {
    const decode = codecDecoder({ type: "array", items: { type: "integer" }, [CODEC_KEYWORD]: "typed-array", [TYPED_ARRAY_KEYWORD]: "BigInt64Array" }, {});
    expect(() => decode?.([1])).toThrow(/BigInt64Array/);
  });

  it("lets a property of a type parameter be absent, because its value can be undefined", async () => {
    const output = manifest.procedures.find((procedure) => procedure.name === "firstOf")!.output;
    expect(output["required"]).toEqual(["count"]);
    expect(await client.exec(["fixture", "firstOf"], { items: [] })).toEqual({ count: 0 });
    expect(await client.exec(["fixture", "firstOf"], { items: [4, 5] })).toEqual({ count: 2, item: 4 });
  });

  it("decodes the codecs of a constructed input before its factory makes the value", async () => {
    const faces: Array<[number, number]> = [[1, 6], [3, 2]];
    expect(await client.exec(["fixture", "rolls"], { count: 6, die: { seed: 7, faces } })).toEqual(fixture.rolls(6, fixture.die(7, new Map(faces))));
    expect(await client.exec(["fixture", "draw"], { bag: { items: [3, 1, 3] } })).toBe(3);
  });

  it("gives a sub-program the JSON form of a value, and the package the decoded result", async () => {
    const keys = { $proc: ["fixture", "keys"], input: { map: { $ref: "map" } }, $when: "$never" };
    expect(await client.exec(["fixture", "sizeOf"], { fn: keys })).toBe(2);
    const twice = { $proc: ["fixture", "big"], input: { value: { $ref: "value" } }, $when: "$never" };
    expect(await client.exec(["fixture", "step"], { value: "5", by: twice })).toBe("11");
  });

  it("gives the JSON form of a bigint, a map and a set in jsonValue()", () => {
    expect(jsonValue({ count: 1n, index: new Map([[2n, new Set([3n, undefined])]]) })).toEqual({ count: "1", index: [["2", ["3", null]]] });
  });

  it("gives no decoder for a schema with no codec, and keeps a value that no member of a union accepts", () => {
    expect(codecDecoder({ type: "object", properties: { at: { type: "number" } } }, {})).toBeUndefined();
    const bigint = { type: "string", pattern: "^-?(0|[1-9][0-9]*)$", [CODEC_KEYWORD]: "bigint" };
    const decode = codecDecoder({ anyOf: [bigint, { type: "boolean" }] }, {})!;
    expect(decode("12")).toBe(12n);
    expect(decode(true)).toBe(true);
    expect(decode(null)).toBe(null);
    // Through a definition, also one that refers to itself
    const defs = { Chain: { type: "object", properties: { at: bigint, next: { $ref: "#/$defs/Chain" } } } };
    const chain = codecDecoder({ $ref: "#/$defs/Chain" }, defs)!;
    expect(chain({ at: "1", next: { at: "2" } })).toEqual({ at: 1n, next: { at: 2n } });
  });
});

describe("handles", () => {
  const COUNTER = "fixture#Counter";
  const procedureOf = (name: string) => manifest.procedures.find((procedure) => procedure.name === name)!;
  const run = async (functions: Readonly<Record<string, unknown>>, name: string, input: unknown, handles?: HandleScope): Promise<unknown> => {
    const procedure = exportsModule(manifest, functions).procedures.find((entry) => entry.path[1] === name)!;
    const result = await invokeProcedure(procedure, input, handles ? { handles } : {});
    return (result as { value: unknown }).value;
  };

  it("gives a class instance at the top of a parameter or of the output the schema of a handle, and the effects on the scope", () => {
    expect(procedureOf("counter")).toMatchObject({ output: handleSchema(COUNTER), effects: { reads: [], writes: ["handles"] } });
    expect(procedureOf("countOf").input).toMatchObject({
      properties: { counter: { ...handleSchema(COUNTER), description: `The counter. ${String(handleSchema(COUNTER)["description"])}` } },
      required: ["counter"],
    });
    expect(procedureOf("countOf").effects).toEqual({ reads: ["handles"], writes: [] });
    expect(procedureOf("bump")).toMatchObject({ output: { type: "null" }, effects: { reads: ["handles"], writes: [] } });
    expect(procedureOf("maybeCounter").output).toEqual({ anyOf: [handleSchema(COUNTER), { type: "null" }] });
    // A class instance below the top of a value stays an exemption, and the class stays in the count of the classes
    expect(manifest.exempt.find((exemption) => exemption.name === "boxed")?.detail).toContain("an instance of the class Counter");
    expect(manifest.others.classes).toEqual(["Counter", "Reel"]);
  });

  it("keeps the object of an output in the scope of the caller, and gives the object of a handle input to the function", async () => {
    expect(exportsModule(manifest, fixture).requires?.map((module) => module.name)).toEqual([handleModule.name]);
    const scope = new HandleScope();
    const ref = (await run(fixture, "counter", {}, scope)) as HandleRef;
    expect(isHandleRef(ref)).toBe(true);
    expect(scope.list()).toMatchObject([{ handle: ref.handle, kind: COUNTER }]);
    expect(await run(fixture, "bump", { counter: ref, by: 2 }, scope)).toBeNull();
    expect(await run(fixture, "bump", { counter: ref, by: 3 }, scope)).toBeNull();
    expect(await run(fixture, "countOf", { counter: ref }, scope)).toBe(5);
    expect(scope.get<fixture.Counter>(ref, COUNTER).count).toBe(5);
  });

  it("gives null and opens nothing for an absent object", async () => {
    const scope = new HandleScope();
    expect(await run(fixture, "maybeCounter", { make: false }, scope)).toBeNull();
    expect(scope.size).toBe(0);
    expect(isHandleRef(await run(fixture, "maybeCounter", { make: true }, scope))).toBe(true);
  });

  it("refuses a call with no scope before the function makes an object", async () => {
    let made = 0;
    const counting = { ...fixture, counter: () => (made++, new fixture.Counter()) };
    await expect(run(counting, "counter", {})).rejects.toMatchObject({ code: "NOT_ACCEPTABLE" });
    await expect(run(fixture, "countOf", { counter: { handle: "h_0" } })).rejects.toMatchObject({ code: "NOT_ACCEPTABLE" });
    expect(made).toBe(0);
  });

  it("refuses a handle of another kind, and closes an object that a full scope refuses", async () => {
    const scope = new HandleScope({ maxHandles: 1 });
    const other = scope.open("other#Thing", {});
    await expect(run(fixture, "countOf", { counter: other }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    let closed = 0;
    const closable = { ...fixture, counter: () => Object.assign(new fixture.Counter(), { close: () => void (closed += 1) }) };
    await expect(run(closable, "counter", {}, scope)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(closed).toBe(1);
  });

  it("gives an input of an interface, or of a type parameter of one, the handles of each class of the package that it accepts", async () => {
    expect(procedureOf("reset")).toMatchObject({ input: { properties: { countable: handleSchema(COUNTER) } }, effects: { reads: ["handles"], writes: [] } });
    expect(procedureOf("peek")).toMatchObject({ input: { properties: { countable: handleSchema(COUNTER) } }, generics: ["C"] });
    // An interface that no class of the package accepts stays an exemption
    for (const name of ["measure", "opens"]) expect(manifest.exempt.find((exemption) => exemption.name === name)?.reason).toBe("input-not-json");
    const scope = new HandleScope();
    const ref = (await run(fixture, "counter", {}, scope)) as HandleRef;
    await run(fixture, "bump", { counter: ref, by: 4 }, scope);
    expect(await run(fixture, "peek", { countable: ref }, scope)).toBe(4);
    expect(await run(fixture, "reset", { countable: ref }, scope)).toBeNull();
    expect(await run(fixture, "countOf", { counter: ref }, scope)).toBe(0);
  });

  it("takes a handle of each kind of a list, and refuses an output with more than one kind", async () => {
    const two = { ...handleSchema(["fixture#Counter", "other#Counter"]) };
    const reset = { ...procedureOf("reset"), input: { ...procedureOf("reset").input, properties: { countable: two } } };
    const scope = new HandleScope();
    const other = scope.open("other#Counter", new fixture.Counter());
    const procedure = exportsModule({ ...manifest, procedures: [reset] }, fixture).procedures[0]!;
    expect((await invokeProcedure(procedure, { countable: other }, { handles: scope })) as unknown).toMatchObject({ value: null });
    const page = scope.open("other#Page", {});
    await expect(invokeProcedure(procedure, { countable: page }, { handles: scope })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const counter = { ...procedureOf("counter"), output: two };
    expect(() => exportsModule({ ...manifest, procedures: [counter] }, fixture)).toThrow("an output has one kind");
  });

  it("gives an iterable input the handles of each iterable class that it accepts, then the list", async () => {
    const REEL = "fixture#Reel";
    const iterableOf = (items: Record<string, unknown>) => ({ type: "array", items, [CODEC_KEYWORD]: "iterable" });
    expect(procedureOf("reelOf").output).toEqual(handleSchema(REEL));
    // The items of a Reel are numbers, so an iterable of numbers or of a type parameter takes it, and an iterable of words does not
    expect(procedureOf("sumOf")).toMatchObject({ input: { properties: { values: { anyOf: [handleSchema(REEL), iterableOf({ type: "number" })] } } }, effects: { reads: ["handles"], writes: [] } });
    expect(procedureOf("listOf").input).toMatchObject({ properties: { items: { anyOf: [handleSchema(REEL), iterableOf({})] } } });
    expect(procedureOf("distinct").input).toMatchObject({ properties: { words: iterableOf({ type: "string" }) } });
    expect(procedureOf("distinct").effects).toEqual(PURE);
    const scope = new HandleScope();
    const reel = (await run(fixture, "reelOf", { values: [1, 2, 3] }, scope)) as HandleRef;
    expect(scope.list()).toMatchObject([{ handle: reel.handle, kind: REEL }]);
    expect(await run(fixture, "sumOf", { values: reel }, scope)).toBe(6);
    expect(await run(fixture, "listOf", { items: reel }, scope)).toEqual([1, 2, 3]);
    // A list stays a value, and a handle of a class that is not iterable fails the kind check
    expect(await run(fixture, "sumOf", { values: [4, 5] }, scope)).toBe(9);
    const counter = (await run(fixture, "counter", {}, scope)) as HandleRef;
    await expect(run(fixture, "sumOf", { values: counter }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(run(fixture, "distinct", { words: reel }, scope)).rejects.toThrow();
  });

  it("gives a class a constructed input only when overlay.constructors names its factory", () => {
    const named = generateExportsManifest({
      declarations: join(fixtureDir, "fixture.d.ts"),
      package: "fixture",
      namespace: ["fixture"],
      overlay: { effects: PURE, constructors: { Counter: "counter" } },
    });
    const countOf = named.procedures.find((procedure) => procedure.name === "countOf")!;
    expect(countOf.input).toMatchObject({ properties: { counter: { [CONSTRUCT_KEYWORD]: { function: "counter", params: [] } } } });
    expect(countOf.effects).toEqual(PURE);
  }, GENERATE_TIMEOUT);

  it("gives a module with no handle no required module", () => {
    const pure = { ...manifest, procedures: manifest.procedures.filter((procedure) => procedure.name === "add") };
    expect(exportsModule(pure, fixture).requires).toEqual([]);
  });
});
