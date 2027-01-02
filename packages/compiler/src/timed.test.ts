/**
 * The equivalence of the three runs of a program whose calls take time. A failure of a parallel task
 * with `failFast` stops its siblings: no run starts a call after the failure that the interpreter does not start.
 */

import { anySchema, defineProcedure, PURE_EFFECTS, type AnyProcedure } from "@procedures/client/browser";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { repairNames } from "../test/programs.js";
import { makeTimedHarness, timedProgramArbitrary } from "../test/timed.js";
import { call, ref } from "../test/golden-programs.js";

describe("the compiled program operates as the interpreter when its calls take time", { timeout: 60_000 }, () => {
  it("starts no call of a sibling after a failure with failFast", async () => {
    const { runAll } = makeTimedHarness();
    const tasks = [call("slow.fail", { ms: 5 }), call("slow.write", { ms: 1, value: call("slow.value", { ms: 30, value: 7 }) })];
    const runs = await runAll(call("client.parallel", { tasks, failFast: true }));
    expect(runs.interpreter.trace).toEqual(['0 slow.fail {"ms":5}', '0 slow.value {"ms":30,"value":7}']);
    expect(runs.closure).toEqual(runs.interpreter);
    expect(runs.text).toEqual(runs.interpreter);
  });

  it("lets a control-flow procedure in a task go on after a failure, and starts no call that waits for its result", async () => {
    const { runAll } = makeTimedHarness();
    const slowWrite = (ms: number) => call("slow.write", { ms, value: ms });
    const nested = call("client.parallel", { tasks: [slowWrite(10), slowWrite(11), slowWrite(12)], concurrency: 1 });
    const chain = call("client.chain", { steps: [slowWrite(2), call("client.tryCatch", { try: slowWrite(30), catch: slowWrite(31) }), slowWrite(4)] });
    const program = call("client.tryCatch", { try: call("client.parallel", { tasks: [nested, chain, call("slow.fail", { ms: 15 }), slowWrite(40), call("slow.write", { ms: 60, value: nested })], concurrency: 5, failFast: true }), catch: slowWrite(50) });
    const runs = await runAll(program);
    // The steps of the chain and the tasks of the nested call start after 15, and the call with ms 60 does not
    expect(runs.interpreter.trace).toContain('32 slow.write {"ms":4,"value":4}');
    expect(runs.interpreter.trace.filter((text) => text.includes('"ms":60'))).toEqual([]);
    expect(runs.closure).toEqual(runs.interpreter);
    expect(runs.text).toEqual(runs.interpreter);
  });

  it("starts each task at once without a concurrency, and gives the errors in the order of the tasks", async () => {
    const { runAll } = makeTimedHarness();
    const runs = await runAll(call("client.parallel", { tasks: [call("slow.fail", { ms: 30 }), call("slow.value", { ms: 20 }), call("slow.fail", { ms: 10 })] }));
    expect(runs.interpreter.trace.every((text) => text.startsWith("0 "))).toBe(true);
    expect(runs.interpreter.outcome).toMatchObject({ ok: true, value: { errors: [{ index: 0 }, { index: 2 }] } });
    expect(runs.closure).toEqual(runs.interpreter);
    expect(runs.text).toEqual(runs.interpreter);
  });

  it("gives a late task the values of its own iteration", async () => {
    const { runAll } = makeTimedHarness();
    const late = call("client.chain", { steps: [call("slow.value", { ms: 12, value: ref("item") }), call("slow.write", { ms: 1, value: { now: ref("item"), slow: ref("$last") } })] });
    const fn = call("client.tryCatch", { try: call("client.parallel", { tasks: [call("slow.fail", { ms: 5 }), late], failFast: true }), catch: "stopped" });
    const runs = await runAll(call("client.map", { items: ["A", "B", "C"], fn }));
    expect(runs.closure).toEqual(runs.text);
    expect(runs.closure).toEqual(runs.interpreter);
  });

  it("gives the error of the interpreter for a procedure that throws undefined", async () => {
    const thrower = defineProcedure({
      path: ["slow", "nothing"],
      input: anySchema,
      output: anySchema,
      metadata: { description: "The procedure that throws undefined", effects: PURE_EFFECTS },
      handler: async () => {
        throw undefined;
      },
    }) as AnyProcedure;
    const { runAll } = makeTimedHarness([thrower]);
    const nothing = call("slow.nothing", {});
    for (const program of [nothing, call("client.tryCatch", { try: nothing, catch: ref("error") }), call("client.parallel", { tasks: [nothing, 1] })]) {
      const runs = await runAll(program);
      expect(JSON.stringify(runs.interpreter)).toContain("The host failed the effect slow.nothing: undefined");
      expect(runs.closure).toEqual(runs.interpreter);
      expect(runs.text).toEqual(runs.interpreter);
    }
  });

  it("gives the same result and the same calls at the same times (property)", async () => {
    const { harness, runAll } = makeTimedHarness();
    await fc.assert(
      fc.asyncProperty(timedProgramArbitrary(3), async (raw) => {
        const runs = await runAll(repairNames(raw, harness.facts()));
        expect(runs.closure).toEqual(runs.interpreter);
        expect(runs.text).toEqual(runs.interpreter);
      }),
      { seed: seedOf("compiler: programs whose calls take time"), numRuns: 300 },
    );
  });
});
