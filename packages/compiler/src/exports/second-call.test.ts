/**
 * The second call of a procedure whose function gives a function (`secondCall` of the manifest).
 * The manifest of these tests is written by hand, so each test reads one case of the loader. The
 * cases are a constructed input of the second call, a promise of the function, and a function that
 * gives no function.
 */

import { describe, expect, it } from "vitest";
import { Client, ProcedureRegistry, registerModules } from "@procedures/client/browser";
import { exportsModule, type ExportsFunctions } from "./load.js";
import { CONSTRUCT_KEYWORD, EXPORTS_MANIFEST_FORMAT, type ExportProcedure, type ExportsManifest } from "./types.js";
import { stubTransport } from "../../test/harness.js";

const NUMBER = { type: "number" };
/** The input of a box: the procedure makes the box with box(size) before the call. */
const BOX = { type: "object", properties: { size: NUMBER }, required: ["size"], additionalProperties: false, [CONSTRUCT_KEYWORD]: { function: "box", params: ["size"] } };

/** A procedure of the package demo, with the parameters of its two calls. */
function procedure(name: string, params: readonly string[], secondCall: readonly string[], properties: Record<string, unknown>, output: Record<string, unknown>, promised = false): ExportProcedure {
  return {
    name,
    path: ["demo", name],
    params,
    secondCall,
    input: { type: "object", properties, required: [...params, ...secondCall], additionalProperties: false },
    output,
    ...(promised ? { async: true as const } : {}),
  };
}

const manifest: ExportsManifest = {
  format: EXPORTS_MANIFEST_FORMAT,
  package: "demo",
  entry: ".",
  namespace: ["demo"],
  $defs: {},
  procedures: [
    // The constructed input is the second parameter of the second call, so its maker is the third maker
    procedure("pair", ["first"], ["second", "third"], { first: NUMBER, second: NUMBER, third: BOX }, { type: "array" }),
    procedure("later", ["first"], ["second"], { first: NUMBER, second: NUMBER }, NUMBER, true),
    procedure("lost", [], [], {}, NUMBER),
    procedure("nothing", [], [], {}, NUMBER),
    procedure("lostLater", [], [], {}, NUMBER, true),
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};

const functions: ExportsFunctions = {
  box: (size: number) => ({ size, boxed: true }),
  pair: (first: number) => (second: number, third: unknown) => [first, second, third],
  later: async (first: number) => (second: number) => first * second,
  lost: () => 7,
  nothing: () => null,
  lostLater: async () => 7,
};

function client(): Client {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifest, functions)]);
  return new Client({ transport: stubTransport }).useRegistry(registry);
}

describe("the second call of a procedure", () => {
  it("makes the constructed input of a parameter of the second call with its own maker", async () => {
    // A wrong maker gives the input as it came: { size: 3 } with no field boxed
    expect(await client().exec(["demo", "pair"], { first: 1, second: 2, third: { size: 3 } })).toEqual([1, 2, { size: 3, boxed: true }]);
  });

  it("calls the function that a promise gives", async () => {
    expect(await client().exec(["demo", "later"], { first: 2, second: 3 })).toBe(6);
  });

  it("refuses a value that is not a function, and names the function of the package", async () => {
    await expect(client().exec(["demo", "lost"], {})).rejects.toThrow("The function lost gave no function for the second call of its procedure");
    await expect(client().exec(["demo", "nothing"], {})).rejects.toThrow("The function nothing gave no function for the second call of its procedure");
    await expect(client().exec(["demo", "lostLater"], {})).rejects.toThrow("The function lostLater gave no function for the second call of its procedure");
  });
});
