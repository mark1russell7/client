/**
 * The passes agree with the interpreter and with the program of the caller: the limit of nested
 * calls, the definitions, the places of the diagnostics, and programs that are deep, long or odd.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PURE_EFFECTS, anySchema, describeRegistry, type AnyProcedure, type ProcedureManifest } from "@procedures/client/browser";
import { makeHarness } from "../test/harness.js";
import { programArbitrary } from "../test/programs.js";
import { sortDiagnostics, type Diagnostic } from "./diagnostics.js";
import { registryFacts } from "./facts.js";
import { checkProgram, compileProgram, type CheckResult } from "./program.js";
import { checkShape } from "./schema.js";

const call = (path: string, input?: unknown, extra: Record<string, unknown> = {}) => ({
  $proc: path.split("."),
  ...(input !== undefined ? { input } : {}),
  ...extra,
});
const chain = (...steps: unknown[]) => call("client.chain", { steps });

const harness = makeHarness();
const check = (program: unknown, options: { maxDepth?: number } = {}): CheckResult => checkProgram(program, { registry: harness.registry, ...options });
const errors = (result: { diagnostics: readonly Diagnostic[] }): Array<[string, string]> =>
  result.diagnostics.filter((diagnostic) => diagnostic.severity === "error").map((diagnostic) => [diagnostic.code, diagnostic.pointer]);

/** True when the pointer names a part of the program. */
function resolves(program: unknown, pointer: string): boolean {
  let value: unknown = program;
  for (const segment of pointer.split("/").slice(1)) {
    const key = segment.replace(/~1/g, "/").replace(/~0/g, "~");
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key)) return false;
    value = (value as Record<string, unknown>)[key];
  }
  return true;
}

describe("the limit of nested calls", () => {
  /** A call at a depth: each call around it starts it as an operand. The root call has the depth 0. */
  const nested = (depth: number, around: (inner: unknown) => unknown): unknown => {
    let program: unknown = call("t.num", { value: 1 });
    for (let level = 0; level < depth; level++) program = around(program);
    return program;
  };
  const shapes: Array<[string, (inner: unknown) => unknown]> = [
    ["client.conditional", (inner) => call("client.conditional", { condition: true, then: inner })],
    ["client.tryCatch", (inner) => call("client.tryCatch", { try: call("t.fail", {}), catch: inner })],
    ["client.map", (inner) => call("client.map", { items: [1], fn: inner })],
  ];

  it.each(shapes)("refuses the call at the depth 65 of %s, as the interpreter does", async (name, around) => {
    const good = nested(64, around);
    expect(errors(check(good))).toEqual([]);
    expect((await harness.interpret(good)).outcome.ok).toBe(true);

    const deep = nested(65, around);
    const result = check(deep);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain("depth-limit");
    const limit = result.diagnostics.find((diagnostic) => diagnostic.code === "depth-limit")!;
    expect(resolves(deep, limit.pointer)).toBe(true);
    const { outcome } = await harness.interpret(deep);
    // The last handler of tryCatch has no catch around it, so each shape fails with the refusal
    expect(outcome.ok, name).toBe(false);
    expect(limit.message).toContain("depth 65 of nested calls, over the limit 64");
    if (!outcome.ok) expect(outcome.error).toContain("depth 65 of nested calls, over the limit 64");
  });

  it("uses the limit of the host", () => {
    const program = nested(4, shapes[0]![1]);
    expect(errors(check(program, { maxDepth: 4 }))).toEqual([]);
    expect(errors(check(program, { maxDepth: 3 }))).toEqual([["depth-limit", "/input/then/input/then/input/then/input/then"]]);
  });
});

describe("programs that are deep, long or odd give a diagnostic, and no exception", () => {
  const deepData = (levels: number): unknown => {
    let value: unknown = 1;
    for (let level = 0; level < levels; level++) value = [value];
    return value;
  };

  it("refuses a program that nests deeper than the limit of the passes", async () => {
    for (const program of [call("t.num", { value: deepData(20_000) }), deepData(20_000)]) {
      const result = check(program);
      expect(errors(result).map(([code]) => code)).toEqual(["depth-limit"]);
      expect((await compileProgram(program, { registry: harness.registry })).ok).toBe(false);
    }
  });

  it("examines the data of a $literal of each depth, also in the input of a procedure that runs refs", () => {
    const names = (program: unknown): string[] => check(chain(call("client.eval", { program }))).diagnostics.filter(({ code }) => code === "unknown-name").map(({ pointer }) => pointer);
    let deep: unknown = { $ref: "none.at" };
    for (let level = 0; level < 20_000; level++) deep = [deep];
    expect(names({ x: { $literal: deep } })).toHaveLength(1);
    // The diagnostics keep the order of the program
    expect(names({ x: [{ $ref: "one" }, { y: { $ref: "two" } }], z: { $ref: "three" } })).toEqual(["x/0", "x/1/y", "z"].map((place) => `/input/steps/0/input/program/${place}`));
  });

  it("examines a program near the limit in each pass", async () => {
    // 60 calls, and the operand of each one has the next call under 17 arrays: 1140 levels
    let program: unknown = call("t.num", { value: 1 });
    for (let level = 0; level < 60; level++) {
      for (let array = 0; array < 17; array++) program = [program, 0];
      program = call("client.conditional", { condition: true, then: program });
    }
    const result = await compileProgram(program, { registry: harness.registry, fold: true });
    expect(errors(result)).toEqual([]);
  });

  it("gives the many problems of a long program", () => {
    const steps = Array.from({ length: 130_000 }, () => ({ $ref: "missing" }));
    expect(errors(check(call("client.parallel", { tasks: steps })))).toHaveLength(0);
    expect(errors(check(call("client.chain", { steps: steps.map(() => ({ $proc: [1] })) })))).toHaveLength(130_000);
  }, 60_000);

  it.each([
    ["an object that has no text", { $proc: ["t", { toString: 5 }] }],
    ["a symbol", { $proc: ["t", Symbol("s")] }],
    ["an object with no prototype", { $proc: ["t", Object.create(null)] }],
    ["a bigint", { $proc: ["t", 1n] }],
  ])("refuses a path with %s", (_name, program) => {
    expect(errors(check(chain(program)))).toEqual([["invalid-path", "/input/steps/0"]]);
  });
});

describe("the procedures of the host", () => {
  const nameless = { path: ["t", "stub"], input: anySchema, output: anySchema, metadata: { effects: PURE_EFFECTS } } as unknown as AnyProcedure;

  it("refuses a call of a procedure that has no handler", async () => {
    const own = makeHarness();
    own.registry.register(nameless);
    const result = checkProgram(chain(call("t.stub", {})), { registry: own.registry });
    expect(errors(result)).toEqual([["no-handler", "/input/steps/0"]]);
    expect((await own.interpret(chain(call("t.stub", {})))).outcome.ok).toBe(false);
  });

  it("knows a core procedure that has another description text", () => {
    const manifest = describeRegistry(harness.registry);
    const described = JSON.parse(JSON.stringify(manifest)) as { procedures: Array<{ key: string; description?: string }> };
    for (const entry of described.procedures) if (entry.key === "client.chain") entry.description = "Another text";
    const program = chain(call("t.write", { key: "a", value: 1 }));
    const result = checkProgram(program, { manifest: described as unknown as ProcedureManifest });
    expect(result.effects).toEqual(checkProgram(program, { manifest }).effects);
    expect(result.effects.writes).toEqual(["store"]);
  });

  it("reads another contract at a core path as another procedure", () => {
    const manifest = JSON.parse(JSON.stringify(describeRegistry(harness.registry))) as { procedures: Array<{ key: string; input?: unknown }> };
    for (const entry of manifest.procedures) if (entry.key === "client.chain") entry.input = { type: "object", properties: { description: { type: "string" } } };
    const result = checkProgram(chain(call("t.write", { key: "a", value: 1 })), { manifest: manifest as unknown as ProcedureManifest });
    expect(result.effects.writes).toBeUndefined();
  });

  it("applies the expose rule over the facts that the caller gives", () => {
    const facts = registryFacts(harness.registry, { expose: (path) => path[1] !== "read" });
    const program = chain(call("t.write", { key: "a", value: 1 }), call("t.read", { key: "a" }));
    const result = checkProgram(program, { facts, expose: (path) => path[1] !== "write" });
    expect(errors(result)).toEqual([
      ["not-exposed", "/input/steps/0"],
      ["not-exposed", "/input/steps/1"],
    ]);
  });
});

describe("definitions", () => {
  const define = (path: string[]) => call("procedure.define", { path, aggregation: call("t.num", { value: 1 }) });

  it("sees a definition that client.eval makes", async () => {
    const program = chain(call("client.eval", { procedure: ["procedure", "define"], input: { path: ["d", "one"], aggregation: call("t.num", { value: 1 }) } }), call("d.one", {}));
    const result = check(program);
    expect(errors(result)).toEqual([]);
    expect(result.effects.writes).toEqual(["registry"]);
  });

  it("refuses a call before the step that defines its procedure", async () => {
    const program = chain(call("d.two", {}), define(["d", "two"]));
    expect(errors(check(program))).toEqual([["use-before-definition", "/input/steps/0"]]);
    expect((await makeHarness().interpret(program)).outcome.ok).toBe(false);
    expect(errors(check(chain(define(["d", "two"]), call("d.two", {}))))).toEqual([]);
  });

  it("permits an early call when another definition can come first, or when the host has the procedure", () => {
    expect(errors(check(chain(define(["d", "two"]), call("d.two", {}), define(["d", "two"]))))).toEqual([]);
    expect(errors(check(chain(call("t.num", { value: 1 }), define(["t", "num"]))))).toEqual([]);
  });
});

describe("literal items", () => {
  it.each([
    ["client.map", { items: 5, fn: call("t.num", { value: 1 }) }],
    ["client.map", { items: { $literal: { a: 1 } }, fn: call("t.num", { value: 1 }) }],
    ["client.reduce", { items: "ab", initial: 0, fn: call("t.num", { value: 1 }) }],
  ])("refuses %s when its items are not an array", async (path, input) => {
    const program = call(path, input);
    expect(errors(check(program)).map(([code]) => code)).toEqual(["invalid-control-flow"]);
    expect((await harness.interpret(program)).outcome.ok).toBe(false);
  });
});

describe("the places of the diagnostics", () => {
  const fixed: Array<[string, unknown]> = [
    ["a passThrough step", call("client.chain", { passThrough: true, steps: [call("t.num", { value: 1 }), call("client.add", {})] })],
    ["a call with no input", chain(call("client.add"))],
    ["a literal input", chain(call("client.add", { $literal: { a: "x", b: 2 } }))],
    ["the input of client.eval", chain(call("client.eval", { procedure: ["client", "add"], input: { a: "x", b: 1 } }))],
    ["the context of a chain", call("client.chain", { cwd: 5, steps: [call("client.add", { a: "x" })] })],
  ];

  it.each(fixed)("names a part of the program for %s", (_name, program) => {
    const { diagnostics } = check(program);
    expect(diagnostics.length).toBeGreaterThan(0);
    for (const diagnostic of diagnostics) expect(resolves(program, diagnostic.pointer), `${diagnostic.code} at ${diagnostic.pointer}`).toBe(true);
  });

  it("names a part of each random program", () => {
    fc.assert(
      fc.property(programArbitrary({ depth: 4, sequentialParallel: true, store: true, missing: true }), (program) => {
        for (const diagnostic of check(program).diagnostics) {
          expect(resolves(program, diagnostic.pointer), `${diagnostic.code} at ${diagnostic.pointer}`).toBe(true);
        }
      }),
      { seed: seedOf("compiler: each pointer names a part of the program"), numRuns: 300 },
    );
  }, 60_000);

  it("have one order for each order of the input", () => {
    const pointers = ["/a/10", "/a/9", "/a/x", "/a/1x", "/a", "", "/a/07", "/a/7", "/b"];
    const list: Diagnostic[] = pointers.flatMap((pointer) => [
      { severity: "error", code: "unknown-name", message: "one", pointer },
      { severity: "error", code: "unknown-name", message: "two", pointer },
      { severity: "warning", code: "unscoped-ref", message: "one", pointer },
    ]);
    const sorted = sortDiagnostics(list);
    fc.assert(
      fc.property(fc.shuffledSubarray(list, { minLength: list.length }), (shuffled) => {
        expect(sortDiagnostics(shuffled)).toEqual(sorted);
      }),
      { seed: seedOf("compiler: one order of diagnostics"), numRuns: 200 },
    );
  });
});

describe("the check of a value against a JSON Schema", () => {
  const messages = (value: unknown, schema: unknown): string[] => checkShape({ kind: "known", value, pointer: "" }, schema).map((issue) => issue.message);

  it("refuses NaN and Infinity as a number", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(messages(value, { type: "number" })).toHaveLength(1);
      expect(messages(value, { type: "integer" })).toHaveLength(1);
    }
    expect(errors(check(call("client.add", { a: Number.NaN, b: 1 })))).toEqual([["input-schema", "/input/a"]]);
  });

  it("reads -0 as 0", () => {
    expect(messages(-0, { const: 0 })).toEqual([]);
    expect(messages(-0, { enum: [0, 1] })).toEqual([]);
  });

  it("does not examine the key __proto__ against a schema of the other keys", () => {
    const value = JSON.parse('{"__proto__": 5}') as unknown;
    expect(messages(value, { type: "object", additionalProperties: { type: "string" } })).toEqual([]);
  });

  it("stops at a recursive schema", () => {
    const schema = { definitions: { tree: { anyOf: [{ $ref: "#/definitions/tree" }, { type: "string" }] } }, $ref: "#/definitions/tree" };
    expect(messages("a", schema)).toEqual([]);
    expect(() => messages(5, schema)).not.toThrow();
  });
});
