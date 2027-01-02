/**
 * The tests of the procedures of `@procedures/collections`: the generated wrap of the root entry of
 * `@mark1russell7/collections`. Each procedure gives the value of the function of the home on the
 * same input. The property tests take their seeds from `rigor-generators`, so each run checks the same
 * cases. The telemetry test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/collections";
import { createRegistry, HandleScope, invokePath, isHandleRef, outputValue, tracingInterceptor } from "@procedures/client";
import { MAX_MADE_ITEMS } from "./limits.js";
import { collectionsManifest, collectionsModule } from "./module.js";

const registry = createRegistry(collectionsModule);
const call = async <T>(name: string, input: unknown, handles?: HandleScope): Promise<T> =>
  (await outputValue(await invokePath(["collections", name], input, { registry, ...(handles ? { handles } : {}) }), ["collections", name])) as T;

/** The number of runs of each property. */
const RUNS = 60;

/** The plain form of a value of the home: each collection is the list of its items, at each depth. */
function listed(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  if (Symbol.iterator in value) return [...(value as Iterable<unknown>)].map(listed);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, listed(item)]));
}

/** The name of the one parameter of a constructor. */
const parameterOf = (name: string): string => Object.keys(collectionsManifest.procedures.find((one) => one.name === name)!.input["properties"] as object)[0]!;

/** A list of integer ranges, also empty ranges and ranges that overlap. */
const ranges = fc.array(
  fc.tuple(fc.integer({ min: -20, max: 40 }), fc.nat({ max: 12 })).map(([start, length]) => ({ start, end: start + length })),
  { maxLength: 6 },
);
const range = fc.tuple(fc.integer({ min: -20, max: 40 }), fc.nat({ max: 20 })).map(([start, length]) => ({ start, end: start + length }));

describe("@procedures/collections", () => {
  it("gives the keys of an ordered list as the home gives them", async () => {
    expect(await call("keyBetween", { prev: null, next: null })).toBe(home.keyBetween(null, null));
    expect(await call("keyBetween", { prev: "a0", next: null })).toBe(home.keyBetween("a0", null));
    expect(await call("keyBetween", { prev: "a0", next: "a1" })).toBe(home.keyBetween("a0", "a1"));
    expect(await call("keysBetween", { prev: "a0", next: "a1", count: 3 })).toEqual(home.keysBetween("a0", "a1", 3));
    expect(await call("compareKeys", { a: "a0", b: "a0V" })).toBe(home.compareKeys("a0", "a0V"));
    expect(await call("isValidKey", { key: "a0" })).toBe(true);
    expect(await call("isValidKey", { key: 7 })).toBe(false);
  });

  it("keeps the order of keys between random neighbors", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), async (steps) => {
        // Each step puts a key after the last key or before the first key
        const keys: string[] = [];
        for (const after of steps) {
          const prev = after ? (keys.at(-1) ?? null) : null;
          const next = after ? null : (keys[0] ?? null);
          const key = await call<string>("keyBetween", { prev, next });
          expect(key).toBe(home.keyBetween(prev, next));
          if (after) keys.push(key);
          else keys.unshift(key);
        }
        expect([...keys].sort(home.compareKeys)).toEqual(keys);
      }),
      { seed: seedOf("collections: keys"), numRuns: RUNS },
    );
  });

  it("gives the same range sets as the home on random ranges", async () => {
    await fc.assert(
      fc.asyncProperty(ranges, ranges, range, fc.integer({ min: 1, max: 7 }), async (a, b, one, chunkSize) => {
        const setA = home.normalizeRanges(a);
        const setB = home.normalizeRanges(b);
        expect(await call("normalizeRanges", { ranges: a })).toEqual(setA);
        expect(await call("unionRanges", { a, b })).toEqual(home.unionRanges(a, b));
        expect(await call("intersectRanges", { a, b })).toEqual(home.intersectRanges(a, b));
        expect(await call("subtractRanges", { a, b })).toEqual(home.subtractRanges(a, b));
        expect(await call("addRange", { set: setA, range: one })).toEqual(home.addRange(setA, one));
        expect(await call("removeRange", { set: setA, range: one })).toEqual(home.removeRange(setA, one));
        expect(await call("rangeLength", { set: setB })).toBe(home.rangeLength(setB));
        expect(await call("missingRanges", { span: one, set: setB })).toEqual(home.missingRanges(one, setB));
        expect(await call("planChunks", { span: one, chunkSize, received: setB })).toEqual(home.planChunks(one, chunkSize, setB));
        expect(await call("isIntegerRange", { value: one })).toBe(true);
      }),
      { seed: seedOf("collections: ranges"), numRuns: RUNS },
    );
  });

  it("gives the hashes and the orders of the home", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 12 }), fc.string({ maxLength: 12 }), fc.integer(), fc.integer(), async (s, t, m, n) => {
        expect(await call("hashString", { str: s })).toBe(home.hashString(s));
        expect(await call("hashNumber", { num: m })).toBe(home.hashNumber(m));
        expect(await call("stringCompare", { a: s, b: t })).toBe(home.stringCompare(s, t));
        expect(await call("numberCompare", { a: m, b: n })).toBe(home.numberCompare(m, n));
      }),
      { seed: seedOf("collections: hashes and orders"), numRuns: RUNS },
    );
  });

  it("compares two dates that come as ISO 8601 texts, as the home compares the Date values", async () => {
    expect(await call("dateCompare", { a: "2026-12-21T10:00:00Z", b: "2026-12-21T11:00:00.000+01:00" })).toBe(0);
    expect(await call("dateCompare", { a: "2026-12-21T10:00:00Z", b: "2026-12-21T10:00:00.001Z" })).toBe(home.dateCompare(new Date(1_797_847_200_000), new Date(1_797_847_200_001)));
    await expect(call("dateCompare", { a: "2026-12-21", b: "2026-12-21T10:00:00Z" })).rejects.toThrow();
    // The same instants, as the epoch milliseconds that Date takes
    const instant = fc.integer({ min: -62_167_219_200_000, max: 253_402_300_799_999 });
    await fc.assert(
      fc.asyncProperty(instant, instant, async (x, y) => {
        const forward = await call<number>("dateCompare", { a: new Date(x).toISOString(), b: new Date(y).toISOString() });
        expect(forward).toBe(home.dateCompare(new Date(x), new Date(y)));
        expect(Math.sign(forward)).toBe(-Math.sign(await call<number>("dateCompare", { a: new Date(y).toISOString(), b: new Date(x).toISOString() })));
      }),
      { seed: seedOf("collections: dates"), numRuns: RUNS },
    );
  });

  it("keeps a list and a collector as handles in the scope of the caller, and collect takes the collector handle", async () => {
    const handles = new HandleScope();
    const list = await call<unknown>("range", { start: 2, end: 9, step: 3 }, handles);
    expect(isHandleRef(list)).toBe(true);
    const collector = await call<unknown>("joining", { delimiter: ", ", prefix: "[", suffix: "]" }, handles);
    expect(isHandleRef(collector)).toBe(true);
    expect(handles.list().map(({ kind }) => kind).sort()).toEqual([
      "@mark1russell7/collections#ArrayList",
      "@mark1russell7/collections#Collector",
    ]);
    const words = ["a", "b", "c"];
    expect(await call("collect", { iterable: words, collector }, handles)).toBe(home.collect(words, home.joining(", ", "[", "]")));
  });

  it("takes a handle of a list for an iterable input: range, then toArray on the handle", async () => {
    const handles = new HandleScope();
    const list = await call<unknown>("range", { start: 2, end: 9, step: 3 }, handles);
    expect(await call("toArray", { iterable: list }, handles)).toEqual(home.toArray(home.range(2, 9, 3)));
    expect(await call("sum", { iterable: list }, handles)).toBe(home.sum(home.range(2, 9, 3)));
    expect(await call("count", { iterable: list }, handles)).toBe(3);
    // A JSON array stays a value, also for a caller with no handle scope
    expect(await call("toArray", { iterable: [4, 5] })).toEqual([4, 5]);
    // A handle of a class that is not iterable fails the kind check
    const collector = await call<unknown>("joining", { delimiter: ", " }, handles);
    await expect(call("toArray", { iterable: collector }, handles)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("splits a list into parts, by a count of values and by a weight that a sub-program gives", async () => {
    expect(await call("partsOf", { values: [1, 2, 3, 4, 5], limit: { count: 2 } })).toEqual([[1, 2], [3, 4], [5]]);
    // The weight of a value is the sum of its numbers
    const bytesOf = { $proc: ["collections", "sum"], input: { iterable: { $ref: "value" } }, $when: "$never" };
    const values = [[3], [1, 1], [4], [5]];
    const weigh = (value: number[]): number => home.sum(value);
    expect(await call("partsOf", { values, limit: { bytes: 6, bytesOf } })).toEqual(home.partsOf(values, { bytes: 6, bytesOf: weigh }));
  });

  it("compares two values deeply: the order of the keys has no weight, and the order of the items has", async () => {
    expect(await call("deepEq", { a: { x: 1, y: [1, 2] }, b: { y: [1, 2], x: 1 } })).toBe(true);
    expect(await call("deepEq", { a: [1, 2], b: [2, 1] })).toBe(false);
  });

  it("gives the same items for the handle of a range and for its JSON array", async () => {
    const handles = new HandleScope();
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -20, max: 20 }), fc.nat({ max: 15 }), fc.integer({ min: 1, max: 4 }), async (start, length, step) => {
        const list = await call<unknown>("range", { start, end: start + length, step }, handles);
        const items = home.toArray(home.range(start, start + length, step));
        expect(await call("toArray", { iterable: list }, handles)).toEqual(items);
        expect(await call("toArray", { iterable: items })).toEqual(items);
        expect(await call("sum", { iterable: list }, handles)).toBe(await call("sum", { iterable: items }));
        await handles.close(list as { handle: string });
      }),
      { seed: seedOf("collections: iterable handles"), numRuns: RUNS },
    );
  });

  it("gives the items of each lazy function as a list, as the home gives them", async () => {
    const program = (name: string, input: Record<string, unknown>) => ({ $proc: ["collections", name], input, $when: "$never" });
    const list = async (name: string, input: unknown): Promise<unknown> => call(name, input);
    await fc.assert(
      fc.asyncProperty(fc.array(fc.integer({ min: -9, max: 9 }), { maxLength: 12 }), fc.integer({ min: 1, max: 5 }), async (iterable, n) => {
        expect(await list("chunk", { iterable, size: n })).toEqual([...home.chunk(iterable, n)]);
        expect(await list("window", { iterable, size: n })).toEqual([...home.window(iterable, n)]);
        expect(await list("take", { iterable, n })).toEqual([...home.take(iterable, n)]);
        expect(await list("skip", { iterable, n })).toEqual([...home.skip(iterable, n)]);
        expect(await list("enumerate", { iterable })).toEqual([...home.enumerate(iterable)]);
        expect(await list("reverse", { iterable })).toEqual([...home.reverse(iterable)]);
        expect(await list("distinct", { iterable })).toEqual([...home.distinct(iterable)]);
        expect(await list("distinctConsecutive", { iterable })).toEqual([...home.distinctConsecutive(iterable)]);
        expect(await list("sort", { iterable, compare: program("numberCompare", { a: { $ref: "a" }, b: { $ref: "b" } }) })).toEqual([...home.sort(iterable, home.numberCompare)]);
        expect(await list("concat", { iterables: [iterable, [n]] })).toEqual([...home.concat(iterable, [n])]);
        expect(await list("zip", { iterables: [iterable, iterable] })).toEqual([...home.zip(iterable, iterable)]);
      }),
      { seed: seedOf("collections: lazy functions"), numRuns: RUNS },
    );
  });

  it("makes a map from a key and a value extractor, and a cache with no callback of its own", async () => {
    const handles = new HandleScope();
    const hash = { $proc: ["collections", "hashNumber"], input: { num: { $ref: "value" } }, $when: "$never" };
    const map = await call<unknown>("toMap", { iterable: [1, 2, 3], keyExtractor: hash, valueExtractor: hash }, handles);
    expect(await call("toArray", { iterable: map }, handles)).toHaveLength(3);
    expect(isHandleRef(await call("lruCache", { capacity: 2 }, handles))).toBe(true);
    expect(isHandleRef(await call("ttlCache", { ttl: 1000 }, handles))).toBe(true);
    await expect(call("lruCache", { capacity: 2, onEvict: hash }, handles)).rejects.toThrow(/onEvict/);
    const omitted = Object.fromEntries(collectionsManifest.procedures.flatMap(({ name, omitted: left }) => (left === undefined ? [] : [[name, left]])));
    expect(omitted).toEqual({ lruCache: ["capacity.onEvict", "onEvict"], ttlCache: ["options.onExpire", "options.clock"] });
    await handles.end();
  });

  it("makes a copy of the collection of a handle with each constructor", async () => {
    const handles = new HandleScope();
    const list = await call<unknown>("arrayList", { optionsOrElements: [3, 1, 2] }, handles);
    for (const name of ["arrayList", "arrayDeque", "linkedList", "hashSet", "treeSet", "priorityQueue"]) {
      const copy = await call<unknown>(name, { [parameterOf(name)]: list }, handles);
      const items = await call<number[]>("toArray", { iterable: copy }, handles);
      expect([...items].sort(), name).toEqual([1, 2, 3]);
    }
    const map = await call<unknown>("hashMap", { optionsOrEntries: [["a", 1], ["b", 2]] }, handles);
    for (const name of ["hashMap", "linkedHashMap", "treeMap"]) {
      const copy = await call<unknown>(name, { [parameterOf(name)]: map }, handles);
      const items = await call<Array<{ key: string; value: number }>>("toArray", { iterable: copy }, handles);
      expect(items.map(({ key, value }) => `${key}${value}`).sort(), name).toEqual(["a1", "b2"]);
      await expect(call(name, { [parameterOf(name)]: list }, handles), name).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    await handles.end();
  });

  it("refuses a wrong name of an option, and the memory size of a collection", async () => {
    const handles = new HandleScope();
    for (const [name, input] of [
      ["treeSet", { optionsOrElements: { comprae: 1 } }],
      ["asyncQueue", { options: { capasity: 2 } }],
      ["arrayList", { optionsOrElements: { initialCapacity: 1e9 } }],
    ] as const) {
      await expect(call(name, input, handles), name).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(JSON.stringify(collectionsManifest)).not.toContain("initialCapacity");
    await handles.end();
  });

  it("stops a call that makes too many items before the work", async () => {
    const limit = MAX_MADE_ITEMS;
    const handles = new HandleScope();
    for (const [name, input] of [
      ["range", { start: 0, end: 4e9 }],
      ["range", { start: limit + 1, end: 0, step: -1 }],
      ["range", { start: 0, end: 1, step: 1e-9 }],
      ["rangeTo", { n: limit + 1 }],
      ["keysBetween", { prev: null, next: null, count: limit + 1 }],
      ["planChunks", { span: { start: 0, end: 4e9 }, chunkSize: 1 }],
      ["planChunks", { span: { start: 0, end: limit + 1 }, chunkSize: 1, received: [{ start: 5, end: 5 }] }],
    ] as const) {
      await expect(call(name, input, handles), name).rejects.toThrow(/the limit is 100000/);
    }
    const all = await call<unknown>("rangeTo", { n: limit }, handles);
    expect(await call("count", { iterable: all }, handles)).toBe(limit);
    // Only the missing parts count: a long span with a short rest is a small plan
    const received = [{ start: 0, end: 4e9 - 3 }];
    expect(await call("planChunks", { span: { start: 0, end: 4e9 }, chunkSize: 1, received })).toEqual(home.planChunks({ start: 0, end: 4e9 }, 1, received));
    await handles.end();
  });

  it("gives each collected value as JSON: a collection is the list of its items, with no private state", async () => {
    const program = (name: string, input: Record<string, unknown>) => ({ $proc: ["collections", name], input, $when: "$never" });
    const hash = program("hashNumber", { num: { $ref: "element" } });
    const isOne = program("deepEq", { a: { $ref: "element" }, b: 1 });
    const compare = program("numberCompare", { a: { $ref: "a" }, b: { $ref: "b" } });
    const iterable = [4, 1, 3, 1];
    const collectors: ReadonlyArray<readonly [string, Record<string, unknown>, unknown]> = [
      ["averagingNumber", { mapper: hash }, home.averagingNumber(home.hashNumber)],
      ["collectToArray", {}, home.collectToArray()],
      ["collectToList", {}, home.collectToList()],
      ["collectToMap", { keyExtractor: hash, valueExtractor: hash }, home.collectToMap(home.hashNumber, home.hashNumber)],
      ["collectToSet", {}, home.collectToSet()],
      ["counting", {}, home.counting()],
      ["first", {}, home.first()],
      ["last", {}, home.last()],
      ["groupingBy", { classifier: hash }, home.groupingBy(home.hashNumber)],
      ["partitioningBy", { predicate: isOne }, home.partitioningBy((element: number) => element === 1)],
      ["maxBy", { comparator: compare }, home.maxBy(home.numberCompare)],
      ["minBy", { comparator: compare }, home.minBy(home.numberCompare)],
      ["summarizingNumber", { mapper: hash }, home.summarizingNumber(home.hashNumber)],
      ["summingNumber", { mapper: hash }, home.summingNumber(home.hashNumber)],
      ["toList", {}, home.toList()],
    ];
    const handles = new HandleScope();
    for (const [name, input, own] of collectors) {
      const result = await call<unknown>("collect", { iterable, collector: await call(name, input, handles) }, handles);
      expect(JSON.parse(JSON.stringify(result)), name).toEqual(listed(home.collect(iterable, own as home.Collector<number, unknown, unknown>)));
    }
    const groups = await call<unknown>("groupBy", { iterable, keyExtractor: program("hashNumber", { num: { $ref: "value" } }) }, handles);
    const entries = await call<unknown>("toArray", { iterable: groups }, handles);
    expect(JSON.parse(JSON.stringify(entries))).toEqual(listed(home.groupBy(iterable, home.hashNumber)));
    await handles.end();
  });

  it("names each procedure in the namespace collections, and exempts summaryTree for the entry /summary-tree", () => {
    expect(collectionsManifest.entry).toBe(".");
    for (const procedure of collectionsManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["collections"]);
    const exempt = collectionsManifest.exempt.find(({ name }) => name === "summaryTree");
    expect(exempt?.reason).toBe("overlay");
    expect(collectionsManifest.procedures.some(({ name }) => name === "summaryTree")).toBe(false);
  });
});

describe("the telemetry of a call", () => {
  /** A string of the input. The test checks that no span holds it. */
  const SECRET = "secret-7919123";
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
    const interceptors = [tracingInterceptor({ onSpan: () => undefined })];
    const handles = new HandleScope();
    const traced = async (name: string, input: unknown): Promise<unknown> => outputValue(await invokePath(["collections", name], input, { registry, interceptors, handles }));
    expect(await traced("hashString", { str: SECRET })).toBe(home.hashString(SECRET));
    expect(await traced("normalizeRanges", { ranges: [{ start: 7_919_123, end: 7_919_125 }] })).toEqual([{ start: 7_919_123, end: 7_919_125 }]);
    // A call that takes a handle of a list for an iterable input has its span too
    const list = await traced("range", { start: 0, end: 3 });
    expect(await traced("toArray", { iterable: list })).toEqual([0, 1, 2]);
    expect(await traced("dateCompare", { a: "2079-01-01T00:00:00Z", b: "2079-01-02T00:00:00Z" })).toBe(-1);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client" && span.kind === SpanKind.SERVER);
    for (const name of ["hashString", "normalizeRanges", "range", "toArray", "dateCompare"]) {
      const named = spans.filter((span) => span.name === `collections.${name}`);
      expect(named).toHaveLength(1);
      expect(named[0]?.attributes["rpc.method"]).toBe(`collections.${name}`);
      expect(named[0]?.attributes["rpc.system.name"]).toBe("procedures");
    }
    for (const span of await capture.spans()) {
      const text = JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status });
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain("7919123");
      // A date of the input is not in a span either
      expect(text).not.toContain("2079-01-0");
    }
  });
});
