/**
 * One sample for each procedure of `@procedures/collections`: an input, and the call of the function of
 * the home with the same values. The two parameters of one type have different values, so a sample
 * fails when a wrap exchanges them. A procedure with no sample fails the first test.
 */

import { describe, expect, it } from "vitest";
import * as home from "@mark1russell7/collections";
import { createRegistry, HandleScope, invokePath, isHandleRef, outputValue } from "@procedures/client";
import { collectionsManifest, collectionsModule } from "./module.js";

const registry = createRegistry(collectionsModule);

/** The function that calls a procedure in the scope of one sample. */
type Call = (name: string, input: unknown) => Promise<unknown>;

/** One sample of a procedure. */
interface Sample {
  /** The input, or a function that first opens the handles that the input needs. */
  readonly input: object | ((call: Call) => Promise<object>);
  /** The call of the home with the same values. For a collector, it gives the collector. */
  readonly home: () => unknown;
  /** The elements that a collector collects. The test compares the two results. */
  readonly on?: readonly unknown[];
}

/** A call of a procedure as the function of an input. */
const fn = (name: string, input: object): object => ({ $proc: ["collections", name], input, $when: "$never" });
const VALUE = { $ref: "value" };
const ELEMENT = { $ref: "element" };
/** The functions that the samples give, as a program and as a function of this file. */
const isTwo = fn("defaultEq", { a: VALUE, b: 2 });
const elementIsTwo = fn("defaultEq", { a: ELEMENT, b: 2 });
const sign = fn("numberCompare", { a: VALUE, b: 1 });
const elementSign = fn("numberCompare", { a: ELEMENT, b: 1 });
const hash = fn("hashNumber", { num: VALUE });
const elementHash = fn("hashNumber", { num: ELEMENT });
const down = fn("numberCompare", { a: { $ref: "b" }, b: { $ref: "a" } });
const same = (n: number): boolean => n === 2;
const signOf = (n: number): number => home.numberCompare(n, 1);
const downwards = (a: number, b: number): number => home.numberCompare(b, a);
/** A reducer that is not symmetric: the order of the accumulator and the value. */
const order = (value: string): object => fn("numberCompare", { a: { $ref: "acc" }, b: { $ref: value } });
const orderOf = (acc: number, value: number): number => home.numberCompare(acc, value);

const NUMBERS = [3, 1, 2, 2, 4];
const PAIRS: Array<[string, number]> = [["b", 1], ["a", 2]];
const setA = [{ start: 0, end: 4 }, { start: 8, end: 10 }];
const setB = [{ start: 2, end: 9 }];
const one = { start: 3, end: 12 };
const object = { a: 1 };

const SAMPLES: Readonly<Record<string, Sample>> = {
  addRange: { input: { set: setA, range: one }, home: () => home.addRange(setA, one) },
  arrayDeque: { input: { optionsOrElements: NUMBERS }, home: () => home.arrayDeque(NUMBERS) },
  arrayList: { input: { optionsOrElements: NUMBERS }, home: () => home.arrayList(NUMBERS) },
  asyncQueue: { input: { options: { capacity: 2 } }, home: () => home.asyncQueue({ capacity: 2 }) },
  average: { input: { iterable: NUMBERS }, home: () => home.average(NUMBERS) },
  averagingNumber: { input: { mapper: elementSign }, home: () => home.averagingNumber(signOf), on: NUMBERS },
  booleanCompare: { input: { a: true, b: false }, home: () => home.booleanCompare(true, false) },
  chunk: { input: { iterable: NUMBERS, size: 2 }, home: () => home.chunk(NUMBERS, 2) },
  collect: { input: async (call) => ({ iterable: NUMBERS, collector: await call("counting", {}) }), home: () => home.collect(NUMBERS, home.counting()) },
  collectToArray: { input: {}, home: () => home.collectToArray(), on: NUMBERS },
  collectToList: { input: {}, home: () => home.collectToList(), on: NUMBERS },
  collectToMap: { input: { keyExtractor: elementHash, valueExtractor: elementSign }, home: () => home.collectToMap(home.hashNumber, signOf), on: [1, 2] },
  collectToSet: { input: {}, home: () => home.collectToSet(), on: NUMBERS },
  combineHashes: { input: { hashes: [1, 2, 3] }, home: () => home.combineHashes(1, 2, 3) },
  compareKeys: { input: { a: "a1", b: "a0" }, home: () => home.compareKeys("a1", "a0") },
  comparing: { input: { keyOrFn: sign, compare: down, a: 5, b: 3 }, home: () => home.comparing(signOf, downwards)(5, 3) },
  comparingKey: { input: { keyExtractor: sign, keyCompare: down, a: 5, b: 3 }, home: () => home.comparingKey(signOf, downwards)(5, 3) },
  concat: { input: { iterables: [[1, 2], [3]] }, home: () => home.concat([1, 2], [3]) },
  count: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.count(NUMBERS, same) },
  counting: { input: {}, home: () => home.counting(), on: NUMBERS },
  createEmitter: { input: {}, home: () => home.createEmitter() },
  dateCompare: { input: { a: "2026-01-02T00:00:00Z", b: "2026-01-01T00:00:00Z" }, home: () => home.dateCompare(new Date("2026-01-02T00:00:00Z"), new Date("2026-01-01T00:00:00Z")) },
  deepEq: { input: { a: { x: [1] }, b: { x: [1] } }, home: () => home.deepEq({ x: [1] }, { x: [1] }) },
  defaultCompare: { input: { a: 2, b: 1 }, home: () => home.defaultCompare(2, 1) },
  defaultEq: { input: { a: "x", b: "x" }, home: () => home.defaultEq("x", "x") },
  defaultHash: { input: { value: "text" }, home: () => home.defaultHash("text") },
  delegate: { input: { target: object, wrapper: { b: 2 } }, home: () => home.delegate(object, { b: 2 } as never) },
  distinct: { input: { iterable: ["b", "B", "a"], keyFn: fn("stringCompareIgnoreCase", { a: VALUE, b: "b" }) }, home: () => home.distinct(["b", "B", "a"], (s) => home.stringCompareIgnoreCase(s, "b")) },
  distinctConsecutive: { input: { iterable: [1, 1, 2, 1], keyFn: sign }, home: () => home.distinctConsecutive([1, 1, 2, 1], signOf) },
  dropIndex: {
    input: { point: { x: 15, y: 1 }, centers: [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 30 }], rowTolerance: 5 },
    home: () => home.dropIndex({ x: 15, y: 1 }, [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 30 }], 5),
  },
  enumerate: { input: { iterable: ["a", "b"] }, home: () => home.enumerate(["a", "b"]) },
  eqBy: { input: { keyOrFn: hash, a: 1, b: 1 }, home: () => home.eqBy((n: number) => home.hashNumber(n))(1, 1) },
  every: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.every(NUMBERS, same) },
  filter: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.filter(NUMBERS, same) },
  filtering: { input: async (call) => ({ predicate: elementIsTwo, downstream: await call("counting", {}) }), home: () => home.filtering(same, home.counting()), on: NUMBERS },
  find: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.find(NUMBERS, same) },
  first: { input: {}, home: () => home.first(), on: NUMBERS },
  flatMap: { input: { iterable: [[1], [2, 3]], fn: fn("toArray", { iterable: VALUE }) }, home: () => home.flatMap([[1], [2, 3]], (list) => list) },
  flatMapping: {
    input: async (call) => ({ mapper: fn("toArray", { iterable: ELEMENT }), downstream: await call("collectToArray", {}) }),
    home: () => home.flatMapping((list: number[]) => list, home.collectToArray<number>()),
    on: [[1], [2, 3]],
  },
  flatten: { input: { iterable: [[1], [2, 3]] }, home: () => home.flatten([[1], [2, 3]]) },
  groupBy: { input: { iterable: NUMBERS, keyExtractor: isTwo }, home: () => home.groupBy(NUMBERS, same) },
  groupingBy: { input: { classifier: elementIsTwo }, home: () => home.groupingBy(same), on: NUMBERS },
  groupingByWith: { input: async (call) => ({ classifier: elementIsTwo, downstream: await call("counting", {}) }), home: () => home.groupingByWith(same, home.counting()), on: NUMBERS },
  hasCapability: { input: async (call) => ({ collection: await call("arrayList", { optionsOrElements: [1] }), capability: "add" }), home: () => home.hasCapability(home.arrayList([1]), "add") },
  hashBy: { input: { accessor: sign, value: 7 }, home: () => home.hashBy(signOf)(7) },
  hashMap: { input: { optionsOrEntries: PAIRS }, home: () => home.hashMap(PAIRS) },
  hashNumber: { input: { num: 12 }, home: () => home.hashNumber(12) },
  hashSet: { input: { optionsOrElements: NUMBERS }, home: () => home.hashSet(NUMBERS) },
  hashString: { input: { str: "text" }, home: () => home.hashString("text") },
  intersectRanges: { input: { a: setA, b: setB }, home: () => home.intersectRanges(setA, setB) },
  isIntegerRange: { input: { value: one }, home: () => home.isIntegerRange(one) },
  isValidKey: { input: { key: "a0V", options: { maxLength: 2 } }, home: () => home.isValidKey("a0V", { maxLength: 2 }) },
  iterToMap: { input: { iterable: [1, 2], keyFn: hash, valueFn: sign }, home: () => home.iterToMap([1, 2], home.hashNumber, signOf) },
  joining: { input: { delimiter: "-", prefix: "<", suffix: ">" }, home: () => home.joining("-", "<", ">"), on: ["a", "b"] },
  keyBetween: { input: { prev: "a0", next: "a1" }, home: () => home.keyBetween("a0", "a1") },
  keysBetween: { input: { prev: "a0", next: "a1", count: 2 }, home: () => home.keysBetween("a0", "a1", 2) },
  keysForDrop: {
    input: { items: [{ id: "x", key: "a0" }, { id: "y", key: "a1" }], index: 1, movingId: "z" },
    home: () => home.keysForDrop([{ id: "x", key: "a0" }, { id: "y", key: "a1" }], 1, "z"),
  },
  last: { input: {}, home: () => home.last(), on: NUMBERS },
  linkedHashMap: { input: { optionsOrEntries: PAIRS }, home: () => home.linkedHashMap(PAIRS) },
  linkedList: { input: { optionsOrElements: NUMBERS }, home: () => home.linkedList(NUMBERS) },
  listOf: { input: { elements: NUMBERS }, home: () => home.listOf(...NUMBERS) },
  lruCache: { input: { capacity: 2 }, home: () => home.lruCache(2) },
  map: { input: { iterable: NUMBERS, fn: sign }, home: () => home.map(NUMBERS, signOf) },
  mapOf: { input: { entries: PAIRS }, home: () => home.mapOf(...PAIRS) },
  mapping: { input: async (call) => ({ mapper: elementSign, downstream: await call("collectToArray", {}) }), home: () => home.mapping(signOf, home.collectToArray<number>()), on: NUMBERS },
  max: { input: { iterable: NUMBERS, compare: down }, home: () => home.max(NUMBERS, downwards) },
  maxBy: { input: { comparator: down }, home: () => home.maxBy(downwards), on: NUMBERS },
  min: { input: { iterable: NUMBERS, compare: down }, home: () => home.min(NUMBERS, downwards) },
  minBy: { input: { comparator: down }, home: () => home.minBy(downwards), on: NUMBERS },
  missingRanges: { input: { span: one, set: setA }, home: () => home.missingRanges(one, setA) },
  none: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.none(NUMBERS, same) },
  normalizeRanges: { input: { ranges: [one, ...setB] }, home: () => home.normalizeRanges([one, ...setB]) },
  nullsFirst: { input: { compare: down, a: null, b: 1 }, home: () => home.nullsFirst(downwards)(null, 1) },
  nullsLast: { input: { compare: down, a: null, b: 1 }, home: () => home.nullsLast(downwards)(null, 1) },
  numberCompare: { input: { a: 5, b: 3 }, home: () => home.numberCompare(5, 3) },
  partition: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.partition(NUMBERS, same) },
  partitioningBy: { input: { predicate: elementIsTwo }, home: () => home.partitioningBy(same), on: NUMBERS },
  partsOf: { input: { values: NUMBERS, limit: { count: 2 } }, home: () => home.partsOf(NUMBERS, { count: 2 }) },
  pipe: { input: { value: 7, fns: [sign, hash] }, home: () => home.hashNumber(signOf(7)) },
  planChunks: { input: { span: one, chunkSize: 4, received: setB }, home: () => home.planChunks(one, 4, setB) },
  priorityQueue: { input: { optionsOrElementsOrComparator: NUMBERS }, home: () => home.priorityQueue(NUMBERS) },
  queueOf: { input: { elements: NUMBERS }, home: () => home.queueOf(...NUMBERS) },
  range: { input: { start: 2, end: 9, step: 3 }, home: () => home.range(2, 9, 3) },
  rangeLength: { input: { set: setA }, home: () => home.rangeLength(setA) },
  rangeTo: { input: { n: 3 }, home: () => home.rangeTo(3) },
  readWriteLock: { input: { next: object }, home: () => home.readWriteLock()(object as never) },
  readonly: { input: { options: {}, next: object }, home: () => home.readonly({})(object as never) },
  reduce: { input: { iterable: NUMBERS, fn: order("value"), initial: 100 }, home: () => home.reduce(NUMBERS, orderOf, 100) },
  reducing: { input: { identity: 100, reducer: order("element") }, home: () => home.reducing(100, orderOf), on: NUMBERS },
  reducingWith: { input: { identity: 100, mapper: elementSign, reducer: order("mapped") }, home: () => home.reducingWith(100, signOf, orderOf), on: NUMBERS },
  removeRange: { input: { set: setA, range: one }, home: () => home.removeRange(setA, one) },
  reportListenerError: { input: { error: "no listener" }, home: () => null },
  reverse: { input: { iterable: NUMBERS }, home: () => home.reverse(NUMBERS) },
  reversed: { input: { compare: down, a: 5, b: 3 }, home: () => home.reversed(downwards)(5, 3) },
  scan: { input: { iterable: NUMBERS, fn: order("value"), initial: 100 }, home: () => home.scan(NUMBERS, orderOf, 100) },
  shallowEq: { input: { a: { x: 1 }, b: { x: 1 } }, home: () => home.shallowEq({ x: 1 }, { x: 1 }) },
  skip: { input: { iterable: NUMBERS, n: 2 }, home: () => home.skip(NUMBERS, 2) },
  skipWhile: { input: { iterable: [2, 2, 3, 2], predicate: isTwo }, home: () => home.skipWhile([2, 2, 3, 2], same) },
  some: { input: { iterable: NUMBERS, predicate: isTwo }, home: () => home.some(NUMBERS, same) },
  sort: { input: { iterable: NUMBERS, compare: down }, home: () => home.sort(NUMBERS, downwards) },
  stringCompare: { input: { a: "b", b: "a" }, home: () => home.stringCompare("b", "a") },
  stringCompareIgnoreCase: { input: { a: "B", b: "a" }, home: () => home.stringCompareIgnoreCase("B", "a") },
  subtractRanges: { input: { a: setA, b: setB }, home: () => home.subtractRanges(setA, setB) },
  sum: { input: { iterable: NUMBERS }, home: () => home.sum(NUMBERS) },
  summarizingNumber: { input: { mapper: elementSign }, home: () => home.summarizingNumber(signOf), on: NUMBERS },
  summingNumber: { input: { mapper: elementSign }, home: () => home.summingNumber(signOf), on: NUMBERS },
  synchronized: { input: { next: object }, home: () => home.synchronized()(object as never) },
  synchronizedCollection: { input: { next: object }, home: () => home.synchronizedCollection()(object as never) },
  synchronizedList: { input: { next: object }, home: () => home.synchronizedList()(object as never) },
  synchronizedMap: { input: { next: object }, home: () => home.synchronizedMap()(object as never) },
  synchronizedSet: { input: { next: object }, home: () => home.synchronizedSet()(object as never) },
  take: { input: { iterable: NUMBERS, n: 2 }, home: () => home.take(NUMBERS, 2) },
  takeWhile: { input: { iterable: [2, 2, 3, 2], predicate: isTwo }, home: () => home.takeWhile([2, 2, 3, 2], same) },
  teeing: {
    input: async (call) => ({ collector1: await call("counting", {}), collector2: await call("last", {}), combiner: fn("numberCompare", { a: { $ref: "r1" }, b: { $ref: "r2" } }) }),
    home: () => home.teeing(home.counting<number>(), home.last<number>(), (r1, r2) => home.numberCompare(r1, r2 as number)),
    on: NUMBERS,
  },
  thenComparing: { input: { comparators: [fn("numberCompare", { a: 0, b: 0 }), down], a: 5, b: 3 }, home: () => home.thenComparing<number>(() => 0, downwards)(5, 3) },
  toArray: { input: { iterable: NUMBERS }, home: () => home.toArray(NUMBERS) },
  toList: { input: {}, home: () => home.toList(), on: NUMBERS },
  toMap: { input: { iterable: [1, 2], keyExtractor: hash, valueExtractor: sign }, home: () => home.toMap([1, 2], home.hashNumber, signOf) },
  toSet: { input: { iterable: NUMBERS }, home: () => home.toSet(NUMBERS) },
  treeMap: { input: { optionsOrEntries: PAIRS }, home: () => home.treeMap(PAIRS) },
  treeSet: { input: { optionsOrElements: NUMBERS }, home: () => home.treeSet(NUMBERS) },
  ttlCache: { input: { ttl: 1000, options: { checkInterval: 0 } }, home: () => home.ttlCache(1000, { checkInterval: 0 }) },
  unionRanges: { input: { a: setA, b: setB }, home: () => home.unionRanges(setA, setB) },
  uniqueKeys: { input: { keys: ["a", "a", "b"], options: {} }, home: () => home.uniqueKeys(["a", "a", "b"], {}) },
  window: { input: { iterable: NUMBERS, size: 2 }, home: () => home.window(NUMBERS, 2) },
  zip: { input: { iterables: [[1, 2], [3, 4]] }, home: () => home.zip([1, 2], [3, 4]) },
};

/** A value with a list for each iterable object, so a collection and its JSON form compare. */
function plain(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  if (Symbol.iterator in value) return Array.from(value as Iterable<unknown>, plain);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)]));
}

/** True for a value of the home that a list can show. */
const isIterable = (value: unknown): boolean => typeof value === "object" && value !== null && Symbol.iterator in value;

describe("a sample of each procedure", () => {
  it("covers each procedure, and no other name", () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(collectionsManifest.procedures.map(({ name }) => name).sort());
  });

  it.each(Object.entries(SAMPLES))("%s gives the result of the home", async (name, sample) => {
    const handles = new HandleScope();
    const call: Call = async (procedure, input) => outputValue(await invokePath(["collections", procedure], input, { registry, handles }), ["collections", procedure]);
    // The one procedure that throws later: its error goes here, and not to the test run
    const later: unknown[] = [];
    const queue = globalThis.queueMicrotask;
    globalThis.queueMicrotask = (task) => queue(() => {
      try {
        task();
      } catch (error) {
        later.push(error);
      }
    });
    try {
      const input = typeof sample.input === "function" ? await sample.input(call) : sample.input;
      const result = await call(name, input);
      const expected = sample.home();
      if (sample.on !== undefined) {
        const collected = await call("collect", { iterable: sample.on, collector: result });
        const wanted = home.collect(sample.on, expected as home.Collector<unknown, unknown, unknown>);
        expect(plain(isHandleRef(collected) ? await call("toArray", { iterable: collected }) : collected)).toEqual(plain(wanted));
      } else if (isHandleRef(result)) {
        const kind = handles.list().find(({ handle }) => handle === result.handle)?.kind;
        expect(kind?.replace(/^.*#|\$\d+$/g, "")).toBe((expected as object).constructor.name);
        if (isIterable(expected) && !/Cache$|^Emitter$|^AsyncQueue$/.test(kind ?? "")) expect(plain(await call("toArray", { iterable: result }))).toEqual(plain(expected));
      } else {
        expect(plain(result)).toEqual(plain(expected));
      }
      await new Promise((resolve) => setImmediate(resolve));
      expect(later).toEqual(name === "reportListenerError" ? ["no listener"] : []);
    } finally {
      globalThis.queueMicrotask = queue;
      await handles.end();
    }
  });
});
