/**
 * The arguments of a function of a package from the input of its procedure, and the second call of a
 * function that gives a function. The lane `compiler-rules` of `mutation.json` mutates this file on
 * its own, so the loss of its tests fails the nightly run.
 */

import type { ExportProcedure } from "./types.js";

/** A function of the package. */
export type PackageFunction = (...args: unknown[]) => unknown;

/** The function that makes the value of a constructed input, and the names of its parameters. */
export interface Maker {
  readonly make: PackageFunction;
  readonly params: readonly string[];
}

/**
 * The arguments of a function from the properties of its input, in the order of its parameters.
 * The value of a constructed input is the result of its maker. An absent value stays absent.
 */
export function argumentsOf(procedure: ExportProcedure, record: Record<string, unknown>, makers: readonly (Maker | undefined)[]): unknown[] {
  const args = procedure.params.map((name, index) => argumentOf(record[name], makers[index]));
  const rest = procedure.rest !== undefined ? record[procedure.rest] : undefined;
  const spread = Array.isArray(rest) ? (rest as unknown[]) : [];
  // Trailing absent arguments stay absent, so a default parameter applies. Before a rest, they stay
  if (spread.length === 0) trimmed(args);
  args.push(...spread);
  return args;
}

/** The value of one argument: the result of its maker for a constructed input. An absent value stays absent. */
function argumentOf(value: unknown, maker: Maker | undefined): unknown {
  if (maker === undefined || value === undefined) return value;
  const given = value as Record<string, unknown>;
  return maker.make(...trimmed(maker.params.map((param) => given[param])));
}

/**
 * The result of the second call: the function that the function gave, called with the properties
 * of `secondCall`. A promise of the function gives a promise of the result.
 */
export function secondCallOf(procedure: ExportProcedure, made: unknown, record: Record<string, unknown>, makers: readonly (Maker | undefined)[]): unknown {
  const names = procedure.secondCall ?? [];
  const args = trimmed(names.map((name, index) => argumentOf(record[name], makers[procedure.params.length + index])));
  const call = (given: unknown): unknown => {
    if (typeof given !== "function") throw new TypeError(`The function ${procedure.name} gave no function for the second call of its procedure`);
    return (given as PackageFunction)(...args);
  };
  return isPromiseLike(made) ? made.then(call) : call(made);
}

/** True for a value with a `then` method. */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return value !== null && (typeof value === "object" || typeof value === "function") && typeof (value as { then?: unknown }).then === "function";
}

/** The arguments with no trailing absent argument, so a default parameter applies. */
function trimmed(args: unknown[]): unknown[] {
  while (args.length > 0 && args[args.length - 1] === undefined) args.pop();
  return args;
}
