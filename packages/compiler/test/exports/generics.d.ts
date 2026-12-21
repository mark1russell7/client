/** The fixture of the merge of equal definitions: a generic type that gives one definition for each use. */

/** A failure with its error. */
export interface Fail<E> {
  readonly tag: "fail";
  readonly error: E;
}

/** A success with its value. */
export interface Pass<T> {
  readonly tag: "pass";
  readonly value: T;
}

/** A value or a failure. */
export type Outcome<T, E> = Pass<T> | Fail<E>;

/** A list of a type, with a recursive tail. */
export interface Chain<T> {
  readonly head: T;
  readonly tail: Chain<T> | null;
}

/** The same shape as `Chain`, with another name. */
export interface Link<T> {
  readonly head: T;
  readonly tail: Link<T> | null;
}

/** Each function has its own type parameter, so each one gets its own instance of `Fail`. */
export declare function failA<E>(value: Fail<E>): number;
export declare function failB<E>(value: Fail<E>): number;
export declare function failC<E>(value: Fail<E>): number;
export declare function outcomeA<T, E>(value: Outcome<T, E>): number;
export declare function outcomeB<T, E>(value: Outcome<T, E>): number;
/** A failure with a required error: not equal to `Fail`, so it stays. */
export declare function failText(value: Fail<string>): number;
export declare function chains(a: Chain<number>, b: Link<number>): number;
export declare function chainOfText(a: Chain<string>): number;
