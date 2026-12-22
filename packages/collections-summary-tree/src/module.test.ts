/**
 * The tests of `@procedures/collections-summary-tree`. A tree is a handle in the scope of the caller.
 * Its summary comes from sub-programs that call the procedures of `@procedures/rational`, so each
 * summary is an exact fraction. Each procedure gives the value of the function of the home on the
 * same leaves. The property test runs random sequences of changes on the two. The seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/collections/summary-tree";
import { createRegistry, HandleScope, invokePath, isHandleRef, outputValue, tracingInterceptor, type HandleRef } from "@procedures/client";
import { rationalModule } from "@procedures/rational";
import { collectionsSummaryTreeManifest, collectionsSummaryTreeModule } from "./module.js";

const KIND = "@mark1russell7/collections#SummaryTreeRecord";
const registry = createRegistry(collectionsSummaryTreeModule, rationalModule);
const call = async <T>(handles: HandleScope, name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["collections", "summaryTree", name], input, { registry, handles }), ["collections", "summaryTree", name])) as T;

/** One call of a procedure of `@procedures/rational`, as data. */
const rational = (name: string, input: Record<string, unknown>) => ({ $proc: ["rational", name], input });
/** A sub-program: the package calls it, so it is data until then. */
const program = (body: Record<string, unknown>) => ({ ...body, $when: "$never" });
/** An exact rational of an integer, in the JSON form of `@procedures/rational`. */
const exact = (value: number) => ({ n: String(value), d: "1" });

/** The spec of a tree of numbers whose summary is the exact sum: each function is a sub-program. */
const SUM = {
  monoid: { empty: exact(0), combine: program(rational("add", { a: { $ref: "left" }, b: { $ref: "right" } })) },
  measure: program(rational("fromNumber", { value: { $ref: "leaf" } })),
};
/** The same spec as plain functions, for the home. */
const HOME_SUM: home.SummarySpec<number, number> = { monoid: { empty: 0, combine: (left, right) => left + right }, measure: (leaf) => leaf };

/**
 * The predicate "the prefix is at least the target" as a sub-program. `rational.sign` gives -1, 0 or 1
 * for target - prefix. Then floor((sign + 1) / 2) is 0 exactly when the prefix is at least the target.
 */
const atLeast = (target: number) => {
  const sign = rational("fromNumber", { value: rational("sign", { a: rational("sub", { a: exact(target), b: { $ref: "prefix" } }) }) });
  const half = rational("div", { a: rational("add", { a: sign, b: exact(1) }), b: exact(2) });
  return program(rational("equals", { a: rational("floor", { a: half }), b: exact(0) }));
};

/** A tree of the leaves: a handle in the scope, and the same tree of the home. */
async function both(handles: HandleScope, leaves: readonly number[]): Promise<{ readonly ref: HandleRef; readonly tree: home.SummaryTreeRecord<number, number> }> {
  return { ref: await call<HandleRef>(handles, "of", { spec: SUM, leaves }), tree: home.of(HOME_SUM, leaves) };
}

/** The checks of a handle against the tree of the home: the leaves, the size, the height and the summary. */
async function expectSame(handles: HandleScope, ref: HandleRef, tree: home.SummaryTreeRecord<number, number>): Promise<void> {
  expect(await call(handles, "toArray", { tree: ref })).toEqual(home.toArray(tree));
  expect(await call(handles, "leaves", { tree: ref })).toEqual([...home.leaves(tree)]);
  expect(await call(handles, "size", { tree: ref })).toBe(home.size(tree));
  expect(await call(handles, "isEmpty", { tree: ref })).toBe(home.isEmpty(tree));
  expect(await call(handles, "height", { tree: ref })).toBe(home.height(tree));
  expect(await call(handles, "summary", { tree: ref })).toEqual(exact(home.summary(tree)));
}

/** The number of runs of the property. */
const RUNS = 60;

describe("@procedures/collections-summary-tree", () => {
  it("keeps a tree in the scope of the caller, and gives the same values as the home", async () => {
    const handles = new HandleScope();
    const { ref, tree } = await both(handles, [3, 1, 4, 1, 5, 9, 2, 6]);
    expect(isHandleRef(ref)).toBe(true);
    expect(handles.list()).toMatchObject([{ handle: ref.handle, kind: KIND }]);
    await expectSame(handles, ref, tree);
    expect(await call(handles, "summary", { tree: ref })).toEqual(exact(31));
    expect(await call(handles, "at", { tree: ref, index: 2 })).toBe(4);
    expect(await call(handles, "at", { tree: ref, index: -1 })).toBe(6);
    expect(await call(handles, "at", { tree: ref, index: 99 })).toBeNull();
    expect(await call(handles, "summaryOf", { tree: ref, start: 2, end: 5 })).toEqual(exact(home.summaryOf(tree, 2, 5)));
    // An empty tree has the summary of monoid.empty
    const empty = await both(handles, []);
    await expectSame(handles, empty.ref, empty.tree);
  });

  it("gives each change as a new handle, and keeps the tree of the first handle", async () => {
    const handles = new HandleScope();
    const { ref, tree } = await both(handles, [3, 1, 4, 1, 5]);
    const changes: Array<[string, Record<string, unknown>, home.SummaryTreeRecord<number, number>]> = [
      ["append", { leaves: [7, 8] }, home.append(tree, 7, 8)],
      ["prepend", { leaves: [0] }, home.prepend(tree, 0)],
      ["insert", { index: 2, inserted: [10, 11] }, home.insert(tree, 2, [10, 11])],
      ["remove", { start: 1, end: 3 }, home.remove(tree, 1, 3)],
      ["set", { index: 0, leaf: 42 }, home.set(tree, 0, 42)],
      ["slice", { start: -3 }, home.slice(tree, -3)],
      ["splice", { start: 1, deleteCount: 2, inserted: [0, 0, 0] }, home.splice(tree, 1, 2, [0, 0, 0])],
      ["concat", { other: [2, 7] }, home.concat(tree, [2, 7])],
    ];
    for (const [name, input, expected] of changes) {
      const changed = await call<HandleRef>(handles, name, { tree: ref, ...input });
      expect(changed.handle).not.toBe(ref.handle);
      await expectSame(handles, changed, expected);
    }
    // The first tree did not change
    await expectSame(handles, ref, tree);
    expect(handles.size).toBe(1 + changes.length);
  });

  it("joins two handles of the same spec, and refuses two trees of two calls of of", async () => {
    const handles = new HandleScope();
    const { ref, tree } = await both(handles, [1, 2, 3, 4]);
    // A slice keeps the spec of its tree, so the two records join
    const tail = await call<HandleRef>(handles, "slice", { tree: ref, start: 2 });
    await expectSame(handles, await call<HandleRef>(handles, "concat", { tree: ref, other: tail }), home.concat(tree, home.slice(tree, 2)));
    await expectSame(handles, await call<HandleRef>(handles, "insert", { tree: ref, index: 1, inserted: tail }), home.insert(tree, 1, home.slice(tree, 2)));
    // Each call of of compiles new sub-programs, so the spec of a second tree is a different object
    const other = await call<HandleRef>(handles, "of", { spec: SUM, leaves: [5] });
    await expect(call(handles, "concat", { tree: ref, other })).rejects.toThrow();
  });

  it("finds a leaf by a predicate of the prefix and by an additive key, with sub-programs", async () => {
    const handles = new HandleScope();
    const leaves = [3, 1, 4, 1, 5, 9, 2, 6];
    const { ref, tree } = await both(handles, leaves);
    for (const target of [0, 1, 4, 8, 9, 14, 31, 32]) {
      const found = home.search(tree, (prefix) => prefix >= target);
      const expected = found === undefined ? null : { index: found.index, leaf: found.leaf, before: exact(found.before), through: exact(found.through) };
      expect(await call(handles, "search", { tree: ref, predicate: atLeast(target) })).toEqual(expected);
    }
    const key = program(rational("toNumber", { a: { $ref: "summary" } }));
    for (const target of [0, 3, 7, 30, 31]) {
      expect(await call(handles, "locate", { tree: ref, key, target })).toEqual(home.locate(tree, (summary) => summary, target) ?? null);
    }
  });

  it("gives the same trees as the home on random sequences of changes", async () => {
    const leaf = fc.integer({ min: 0, max: 20 });
    const leafList = fc.array(leaf, { maxLength: 4 });
    const index = fc.integer({ min: -6, max: 12 });
    const change = fc.oneof(
      fc.record({ name: fc.constant("append"), leaves: leafList }),
      fc.record({ name: fc.constant("prepend"), leaves: leafList }),
      fc.record({ name: fc.constant("insert"), index: fc.nat({ max: 12 }), inserted: leafList }),
      fc.record({ name: fc.constant("remove"), start: fc.nat({ max: 12 }), end: fc.nat({ max: 12 }) }),
      fc.record({ name: fc.constant("set"), index, leaf }),
      fc.record({ name: fc.constant("slice"), start: index, end: index }),
      fc.record({ name: fc.constant("splice"), start: fc.nat({ max: 12 }), deleteCount: fc.nat({ max: 4 }), inserted: leafList }),
      fc.record({ name: fc.constant("concat"), other: leafList }),
    );
    const apply = (tree: home.SummaryTreeRecord<number, number>, step: Record<string, unknown>): home.SummaryTreeRecord<number, number> => {
      const list = (key: string) => step[key] as number[];
      const at = (key: string) => step[key] as number;
      switch (step["name"]) {
        case "append":
          return home.append(tree, ...list("leaves"));
        case "prepend":
          return home.prepend(tree, ...list("leaves"));
        case "insert":
          return home.insert(tree, at("index"), list("inserted"));
        case "remove":
          return home.remove(tree, at("start"), at("end"));
        case "set":
          return home.set(tree, at("index"), at("leaf"));
        case "slice":
          return home.slice(tree, at("start"), at("end"));
        case "splice":
          return home.splice(tree, at("start"), at("deleteCount"), list("inserted"));
        default:
          return home.concat(tree, list("other"));
      }
    };
    await fc.assert(
      fc.asyncProperty(fc.array(leaf, { maxLength: 10 }), fc.array(change, { maxLength: 6 }), async (start, steps) => {
        const handles = new HandleScope();
        let { ref, tree } = await both(handles, start);
        for (const step of steps) {
          const { name, ...input } = step as Record<string, unknown> & { name: string };
          ref = await call<HandleRef>(handles, name, { tree: ref, ...input });
          tree = apply(tree, step);
        }
        await expectSame(handles, ref, tree);
        await handles.end();
      }),
      { seed: seedOf("collections-summary-tree: changes"), numRuns: RUNS },
    );
  });

  it("takes a tree in its inline form too: the record with its spec as sub-programs, and opens no handle", async () => {
    const handles = new HandleScope();
    // The tree with no leaf: its summary is monoid.empty, which the sub-programs of the spec do not change
    const empty = { spec: SUM, root: null };
    expect(await call(handles, "size", { tree: empty })).toBe(0);
    expect(await call(handles, "isEmpty", { tree: empty })).toBe(true);
    expect(await call(handles, "summary", { tree: empty })).toEqual(exact(0));
    expect(handles.size).toBe(0);
    // A change of the inline form gives a handle, as a change of a handle does
    const grown = await call<HandleRef>(handles, "append", { tree: empty, leaves: [5] });
    expect(isHandleRef(grown)).toBe(true);
    expect(await call(handles, "toArray", { tree: grown })).toEqual([5]);
    expect(await call(handles, "summary", { tree: grown })).toEqual(exact(5));
    // The inline form must have the spec with its functions as sub-programs
    await expect(call(handles, "size", { tree: { spec: { monoid: { empty: exact(0), combine: 1 }, measure: 1 }, root: null } })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("refuses a call with no handle scope before the function makes a tree", async () => {
    await expect(invokePath(["collections", "summaryTree", "of"], { spec: SUM, leaves: [1] }, { registry })).rejects.toMatchObject({ code: "NOT_ACCEPTABLE" });
  });

  it("has a procedure for each function but splitAt and split, with the effects on the scope", () => {
    expect(collectionsSummaryTreeManifest.entry).toBe("./summary-tree");
    expect(collectionsSummaryTreeManifest.exempt.map(({ name }) => name).sort()).toEqual(["split", "splitAt"]);
    expect(collectionsSummaryTreeManifest.procedures).toHaveLength(19);
    const effects = Object.fromEntries(collectionsSummaryTreeManifest.procedures.map((procedure) => [procedure.name, procedure.effects]));
    expect(effects["of"]).toEqual({ reads: [], writes: ["handles"] });
    expect(effects["size"]).toEqual({ reads: ["handles"], writes: [] });
    expect(effects["append"]).toEqual({ reads: ["handles"], writes: ["handles"] });
    for (const procedure of collectionsSummaryTreeManifest.procedures) expect(procedure.path.slice(0, 2)).toEqual(["collections", "summaryTree"]);
  });
});

describe("the telemetry of a call", () => {
  /** A leaf of the input. The test checks that no span holds it. */
  const SECRET = 7_919_123;
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives one server span for each call, with the RPC attributes and no value of the input", async () => {
    const handles = new HandleScope();
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    const traced = async (name: string, input: unknown): Promise<unknown> =>
      outputValue(await invokePath(["collections", "summaryTree", name], input, { registry, handles, interceptors }));
    const ref = (await traced("of", { spec: SUM, leaves: [SECRET, 1] })) as HandleRef;
    expect(await traced("summary", { tree: ref })).toEqual(exact(SECRET + 1));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER);
    for (const name of ["of", "summary"]) {
      const named = spans.filter((span) => span.name === `collections.summaryTree.${name}`);
      expect(named).toHaveLength(1);
      expect(named[0]?.attributes["rpc.method"]).toBe(`collections.summaryTree.${name}`);
      expect(named[0]?.attributes["rpc.system.name"]).toBe("procedures");
    }
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(String(SECRET));
    }
  });
});
