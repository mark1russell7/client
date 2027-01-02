/**
 * The forms of a function that has no direct JSON form. An error is a record, and a lazy sequence is the list
 * of its items. The procedure leaves out an optional option with no JSON form, and it takes one signature of an overload.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { invokeProcedure, type Client } from "@procedures/client/browser";
import { seedOf } from "@mark1russell7/rigor-generators";
import { generateExportsManifest } from "../generate.js";
import { MAX_ITERATED_ITEMS, errorSchema } from "./codecs.js";
import { ERROR_FIELDS, jsonValue } from "./json.js";
import { exportsModule } from "./load.js";
import { CODEC_KEYWORD, type ExportProcedure, type ExportsManifest } from "./types.js";
import type { ExportsOverlay } from "./generate.js";
import { GENERATE_TIMEOUT, PURE, clientOf as clientWith, manifestOfProcedures } from "../../test/exports/package.js";
import * as forms from "../../test/exports/forms-implementation.js";

const declarations = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports", "forms.d.ts");

function manifestWith(functions: NonNullable<ExportsOverlay["functions"]>): ExportsManifest {
  return generateExportsManifest({ declarations, package: "forms", namespace: ["forms"], overlay: { effects: PURE, functions } });
}

const manifest = manifestWith({ faultOf: { errors: ["error"] }, size: { signature: 1 } });
/** The manifest of an overlay that names no function. Each manifest starts a TypeScript program, so a test makes one at most. */
const bare = manifestWith({});

const clientOf = (of: ExportsManifest): Client => clientWith(of, forms);

const client = clientOf(manifest);

function named(name: string, of: ExportsManifest = manifest): ExportProcedure {
  const found = of.procedures.find((procedure) => procedure.name === name);
  if (found === undefined) throw new Error(`The manifest has no procedure ${name}`);
  return found;
}

function exempt(name: string, of: ExportsManifest = manifest): string | undefined {
  const found = of.exempt.find((exemption) => exemption.name === name);
  return found === undefined ? undefined : `${found.reason}: ${found.detail}`;
}

beforeEach(() => {
  forms.ended.length = 0;
  forms.seen.length = 0;
});

describe("an error", () => {
  it("is a record with its name, its message, its codes and its cause, and with no other field and no stack", async () => {
    const report = await client.exec(["forms", "reportOf"], { label: "a" });
    expect(report).toEqual({
      label: "a",
      fault: { name: "Error", message: "the outer fault", cause: { name: "TypeError", message: "the inner fault", code: "ENOENT", errno: -2 } },
    });
  });

  it("comes into a function as an Error: a parameter of the type Error, and an unknown parameter that the overlay names", async () => {
    const error = { name: "RangeError", message: "outer", code: "EDOM", cause: { name: "Error", message: "inner" } };
    expect(await client.exec(["forms", "rootMessage"], { error })).toBe("inner");
    expect(await client.exec(["forms", "faultOf"], { error })).toEqual({ kind: "RangeError", code: "EDOM" });
  });

  it("is an unknown value for a function that the overlay does not name", async () => {
    const plain = clientOf(bare);
    expect(await plain.exec(["forms", "faultOf"], { error: { name: "RangeError", message: "x" } })).toEqual({ kind: "none", code: null });
  });

  it("keeps its fields over a call and back", async () => {
    const field = fc.oneof(fc.string(), fc.integer());
    const record = fc.record({ name: fc.string(), message: fc.string(), code: field, errno: field, errcode: fc.integer() }, { requiredKeys: ["name", "message"] });
    // The loader makes an Error of the JSON form, and the output is the JSON form of that Error
    const echo = exportsModule(manifestOfProcedures([{ name: "echo", params: ["error"], input: { type: "object", properties: { error: errorSchema() }, required: ["error"] }, output: errorSchema() }]), {
      echo: (error: unknown) => {
        if (!(error instanceof Error)) throw new TypeError("The function got no Error");
        return error;
      },
    }).procedures[0]!;
    await fc.assert(
      fc.asyncProperty(record, async (error) => {
        expect(await invokeProcedure(echo, { error })).toMatchObject({ value: error });
      }),
      { seed: seedOf("the fields of an error"), numRuns: 200 },
    );
    expect(ERROR_FIELDS).toEqual(["code", "errno", "errcode"]);
  });

  it("ends a cycle of causes", () => {
    const error = new Error("a");
    error.cause = error;
    let depth = 0;
    for (let form = jsonValue(error) as { cause?: unknown } | undefined; form !== undefined; form = form.cause as { cause?: unknown } | undefined) depth += 1;
    expect(depth).toBe(16);
  });

  it("needs a parameter that the function has in the overlay", () => {
    expect(() => manifestWith({ faultOf: { errors: ["gone"] } })).toThrow(/gone/);
  }, GENERATE_TIMEOUT);

  it("needs a parameter of the type unknown in the overlay", () => {
    expect(() => manifestWith({ size: { signature: 1, errors: ["value"] } })).toThrow(/value/);
  }, GENERATE_TIMEOUT);
});

describe("a lazy sequence", () => {
  it("is the list of its items, with a limit in its schema", async () => {
    expect(named("upTo").output).toEqual({ type: "array", items: { type: "number" }, maxItems: MAX_ITERATED_ITEMS, [CODEC_KEYWORD]: "iterated" });
    expect(await client.exec(["forms", "upTo"], { limit: 4 })).toEqual([0, 1, 2, 3]);
    expect(await client.exec(["forms", "laterUpTo"], { limit: 3 })).toEqual([0, 1, 2]);
    expect(await client.exec(["forms", "upTo"], { limit: 0 })).toEqual([]);
  });

  it("is an error over the limit, not a short list, and its generator ends", async () => {
    const low = 3;
    const procedures = manifest.procedures.map((procedure) => (procedure.output[CODEC_KEYWORD] === "iterated" ? { ...procedure, output: { ...procedure.output, maxItems: low } } : procedure));
    const limited = clientOf({ ...manifest, procedures });
    expect(await limited.exec(["forms", "upTo"], { limit: low })).toEqual([0, 1, 2]);
    forms.ended.length = 0;
    await expect(limited.exec(["forms", "upTo"], { limit: low + 1 })).rejects.toThrow(/gives more than 3 items/);
    expect(forms.ended).toEqual(["upTo"]);
    await expect(limited.exec(["forms", "laterUpTo"], { limit: low + 1 })).rejects.toThrow(/gives more than 3 items/);
  });

  it("stays exempt when the result is the value at its end", () => {
    expect(exempt("steps")).toMatch(/^output-not-json: Generator with the value/);
  });
});

describe("an optional function option", () => {
  it("is not in the input, and the manifest names it", () => {
    const { input, omitted } = named("run");
    expect(omitted).toEqual(["options.clock", "options.onDone"]);
    const options = (input["properties"] as Record<string, { properties?: object; additionalProperties?: boolean }>)["options"]!;
    expect(Object.keys(options.properties ?? {})).toEqual(["label"]);
    expect(options.additionalProperties).toBe(false);
  });

  it("does not go to the function, and an input with it is an error", async () => {
    expect(await client.exec(["forms", "run"], { total: 2, options: { label: "sum" } })).toBe("sum 2");
    expect(await client.exec(["forms", "run"], { total: 2 })).toBe("run 2");
    expect(forms.seen).toEqual([{ label: "sum" }, undefined]);
    await expect(client.exec(["forms", "run"], { total: 2, options: { onDone: { path: ["forms", "size"] } } })).rejects.toThrow(/onDone/);
  });

  it("keeps a function exempt when the option is not optional", () => {
    expect(exempt("watch")).toBe("input-not-json: options.clock: an object with the method now");
  });
});

describe("one signature of an overload", () => {
  it("gives the procedure of the signature that the overlay names", async () => {
    expect(named("size").description).toBe("The count of the items of a list.");
    expect(await client.exec(["forms", "size"], { value: [1, 2, 3] })).toBe(3);
    await expect(client.exec(["forms", "size"], { value: "abc" })).rejects.toThrow();
  });

  it("stays exempt with no signature in the overlay", () => {
    expect(exempt("size", bare)).toBe("overload: 2 signatures");
  });

  it("is an error for an index of no signature", () => {
    expect(() => manifestWith({ size: { signature: 2 } })).toThrow(/size/);
  }, GENERATE_TIMEOUT);
});

describe("a key of an object", () => {
  it("is a string or a number, because JSON has no symbol", async () => {
    expect(await client.exec(["forms", "has"], { target: { a: 1 }, name: "a" })).toBe(true);
    expect(await client.exec(["forms", "has"], { target: { 0: "x" }, name: 0 })).toBe(true);
    expect(await client.exec(["forms", "has"], { target: {}, name: "a" })).toBe(false);
  });
});
