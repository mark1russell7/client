/**
 * The fixture of the record handles: records that are not JSON, which the
 * functions of the package give and take. `records.ts` is its implementation.
 */

/** The rule of a tally: the start and the step for each value. */
export interface TallyRule<T> {
  readonly start: number;
  readonly step: (total: number, value: T) => number;
}

/** A tally: a record that holds a function, so it is not JSON. */
export interface Tally<T> {
  readonly rule: TallyRule<T>;
  readonly total: number;
}

/** A ticker: no function takes it, so it is not a handle. */
export interface Ticker {
  readonly tick: (at: number) => number;
}

/** A value with points: a record that is JSON, so it is not a handle. */
export interface Scored<T> {
  readonly value: T;
  readonly points: number;
}

/** The sum of two numbers: an operator for the sub-programs of the tests. */
export declare function add(a: number, b: number): number;
/** A tally of the values: a record handle. */
export declare function tally<T>(rule: TallyRule<T>, values?: Iterable<T>): Tally<T>;
/** The total of a tally. */
export declare function totalOf<T>(tally: Tally<T>): number;
/** The total of a tally, or 0 for no tally. */
export declare function totalOr<T>(tally?: Tally<T> | null): number;
/** The tally with more values. */
export declare function more<T>(tally: Tally<T>, ...values: T[]): Tally<T>;
/** The tally with the total of a second tally, or with the values of a list. */
export declare function merged<T>(tally: Tally<T>, other: Tally<T> | Iterable<T>): Tally<T>;
/** The tally, or nothing when its total is below the limit. */
export declare function atLeast<T>(tally: Tally<T>, limit: number): Tally<T> | undefined;
/** Two copies of the tally: a record inside an object is not a handle. */
export declare function pair<T>(tally: Tally<T>): [Tally<T>, Tally<T>];
/**
 * The weight of a value: the procedure does not take the member of the union that is not JSON.
 * @param value The tally, the number or the bytes.
 */
export declare function weightOf<T>(value: Tally<T> | number | Uint8Array): number;
/** A ticker with a step. */
export declare function ticker(step: number): Ticker;
/** A value with points. */
export declare function scored<T>(value: T, points: number): Scored<T>;
/** The value with two times the points. */
export declare function doubled<T>(scored: Scored<T>): Scored<T>;

/** A ledger: a second record that is not JSON, which a function gives and a function takes. */
export interface Ledger<T> {
  readonly note: (value: T) => string;
  readonly count: number;
  /** A field with the name of the key of a handle: an inline ledger is not a handle. */
  readonly handle: string;
}
/** A ledger with the function that writes the note of a value. */
export declare function ledger<T>(note: (value: T) => string): Ledger<T>;
/** The count of a ledger. */
export declare function countOfLedger<T>(ledger: Ledger<T>): number;
/** The total of a tally or the count of a ledger: two records in one union, so the loader cannot tell their inline forms apart. */
export declare function sizeEither<T>(value: Tally<T> | Ledger<T>): number;
/** The total of a tally, or the first value of a function: a member that is not a record also has a sub-program. */
export declare function viaOrTally<T>(value: Tally<T> | { readonly via: (at: number) => number }): number;
