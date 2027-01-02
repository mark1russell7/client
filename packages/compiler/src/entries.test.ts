/**
 * The names of the entries: the entry `./passes` has each pass and helper, the root entry keeps the old names, and
 * the runtime of a compiled program uses the rules of the client.
 */

import { describe, expect, expectTypeOf, it } from "vitest";
import { conditionTruth, getPath, listItems, unknownNameError } from "@procedures/client/browser";
import * as root from "./index.js";
import * as passes from "./passes.js";
import * as runtime from "./runtime.js";
import type { CheckPassOptions, ClosureOptions, ExportsProcedure, ExportProcedure, FoldResult, MustEffectSets, MustEffects, ProgramCheckInterceptorOptions, ProgramCheckOptions } from "./index.js";

describe("the entry ./passes", () => {
  it("has each pass and helper, and the root entry gives the same function under each name that it keeps", () => {
    const names = Object.keys(passes);
    expect(names).toEqual(expect.arrayContaining(["normalize", "resolveScopes", "inferEffects", "checkCalls", "foldProgram", "emitText", "printIR", "walk", "childrenOf", "registryFacts"]));
    const shared = names.filter((name) => name in root);
    expect(shared.filter((name) => (root as Record<string, unknown>)[name] !== (passes as Record<string, unknown>)[name])).toEqual([]);
    // The helpers stay in the root entry until the MINOR version that removes them
    expect(shared).toEqual(expect.arrayContaining(["childPointer", "hasErrors", "sortDiagnostics", "toEffects", "bindScopes", "MAX_REF_DEPTH"]));
  });
});

describe("the types of the root entry", () => {
  it("name the options of the public functions, and keep the old names as aliases", () => {
    expectTypeOf<NonNullable<Parameters<typeof root.checkCalls>[3]>>().toEqualTypeOf<CheckPassOptions>();
    expectTypeOf<Parameters<typeof root.compileClosure>[1]>().toEqualTypeOf<ClosureOptions>();
    expectTypeOf<ReturnType<typeof root.foldProgram>>().toEqualTypeOf<Promise<FoldResult>>();
    expectTypeOf<Parameters<typeof root.programCheckInterceptor>[0]>().toEqualTypeOf<ProgramCheckInterceptorOptions>();
    expectTypeOf<ProgramCheckOptions>().toEqualTypeOf<ProgramCheckInterceptorOptions>();
    expectTypeOf<ExportProcedure>().toEqualTypeOf<ExportsProcedure>();
    expectTypeOf<MustEffects["reads"]>().toEqualTypeOf<string[]>();
    expectTypeOf<MustEffectSets["reads"]>().toEqualTypeOf<ReadonlySet<string>>();
  });
});

describe("the runtime of a compiled program", () => {
  it("uses the rules of the client, not a copy", () => {
    expect(runtime.get).toBe(getPath);
    expect(runtime.truthy).toBe(conditionTruth);
    expect(runtime.items).toBe(listItems);
    expect(() => runtime.unknownName("a.b")).toThrow(unknownNameError("a.b").message);
  });
});
