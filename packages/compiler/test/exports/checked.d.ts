/** The declarations of the tests of a factory that gives a `Result`. */

export type Ok<T> = { readonly tag: "ok"; readonly value: T };
export type Err<E> = { readonly tag: "err"; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

/** A menu with a method, so it is not JSON. */
export interface Menu {
  readonly dishes: readonly string[];
  price(dish: string): number;
}

/** A clock with a method, so it is not JSON. */
export interface Clock {
  now(): number;
}

/** A lamp with a method, so it is not JSON. */
export interface Lamp {
  lit(): boolean;
}

/** This function checks the prices, and gives the menu or each problem. */
export declare function menuOf(prices: Readonly<Record<string, number>>): Result<Menu, string[]>;

/** This function gives the price of all dishes. */
export declare function total(menu: Menu): number;

/** This function gives a clock, and `clockFrom` gives a result of it. */
export declare function clockAt(ms: number): Clock;
export declare function clockFrom(text: string): Result<Clock, string>;

/** This function reads the clock. */
export declare function read(clock: Clock): number;

/** This union has a tag of its own, so it is not a `Result`, and it makes no lamp. */
export declare function lampOf(on: boolean): { readonly tag: "ok"; readonly value: Lamp } | { readonly tag: "off"; readonly error: string };

/** This function gives true for a lamp that is lit. */
export declare function shines(lamp: Lamp): boolean;
