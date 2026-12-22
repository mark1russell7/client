/** The fixture of the forms of a function with no direct JSON form: errors, lazy sequences, options and overloads. */

/** A clock: an object with a method, so it is not JSON. */
export interface Clock {
  now(): number;
}

/** The report of a run. */
export interface Report {
  readonly label: string;
  readonly fault: Error;
}

/** The options of a run. */
export interface RunOptions {
  /** The label of the run. */
  readonly label?: string;
  readonly clock?: Clock;
  readonly onDone?: (total: number) => void;
}

/** The options of a watch: its clock is not optional. */
export interface WatchOptions {
  readonly clock: Clock;
}

/** The kind of an error. */
export declare function faultOf(error: unknown): { readonly kind: string; readonly code: string | null };
/** A report with the error of a run. */
export declare function reportOf(label: string): Report;
/** The message of the first cause of an error. */
export declare function rootMessage(error: Error): string;
/** The numbers from 0 to a limit. */
export declare function upTo(limit: number): Generator<number, void>;
/** The numbers from 0 to a limit, with a wait between them. */
export declare function laterUpTo(limit: number): AsyncGenerator<number>;
/** The steps of a sum, and the sum at the end. */
export declare function steps(limit: number): Generator<number, number>;
/** The label of a run. */
export declare function run(total: number, options?: RunOptions): string;
/** A watch with a clock. */
export declare function watch(options: WatchOptions): number;
/** The length of a text. */
export declare function size(value: string): number;
/** The count of the items of a list. */
export declare function size(value: readonly unknown[]): number;
/** The keys of a value. */
export declare function has(target: object, name: keyof any): boolean;
