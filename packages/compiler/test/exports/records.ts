/**
 * The implementation of the fixture `records.d.ts`: the functions that the procedures of its
 * manifest start.
 */

export interface TallyRule<T> {
  readonly start: number;
  readonly step: (total: number, value: T) => number;
}

export interface Tally<T> {
  readonly rule: TallyRule<T>;
  readonly total: number;
}

interface Ticker {
  readonly tick: (at: number) => number;
}

interface Scored<T> {
  readonly value: T;
  readonly points: number;
}

export function add(a: number, b: number): number {
  return a + b;
}

export function tally<T>(rule: TallyRule<T>, values: Iterable<T> = []): Tally<T> {
  let total = rule.start;
  for (const value of values) total = rule.step(total, value);
  return { rule, total };
}

export function totalOf<T>(made: Tally<T>): number {
  return made.total;
}

export function totalOr<T>(made?: Tally<T> | null): number {
  return made?.total ?? 0;
}

export function more<T>(made: Tally<T>, ...values: T[]): Tally<T> {
  let total = made.total;
  for (const value of values) total = made.rule.step(total, value);
  return { rule: made.rule, total };
}

export function merged<T>(made: Tally<T>, other: Tally<T> | Iterable<T>): Tally<T> {
  if ("rule" in other) return { rule: made.rule, total: made.total + other.total };
  return more(made, ...other);
}

export function atLeast<T>(made: Tally<T>, limit: number): Tally<T> | undefined {
  return made.total >= limit ? made : undefined;
}

export function pair<T>(made: Tally<T>): [Tally<T>, Tally<T>] {
  return [made, made];
}

export function weightOf<T>(value: Tally<T> | number | Uint8Array): number {
  if (typeof value === "number") return value;
  return value instanceof Uint8Array ? value.length : value.total;
}

export function ticker(step: number): Ticker {
  return { tick: (at) => at + step };
}

export function scored<T>(value: T, points: number): Scored<T> {
  return { value, points };
}

export function doubled<T>(made: Scored<T>): Scored<T> {
  return { value: made.value, points: made.points * 2 };
}

export interface Ledger<T> {
  readonly note: (value: T) => string;
  readonly count: number;
  readonly handle: string;
}

export function ledger<T>(note: (value: T) => string): Ledger<T> {
  return { note, count: 0, handle: "" };
}

export function countOfLedger<T>(made: Ledger<T>): number {
  return made.count;
}

export function sizeEither<T>(value: Tally<T> | Ledger<T>): number {
  return "total" in value ? value.total : value.count;
}

export function viaOrTally<T>(value: Tally<T> | { readonly via: (at: number) => number }): number {
  return "total" in value ? value.total : value.via(1);
}
