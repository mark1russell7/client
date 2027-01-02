/** The implementation of `options.d.ts`: options with a memory size, and a class that is iterable. */

export interface BoxOptions {
  label?: string;
  initialCapacity?: number;
}

export class Box implements Iterable<number> {
  readonly label: string;
  readonly #values: number[];

  constructor(from: BoxOptions | Iterable<number> = {}) {
    this.label = Symbol.iterator in from ? "a copy" : (from.label ?? "");
    this.#values = Symbol.iterator in from ? [...from] : [];
  }

  get size(): number {
    return this.#values.length;
  }

  add(value: number): void {
    this.#values.push(value);
  }

  [Symbol.iterator](): IterableIterator<number> {
    return this.#values[Symbol.iterator]();
  }
}

export function box(from?: BoxOptions | Iterable<number>): Box {
  return new Box(from);
}

export function labelOf(options: BoxOptions): string {
  return options.label ?? "";
}

/** The groups are boxes, as the groups of a collection library are collections. */
export function parity(values: Iterable<number>): ReadonlyMap<string, readonly number[]> {
  const groups = new Map<string, Box>();
  for (const value of values) {
    const name = value % 2 === 0 ? "even" : "odd";
    const group = groups.get(name) ?? new Box();
    group.add(value);
    groups.set(name, group);
  }
  return groups as unknown as ReadonlyMap<string, readonly number[]>;
}
