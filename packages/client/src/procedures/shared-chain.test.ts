/**
 * The shared plan of `client.chain`: the kernel compiles one document for all the chains whose steps are calls. The plan
 * holds no data of a caller, thus two runs never share a value.
 */
import * as kernel from "@mark1russell7/coeval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { allCoreProcedures } from "./core/index.js";
import { defineProcedure } from "./define.js";
import { outputSchema } from "./core/schemas.js";
import { InvocationError, invokePath, outputValue, type InvokeOptions } from "./invoke.js";
import { withScope, type ProcedureRefJson, type RefScope } from "./ref.js";
import { desugarControlValue, runDocument, scopeOfNames, type ProgramDocument } from "./program.js";
import { ProcedureRegistry } from "./registry.js";

/** The documents that the plan cache of coeval got, in the order of the calls. */
const cached = vi.hoisted(() => [] as unknown[]);

vi.mock("@mark1russell7/coeval", async (importOriginal) => {
  const original = await importOriginal<typeof import("@mark1russell7/coeval")>();
  const planner: typeof original.planner = (machine, options) => {
    const plans = original.planner(machine, options);
    return (doc) => {
      cached.push(doc);
      return plans(doc);
    };
  };
  return { ...original, planner, prepare: vi.fn(original.prepare) };
});

const registry = new ProcedureRegistry();
for (const procedure of allCoreProcedures) registry.register(procedure);
registry.register(
  defineProcedure({
    path: ["test", "fail"],
    input: outputSchema<{ message: string }>(),
    output: outputSchema<unknown>(),
    handler: (input: { message: string }) => {
      throw new InvocationError("FORBIDDEN", input.message, ["test", "fail"]);
    },
  }),
);
registry.register(defineProcedure({ path: ["test", "later"], input: outputSchema<unknown>(), output: outputSchema<unknown>(), handler: async (input: unknown) => new Promise((resolve) => setTimeout(resolve, 1, input)) }));

const call = (path: string, input?: unknown, more: Partial<ProcedureRefJson> = {}): ProcedureRefJson => ({ $proc: path.split("."), ...(input === undefined ? {} : { input }), ...more }) as ProcedureRefJson;
const same = (value: unknown, more?: Partial<ProcedureRefJson>): ProcedureRefJson => call("client.identity", { value }, more);
const last = { $ref: "$last" };

/** This function runs one chain, with the names of `scope`. */
async function chain(input: Record<string, unknown>, scope?: RefScope, options: InvokeOptions = {}): Promise<{ results: unknown[]; final: unknown }> {
  const output = await invokePath(["client", "chain"], scope ? withScope(input, scope) : input, { registry, ...options });
  return (await outputValue(output)) as { results: unknown[]; final: unknown };
}

beforeEach(() => {
  cached.length = 0;
  vi.mocked(kernel.prepare).mockClear();
});

describe("the shared plan of client.chain", () => {
  it("compiles one document for all the chains of calls, and the document holds no data of a caller", async () => {
    expect((await chain({ steps: [same("secret-a")] })).final).toBe("secret-a");
    expect((await chain({ steps: [same(1), call("client.add", { a: last, b: 2 }), call("client.add", { a: last, b: 3 })] })).final).toBe(6);
    expect((await chain({ steps: Array.from({ length: 50 }, (_, index) => same(index)) })).results).toHaveLength(50);
    expect(cached).toHaveLength(3);
    expect(new Set(cached).size).toBe(1);
    expect(kernel.prepare).not.toHaveBeenCalled();
    expect(cached[0]).toEqual({ type: ["client", "chain"], value: { steps: [{ type: ["procs", "step"], value: null }] }, own: { eval: "program.chain" } });
  });

  it("gives two chains with the same text and a different scope each its own result", async () => {
    const text = JSON.stringify({ steps: [same({ $ref: "user" }, { $name: "copy" }), same({ who: { $ref: "copy" } })] });
    const run = (user: string) => chain(JSON.parse(text) as Record<string, unknown>, scopeOfNames({ user }));
    const [one, two] = await Promise.all([run("one"), run("two")]);
    expect(one.results).toEqual(["one", { who: "one" }]);
    expect(two.results).toEqual(["two", { who: "two" }]);
    expect(new Set(cached).size).toBe(1);
    // The same object as an input two times, too
    const input = JSON.parse(text) as Record<string, unknown>;
    expect((await chain(input, scopeOfNames({ user: "three" }))).final).toEqual({ who: "three" });
    expect((await chain(input, scopeOfNames({ user: "four" }))).final).toEqual({ who: "four" });
  });

  it("keeps the runs apart when they wait at the same time", async () => {
    const run = (id: number) => chain({ steps: Array.from({ length: 5 }, (_, step) => call("test.later", { id, step, before: step === 0 ? null : { $ref: "$last.id" } })) });
    const runs = await Promise.all(Array.from({ length: 20 }, (_, id) => run(id)));
    runs.forEach(({ results }, id) => expect(results).toEqual(Array.from({ length: 5 }, (_, step) => ({ id, step, before: step === 0 ? null : id }))));
  });

  it("runs a chain in a chain, with the names of the outer chain", async () => {
    const inner = call("client.chain", { steps: [same({ $ref: "outer" }), call("client.add", { a: last, b: { $ref: "outer" } })] });
    expect((await chain({ steps: [same(5, { $name: "outer" }), inner, same({ $ref: "$last.final" })] })).final).toBe(10);
    expect(new Set(cached).size).toBe(1);
  });

  it("gives the error of a step and stops there", async () => {
    await expect(chain({ steps: [same(1), call("test.fail", { message: "no" }), same(2)] })).rejects.toMatchObject({ code: "FORBIDDEN", message: "no" });
    await expect(chain({ steps: [same({ $ref: "nobody" })] })).rejects.toThrow(/nobody/);
  });

  it("gives the result of an empty chain and of a chain with passThrough", async () => {
    expect(await chain({ steps: [] })).toEqual({ results: [], final: undefined });
    expect((await chain({ steps: [same(7), call("test.later")], passThrough: true })).final).toBe(7);
  });

  it("does not run a chain with an array of calls as a step: the array is a chain of its own", async () => {
    const array = [call("client.add", { a: 1, b: 2 }), call("client.add", { a: last, b: 3 })];
    expect(await chain({ steps: [array] })).toEqual({ results: [{ results: [3, 6], final: 6 }], final: { results: [3, 6], final: 6 } });
    expect((await chain({ steps: [same(1), array, call("client.add", { a: { $ref: "$last.final" }, b: 4 })] })).final).toBe(10);
    expect(cached.length).toBeLessThanOrEqual(2);
  });

  it("does not run a chain document without its input: the plan reads the steps from the input", async () => {
    const value = desugarControlValue("chain", { steps: [call("a.b"), call("c.d", undefined)] }, { scoped: true });
    const paths: string[] = [];
    await runDocument({ type: ["client", "chain"], value, own: { eval: "program.chain" } } as ProgramDocument, { executor: async (path) => void paths.push(path.join(".")) as never });
    expect(paths).toEqual(["a.b", "c.d"]);
    expect(cached).toEqual([]);
  });

  it("does not run the chains with other operands: a value step, a nested call and an initial input", async () => {
    expect((await chain({ steps: [{ plain: 1 }, same(last)] })).results).toEqual([{ plain: 1 }, { plain: 1 }]);
    expect((await chain({ steps: [same(same("inner"))] })).final).toBe("inner");
    expect((await chain({ steps: [call("test.later")], passThrough: true, initialInput: { from: "initial" } })).final).toEqual({ from: "initial" });
    expect(cached).toEqual([]);
    expect(kernel.prepare).toHaveBeenCalledTimes(3);
  });
});
