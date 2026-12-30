/**
 * The check of a JSON value against a JSON Schema (`json.validate`).
 *
 * The check is the one of `@mark1russell7/optional/schema`: all of draft 2020-12, with `format` as
 * an annotation. This module adds no rule of its own to the verdict. It adds the four parts below.
 *
 * - The limits. Each check has a most number of steps, of levels and of errors. A check that stops
 *   before it has a verdict gives `valid: false`, `stoppedAt`, and the limit in `unchecked`.
 * - The patterns. By default a pattern of the schema must have a linear time, so a short pattern
 *   cannot hold the process. The option `patterns: "any"` is for a schema that the program trusts.
 * - The bad schema. A schema with a `$ref` with no target, a bad pattern or another dialect throws
 *   `INVALID_SCHEMA`. It does not give a verdict.
 * - The words that are not keywords. The check ignores a word that draft 2020-12 does not have, for
 *   example a typing error. `unchecked` lists each one, so a verdict is complete only when
 *   `unchecked` is empty.
 */

import { ANNOTATION_KEYWORDS, checkSchema, SUPPORTED_KEYWORDS, type SchemaError, type SchemaProblem } from "@mark1russell7/optional/schema";
import { readPointer } from "@mark1russell7/optional/read";
import { DEFAULT_MAX_DEPTH, isPlainObject, JsonError, limitOf, type JsonValue } from "./value.js";

/** One problem of a value. */
export interface ValidationIssue {
  /** The JSON Pointer of the part of the value. A key that is missing has its own pointer. */
  readonly pointer: string;
  readonly message: string;
}

/** The verdict of a check. */
export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: readonly ValidationIssue[];
  /**
   * The parts that the check did not examine: each word of the schema that is not a keyword of
   * draft 2020-12, and the name of the limit that stopped the check. An empty list means that the
   * verdict is complete.
   */
  readonly unchecked: readonly string[];
  /** The limit that stopped the check before it had a verdict. In this case `valid` is false, and the value can be valid. */
  readonly stoppedAt?: "maxSteps" | "maxDepth";
}

/** The options of the check. */
export interface ValidationOptions {
  /** More schema documents, each at its address. A `$ref` of the schema can refer to them. The check fetches nothing. */
  readonly schemas?: Readonly<Record<string, unknown>> | undefined;
  /**
   * The rule for the regular expressions of the schema. `linear`, the default, refuses a pattern
   * whose time can grow faster than the text. `any` accepts each pattern: use it only for a schema
   * that the program trusts.
   */
  readonly patterns?: "linear" | "any" | undefined;
  /** The most steps of the check. The default is `DEFAULT_CHECK_STEPS`. `Infinity` removes the limit. */
  readonly maxSteps?: number | undefined;
  /** The most levels of schemas in schemas. The default is 1000. */
  readonly maxDepth?: number | undefined;
  /** The most errors of a verdict. The default is 10,000. */
  readonly maxErrors?: number | undefined;
}

/** The most steps of one check by default. A step is one schema on one part of the value. */
export const DEFAULT_CHECK_STEPS = 3_000_000;

/** The most errors of one verdict by default. */
const DEFAULT_MAX_ERRORS = 10_000;

/** The most problems of a bad schema that one message names. */
const PROBLEMS_IN_MESSAGE = 5;

/** The longest pointer that one message has. */
const POINTER_IN_MESSAGE = 200;

/** True for a limit that ends a check before it has a verdict. After `maxErrors` the value is not valid in each case. */
const isStop = (keyword: string): keyword is "maxSteps" | "maxDepth" => keyword === "maxSteps" || keyword === "maxDepth";

/** The words that the check reads. `definitions` is the older name of `$defs`, and the check reads its schemas. */
const KNOWN: ReadonlySet<string> = new Set([...SUPPORTED_KEYWORDS, ...ANNOTATION_KEYWORDS, "definitions"]);

/** The keywords whose value is one schema. */
const ONE_SCHEMA = ["additionalProperties", "items", "not", "if", "then", "else", "contains", "propertyNames", "unevaluatedItems", "unevaluatedProperties"];
/** The keywords whose value is a list of schemas. */
const SCHEMA_LIST = ["allOf", "anyOf", "oneOf", "prefixItems"];
/** The keywords whose value is a map of schemas. */
const SCHEMA_MAP = ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"];

/** The target of a reference with a JSON Pointer, or undefined: `local` tells that the reference names no other record. */
function targetOf(reference: unknown): { readonly local: boolean; readonly pointer: string } | undefined {
  if (typeof reference !== "string") return undefined;
  const at = reference.indexOf("#/");
  if (at < 0) return undefined;
  try {
    return { local: at === 0, pointer: decodeURIComponent(reference.slice(at + 1)) };
  } catch {
    // A bad percent escape names no schema. The check refuses it when it reads the reference
    return undefined;
  }
}

/** The words that `unknownWords` found, and false for `complete` when it stopped at the limit. */
interface UnknownWords {
  readonly words: readonly string[];
  readonly complete: boolean;
}

/**
 * The words of a schema that are not keywords of draft 2020-12, in alphabetical order. The walk
 * goes to each schema in the documents, and to the target of each `$ref`, which can be outside the
 * keywords that hold schemas. A pointer with no address is relative to its own resource: the
 * document, or the nearest record with an `$id`. For a pointer with an address, the walk tries each
 * resource, so no target stays out of the list. These tries have the limit `maxSteps`.
 */
function unknownWords(documents: readonly unknown[], maxSteps: number): UnknownWords {
  const found = new Set<string>();
  const seen = new Set<unknown>();
  const stack: { node: unknown; root: unknown }[] = documents.map((node) => ({ node, root: node }));
  const roots = new Set<unknown>(documents);
  const pointers = new Set<string>();
  let steps = 0;
  const tryPointer = (root: unknown, pointer: string): void => {
    steps += 1 + (pointer.length >>> 4);
    if (steps <= maxSteps) stack.push({ node: readPointer(root, pointer), root });
  };
  while (stack.length > 0 && steps <= maxSteps) {
    const { node, root: outer } = stack.pop()!;
    if (!isPlainObject(node) || seen.has(node)) continue;
    seen.add(node);
    for (const word of Object.keys(node)) if (!KNOWN.has(word)) found.add(word);
    const root = typeof node["$id"] === "string" ? node : outer;
    if (!roots.has(root)) {
      roots.add(root);
      for (const pointer of pointers) tryPointer(root, pointer);
    }
    const target = targetOf(node["$ref"]);
    if (target?.local) stack.push({ node: readPointer(root, target.pointer), root });
    else if (target && !pointers.has(target.pointer)) {
      pointers.add(target.pointer);
      for (const each of roots) tryPointer(each, target.pointer);
    }
    for (const keyword of ONE_SCHEMA) stack.push({ node: node[keyword], root });
    for (const keyword of SCHEMA_LIST) if (Array.isArray(node[keyword])) for (const item of node[keyword]) stack.push({ node: item, root });
    for (const keyword of SCHEMA_MAP) if (isPlainObject(node[keyword])) for (const item of Object.values(node[keyword])) stack.push({ node: item, root });
  }
  return { words: [...found].sort(), complete: steps <= maxSteps };
}

/** The error of a schema that the check cannot use: a limit of the read of the schema, or a bad schema. */
function badSchema(problems: readonly SchemaProblem[]): JsonError {
  const text = problems
    .slice(0, PROBLEMS_IN_MESSAGE)
    .map(({ document, pointer, problem }) => `"${document}${pointer.slice(0, POINTER_IN_MESSAGE)}": ${problem}`)
    .join("; ");
  const more = problems.length > PROBLEMS_IN_MESSAGE ? `; and ${problems.length - PROBLEMS_IN_MESSAGE} more` : "";
  const code = problems.some((problem) => isStop(problem.keyword)) ? "LIMIT" : "INVALID_SCHEMA";
  return new JsonError(code, `json.validate: the schema is not valid at ${text}${more}`);
}

/** The issue of one error of the check. */
function issueOf({ pointer, keyword, expected, found }: SchemaError): ValidationIssue {
  if (isStop(keyword)) return { pointer, message: `the check stopped at its limit ${keyword}, so it gives no verdict: expected ${expected}` };
  // JSON has no undefined, so a part with nothing is a key that is missing
  if (found === "undefined") return { pointer, message: "the value has no such key, and the schema requires it" };
  return { pointer, message: `expected ${expected}, got ${found}` };
}

/**
 * This function examines a JSON value against a JSON Schema of draft 2020-12. A schema that is not
 * valid throws `INVALID_SCHEMA`. A schema that is too large or too deep to read throws `LIMIT`.
 */
export function validateJson(value: JsonValue, schema: unknown, options: ValidationOptions = {}): ValidationResult {
  const schemas = options.schemas ?? {};
  const maxSteps = limitOf(options.maxSteps, DEFAULT_CHECK_STEPS, "json.validate: maxSteps");
  const result = checkSchema(schema, value, {
    values: "json",
    schemas,
    patterns: options.patterns ?? "linear",
    maxSteps,
    maxDepth: limitOf(options.maxDepth, DEFAULT_MAX_DEPTH, "json.validate: maxDepth"),
    maxErrors: limitOf(options.maxErrors, DEFAULT_MAX_ERRORS, "json.validate: maxErrors"),
  });
  if (result.tag === "err" && result.error.tag === "schema") throw badSchema(result.error.problems);
  const refused = result.tag === "err" ? (result.error as { readonly errors: readonly SchemaError[] }).errors : [];
  const stoppedAt = refused.map((error) => error.keyword).find(isStop);
  const { words, complete } = unknownWords([schema, ...Object.values(schemas)], maxSteps);
  const limits = new Set([...(stoppedAt === undefined ? [] : [stoppedAt]), ...(complete ? [] : ["maxSteps"])]);
  return { valid: refused.length === 0, errors: refused.map(issueOf), unchecked: [...words, ...limits], ...(stoppedAt === undefined ? {} : { stoppedAt }) };
}
