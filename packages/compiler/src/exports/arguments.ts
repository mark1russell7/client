/**
 * The arguments of a function of a package from the input of its procedure, and the second call of a
 * function that gives a function. The lane `compiler-rules` of `mutation.json` mutates this file on
 * its own, so the loss of its tests fails the nightly run.
 */

import { InvocationError } from "@procedures/client/browser";
import { jsonValue } from "./json.js";
import type { ExportProcedure } from "./types.js";

/** A function of the package. */
export type PackageFunction = (...args: unknown[]) => unknown;

/** The function that makes the value of a constructed input, and the names of its parameters. */
export interface Maker {
  readonly make: PackageFunction;
  readonly params: readonly string[];
  /** The name of the function when it gives a `Result`, and not the value. */
  readonly result?: string;
}

/**
 * The arguments of a function from the properties of its input, in the order of its parameters.
 * The value of a constructed input is the result of its maker. An absent value stays absent.
 */
export function argumentsOf(procedure: ExportProcedure, record: Record<string, unknown>, makers: readonly (Maker | undefined)[]): unknown[] {
  const args = procedure.params.map((name, index) => argumentOf(procedure, name, record[name], makers[index]));
  const rest = procedure.rest !== undefined ? record[procedure.rest] : undefined;
  if (rest !== undefined && !Array.isArray(rest)) {
    throw new InvocationError("VALIDATION_ERROR", `The input ${procedure.rest} of ${procedure.name} is the list of its other arguments, but the value is not a list`, [...procedure.path]);
  }
  const spread = (rest as unknown[] | undefined) ?? [];
  // Trailing absent arguments stay absent, so a default parameter applies. Before a rest, they stay
  if (spread.length === 0) trimmed(args);
  args.push(...spread);
  return args;
}

/**
 * The value of one argument: the result of its maker for a constructed input. An absent value stays
 * absent. A maker that gives an `Err` refuses the input, with the error of the maker as the details.
 */
function argumentOf(procedure: ExportProcedure, name: string, value: unknown, maker: Maker | undefined): unknown {
  if (maker === undefined || value === undefined) return value;
  const given = value as Record<string, unknown>;
  const made = maker.make(...trimmed(maker.params.map((param) => given[param])));
  if (maker.result === undefined) return made;
  const result = made as { readonly tag: "ok"; readonly value: unknown } | { readonly tag: "err"; readonly error: unknown };
  if (result.tag === "ok") return result.value;
  const problem = typeof result.error === "string" ? result.error : JSON.stringify(jsonValue(result.error));
  throw new InvocationError("VALIDATION_ERROR", `The function ${maker.result} refuses the input ${name}: ${problem}`, [...procedure.path]);
}

/**
 * The result of the second call: the function that the function gave, called with the properties
 * of `secondCall`. A promise of the function gives a promise of the result.
 */
export function secondCallOf(procedure: ExportProcedure, made: unknown, record: Record<string, unknown>, makers: readonly (Maker | undefined)[]): unknown {
  const names = procedure.secondCall ?? [];
  const args = trimmed(names.map((name, index) => argumentOf(procedure, name, record[name], makers[procedure.params.length + index])));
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
