/**
 * The implementation of the fixture `fixture.d.ts`: the functions that the procedures of the
 * manifest start. The declarations stay a separate file, because they also hold the cases that do
 * not resolve (`broken` and `vanished`).
 */

interface Point {
  readonly x: number;
  readonly y: number;
}

type MaybeSide = "less" | "greater" | "two-sided" | undefined;

type Spec = { readonly kind: "fixed"; readonly value: number } | { readonly kind: "mix"; readonly parts: readonly Spec[] };

interface Grow<T> {
  readonly value: T;
  readonly next: Grow<T[]>;
}

interface Tree {
  readonly name: string;
  readonly children: readonly Tree[];
}

type Side = "less" | "greater" | "two-sided";

interface Shape {
  area(): number;
}

interface Handler {
  readonly name: string;
  readonly run: (value: number) => number;
}

interface Note {
  readonly text: string;
  readonly extra: string | undefined;
}

export class Counter {
  count = 0;
  add(value: number): void {
    this.count += value;
  }
}

export const LIMIT = 10;

export function add(a: number, b: number): number {
  return a + b;
}

export function minus(a: number, b: number): number {
  return a - b;
}

export function above(value: number, limit: number): boolean {
  return value > limit;
}

export function norm(point: Point, options: { readonly level?: number } = {}): number {
  return Math.hypot(point.x, point.y) * (options.level ?? 1);
}

export function total(...values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0);
}

export function depth(tree: Tree): number {
  return 1 + Math.max(0, ...tree.children.map(depth));
}

export function pair(word: string): [string, number] {
  return [word, word.length];
}

export function first<T>(items: readonly T[]): T | undefined {
  return items[0];
}

export function firstOf<T>(items: readonly T[]): { readonly count: number; readonly item: T } {
  return { count: items.length, item: items[0] as T };
}

export async function greet(name: string, loud = false): Promise<string> {
  return loud ? `HELLO ${name.toUpperCase()}` : `hello ${name}`;
}

export function nothing(): void {}

export function flip(side: Side | null): Side | null {
  return side === "less" ? "greater" : side === "greater" ? "less" : side;
}

export function strict(): "yes" {
  return "yes";
}

export function keys(map: Map<string, number>): number {
  return map.size;
}

export function sizeOf(fn: (map: Map<string, number>) => number): number {
  return fn(new Map([["a", 1], ["b", 2]]));
}

export function apply(values: readonly number[], fn: (value: number) => number): number[] {
  return values.map(fn);
}

export function sortBy(values: readonly number[], options: { readonly compare: (a: number, b: number) => number }): number[] {
  return [...values].sort(options.compare);
}

export function findIndex(values: readonly number[], predicate: (value: number, index: number) => boolean): number {
  return values.findIndex((value, index) => predicate(value, index));
}

export function choose(a: number, b: number, score?: (a: number, b: number) => number | undefined): number {
  const value = score?.(a, b);
  return value === undefined ? -1 : value;
}

export function useHandler(handler: Handler, value: number): number {
  return handler.run(value);
}

// A manifest with effects that are not pure has no factory, so this function gives a record handle
export function handlerOf(name: string): Handler {
  return { name, run: (value) => value + 1 };
}

export function counter(): Counter {
  return new Counter();
}

export function countOf(counter: Counter): number {
  return counter.count;
}

export function bump(counter: Counter, by: number): void {
  counter.add(by);
}

export function maybeCounter(make: boolean): Counter | undefined {
  return make ? new Counter() : undefined;
}

export function boxed(): { readonly counter: Counter } {
  return { counter: new Counter() };
}

export interface Countable {
  readonly count: number;
  add(value: number): void;
}

export function reset(countable: Countable): void {
  countable.add(-countable.count);
}

export function peek<C extends Countable>(countable: C): number {
  return countable.count;
}

export function parse(text: string, radix = 10): number {
  return Number.parseInt(text, radix);
}

export function big(value: bigint): bigint {
  return value * 2n;
}

export function broken(): number {
  return 0;
}

export function identity(value: unknown): unknown {
  return value;
}

export function fail(message: string): never {
  throw new Error(message);
}

export function toggle(on: boolean): boolean {
  return !on;
}

export function pick(value: string | number, when: true | "auto"): string | number {
  return when === true ? value : String(value);
}

export function measure(shape: Shape): number {
  return shape.area();
}

export function read(note: Note): string {
  return note.extra === undefined ? note.text : `${note.text} ${note.extra}`;
}

export function unset(): number {
  return 0;
}

export function lookup(key: string): [string, undefined] {
  return [key, undefined];
}

export function weight(spec: Spec): number {
  return spec.kind === "fixed" ? 1 : spec.parts.reduce((sum, part) => sum + weight(part), 0);
}

export function sideOf(sign: number): MaybeSide {
  return sign > 0 ? "greater" : sign < 0 ? "less" : undefined;
}

export function grow(value: Grow<number>): number {
  return value.value;
}

interface Die {
  readonly seed: number;
  roll(): number;
}

interface Coin {
  flip(): boolean;
}

export function die(seed: number, faces?: Map<number, number>, _clock?: RegExp): Die {
  let state = seed;
  return {
    seed,
    roll: () => {
      state = (state * 31 + 7) % 6;
      return faces?.get(state) ?? state + 1;
    },
  };
}

export function rolls(count: number, made: Die): number[] {
  return Array.from({ length: count }, () => made.roll());
}

export function maybeRoll(made?: Die): number {
  return made?.roll() ?? 0;
}

export function coin(seed: number): Coin {
  return { flip: () => seed % 2 === 0 };
}

export function fairCoin(seed: number): Coin {
  return { flip: () => seed % 2 === 1 };
}

export function flips(made: Coin): boolean {
  return made.flip();
}

export function curried(make: (seed: number) => () => number): number {
  return make(1)();
}

export function scale(values: readonly number[], factor: number | ((value: number) => number)): number[] {
  return values.map((value) => (typeof factor === "function" ? factor(value) : value * factor));
}

export function chain(value: number, steps: readonly ((value: number) => number)[]): number {
  return steps.reduce((current, step) => step(current), value);
}

export function sizes(items: readonly { readonly name: string; readonly size: number }[], key: (item: { readonly name: string; readonly size: number }) => number): number[] {
  return items.map(key);
}

export function stamp(record: { readonly at: bigint }): number {
  return Number(record.at);
}

export function either(value: { readonly seed: number } | { flip(): boolean }): number {
  return "seed" in value ? value.seed : 0;
}

export function bag(items: Set<number>): { take(): number } {
  return { take: () => items.values().next().value ?? 0 };
}

export function draw(made: { take(): number }): number {
  return made.take();
}

export function deck(seed: number, ...cards: number[]): { deal(): number } {
  return { deal: () => cards[0] ?? seed };
}

export function deal(made: { deal(): number }): number {
  return made.deal();
}

export function present<T>(value: T | null | undefined): { readonly value: NonNullable<T> } | null {
  return value === null || value === undefined ? null : { value };
}

export function anything(value: {}): {} {
  return value;
}

export function known(value: string | number): string {
  return String(value);
}

export function valueAt<O extends object>(record: O, key: keyof O & string): string {
  return String(record[key]);
}

export function brandLength(id: string): number {
  return id.length;
}

export function tally(words: readonly string[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return counts;
}

export function definite(value: string): string {
  return value;
}

export function lock(at: RegExp): { open(): boolean } {
  return { open: () => at.test("open") };
}

export function opens(made: { open(): boolean }): boolean {
  return made.open();
}

export function sumOf(values: Iterable<number>): number {
  let sum = 0;
  for (const value of values) sum += value;
  return sum;
}

export class Reel {
  readonly #values: readonly number[];
  constructor(values: readonly number[]) {
    this.#values = [...values];
  }
  [Symbol.iterator](): Iterator<number> {
    return this.#values[Symbol.iterator]();
  }
}

export function reelOf(values: readonly number[]): Reel {
  return new Reel(values);
}

export function listOf<T>(items: Iterable<T>): T[] {
  return [...items];
}

export function* naturals(limit: number): Iterable<number> {
  for (let value = 0; value < limit; value++) yield value;
}

export function drain(source: { readonly values: Iterable<number> }): number {
  return sumOf(source.values);
}

export function sourceOf(limit: number): { readonly values: Iterable<number> } {
  return { values: naturals(limit) };
}

export function kindOf(value: number | { readonly at: bigint }): string {
  return typeof value === "number" ? "number" : typeof value.at;
}

export function exactly(value: bigint): bigint {
  return value * 2n;
}

export function squares(limit: number): Int32Array {
  return Int32Array.from({ length: limit }, (_, index) => index * index);
}

export function halves(values: ArrayLike<number>): { readonly halves: Float64Array } {
  return { halves: Float64Array.from(values, (value) => value / 2) };
}

export function bytesOf(text: string): Uint8Array {
  // The code of each character of an ASCII text is its byte
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

export function lengthOf(value: string | Uint8Array): number {
  return value.length;
}

export function textOrBytes(value: string | Uint8Array): string {
  return value instanceof Uint8Array ? "bytes" : typeof value === "string" ? "text" : "other";
}

export function byteSum(record: { readonly parts: readonly Uint8Array[] }): number {
  // The loader decodes each list of the input, so the function gets the type of its parameter
  if (!record.parts.every((part) => part instanceof Uint8Array)) throw new TypeError("a part is not a Uint8Array");
  return record.parts.reduce((sum, part) => part.reduce((total, value) => total + value, sum), 0);
}

export function timeOf(at?: number | RegExp): number {
  return at instanceof RegExp ? at.source.length : (at ?? 0);
}

export function spanOf(plan: { readonly every: number } | { readonly period: number; readonly calendar?: { next(at: number): number } | null }): number {
  return "every" in plan ? plan.every : plan.period + ("calendar" in plan ? 1 : 0);
}

export function millisecondsOf(at: Date): number {
  if (!(at instanceof Date)) throw new TypeError("The loader gives a Date");
  return at.getTime();
}

export function dateOf(milliseconds: number): Date {
  return new Date(milliseconds);
}

export function latestOf(dates: readonly Date[], floor?: Date | null): { readonly latest: Date | null; readonly count: number } {
  const all = floor ? [...dates, floor] : [...dates];
  const latest = all.reduce<Date | null>((best, date) => (best === null || date.getTime() > best.getTime() ? date : best), null);
  return { latest, count: all.length };
}

export function instantOf(at: Date | number): number {
  return at instanceof Date ? at.getTime() : at;
}

export function packedSum(values: Int32Array): number {
  // The loader decodes the list of the input, so the function gets the type of its parameter
  if (!(values instanceof Int32Array)) throw new TypeError("values is not an Int32Array");
  return values.reduce((sum, value) => sum + value, 0);
}

export function distinct(words: Iterable<string>): ReadonlySet<string> {
  return new Set(words);
}

export function step(value: bigint, by: (value: bigint) => bigint): bigint {
  return by(value) + 1n;
}

export function feed(fn: (values: Iterable<number>) => number): number {
  return fn(naturals(3));
}

export function adder(base: number): (step: number) => number {
  return (step) => base + step;
}

export async function adderLater(base: number): Promise<(step: number) => number> {
  return adder(base);
}

export function streamOf(seed: number): () => number {
  let state = seed;
  return () => ++state;
}

export function rowsOf<D extends Readonly<Record<string, readonly number[]>>>(dimensions: D): { [K in keyof D]: D[K][number] }[] {
  const first = Object.fromEntries(Object.entries(dimensions).map(([key, values]) => [key, values[0]]));
  return [first as { [K in keyof D]: D[K][number] }];
}

export async function keptLater(values: readonly number[], keep: (value: number) => boolean | Promise<boolean>): Promise<number> {
  let count = 0;
  for (const value of values) if (await keep(value)) count++;
  return count;
}
