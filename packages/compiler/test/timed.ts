/**
 * Programs whose calls take time, on a virtual clock. Each call waits for a time of its own, and the
 * record of a call has the virtual time of its start. So two runs of a program can be compared also
 * when parallel tasks stop at a failure, and no run depends on the load of the machine.
 */

import { anySchema, defineProcedure, PURE_EFFECTS, type AnyProcedure } from "@procedures/client/browser";
import fc from "fast-check";
import { makeHarness, stable, type Harness, type RunRecord } from "./harness.js";

/** A clock that goes to the next wake time when no more work of the current time remains. */
export class VirtualClock {
  now = 0;
  #sleepers: Array<{ readonly at: number; readonly wake: () => void }> = [];
  #pump: Promise<void> | undefined;

  sleep(ms: number): Promise<void> {
    return new Promise((wake) => {
      this.#sleepers.push({ at: this.now + ms, wake });
      this.#pump ??= this.#run();
    });
  }

  /** This function waits until no call sleeps, and then it puts the time back to 0. */
  async idle(): Promise<void> {
    while (this.#pump) await this.#pump;
    this.now = 0;
  }

  async #run(): Promise<void> {
    while (this.#sleepers.length > 0) {
      // Each promise of the current time ends before the next macrotask
      await new Promise<void>((resolve) => setImmediate(resolve));
      this.#sleepers.sort((a, b) => a.at - b.at);
      const next = this.#sleepers.shift()!;
      this.now = next.at;
      next.wake();
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    this.#pump = undefined;
  }
}

/** The runs of a program on a virtual clock: the interpreter, the closure code and the source text. */
export interface TimedHarness {
  readonly harness: Harness;
  /** The three runs of a program. Each record has the calls that started, also after the result, with their times. */
  runAll(program: unknown): Promise<{ readonly interpreter: RunRecord; readonly closure: RunRecord; readonly text: RunRecord }>;
}

/** This function makes a harness with `slow.value`, `slow.fail` and `slow.write`. Each one waits for `ms` of virtual time. */
export function makeTimedHarness(more: readonly AnyProcedure[] = []): TimedHarness {
  const clock = new VirtualClock();
  const calls: string[] = [];
  const slow = (name: string, end: (input: Record<string, unknown>) => unknown): AnyProcedure =>
    defineProcedure({
      path: ["slow", name],
      input: anySchema,
      output: anySchema,
      metadata: { description: `The slow procedure ${name}`, effects: PURE_EFFECTS },
      handler: async (input: Record<string, unknown>) => {
        calls.push(`${clock.now} slow.${name} ${stable(input)}`);
        await clock.sleep(Number(input["ms"]));
        return end(input);
      },
    }) as AnyProcedure;
  const harness = makeHarness([
    ...more,
    slow("value", (input) => input["value"] ?? null),
    slow("write", (input) => ({ written: input["value"] ?? null })),
    slow("fail", (input) => {
      throw new Error(`failed after ${String(input["ms"])}`);
    }),
  ]);
  const timed = async (run: () => Promise<RunRecord>): Promise<RunRecord> => {
    await clock.idle();
    calls.length = 0;
    const { outcome } = await run();
    // A task can go on after a sibling failed: wait for it, so its calls are in the record
    await clock.idle();
    return { outcome, trace: [...calls].sort() };
  };
  return {
    harness,
    runAll: async (program) => {
      const compiled = await harness.compile(program);
      return {
        interpreter: await timed(() => harness.interpret(program)),
        closure: await timed(() => harness.runCompiled(compiled.run)),
        text: await timed(() => harness.runText(compiled.body)),
      };
    },
  };
}

type Arb<T = unknown> = fc.Arbitrary<T>;

/** The arbitrary of a program of slow calls: chains, maps, reduces, `tryCatch` and parallel tasks with `failFast` and a concurrency. */
export function timedProgramArbitrary(depth: number): Arb<Record<string, unknown>> {
  const call = (name: string, input: Record<string, unknown>): Record<string, unknown> => ({ $proc: name.split("."), input });
  // A wide range of times: two calls do not end at the same time, so the order of two tasks is always known
  const ms = fc.integer({ min: 1, max: 1_000_000 });
  const ref = fc.constantFrom("$last", "item", "index", "acc").map(($ref) => ({ $ref }));
  const at = (level: number): Arb<Record<string, unknown>> => {
    const value: Arb = level <= 0 ? fc.oneof(fc.integer({ min: 0, max: 5 }), ref) : fc.oneof({ arbitrary: fc.integer({ min: 0, max: 5 }), weight: 1 }, { arbitrary: ref, weight: 3 }, { arbitrary: at(level - 1), weight: 3 });
    const simple = [
      { weight: 3, arbitrary: fc.record({ ms, value }).map((input) => call("slow.write", input)) },
      { weight: 2, arbitrary: fc.record({ ms, value }).map((input) => call("slow.value", input)) },
      { weight: 2, arbitrary: ms.map((time) => call("slow.fail", { ms: time })) },
    ];
    if (level <= 0) return fc.oneof(...simple);
    const inner = at(level - 1);
    const items = fc.array(fc.integer({ min: 10, max: 15 }), { minLength: 1, maxLength: 3 });
    return fc.oneof(
      ...simple,
      { weight: 3, arbitrary: fc.array(inner, { minLength: 1, maxLength: 3 }).map((steps) => call("client.chain", { steps })) },
      {
        weight: 5,
        arbitrary: fc
          .tuple(fc.array(inner, { minLength: 2, maxLength: 4 }), fc.constantFrom(true, true, false), fc.constantFrom(undefined, 1, 2, 3))
          .map(([tasks, failFast, concurrency]) => call("client.parallel", { tasks, failFast, ...(concurrency === undefined ? {} : { concurrency }) })),
      },
      { weight: 3, arbitrary: fc.tuple(inner, inner).map(([tried, caught]) => call("client.tryCatch", { try: tried, catch: caught })) },
      { weight: 2, arbitrary: fc.tuple(fc.oneof(fc.boolean(), inner), inner, inner).map(([condition, yes, no]) => call("client.conditional", { condition, then: yes, else: no })) },
      { weight: 2, arbitrary: fc.tuple(fc.constantFrom("client.and", "client.or"), fc.array(inner, { minLength: 1, maxLength: 3 })).map(([name, values]) => call(name, { values })) },
      { weight: 2, arbitrary: fc.tuple(items, inner).map(([list, fn]) => call("client.map", { items: list, fn })) },
      { weight: 1, arbitrary: fc.tuple(items, inner).map(([list, fn]) => call("client.reduce", { items: list, initial: 0, fn })) },
    );
  };
  return at(depth);
}
