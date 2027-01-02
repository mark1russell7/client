/**
 * The exports manifest: the procedures of a package as data, made from its typed exports.
 *
 * The generator (`@procedures/compiler/generate`) reads the declaration files of a package and
 * writes this manifest. The loader (`exportsModule()`) gives a procedure module from the manifest
 * and the functions of the package. Nobody writes a wrapper by hand, so a wrapper cannot drift
 * from its package.
 */

import type { Effects, FsRootRules } from "@procedures/client/browser";

/** The format name of the manifest. A change that breaks a reader gives a new number. */
export const EXPORTS_MANIFEST_FORMAT = "procedures-exports/1" as const;

/** A JSON Schema (draft 2020-12). */
export type ExportsJsonSchema = Record<string, unknown>;

/**
 * The keyword of the JSON Schema of a sub-program: a function parameter that one call of a pure
 * procedure gives. Its value is an `ExportsProgram`.
 */
export const PROGRAM_KEYWORD = "x-procedures-program" as const;

/**
 * The function that a sub-program stands for. The sub-program is one call of a pure procedure,
 * as data: `{ "$proc": [...], "input": {...} }`. It reads each parameter as `{ "$ref": "<name>" }`.
 */
export interface ExportsProgram {
  /** The names of the parameters of the function, in order. */
  readonly params: readonly string[];
  /** The JSON Schema of each parameter, in order: the values that the package gives to the function. */
  readonly inputs: readonly ExportsJsonSchema[];
  /** The JSON Schema of the result: the value that the function gives to the package. */
  readonly output: ExportsJsonSchema;
  /** True: the type of the result has `undefined` and no `null`, so the function gives `undefined` for `null`. */
  readonly undefinedForNull?: true;
}

/**
 * The keyword of the JSON Schema of a constructed input: a parameter whose value is not JSON. A
 * pure function of the package makes the value from JSON before each call. Its value is an
 * `ExportsConstruct`.
 */
export const CONSTRUCT_KEYWORD = "x-procedures-construct" as const;

/**
 * The function that makes the value of a constructed input. The input value is an object with one
 * property for each parameter of the function, for example `{ "seed": 7 }` for `random(seed)`.
 */
export interface ExportsConstruct {
  /** The name of the export that makes the value. */
  readonly function: string;
  /** The names of the parameters of the function, in order: the properties of the input value. */
  readonly params: readonly string[];
  /**
   * True when the function gives a `Result` of `@mark1russell7/optional`, and not the value. The value of an
   * `Ok` is the value of the input. An `Err` refuses the call.
   */
  readonly result?: true;
}

/**
 * The keyword of the JSON Schema of a value that JSON cannot hold, for example a `bigint`. Its value
 * is an `ExportsCodec`. The loader decodes the JSON form of an input before the call. `jsonValue()`
 * gives the JSON form of an output.
 */
export const CODEC_KEYWORD = "x-procedures-codec" as const;

/**
 * The JSON form of a value that JSON cannot hold:
 *
 * - `bigint`: a decimal string, for example `"-42"`.
 * - `map`: a `Map` or a `ReadonlyMap` is a list of entries, each one `[key, value]`.
 * - `set`: a `Set` or a `ReadonlySet` is a list of values.
 * - `iterable`: an `Iterable` input is a list. A handle of an iterable class of the package is the other
 *   member of its union. An `Iterable` inside an output stays exempt, because it can have no end.
 * - `typed-array`: a typed array of numbers, for example an `Int32Array`, is a list of numbers. The
 *   keyword `x-procedures-typed-array` names its type, so the loader makes the same type from an
 *   input. Bytes (a `Uint8Array`) are a list of integers from 0 to 255.
 * - `non-finite`: a number that is not finite is a string, as in the JSON mapping of protobuf:
 *   `"Infinity"`, `"-Infinity"` or `"NaN"`. A finite number stays a number. Only a manifest whose
 *   overlay sets `nonFinite` has this codec, because the form makes each number schema larger.
 * - `date`: a `Date` is a string of the format `date-time` (ISO 8601, RFC 3339), for example
 *   `"2026-12-21T10:00:00.000Z"`. An input has the offset `Z` or a numeric offset, and the loader makes a
 *   `Date` of the instant. An output is always in UTC with milliseconds, as `toISOString()` gives it.
 *   A `Date` that is not valid, or that has a year outside 0000 to 9999, has no form: the check of an
 *   output fails.
 * - `error`: an `Error` is a record with `name`, `message`, `code`, `errno`, `errcode` and `cause`. It has no
 *   stack, because a stack shows the files of the host. The loader makes an `Error` with these fields from an input.
 * - `iterated`: a generator or an `Iterable` at the top of an output is the list of its items. The loader
 *   reads the items up to `maxItems` of the schema. A longer sequence is an error, not a short list.
 * - `undefined`: an item with no value, in a list, a tuple, a `Map` or a `Set` of a definition, is null.
 *   The loader gives `undefined` for the null of an input. A type with its own null has no such codec.
 */
export type ExportsCodec = "undefined" | "bigint" | "map" | "set" | "iterable" | "typed-array" | "non-finite" | "date" | "error" | "iterated";

/**
 * The keyword of the schema of a typed array, next to the codec `typed-array`. Its value is the name
 * of the type, for example `"Int32Array"`. The loader makes a typed array of this type from the list
 * of an input.
 */
export const TYPED_ARRAY_KEYWORD = "x-procedures-typed-array" as const;

/** The manifest of the procedures of one entry of a package. */
export interface ExportsManifest {
  readonly format: typeof EXPORTS_MANIFEST_FORMAT;
  /** The npm name of the package, for example `@mark1russell7/rigor-statistics`. */
  readonly package: string;
  /** The version of the package that the generator read. */
  readonly version?: string;
  /** The entry of the package, for example `.` or `./geometry`. */
  readonly entry: string;
  /** The first segments of the path of each procedure, for example `["statistics"]`. */
  readonly namespace: readonly string[];
  /** The named types that the schemas refer to with `{ "$ref": "#/$defs/<name>" }`. */
  readonly $defs: Readonly<Record<string, ExportsJsonSchema>>;
  /** One entry for each public function that has a procedure. */
  readonly procedures: readonly ExportProcedure[];
  /** One entry for each public function that has no procedure, with its reason. */
  readonly exempt: readonly ExportExemption[];
  /** The counts of the public names that are not functions. */
  readonly others: ExportOthers;
}

/** The procedure of one public function. */
export interface ExportProcedure {
  /** The name of the export. */
  readonly name: string;
  /** The path of the procedure: the namespace and the name. */
  readonly path: readonly string[];
  /** The first paragraph of the doc comment of the function. */
  readonly description?: string;
  /**
   * The names of the parameters, in order. The input is an object with one property for each
   * name. The handler gives the properties to the function in this order.
   */
  readonly params: readonly string[];
  /** The name of a rest parameter. Its property is an array, and the handler spreads it. */
  readonly rest?: string;
  /**
   * The names of the parameters of the function that the function gives, in order. With this field,
   * the handler calls the given function with these properties of the input, and the output is its
   * result. An empty list calls it with no argument.
   */
  readonly secondCall?: readonly string[];
  /** The JSON Schema of the input object. */
  readonly input: ExportsJsonSchema;
  /** The JSON Schema of the output. A function that gives nothing has the output `null`. */
  readonly output: ExportsJsonSchema;
  /** True when the function gives a promise. */
  readonly async?: true;
  /** The effects of the call. Absent means unknown: a check with a capability fails closed. */
  readonly effects?: Effects;
  /**
   * The inputs that name a file or a folder, for the root of a host. The loader gives them as
   * `metadata.fsRoot`. Without them, a host with a root refuses a procedure that reads or writes `fs`.
   */
  readonly fsRoot?: FsRootRules;
  /** The type parameters that the schemas read as a JSON value, or as their constraint. */
  readonly generics?: readonly string[];
  /**
   * The optional options of the function that the procedure does not take, for example
   * `options.onRollbackError`. Their values are not JSON, and a call does not give them.
   */
  readonly omitted?: readonly string[];
}

/** The reasons why a public function has no procedure. */
export type ExportExemptionReason =
  /**
   * A parameter that is not optional is a function that a sub-program cannot give. Such a function has more than one
   * signature or a type parameter or a rest parameter. Or its result is a promise or no value, or it
   * has a type that is not JSON.
   */
  | "function-parameter"
  /** An input is not JSON and has no codec, for example a `Date`, a `WeakMap` or a class instance. */
  | "input-not-json"
  /** The output is not JSON, for example an object with methods or a record that holds an `Iterable`. */
  | "output-not-json"
  /** The function has more than one signature, and the overlay names none of them. */
  | "overload"
  /** The overlay of the package exempts it, with a reason in `detail`. */
  | "overlay"
  /** A re-export does not resolve, for example because its module is not installed. */
  | "unresolved";

/** A public function with no procedure. */
export interface ExportExemption {
  readonly name: string;
  readonly reason: ExportExemptionReason;
  /** The type or the part of the signature that decided, for example `statistic: (sample) => number`. */
  readonly detail: string;
}

/** The counts of the public names that are not functions. */
export interface ExportOthers {
  /** The classes: each one is a candidate for a handle. */
  readonly classes: readonly string[];
  /** The constants. */
  readonly values: number;
  /** The types and the interfaces. */
  readonly types: number;
}
