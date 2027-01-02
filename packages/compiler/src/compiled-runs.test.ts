/**
 * The compiled code keeps the rules of a run: an abort has the outcome of the interpreter, and no run changes the next one.
 */

import { describe, expect, it } from "vitest";
import { PURE_EFFECTS, anySchema, defineProcedure, invokeProcedure, outputValue, type AnyProcedure, type ProcedureContext } from "@procedures/client/browser";
import { makeHarness } from "../test/harness.js";
import * as runtime from "./runtime.js";
import type { CompiledProgram, ProgramContext } from "./runtime.js";

const call = (path: string, input?: unknown) => ({ $proc: path.split("."), ...(input !== undefined ? { input } : {}) });

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (rt: unknown, ctx: ProgramContext, input: unknown) => Promise<unknown>;

/** The global `AbortController`: the types of this package have no platform. */
const { AbortController: Controller } = globalThis as unknown as {
  AbortController: new () => { readonly signal: NonNullable<ProcedureContext["signal"]>; abort(): void };
};

/** The two forms of a compiled program. */
async function forms(harness: ReturnType<typeof makeHarness>, program: unknown): Promise<Array<[string, CompiledProgram]>> {
  const { run, body } = await harness.compile(program);
  const text = new AsyncFunction("rt", "ctx", "input", body);
  return [
    ["closure", run],
    ["text", (ctx, input) => text(runtime, ctx, input)],
  ];
}

describe("an abort of the run", () => {
  /** A harness whose procedure t.stop aborts the run. */
  const stopping = () => {
    const controller = new Controller();
    const stop = defineProcedure({
      path: ["t", "stop"],
      input: anySchema,
      output: anySchema,
      metadata: { effects: PURE_EFFECTS },
      handler: async () => {
        controller.abort();
        return 1;
      },
    }) as AnyProcedure;
    return { harness: makeHarness([stop]), signal: controller.signal };
  };
  const programs: Array<[string, unknown]> = [
    ["client.tryCatch", call("client.tryCatch", { try: call("t.stop", {}), catch: "caught" })],
    ["client.parallel", call("client.parallel", { tasks: [call("t.stop", {}), call("t.num", { value: 1 })], concurrency: 1 })],
    ["client.chain in client.tryCatch", call("client.tryCatch", { try: call("client.chain", { steps: [call("t.stop", {}), call("t.num", { value: 1 })] }), catch: 0 })],
  ];

  it.each(programs)("gives %s the outcome that the interpreter gives", async (_name, program) => {
    const outcomes: unknown[] = [];
    for (const form of [0, 1]) {
      const { harness, signal } = stopping();
      const run = (await forms(harness, program))[form]![1];
      const client = {
        call: async (path: string[], input: unknown) => outputValue(await invokeProcedure(harness.registry.get(path)!, input, { registry: harness.registry, signal })),
      } as unknown as ProgramContext["client"];
      outcomes.push(await run({ client }));
      expect(harness.trace).toEqual([]);
    }
    const { harness, signal } = stopping();
    const { $proc, input } = program as { $proc: string[]; input: unknown };
    const interpreted = await outputValue(await invokeProcedure(harness.registry.get($proc)!, input, { registry: harness.registry, signal }));
    expect(outcomes).toEqual([interpreted, interpreted]);
  });
});

describe("the literals of a compiled program", () => {
  const grow = defineProcedure({
    path: ["t", "grow"],
    input: anySchema,
    output: anySchema,
    metadata: { effects: PURE_EFFECTS },
    handler: async (input: { list: unknown[] }) => {
      input.list.push("more");
      return input.list.length;
    },
  }) as AnyProcedure;

  it("do not keep the change that a procedure makes in its input", async () => {
    const harness = makeHarness([grow]);
    const program = call("t.grow", { list: [1], ["__proto__"]: { kept: true } });
    for (const [name, run] of await forms(harness, program)) {
      expect((await harness.runCompiled(run)).outcome, name).toEqual({ ok: true, value: 2 });
      expect((await harness.runCompiled(run)).outcome, name).toEqual({ ok: true, value: 2 });
    }
    expect(program.input).toMatchObject({ list: [1] });
  });

  it("keep a cycle, a deep value and an object that is not plain data", async () => {
    const harness = makeHarness();
    const cyclic: Record<string, unknown> = { at: new Date(0) };
    cyclic["self"] = cyclic;
    let deep: unknown = 1;
    for (let level = 0; level < 20_000; level++) deep = [deep];
    cyclic["deep"] = deep;
    const { run } = await harness.compile(call("t.num", { value: { $literal: cyclic } }));
    const calls: unknown[] = [];
    const client = { call: async (_path: string[], input: unknown) => calls.push(input) } as unknown as ProgramContext["client"];
    await run({ client });
    const value = (calls[0] as { value: Record<string, unknown> }).value;
    expect(value === cyclic).toBe(false);
    expect(value["self"] === value).toBe(true);
    expect(value["at"] === cyclic["at"]).toBe(true);
  });
});

describe("the names of a long chain", () => {
  /** A chain with `count` named steps. Each step after the first one gets a raw input, which reads the name of the step before. */
  const chainOf = (count: number): unknown =>
    call("client.chain", {
      steps: Array.from({ length: count }, (_, index) =>
        index === 0
          ? { ...call("t.num", { value: 1 }), $name: "step0" }
          : { ...call("client.eval", { procedure: ["t", "num"], input: { value: { $ref: `step${index - 1}.value` } } }), $name: `step${index}` },
      ),
    });

  it("grow the source text in proportion to the steps, and keep the result of the interpreter", async () => {
    const harness = makeHarness();
    const lengthOf = async (count: number): Promise<number> => (await harness.compile(chainOf(count))).body.length;
    expect((await lengthOf(200)) / (await lengthOf(100))).toBeLessThan(2.5);
    const program = chainOf(20);
    const expected = await harness.interpret(program);
    expect(expected.outcome).toMatchObject({ ok: true });
    for (const [name, run] of await forms(harness, program)) expect(await harness.runCompiled(run), name).toEqual(expected);
  });

  it("show the nearest ten names and the count of the others in a message", async () => {
    const harness = makeHarness();
    const steps = [...Array.from({ length: 30 }, (_, index) => ({ ...call("t.num", { value: 1 }), $name: `step${index}` })), call("t.num", { value: { $ref: "nope" } })];
    const { diagnostics } = await harness.compile(call("client.chain", { steps }));
    const text = diagnostics.find((diagnostic) => diagnostic.code === "unknown-name")?.message ?? "";
    expect(text).toMatch(/and 21 more\./);
    expect(text).toContain("step29");
    expect(text).not.toContain("step10");
  });
});
