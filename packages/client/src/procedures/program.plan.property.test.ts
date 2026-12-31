/**
 * The fill plans of `program.ts` against the kernel.
 *
 * A value that holds only references and literals has a fill plan, and no run of the kernel. The public
 * documents (`desugarInput()`) have no plan, so `runDocument()` of them is the oracle: the kernel gives each
 * value. Both paths must give the same value or the same error, the same calls in the same order, and the
 * same objects of the input and of the scope.
 *
 * `FC_RUNS` sets the number of runs (default 500).
 */

import { inspect, isDeepStrictEqual } from "node:util";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { desugarControlValue, desugarInput, hydrateInput, runControl, runDocument, type ProgramDocument } from "./program.js";
import { createRefScope, isControlFlowPath, type RefExecutor, type RefScope } from "./ref.js";

const params = { numRuns: Number(process.env["FC_RUNS"] ?? 500) };
const SHOW = { depth: 12 };

interface Outcome {
  readonly value?: unknown;
  readonly error?: unknown;
  readonly calls: readonly unknown[];
}

/** An executor that gives a new object for each call, and an error for the path `fail`. */
async function outcomeOf(run: (executor: RefExecutor) => Promise<unknown>): Promise<Outcome> {
  const calls: unknown[] = [];
  const executor = (async (path: readonly string[], input: unknown) => {
    calls.push({ path: [...path], input });
    if (path[0] === "fail") throw new RangeError("the call failed");
    return { of: path[0], input, list: [1, { deep: true }] };
  }) as unknown as RefExecutor;
  try {
    return { value: await run(executor), calls };
  } catch (error) {
    return { error, calls };
  }
}

const kernelRun = (input: unknown, scope: RefScope, parallel: boolean) => (executor: RefExecutor) => {
  const doc = desugarInput(input, { scoped: true });
  return doc === undefined ? Promise.resolve(input) : runDocument(doc, { executor, scope, parallel });
};

/** This function gives each object of the values, also below an own key `__proto__`. */
function objectsOf(...values: readonly unknown[]): Set<unknown> {
  const seen = new Set<unknown>();
  const stack = [...values];
  while (stack.length > 0) {
    const value = stack.pop();
    if (value === null || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    stack.push(...Reflect.ownKeys(value).map((key) => Object.getOwnPropertyDescriptor(value, key)?.value as unknown));
  }
  return seen;
}

/** This function gives the places where one value has an object of `known` and the other value has another object. */
function otherObjects(left: unknown, right: unknown, known: ReadonlySet<unknown>, place = ""): string[] {
  if (left === null || right === null || typeof left !== "object" || typeof right !== "object") return [];
  if (left === right) return [];
  if (known.has(left) || known.has(right)) return [place];
  return Reflect.ownKeys(left).flatMap((key) =>
    otherObjects(Object.getOwnPropertyDescriptor(left, key)?.value, Object.getOwnPropertyDescriptor(right, key)?.value, known, `${place}/${String(key)}`),
  );
}

/** An object whose key `__proto__` is an own property, as `JSON.parse` makes it. */
const own = (entries: ReadonlyArray<readonly [string, unknown]>): Record<string, unknown> => {
  const made: Record<string, unknown> = {};
  for (const [key, value] of entries) Object.defineProperty(made, key, { value, enumerable: true, writable: true, configurable: true });
  return made;
};

const KEY = fc.constantFrom("a", "b", "x", "type", "value", "__proto__", "constructor", "~/");
/** The names of the scope, one name that no scope has, and paths that reach nothing. */
const REFERENCE = fc
  .constantFrom("$last", "$last.a", "$last.missing", "$last.list.1.deep", "one", "one.a", "one.a.b.c", "none", "none.a", "empty", "empty.a", "one.constructor", "one.__proto__")
  .map(($ref) => ({ $ref }));
const LEAF = fc.oneof(
  fc.constantFrom<unknown>(null, undefined, 0, "", "text", true, [], {}),
  fc.constant(null).map(() => new Date(0)),
  fc.constant(null).map(() => new Map([["k", { $ref: "one" }]])),
  // Data with the shape of a document of the kernel
  fc.constant(null).map(() => ({ type: "ref", value: ["none"] })),
);
const treeOf = (withCalls: boolean): fc.Arbitrary<unknown> =>
  fc.letrec<{ value: unknown }>((tie) => ({
    value: fc.oneof(
      { depthSize: "small", withCrossShrink: true },
      { weight: 3, arbitrary: LEAF },
      { weight: 5, arbitrary: REFERENCE },
      { weight: 1, arbitrary: tie("value").map(($literal) => ({ $literal })) },
      { weight: 3, arbitrary: fc.array(tie("value"), { maxLength: 4 }) },
      { weight: 3, arbitrary: fc.uniqueArray(fc.tuple(KEY, tie("value")), { maxLength: 4, selector: ([key]) => key }).map(own) },
      ...(withCalls
        ? [
            {
              weight: 3,
              arbitrary: fc
                .record({ name: fc.constantFrom("echo", "echo", "echo", "fail"), input: tie("value"), when: fc.constantFrom(undefined, undefined, undefined, "$never", "$parent") })
                .map(({ name, input, when }) => ({ $proc: [name], input, ...(when === undefined ? {} : { $when: when }) })),
            },
          ]
        : []),
    ),
  })).value;

const SCOPE = fc.constant(null).map(() => {
  const scope = createRefScope();
  scope.outputs.set("one", { a: { b: [1, 2] }, list: [{}] });
  scope.outputs.set("empty", null);
  scope.last = { a: new Date(1), list: [0, { deep: { x: 1 } }] };
  return scope;
});

describe("a fill plan gives what the kernel gives", () => {
  /** This function compares the two runs of a case. It gives true for a value, and false for an error. */
  const compare = async (known: ReadonlySet<unknown>, plans: (executor: RefExecutor) => Promise<unknown>, oracle: (executor: RefExecutor) => Promise<unknown>): Promise<boolean> => {
    const direct = await outcomeOf(plans);
    const kernel = await outcomeOf(oracle);
    // `toStrictEqual` reads an own key `constructor` as the class of the object, so it cannot compare these values
    if (!isDeepStrictEqual(direct, kernel)) expect.fail(`${inspect(direct, SHOW)} is not ${inspect(kernel, SHOW)}`);
    expect((direct.error as Error | undefined)?.constructor).toBe((kernel.error as Error | undefined)?.constructor);
    expect(otherObjects(direct.value, kernel.value, known)).toEqual([]);
    return !("error" in direct);
  };

  it.each([
    ["with references and literals only", false],
    ["with calls", true],
  ])("for a value %s", async (_name, withCalls) => {
    let values = 0;
    let errors = 0;
    await fc.assert(
      fc.asyncProperty(treeOf(withCalls), SCOPE, fc.boolean(), async (input, scope, parallel) => {
        const known = objectsOf(input, scope.last, ...scope.outputs.values());
        if (await compare(known, (executor) => hydrateInput(input, executor, { scope, parallel }), kernelRun(input, scope, parallel))) values++;
        else errors++;
      }),
      params,
    );
    // The property says something only if both ends come often
    expect(values).toBeGreaterThan(params.numRuns / 10);
    expect(errors).toBeGreaterThan(params.numRuns / 20);
  });

  /** The control flow reads the failure of an operand, so an error of a plan must be a failure of its call, and not the end of the run. */
  const controls: Readonly<Record<string, (operand: unknown, other: unknown) => Record<string, unknown>>> = {
    tryCatch: (operand, other) => ({ try: operand, catch: { $proc: ["echo"], input: [{ $ref: "error" }, other] } }),
    parallel: (operand, other) => ({ tasks: [operand, { $proc: ["echo"], input: other }] }),
    chain: (operand, other) => ({ steps: [{ $proc: ["echo"], input: other }, operand] }),
  };

  it.each(Object.entries(controls))("for the operands of client.%s", async (name, inputOf) => {
    let failed = 0;
    await fc.assert(
      fc.asyncProperty(treeOf(true), treeOf(true), SCOPE, async (operand, other, scope) => {
        const input = inputOf({ $proc: ["echo"], input: operand }, other);
        const options = { rawInput: isControlFlowPath, scoped: true };
        const document = { type: ["client", name], value: desugarControlValue(name, input, options), own: { eval: `program.${name}` } };
        const known = objectsOf(input, scope.last, ...scope.outputs.values());
        if (!(await compare(known, (executor) => runControl(name, input, { executor, scope }), (executor) => runDocument(document as ProgramDocument, { executor, scope })))) failed++;
      }),
      params,
    );
    if (name === "chain") expect(failed).toBeGreaterThan(params.numRuns / 20);
  });

  it("lets client.tryCatch catch a name that no scope has, in the input of a call", async () => {
    const input = { try: { $proc: ["echo"], input: { a: { $ref: "none" } } }, catch: { $proc: ["echo"], input: "caught" } };
    const { error, calls } = await outcomeOf((executor) => runControl("tryCatch", input, { executor, scope: createRefScope() }));
    expect(error).toBeUndefined();
    expect(calls).toEqual([{ path: ["echo"], input: "caught" }]);
  });

  it("leaves the input unchanged, and gives a new container for each run", async () => {
    const shared = { text: "same" };
    const input = Object.freeze({ list: Object.freeze([Object.freeze({ $ref: "one" }), shared]), shared });
    const scope = createRefScope();
    scope.outputs.set("one", 1);
    const never = (async () => undefined) as unknown as RefExecutor;
    const first = (await hydrateInput(input as unknown, never, { scope })) as { list: unknown[]; shared: unknown };
    const second = (await hydrateInput(input as unknown, never, { scope })) as typeof first;
    expect(first).toEqual({ list: [1, shared], shared });
    expect(first.shared).toBe(shared);
    expect(first.list[1]).toBe(shared);
    expect(second.list).not.toBe(first.list);
  });

  it("gives each item of a map its own input, because the calls of `fn` use one plan", async () => {
    const inputs: unknown[] = [];
    const keep = (async (_path: readonly string[], input: unknown) => inputs.push(input)) as unknown as RefExecutor;
    await runControl("map", { items: ["x", "y", "z"], fn: { $proc: ["keep"], input: { at: { $ref: "item" }, list: [{ $ref: "index" }] } } }, { executor: keep });
    expect(inputs).toEqual([
      { at: "x", list: [0] },
      { at: "y", list: [1] },
      { at: "z", list: [2] },
    ]);
  });
});
