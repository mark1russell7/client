/**
 * The rules of the generator for single types and signatures. Each test has its own declarations, next to the
 * expected schema or exemption. A call through the loader shows that the schema and the decoder agree.
 */

import { beforeAll, describe, expect, it } from "vitest";
import { handleSchema, validateSchema } from "@procedures/client/browser";
import { GENERATE_TIMEOUT, PURE, clientOf, manifestOfText } from "../../test/exports/package.js";
import { errorSchema } from "./codecs.js";
import { exportsModule } from "./load.js";
import { CODEC_KEYWORD, CONSTRUCT_KEYWORD, PROGRAM_KEYWORD, type ExportExemption, type ExportProcedure, type ExportsJsonSchema, type ExportsManifest } from "./types.js";

function procedureOf(manifest: ExportsManifest, name: string): ExportProcedure {
  const found = manifest.procedures.find((procedure) => procedure.name === name);
  if (found === undefined) throw new Error(`No procedure ${name}: ${JSON.stringify(exemptionOf(manifest, name))}`);
  return found;
}

const exemptionOf = (manifest: ExportsManifest, name: string): ExportExemption | undefined => manifest.exempt.find((entry) => entry.name === name);

function inputsOf(manifest: ExportsManifest, name: string): Record<string, ExportsJsonSchema> {
  return procedureOf(manifest, name).input["properties"] as Record<string, ExportsJsonSchema>;
}

/** The check of an input of a procedure, as the loader does it. */
function accepts(manifest: ExportsManifest, name: string, input: unknown): boolean {
  const made = exportsModule(manifest, () => Promise.reject(new Error("The check needs no function"))).procedures.find((procedure) => procedure.path[1] === name);
  const result = validateSchema(made!.input, input);
  return "ok" in result && result.ok;
}

describe("the schema of a type", () => {
  const TYPES = `
    export declare function anyRest(...values: any): number;
    export declare function version(tag: \`v\${number}\`, id: \`id:\${string}.\${bigint}\`): string;
    export declare function anObject(value: object): object;
    export type Meters = number & { readonly unit: "m" };
    export type Serial = bigint & { readonly brand: "serial" };
    export declare function length(value: Meters, flag: boolean & { readonly brand: 1 }): Meters;
    export declare function next(value: Serial): Serial;
    export type Maybe = { readonly a: number } | null;
    export declare function present<T extends Maybe>(value: NonNullable<T>): number;
    export declare function unnamed(value: Ж): Ж;
    export interface Ж { readonly size: number; readonly next?: Ж }
    export declare function typed(error: RangeError): string;
    export declare function many(error: AggregateError): string;
    export interface HttpError extends Error { readonly status: number; readonly retry?: () => void }
    export declare function httpError(status: number): HttpError;
    export declare function tagged(text: string): Error & { readonly tag: string };
    export declare function plainError(): Error;
  `;
  let manifest: ExportsManifest;
  beforeAll(() => {
    manifest = manifestOfText(TYPES);
  }, GENERATE_TIMEOUT);

  it("is a list for a rest parameter of the type any", async () => {
    expect(inputsOf(manifest, "anyRest")["values"]).toEqual({ type: "array" });
    const client = clientOf(manifest, { ...STUBS, anyRest: (...values: unknown[]) => values.length });
    expect(await client.exec(["demo", "anyRest"], { values: [1, "a", null] })).toBe(3);
    await expect(client.exec(["demo", "anyRest"], { values: 3 })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("is a string with the pattern of a template literal type", () => {
    const takes = (tag: string, id: string): boolean => accepts(manifest, "version", { tag, id });
    for (const tag of ["v1", "v-2.5", "v1e+21", "vNaN", "v-Infinity"]) expect(takes(tag, "id:a.7"), tag).toBe(true);
    for (const tag of ["1", "v", "vx", "v1 ", "xv1"]) expect(takes(tag, "id:a.7"), tag).toBe(false);
    for (const id of ["id:.0", "id:a\nb.-12"]) expect(takes("v1", id), id).toBe(true);
    for (const id of ["id:a", "id:a.b", "id-a.7", "id:a.1.5x"]) expect(takes("v1", id), id).toBe(false);
  });

  it("takes an array and an object for the type object, in an input and in an output", async () => {
    expect(inputsOf(manifest, "anObject")["value"]).toEqual({ type: ["object", "array"] });
    expect(procedureOf(manifest, "anObject").output).toEqual({ type: ["object", "array"] });
    const client = clientOf(manifest, { ...STUBS, anObject: (value: object) => value });
    for (const value of [[1, 2], { a: 1 }]) expect(await client.exec(["demo", "anObject"], { value })).toEqual(value);
    for (const value of [1, "a", null]) await expect(client.exec(["demo", "anObject"], { value })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("is the primitive value for a branded number, bigint and boolean", async () => {
    expect(inputsOf(manifest, "length")).toEqual({ value: { type: "number" }, flag: { enum: [false, true] } });
    expect(procedureOf(manifest, "length").output).toEqual({ type: "number" });
    const client = clientOf(manifest, { ...STUBS, next: (value: bigint) => value + 1n });
    expect(await client.exec(["demo", "next"], { value: "9007199254740993" })).toBe("9007199254740994");
  });

  it("has no null for NonNullable of a type parameter whose constraint is a named union with null", () => {
    expect(accepts(manifest, "present", { value: { a: 1 } })).toBe(true);
    expect(accepts(manifest, "present", { value: null })).toBe(false);
  });

  it("has a definition with a name when the name of the type has no ASCII letter", () => {
    expect(Object.keys(manifest.$defs)).toContain("Type");
    expect(Object.keys(manifest.$defs)).not.toContain("");
    expect(accepts(manifest, "unnamed", { value: { size: 1, next: { size: 2 } } })).toBe(true);
  });

  it("is an error for each global error type, and the function gets the class of its name", async () => {
    expect(inputsOf(manifest, "typed")["error"]).toEqual(errorSchema());
    const client = clientOf(manifest, {
      ...STUBS,
      typed: (error: unknown) => `${String(error instanceof RangeError)} ${Object.prototype.toString.call(error)}`,
      many: (error: unknown) => (error instanceof AggregateError ? error.errors.map((one: unknown) => (one instanceof TypeError ? one.message : "?")).join() : "no"),
    });
    expect(await client.exec(["demo", "typed"], { error: { name: "RangeError", message: "x" } })).toBe("true [object Error]");
    const errors = [{ name: "TypeError", message: "a" }, { name: "Error", message: "b" }];
    expect(await client.exec(["demo", "many"], { error: { name: "AggregateError", message: "x", errors } })).toBe("a,?");
  });

  it("is an error with its own JSON fields for a type that extends Error", async () => {
    const http = manifest.$defs["HttpError"]!;
    expect(http[CODEC_KEYWORD]).toBe("error");
    expect(http["required"]).toEqual(["name", "message", "status"]);
    expect(Object.keys(http["properties"] as object)).toEqual([...Object.keys(errorSchema()["properties"] as object), "status"]);
    const client = clientOf(manifest, {
      ...STUBS,
      httpError: (status: number) => Object.assign(new Error("No page"), { status, headers: { cookie: "private" } }),
      tagged: (tag: string) => Object.assign(new TypeError("bad"), { tag }),
      plainError: () => Object.assign(new Error("plain"), { status: 1 }),
    });
    expect(await client.exec(["demo", "httpError"], { status: 404 })).toEqual({ name: "Error", message: "No page", status: 404 });
    expect(await client.exec(["demo", "tagged"], { text: "t" })).toEqual({ name: "TypeError", message: "bad", tag: "t" });
    // An error type with no field of its own keeps the fixed list
    expect(await client.exec(["demo", "plainError"], {})).toEqual({ name: "Error", message: "plain" });
  });

  const STUBS = Object.fromEntries(
    ["anyRest", "version", "anObject", "length", "next", "present", "unnamed", "typed", "many", "httpError", "tagged", "plainError"].map((name) => [name, () => null]),
  );
});

describe("the parameters and the result of a function", () => {
  const SIGNATURES = `
    export declare function either(value: number): number | Promise<number>;
    export declare class Box { #size: number; size(): number }
    export declare function open(value: number): Box | Promise<Box>;
    export declare function bound(this: Box, value: number): number;
    export declare function unbound(this: void, value: number): number;
    export declare function pattern({ x }: { readonly x: number }, arg0: number): number;
    export declare function maybe(first: number | undefined, second: { readonly a: number | undefined }, third: unknown): number;
    export declare function walk(values: readonly number[]): MapIterator<number>;
    export declare function steps(values: readonly number[]): ArrayIterator<number>;
    export declare function gather(lazy: AsyncIteratorObject<number>): number;
  `;
  let manifest: ExportsManifest;
  beforeAll(() => {
    manifest = manifestOfText(SIGNATURES);
  }, GENERATE_TIMEOUT);

  const functions = {
    either: async (value: number) => value + 1,
    open: () => null,
    bound: () => 0,
    unbound: (value: number) => value,
    pattern: ({ x }: { readonly x: number }, other: number) => x - other,
    maybe: (first: number | undefined, second: { readonly a?: number }, third: unknown) => (first ?? 10) + (second.a ?? 5) + Number(third),
    walk: (values: readonly number[]) => new Map(values.map((value) => [value, value])).values(),
    steps: (values: readonly number[]) => values[Symbol.iterator](),
  };

  it("is the value of the promise for a union with a promise", async () => {
    expect(procedureOf(manifest, "either")).toMatchObject({ async: true, output: { type: "number" } });
    expect(await clientOf(manifest, functions).exec(["demo", "either"], { value: 1 })).toBe(2);
    expect(procedureOf(manifest, "open").output).toEqual(handleSchema("demo#Box"));
  });

  it("is an exemption for a function that needs a this, but not for this: void", () => {
    expect(exemptionOf(manifest, "bound")).toEqual({ name: "bound", reason: "input-not-json", detail: "this: Box" });
    expect(procedureOf(manifest, "unbound").params).toEqual(["value"]);
  });

  it("gives a parameter with a pattern a name that no other parameter has", async () => {
    expect(procedureOf(manifest, "pattern").params).toEqual(["arg0_", "arg0"]);
    expect(await clientOf(manifest, functions).exec(["demo", "pattern"], { arg0_: { x: 5 }, arg0: 2 })).toBe(3);
  });

  it("does not need a parameter that can be undefined, and needs an unknown one", async () => {
    expect(procedureOf(manifest, "maybe").input["required"]).toEqual(["second", "third"]);
    expect(await clientOf(manifest, functions).exec(["demo", "maybe"], { second: {}, third: 1 })).toBe(16);
  });

  it("gives the list of the items of each built-in iterator", async () => {
    const client = clientOf(manifest, functions);
    for (const name of ["walk", "steps"]) {
      expect(procedureOf(manifest, name).output, name).toMatchObject({ type: "array", items: { type: "number" }, [CODEC_KEYWORD]: "iterated" });
      expect(await client.exec(["demo", name], { values: [3, 4] }), name).toEqual([3, 4]);
    }
    expect(exemptionOf(manifest, "gather")?.reason).toBe("input-not-json");
  });
});

describe("a namespace of the package", () => {
  const DECLARATIONS = `
    export declare namespace shapes {
      function area(side: number): number;
      function volume(side: number): number;
      const names: readonly string[];
      namespace round { function area(radius: number): number }
    }
    export declare namespace limits { const most: number }
    export * as others from "./others.js";
  `;

  it("is one exemption with the names of its functions, and the overlay can give the reason", () => {
    const files = { "others.d.ts": `export declare function one(): number;\nexport * as self from "./others.js";\n` };
    const manifest = manifestOfText(DECLARATIONS, { effects: PURE, functions: { others: { exempt: "A test of the package." } } }, files);
    expect(manifest.exempt).toEqual([
      { name: "others", reason: "overlay", detail: "A test of the package." },
      { name: "shapes", reason: "namespace", detail: "the functions area, round.area, volume" },
    ]);
  }, GENERATE_TIMEOUT);
});

describe("a handle and a constructed input", () => {
  const DECLARATIONS = `
    export declare class Shape { #sides: number; sides(): number }
    export declare class Square extends Shape { #size: number; size(): number }
    export declare function shape(): Shape;
    export declare function square(size: number): Square;
    export declare function sidesOf(shape: Shape): number;
    export declare function sizeOf(square: Square): number;
    declare namespace inner { class Shape { #other: number; other(): number } }
    export declare function aShape(): inner.Shape;
    export declare function innerShape(): inner.Shape;
    export declare function otherOf(value: inner.Shape): number;

    export interface Clock { now(): number }
    export declare function clockAt(start: number, zone?: string, onTick?: (at: Date) => Promise<void>, step?: number): Clock;
    export declare function readClock(clock: Clock): number;

    export interface Gate { pass(): boolean }
    export declare function gateOf(check: (value: number) => Promise<boolean>): Gate;
    export declare function gateAt(shape: Shape): Gate;
    export declare function usesGate(gate: Gate): boolean;

    export interface Lock { open(): boolean }
    export declare function lockOf(pattern: RegExp): Lock;
    export declare function usesLock(lock: Lock): boolean;
  `;
  let manifest: ExportsManifest;
  beforeAll(() => {
    manifest = manifestOfText(DECLARATIONS);
  }, GENERATE_TIMEOUT);

  it("takes a handle of a subclass where the function takes the base class", () => {
    expect(inputsOf(manifest, "sidesOf")["shape"]).toMatchObject(handleSchema(["demo#Shape", "demo#Square"]));
    expect(inputsOf(manifest, "sizeOf")["square"]).toMatchObject(handleSchema("demo#Square"));
    expect(procedureOf(manifest, "shape").output).toEqual(handleSchema("demo#Shape"));
  });

  it("has a kind of its own for a second class with the same name", () => {
    expect(procedureOf(manifest, "innerShape").output).toEqual(handleSchema("demo#Shape_2"));
    expect(inputsOf(manifest, "otherOf")["value"]).toMatchObject(handleSchema("demo#Shape_2"));
  });

  it("names the parameters of the factory that a constructed input does not take", () => {
    const schema = inputsOf(manifest, "readClock")["clock"]!;
    expect(schema[CONSTRUCT_KEYWORD]).toEqual({ function: "clockAt", params: ["start", "zone"] });
    expect(schema["description"]).toContain("It does not take clockAt.onTick, clockAt.step.");
    expect(procedureOf(manifest, "readClock").omitted).toEqual(["clock.onTick", "clock.step"]);
  });

  it("uses a handle when no factory of the record has a JSON input", () => {
    expect(inputsOf(manifest, "usesGate")["gate"]).toMatchObject(handleSchema("demo#Gate"));
    expect(procedureOf(manifest, "gateAt").output).toEqual(handleSchema("demo#Gate"));
    expect(Object.keys(manifest.$defs)).toEqual([]);
  });

  it("is an exemption when no procedure gives the record, because no call can open the handle", () => {
    expect(exemptionOf(manifest, "usesLock")).toEqual({ name: "usesLock", reason: "input-not-json", detail: "lock: an object with the method open" });
  });
});

describe("a function in an input", () => {
  it("is an exemption when a definition that holds itself gives the function an Iterable, and its text has the JSON forms", () => {
    const manifest = manifestOfText(`
      export interface Tree { readonly label: string; readonly visit: (tree: Tree) => boolean; readonly items: Iterable<number> }
      export declare function count(tree: Tree): number;
      export interface Chain { readonly label: string; readonly next: (label: string) => Chain }
      export declare function follow(chain: Chain): number;
      export interface Plain { readonly label: string; readonly keep: (label: string) => boolean }
      export declare function keeps(plain: Plain): number;
      export declare function forms(fn: (value: bigint, at: Date, label: string) => Set<string>): number;
    `);
    for (const name of ["count", "follow"]) expect(exemptionOf(manifest, name)?.reason, name).toBe("function-parameter");
    expect(manifest.procedures.map((procedure) => procedure.name)).toEqual(["forms", "keeps"]);
    // The text names the JSON that the sub-program reads and gives, next to the types of the function
    expect(inputsOf(manifest, "forms")["fn"]!["description"]).toContain(
      "In JSON, value is a decimal string, and at is a text of ISO 8601 with an offset, and the result is a list of values.",
    );
    expect(JSON.stringify(manifest.$defs["Plain"])).toContain(PROGRAM_KEYWORD);
  }, GENERATE_TIMEOUT);
});

describe("the names and the definitions of a manifest", () => {
  it("names a class of another package with the folder of the package in node_modules, also with a scope", () => {
    const files = {
      "node_modules/@scope/pkg/package.json": '{ "name": "@scope/pkg", "version": "1.0.0", "type": "module", "types": "./lib/index.d.ts" }',
      "node_modules/@scope/pkg/lib/index.d.ts": "export declare class Store { #rows: number; rows(): number }\n",
      "node_modules/plain/package.json": '{ "name": "plain", "version": "1.0.0", "type": "module", "types": "./index.d.ts" }',
      "node_modules/plain/index.d.ts": "export declare class Store { #rows: number; rows(): number }\n",
    };
    const manifest = manifestOfText(
      `import { Store } from "@scope/pkg";\nimport { Store as Plain } from "plain";\nexport declare function openStore(): Store;\nexport declare function openPlain(): Plain;\n`,
      { effects: PURE },
      files,
    );
    expect(procedureOf(manifest, "openStore").output).toEqual(handleSchema("@scope/pkg#Store"));
    expect(procedureOf(manifest, "openPlain").output).toEqual(handleSchema("plain#Store"));
  }, GENERATE_TIMEOUT);

  it("has no definition that only an exempt function uses", () => {
    const manifest = manifestOfText(`
      export interface Leaf { readonly size: number }
      export interface Used { readonly leaf: Leaf }
      export interface Point { readonly x: number }
      export interface Unused { readonly point: Point }
      export declare function use(value: Used): number;
      export declare function refuse(value: Unused, pattern: RegExp): number;
    `);
    expect(manifest.exempt.map((entry) => entry.name)).toEqual(["refuse"]);
    expect(Object.keys(manifest.$defs)).toEqual(["Leaf", "Used"]);
  }, GENERATE_TIMEOUT);

  it("names an instance of a generic type with its arguments, and a type of the standard library has no definition", () => {
    const manifest = manifestOfText(`
      export interface Box<T> { readonly value: T }
      export declare function open(box: Box<string>, other: Box<number>, counts: Readonly<Record<string, number>>, part: Intl.NumberFormatPart): number;
    `);
    expect(inputsOf(manifest, "open")).toEqual({
      box: { $ref: "#/$defs/Box_string" },
      other: { $ref: "#/$defs/Box_number" },
      counts: { type: "object", properties: {}, additionalProperties: { type: "number" } },
      part: { type: "object", properties: { type: expect.anything() as unknown, value: { type: "string" } }, required: ["type", "value"] },
    });
    expect(Object.keys(manifest.$defs).sort()).toEqual(["Box_number", "Box_string"]);
  }, GENERATE_TIMEOUT);

  it("does not need a property whose value can be undefined, and has no property that is always undefined", () => {
    const manifest = manifestOfText(`
      export interface Row<T, N extends number> {
        readonly size: number;
        readonly some: number | undefined;
        readonly any: any;
        readonly unknown: unknown;
        readonly free: T;
        readonly count: N;
        readonly never?: undefined;
      }
      export declare function width<T, N extends number>(row: Row<T, N>): number;
    `);
    const row = Object.values(manifest.$defs)[0]!;
    expect(row["required"]).toEqual(["size", "count"]);
    expect(Object.keys(row["properties"] as object)).toEqual(["size", "some", "any", "unknown", "free", "count"]);
  }, GENERATE_TIMEOUT);

  it("takes the first paragraph of a doc comment on one line, and the text of a parameter with no hyphen", () => {
    const manifest = manifestOfText(`
      export interface Size {
        /**
         * The width
         * in points.
         *
         * A second paragraph.
         */
        readonly width: number;
      }
      /**
       * This function
       * gives the area.
       *
       * A second paragraph.
       *
       * @param size - the size of the box
       */
      export declare function area(size: Size): number;
    `);
    expect(procedureOf(manifest, "area").description).toBe("This function gives the area.");
    expect(inputsOf(manifest, "area")["size"]!["description"]).toBe("the size of the box");
    expect((manifest.$defs["Size"]!["properties"] as Record<string, ExportsJsonSchema>)["width"]!["description"]).toBe("The width in points.");
  }, GENERATE_TIMEOUT);

  it("gives a parameter of a sub-program with a pattern a name that no other parameter has", () => {
    const manifest = manifestOfText(`export declare function each(fn: ({ x }: { readonly x: number }, arg0: number) => number): number;`);
    expect(inputsOf(manifest, "each")["fn"]![PROGRAM_KEYWORD]).toMatchObject({ params: ["arg0_", "arg0"] });
  }, GENERATE_TIMEOUT);

  it("has two definitions for two types with one name, and the second has a number", () => {
    const manifest = manifestOfText(
      `import type { Point as Other } from "./other.js";\nexport interface Point { readonly x: number }\nexport declare function move(from: Point, to: Other): number;\n`,
      { effects: PURE },
      { "other.d.ts": "export interface Point { readonly y: number }\n" },
    );
    expect(inputsOf(manifest, "move")).toEqual({ from: { $ref: "#/$defs/Point" }, to: { $ref: "#/$defs/Point_2" } });
    expect(Object.keys(manifest.$defs["Point_2"]!["properties"] as object)).toEqual(["y"]);
  }, GENERATE_TIMEOUT);

  it("is an exemption for an object with a symbol key, and for a function in an input with a rest parameter", () => {
    const manifest = manifestOfText(`
      export interface Tagged { readonly [Symbol.toStringTag]: string; readonly size: number }
      export declare function tagged(value: Tagged): number;
      export declare function spread(fn: (...values: number[]) => number): number;
    `);
    expect(exemptionOf(manifest, "tagged")).toMatchObject({ reason: "input-not-json", detail: expect.stringContaining("an object with a symbol key") as string });
    expect(exemptionOf(manifest, "spread")).toMatchObject({ reason: "function-parameter" });
  }, GENERATE_TIMEOUT);
});
