/**
 * The options objects of the inputs: the overlay closes them, leaves out the options that no caller can set, and adds
 * a note to a description. The encoder of an output gives the items of a collection and not its private state.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { createRegistry, HandleScope, invokePath, outputValue } from "@procedures/client";
import { generateExportsManifest, type ExportsOverlay } from "../generate.js";
import * as fixture from "../../test/exports/options.js";
import { closeOptions } from "./closed-options.js";
import { MAX_ITERATED_ITEMS, jsonValue } from "./json.js";
import { exportsModule } from "./load.js";
import type { ExportProcedure, ExportsJsonSchema, ExportsManifest } from "./types.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports");
// One run of the generator builds a TypeScript program with the types of Node.js
const GENERATE_TIMEOUT = 30_000;

const manifestOf = (overlay: ExportsOverlay): ExportsManifest =>
  generateExportsManifest({ declarations: join(fixtureDir, "options.d.ts"), package: "options", namespace: ["options"], overlay: { effects: { reads: [], writes: [] }, ...overlay } });

/** A caller of the procedures of a manifest. */
const callerOf = (manifest: ExportsManifest) => {
  const registry = createRegistry(exportsModule(manifest, fixture));
  return async (name: string, input: unknown, handles?: HandleScope): Promise<unknown> =>
    outputValue(await invokePath(["options", name], input, { registry, ...(handles ? { handles } : {}) }), ["options", name]);
};

describe("the overlay of the options", () => {
  let strict: ExportsManifest;
  let open: ExportsManifest;
  beforeAll(() => {
    strict = manifestOf({ closedOptions: true, omittedOptions: ["initialCapacity"], functions: { box: { note: "A box has a limit." } } });
    open = manifestOf({});
  }, GENERATE_TIMEOUT * 2);

  it("refuses a wrong name of an option, which an open manifest ignores", async () => {
    expect(await callerOf(open)("labelOf", { options: { labell: "x" } })).toBe("");
    await expect(callerOf(strict)("labelOf", { options: { labell: "x" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(callerOf(strict)("box", { from: { labell: "x" } }, new HandleScope())).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(await callerOf(strict)("labelOf", { options: { label: "x" } })).toBe("x");
  });

  it("leaves out an option that no procedure takes, and refuses a name that no type has", async () => {
    expect(JSON.stringify(open)).toContain("initialCapacity");
    expect(JSON.stringify(strict.procedures)).not.toContain("initialCapacity");
    await expect(callerOf(strict)("labelOf", { options: { initialCapacity: 1e9 } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(() => manifestOf({ omittedOptions: ["initialCapacty"] })).toThrow(/initialCapacty/);
  }, GENERATE_TIMEOUT);

  it("puts the note at the end of the description", () => {
    expect(strict.procedures.find(({ name }) => name === "box")!.description).toMatch(/ A box has a limit\.$/);
  });

  it("takes a handle for an iterable that is one member of a union, and the constructor makes a copy", async () => {
    const handles = new HandleScope();
    const call = callerOf(strict);
    const first = await call("box", { from: [1, 2, 3] }, handles);
    const copy = await call("box", { from: first }, handles);
    expect(copy).not.toEqual(first);
    expect(await call("parity", { values: copy }, handles)).toEqual([["odd", [1, 3]], ["even", [2]]]);
    await handles.end();
  });
});

describe("closeOptions()", () => {
  const options: ExportsJsonSchema = { type: "object", properties: { a: { type: "string" } } };
  const procedure = (input: ExportsJsonSchema, output: ExportsJsonSchema) => ({ name: "f", path: ["f"], input, output }) as unknown as ExportProcedure;

  it("closes an options object at each depth, also below a property with the name of a keyword", () => {
    const [result] = closeOptions(new Map(), [procedure({ type: "object", required: ["default"], properties: { default: options } }, {})]);
    expect(result!.input).toEqual({ type: "object", required: ["default"], properties: { default: { ...options, additionalProperties: false } } });
  });

  it("keeps an object with a required property, an object with no property and a map as they are", () => {
    for (const schema of [{ ...options, required: ["a"] }, { type: "object" }, { ...options, additionalProperties: { type: "number" } }]) {
      expect(closeOptions(new Map(), [procedure(schema, {})])[0]!.input).toEqual(schema);
    }
  });

  it("closes a definition of an input, and keeps a definition that an output reaches open", () => {
    const defs = new Map([["In", options], ["Out", options], ["Deep", options]]);
    defs.set("Out", { type: "object", required: ["deep"], properties: { deep: { $ref: "#/$defs/Deep" } } });
    closeOptions(defs, [procedure({ $ref: "#/$defs/In" }, { $ref: "#/$defs/Out" })]);
    expect(defs.get("In")).toEqual({ ...options, additionalProperties: false });
    expect(defs.get("Deep")).toEqual(options);
  });
});

describe("jsonValue() of a class instance", () => {
  it("gives the items of a collection at each depth, and not its private state", () => {
    const box = new fixture.Box([1, Infinity]);
    expect(jsonValue(box)).toEqual([1, "Infinity"]);
    expect(jsonValue({ boxes: new Map([["a", box]]) })).toEqual({ boxes: [["a", [1, "Infinity"]]] });
  });

  it("gives the result of toJSON, and a class with no method as a record", () => {
    class Amount {
      readonly n: number;
      constructor(n: number) {
        this.n = n;
      }
      toJSON(): unknown {
        return { n: this.n };
      }
    }
    class Row {
      readonly at: number;
      constructor(at: number) {
        this.at = at;
      }
    }
    expect(jsonValue([new Amount(NaN), new Row(2)])).toEqual([{ n: "NaN" }, { at: 2 }]);
  });

  it("refuses another instance with the path of the procedure", () => {
    class Connection {
      readonly secret = "state";
      close(): void {}
    }
    expect(() => jsonValue({ connection: new Connection() }, ["a", "b"])).toThrow(expect.objectContaining({ code: "OUTPUT_VALIDATION_ERROR", path: ["a", "b"] }));
  });

  it("stops at the limit for an object that can have no end, and reads a collection with a size to its end", () => {
    class Endless {
      *[Symbol.iterator](): Generator<number> {
        for (let n = 0; ; n++) yield n;
      }
    }
    expect(() => jsonValue({ items: new Endless() })).toThrow(/more than 100000 items/);
    expect(jsonValue(new fixture.Box(Array.from({ length: MAX_ITERATED_ITEMS + 1 }, () => 1)))).toHaveLength(MAX_ITERATED_ITEMS + 1);
  });
});
