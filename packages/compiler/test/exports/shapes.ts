/** The functions of `shapes.d.ts`. Each one tells the types that it got. */

const kindOf = (value: unknown): string => typeof value;

export const aFirst = (): string => "a";
export const bSecond = (beta: { name: string }): string => beta.name;
export const cThird = (): string => "c";
export const dFourth = (gamma: { text: string }): string => gamma.text;

export const either = (value: { size?: unknown }): string => kindOf(value.size);
export const tagged = (value: { size?: unknown }): string => kindOf(value.size);

export const sumBy = (values: readonly number[], options: { limit: unknown; by: (x: number) => number } | null): string =>
  options === null ? "null" : `${kindOf(options.limit)} ${values.reduce((sum, x) => sum + options.by(x), 0)}`;
export const two = (options: { kind: "a" | "b"; fn: (...args: number[]) => number }): number => (options.kind === "a" ? options.fn(3) : options.fn(3, 4));
export const one = (fns: ((x: number) => number) | readonly ((x: number) => number)[]): number =>
  typeof fns === "function" ? fns(1) : fns.reduce((sum, fn) => sum + fn(1), 0);
export const unclear = (options: { fn: (...args: number[]) => number }): number => options.fn(3, 4);

export const restOf = (list: readonly unknown[]): string => list.map(kindOf).join(",");
export const nonEmpty = (list: readonly number[]): number => list.length;
export const restFirst = (list: readonly unknown[]): number => list.length;
export const restFree = (list: readonly unknown[]): number => list.length;
export const pairOf = (list: readonly unknown[]): string => list.map(kindOf).join(",");

export const roll = (): unknown => ({ means: [undefined, 1, 2], byName: new Map([["a", undefined], ["b", 1]]) });
export const countMissing = (given: { means: readonly unknown[]; byName: ReadonlyMap<string, unknown> }): number =>
  [...given.means, ...given.byName.values()].filter((item) => item === undefined).length;

const values = (record: object): string => Object.values(record).map(kindOf).join(",");
export const byNumber = values;
export const byTemplate = values;
export const byText = values;
export const bySymbol = (): number => 0;

/** The sources of `pending` that were closed. */
export const closed: number[] = [];
/** A source that gives `count` items, and then waits with no end. It notes the close. */
export const pending = (count: number): AsyncIterable<number> => ({
  [Symbol.asyncIterator]: () => {
    let given = 0;
    return {
      next: () => (given < count ? Promise.resolve({ done: false, value: given++ }) : new Promise<never>(() => undefined)),
      return: () => {
        closed.push(count);
        return new Promise<never>(() => undefined);
      },
    };
  },
});

/** A record with a getter, a field that its type does not name, and its own JSON form. */
class StatRecord {
  readonly seen: ReadonlySet<string> = new Set(["a"]);
  readonly hidden = 1n;
  readonly next: StatRecord | null;
  constructor(next: StatRecord | null = null) {
    this.next = next;
  }
  get count(): bigint {
    return 5n;
  }
  toJSON(): string {
    return "a stat";
  }
}
export const stat = (): unknown => new StatRecord(new StatRecord());
export const stats = (): unknown => ({ list: [new StatRecord()], other: 1 });
export const eachStat = (by: (stat: unknown) => number): number => by(new StatRecord());
export const countLength = (given: { count: unknown }): number => (typeof given.count === "bigint" ? Number(given.count) : -1);

export const makeClock = (start: number): unknown => ({ now: () => start });
export const readClock = (clock: { now(): number }): number => clock.now();

type Sexp = readonly [string, readonly Sexp[]];
export const size = ([, children]: Sexp): number => children.reduce((sum, child) => sum + size(child), 1);
type Nest = readonly (number | Nest)[];
export const sumNest = (nest: Nest): number => nest.reduce((sum: number, item) => sum + (typeof item === "number" ? item : sumNest(item)), 0);
export const grow = (): number => 0;

export const docFn = (fn: (x: number) => number): number => fn(1);
export const docField = (options: { fn: (x: { text: string }) => number }): number => options.fn({ text: "a" });
export const double = (x: number): number => x * 2;
export const add = (x: number, y: number): number => x + y;
