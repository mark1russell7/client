/** The shapes of types that the generator once wrote with a fault: cycles, unions, tuples, index signatures and recursion. */

/** A record that is not JSON, in a cycle with a record that is JSON without it. */
interface Alpha {
  readonly beta: Beta;
  readonly on: RegExp;
}
interface Beta {
  readonly name: string;
  readonly alpha?: Alpha;
}
/** A record with no fault, for the definitions that a failed walk also reaches. */
interface Gamma {
  readonly text: string;
  readonly more?: Gamma;
}
interface Holder {
  readonly gamma: Gamma;
  readonly on: RegExp;
}
export declare function aFirst(alpha: Alpha): string;
export declare function bSecond(beta: Beta): string;
export declare function cThird(holder: Holder): string;
export declare function dFourth(gamma: Gamma): string;

interface Basic {
  readonly kind: string;
}
interface Sized {
  readonly kind: string;
  readonly size: bigint;
}
interface ByA {
  readonly kind: "a";
}
interface ByB {
  readonly kind: "b";
  readonly size: bigint;
}
/** Two records, where the first one in the sequence has a part of the fields of the second one. */
export declare function either(value: Basic | Sized): string;
/** Two records that a literal tells apart. */
export declare function tagged(value: ByA | ByB): string;

/** A function next to a bigint, in a union with null. */
export declare function sumBy(values: readonly number[], options: { readonly limit: bigint; readonly by: (x: number) => number } | null): string;
/** Two branches that each hold a function. */
export declare function two(options: { readonly kind: "a"; readonly fn: (x: number) => number } | { readonly kind: "b"; readonly fn: (x: number, y: number) => number }): number;
/** A function or a list of functions. */
export declare function one(fns: ((x: number) => number) | readonly ((x: number) => number)[]): number;
/** Two branches with the same fields, so no branch is clear. */
export declare function unclear(options: { readonly fn: (x: number) => number } | { readonly fn: (x: number, y: number) => number }): number;

export declare function restOf(list: readonly [string, ...bigint[]]): string;
export declare function nonEmpty(list: readonly [number, ...number[]]): number;
export declare function restFirst(list: readonly [...number[], string]): number;
export declare function restFree<T extends readonly number[]>(list: readonly [string, ...T]): number;
export declare function pairOf(list: readonly [number, number?]): string;

/** The means with no value for an empty group. */
interface Roll {
  readonly means: readonly (number | undefined)[];
  readonly byName: ReadonlyMap<string, number | undefined>;
}
export declare function roll(): Roll;
export declare function countMissing(roll: Roll): number;

export declare function byNumber(record: Readonly<Record<number, bigint>>): string;
export declare function byTemplate(record: { readonly [key: `x-${string}`]: bigint; readonly name: string }): string;
export declare function byText(record: Readonly<Record<string, bigint>>): string;
export declare function bySymbol(record: { readonly [key: symbol]: number }): number;

interface Stat {
  readonly count: bigint;
  readonly seen: ReadonlySet<string>;
  readonly next: Stat | null;
}
export declare function stat(): Stat;
export declare function stats(): { readonly list: readonly Stat[]; readonly other: unknown };
/** A package function that gives an instance to a function of the caller. */
export declare function eachStat(by: (stat: Stat) => number): number;
export declare function countLength(stat: Stat): number;

interface Clock {
  now(): number;
}
export declare function makeClock(start: number): Clock;
export declare function readClock(clock: Clock): number;

type Sexp = readonly [string, readonly Sexp[]];
type Nest = readonly (number | Nest)[];
export declare function size(sexp: Sexp): number;
export declare function sumNest(nest: Nest): number;
interface Grow<T> {
  readonly value: T;
  readonly next: Grow<readonly T[]> | null;
}
export declare function grow(value: Grow<string>): number;

/**
 * @param fn - The function of each value.
 */
export declare function docFn(fn: (x: number) => number): number;
export declare function docField(options: {
  /** The function of each item. */
  readonly fn: (x: Gamma) => number;
}): number;

export declare function double(x: number): number;
export declare function add(x: number, y: number): number;

/** Items that come with a wait: each item of `count`, and then nothing more with no end. */
export declare function pending(count: number): AsyncIterable<number>;
