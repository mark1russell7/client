/** The options of a box. */
export interface BoxOptions {
  /** The text on the box. */
  label?: string;
  /** The size of the first memory block. */
  initialCapacity?: number;
}

/** A box of numbers. */
export declare class Box implements Iterable<number> {
  constructor(from?: BoxOptions | Iterable<number>);
  readonly label: string;
  readonly size: number;
  add(value: number): void;
  [Symbol.iterator](): IterableIterator<number>;
}

/** A box: from its options, or a copy of other numbers. */
export declare function box(from?: BoxOptions | Iterable<number>): Box;

/** The label of the options. */
export declare function labelOf(options: BoxOptions): string;

/** The numbers, each in a group of its parity. */
export declare function parity(values: Iterable<number>): ReadonlyMap<string, readonly number[]>;
