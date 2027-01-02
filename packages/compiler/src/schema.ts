/**
 * The check of an input against the JSON Schema of a procedure (the manifest gives draft-07).
 *
 * The compiler knows only a part of an input before the run: the literals, and the keys of an
 * object whose values are calls. This validator works on such a partial value (a shape). It
 * reports only a definite problem: a value that the compiler knows and that the schema refuses.
 * A part that the compiler does not know agrees with each schema.
 */

import { isOk } from "@mark1russell7/optional";
import { schemaChecker, type SchemaChecker } from "@mark1russell7/optional/schema";
import { isPlainObject } from "@procedures/client/browser";
import { childPointer, type IRNode, type Pointer } from "./ir.js";
import { MAX_PATTERN_STEPS, patternSteps } from "./pattern-cost.js";

/** A partial value: what the compiler knows of a value before the run. */
export type Shape =
  | { readonly kind: "known"; readonly value: unknown; readonly pointer: Pointer }
  | { readonly kind: "unknown"; readonly pointer: Pointer }
  | { readonly kind: "object"; readonly entries: ReadonlyMap<string, Shape>; readonly pointer: Pointer }
  | { readonly kind: "array"; readonly items: readonly Shape[]; readonly pointer: Pointer };

/** The shape of the value of a node. */
export function shapeOf(node: IRNode): Shape {
  switch (node.kind) {
    case "literal":
      return { kind: "known", value: node.value, pointer: node.pointer };
    case "object":
      return { kind: "object", entries: new Map(node.entries.map((entry) => [entry.key, shapeOf(entry.value)])), pointer: node.pointer };
    case "array":
      return { kind: "array", items: node.items.map(shapeOf), pointer: node.pointer };
    default:
      return { kind: "unknown", pointer: node.pointer };
  }
}

/** The shape of an input with the parent context of control flow (`callOperand()`). */
export function withExtra(shape: Shape, extra: Readonly<Record<string, unknown>>): Shape {
  const keys = Object.keys(extra);
  if (keys.length === 0) return shape;
  const extraEntries = keys.map((key): [string, Shape] => [key, { kind: "known", value: extra[key], pointer: shape.pointer }]);
  switch (shape.kind) {
    case "object":
      return { kind: "object", entries: new Map([...shape.entries, ...extraEntries]), pointer: shape.pointer };
    case "known": {
      const value = shape.value;
      const base = typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
      return { kind: "known", value: { ...base, ...extra }, pointer: shape.pointer };
    }
    case "array":
      return { kind: "known", value: { ...extra }, pointer: shape.pointer };
    case "unknown":
      return shape;
  }
}

/** One problem of an input. */
export interface SchemaIssue {
  /** The pointer of the part of the program. */
  readonly pointer: Pointer;
  /** The path in the input: `filter.status` or `items[2]`. */
  readonly path: string;
  readonly message: string;
  /** True: a pattern refuses the value. The schema of the procedure can accept it, because a JSON Schema has no flags. */
  readonly inexact?: boolean;
}

type Schema = boolean | Record<string, unknown>;

/** The JSON type of a known value, or undefined for a value that JSON does not have. */
function jsonType(value: unknown): string | undefined {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  switch (typeof value) {
    case "string":
      return "string";
    case "number":
      return Number.isFinite(value) ? "number" : undefined;
    case "boolean":
      return "boolean";
    case "object":
      return isPlainObject(value) ? "object" : undefined;
    case "undefined":
      return "undefined";
    default:
      return undefined;
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => deepEqual(item, b[index]));
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  return keysA.length === keysB.length && keysA.every((key) => Object.hasOwn(b, key) && deepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

function pathText(path: readonly (string | number)[]): string {
  let text = "";
  for (const part of path) text += typeof part === "number" ? `[${part}]` : text === "" ? part : `.${part}`;
  return text;
}

/** The shape of a known value: an object or an array gives entries, so a problem has a path. */
function expand(shape: Shape): Shape {
  if (shape.kind !== "known") return shape;
  const value = shape.value;
  if (Array.isArray(value)) {
    return { kind: "array", items: value.map((item, index): Shape => ({ kind: "known", value: item, pointer: childPointer(shape.pointer, index) })), pointer: shape.pointer };
  }
  if (isPlainObject(value)) {
    return {
      kind: "object",
      entries: new Map(Object.entries(value).map(([key, item]): [string, Shape] => [key, { kind: "known", value: item, pointer: childPointer(shape.pointer, key) }])),
      pointer: shape.pointer,
    };
  }
  return shape;
}

/** The JSON type of a shape, or undefined when the compiler does not know it. */
function typeOfShape(shape: Shape): string | undefined {
  switch (shape.kind) {
    case "object":
      return "object";
    case "array":
      return "array";
    case "known":
      return jsonType(shape.value);
    case "unknown":
      return undefined;
  }
}

function typeMatches(actual: string, expected: unknown, value: unknown): boolean {
  const types = Array.isArray(expected) ? expected : [expected];
  return types.some((type) => type === actual || (type === "integer" && actual === "number" && Number.isInteger(value)) || (type === "number" && actual === "integer"));
}

/** A rule of a schema that the check did not apply. A verdict with such a rule is not complete. */
export interface SchemaProblem {
  /** The keyword of the rule, for example `$ref`. An empty text is the limit of the whole check. */
  readonly keyword: string;
  readonly message: string;
}

/** The result of `examineShape()`. */
export interface ShapeReport {
  /** The definite problems of the value. */
  readonly issues: SchemaIssue[];
  /** The rules that the check did not apply. */
  readonly problems: SchemaProblem[];
}

/** The options of `examineShape()`. */
export interface ShapeOptions {
  /** True: the schema comes from a caller. The check then does not run a pattern that can take long on its text. */
  readonly untrustedSchema?: boolean | undefined;
}

/** The deepest nesting of schemas that the check goes into: a deeper one is a problem and no stack overflow. */
const MAX_DEPTH = 500;
/** The largest count of steps: one schema on one value is a step. */
const MAX_STEPS = 2_000_000;
/** The largest count of steps for all the patterns of an untrusted schema on all the texts of the value. */
const MAX_STEPS_OF_PATTERNS = 5_000_000;

/** The keywords that apply more schemas to the same value. Only these can repeat the same work. */
const SAME_VALUE = ["$ref", "allOf", "anyOf", "oneOf"];

type Verdict = { readonly ok: boolean; readonly issues: readonly SchemaIssue[] };

class Validator {
  private readonly root: Schema;
  private readonly untrusted: boolean;

  /** The problems of the value. A failed branch has a set of its own, and the check forgets it. */
  issues = new Set<SchemaIssue>();
  readonly problems = new Map<string, SchemaProblem>();
  private depth = 0;
  private steps = 0;
  private stepsOfPatterns = 0;
  /** The verdicts of the schemas that apply more schemas: `undefined` while the check is in the schema. */
  private readonly verdicts = new Map<object, Map<Shape, Verdict | undefined>>();
  private readonly expanded = new Map<Shape, Shape>();
  /** The checkers of the home for the rules of one text or one number. */
  private readonly rules = new Map<string, SchemaChecker | undefined>();

  constructor(root: Schema, options: ShapeOptions) {
    this.root = root;
    this.untrusted = options.untrustedSchema === true;
  }

  private issue(shape: Shape, path: readonly (string | number)[], message: string, inexact = false): false {
    this.issues.add({ pointer: shape.pointer, path: pathText(path), message, ...(inexact ? { inexact } : {}) });
    return false;
  }

  private problem(keyword: string, message: string): void {
    this.problems.set(`${keyword} ${message}`, { keyword, message });
  }

  /** True when the check can do more steps. After the last one, each rest agrees, and the report has a problem. */
  private spend(steps: number): boolean {
    this.steps += steps;
    if (this.steps <= MAX_STEPS) return true;
    this.problem("", `the check stopped after ${MAX_STEPS} steps`);
    return false;
  }

  private resolve(ref: string): Schema | undefined {
    if (!ref.startsWith("#")) return undefined;
    let pointer = ref.slice(1);
    try {
      pointer = decodeURIComponent(pointer);
    } catch {
      // A bad escape stays as it is, so the pointer finds a key with this text or nothing
    }
    let current: unknown = this.root;
    for (const part of pointer.split("/").filter((segment) => segment !== "")) {
      const key = part.replace(/~1/g, "/").replace(/~0/g, "~");
      if (current === null || typeof current !== "object" || !Object.hasOwn(current, key)) return undefined;
      current = (current as Record<string, unknown>)[key];
    }
    return typeof current === "boolean" || (typeof current === "object" && current !== null) ? (current as Schema) : undefined;
  }

  /** True when the shape agrees with the schema (no definite problem). The problems go to `issues`. */
  validate(shape: Shape, schema: Schema | undefined, path: readonly (string | number)[]): boolean {
    if (schema === undefined || schema === true) return true;
    if (schema === false) return shape.kind === "unknown" || this.issue(shape, path, "no value is valid here");
    if (shape.kind === "unknown") return true;
    if (!isPlainObject(schema) || !this.spend(1)) return true;
    if (this.depth >= MAX_DEPTH) {
      this.problem("", `the check stopped at ${MAX_DEPTH} levels of schemas`);
      return true;
    }
    this.depth++;
    try {
      return SAME_VALUE.some((keyword) => schema[keyword] !== undefined) ? this.remembered(shape, schema, path) : this.validateObject(shape, schema, path);
    } finally {
      this.depth--;
    }
  }

  /** The verdict of a schema that applies more schemas. The check does the work one time for a schema and a value. */
  private remembered(shape: Shape, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    let verdicts = this.verdicts.get(schema);
    if (!verdicts) this.verdicts.set(schema, (verdicts = new Map()));
    if (verdicts.has(shape)) {
      const known = verdicts.get(shape);
      if (!known) this.problem("$ref", "the schema refers to itself with no step into the value");
      for (const issue of known?.issues ?? []) this.issues.add(issue);
      return known?.ok ?? true;
    }
    verdicts.set(shape, undefined);
    const outer = this.issues;
    this.issues = new Set();
    const ok = this.validateObject(shape, schema, path);
    const issues = [...this.issues];
    this.issues = outer;
    for (const issue of issues) outer.add(issue);
    verdicts.set(shape, { ok, issues });
    return ok;
  }

  /** The result of a list of forms: one agrees, or none agrees. `inexact` tells that only an inexact rule refused a form. */
  private branches(shape: Shape, schemas: unknown, path: readonly (string | number)[]): "one" | "none" | "inexact" {
    if (!Array.isArray(schemas)) return "one";
    const outer = this.issues;
    let result: "none" | "inexact" = "none";
    try {
      for (const branch of schemas) {
        this.issues = new Set();
        if (this.validate(shape, branch as Schema, path)) return "one";
        if ([...this.issues].every((issue) => issue.inexact)) result = "inexact";
      }
    } finally {
      this.issues = outer;
    }
    return result;
  }

  private validateObject(shape: Shape, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    let ok = true;
    const ref = schema["$ref"];
    if (typeof ref === "string") {
      const target = this.resolve(ref);
      if (target === undefined) this.problem("$ref", `no schema is at ${ref}`);
      else ok = this.validate(shape, target, path) && ok;
    }
    if (Array.isArray(schema["allOf"])) for (const part of schema["allOf"]) ok = this.validate(shape, part as Schema, path) && ok;
    for (const key of ["anyOf", "oneOf"]) {
      if (schema[key] === undefined) continue;
      const result = this.branches(shape, schema[key], path);
      if (result !== "one") ok = this.issue(shape, path, "the value agrees with none of the allowed forms", result === "inexact");
    }

    const actual = typeOfShape(shape);
    const value = shape.kind === "known" ? shape.value : undefined;
    if (actual === undefined) return ok;
    if (schema["type"] !== undefined && !typeMatches(actual, schema["type"], value)) {
      const expected = Array.isArray(schema["type"]) ? schema["type"].join(" or ") : String(schema["type"]);
      return this.issue(shape, path, `expected ${expected}, got ${actual}`);
    }
    const options = Array.isArray(schema["enum"]) ? (schema["enum"] as unknown[]) : undefined;
    if (options && !this.spend(options.length)) return ok;
    if (shape.kind === "known" && actual !== "object" && actual !== "array") {
      if (options && !options.some((option) => deepEqual(option, value))) {
        ok = this.issue(shape, path, `expected one of ${options.map((option) => JSON.stringify(option)).join(", ")}`);
      }
      if (Object.hasOwn(schema, "const") && !deepEqual(schema["const"], value)) {
        ok = this.issue(shape, path, `expected ${JSON.stringify(schema["const"])}`);
      }
      if (actual === "string") ok = this.string(shape, value as string, schema, path) && ok;
      if (actual === "number" || actual === "integer") ok = this.number(shape, value as number, schema, path) && ok;
      return ok;
    }
    const expanded = this.expand(shape);
    if (expanded.kind === "object") ok = this.properties(expanded, schema, path) && ok;
    if (expanded.kind === "array") ok = this.items(expanded, schema, path) && ok;
    if (shape.kind === "known" && (options || Object.hasOwn(schema, "const"))) {
      if (!(options ?? [schema["const"]]).some((option) => deepEqual(option, value))) ok = this.issue(shape, path, "the value is not one of the allowed values");
    }
    return ok;
  }

  /** The parts of a value: the same parts for each schema, so a remembered verdict finds them. */
  private expand(shape: Shape): Shape {
    if (shape.kind !== "known") return shape;
    let expanded = this.expanded.get(shape);
    if (!expanded) this.expanded.set(shape, (expanded = expand(shape)));
    return expanded;
  }

  /**
   * True when a text or a number agrees with one rule. The home of the schema check gives the rule: a length counts
   * code points, and a multiple is exact on the decimal text. `undefined`: the check did not apply the rule.
   */
  private agrees(keyword: "minLength" | "maxLength" | "pattern" | "multipleOf", rule: unknown, value: string | number, holder: string = keyword): boolean | undefined {
    const key = `${keyword} ${String(rule)}`;
    if (!this.rules.has(key)) {
      const checker = schemaChecker({ [keyword]: rule });
      this.rules.set(key, isOk(checker) ? checker.value : undefined);
    }
    const checker = this.rules.get(key);
    if (!checker) {
      this.problem(holder, `the rule ${JSON.stringify(rule)} is not valid`);
      return undefined;
    }
    if (keyword === "pattern" && this.untrusted && !this.canRun(rule as string, value as string, holder)) return undefined;
    return isOk(checker(value));
  }

  /** True when a pattern of a caller has a small count of steps on a text, and all the patterns together also. */
  private canRun(pattern: string, text: string, holder: string): boolean {
    if (this.stepsOfPatterns <= MAX_STEPS_OF_PATTERNS) {
      const steps = patternSteps(pattern, text);
      this.stepsOfPatterns += steps;
      if (steps > MAX_PATTERN_STEPS) {
        this.problem(holder, `the pattern ${JSON.stringify(pattern)} can take too long on a text of ${text.length} characters`);
        return false;
      }
      if (this.stepsOfPatterns <= MAX_STEPS_OF_PATTERNS) return true;
    }
    this.problem(holder, `the check of the patterns stopped after ${MAX_STEPS_OF_PATTERNS} steps`);
    return false;
  }

  private string(shape: Shape, value: string, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    const { minLength, maxLength, pattern } = schema;
    let ok = true;
    if (minLength !== undefined && this.agrees("minLength", minLength, value) === false) ok = this.issue(shape, path, `expected a string of ${minLength} characters or more`);
    if (maxLength !== undefined && this.agrees("maxLength", maxLength, value) === false) ok = this.issue(shape, path, `expected a string of ${maxLength} characters or fewer`);
    // A JSON Schema has no flags, so the pattern of the procedure can accept more texts than its text tells
    if (pattern !== undefined && this.agrees("pattern", pattern, value) === false) ok = this.issue(shape, path, `expected a string that matches ${pattern}`, true);
    return ok;
  }

  private number(shape: Shape, value: number, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    const { minimum, maximum, exclusiveMinimum, exclusiveMaximum, multipleOf } = schema;
    let ok = true;
    if (typeof minimum === "number" && (exclusiveMinimum === true ? value <= minimum : value < minimum)) {
      ok = this.issue(shape, path, `expected a number ${exclusiveMinimum === true ? "greater than" : "of"} ${minimum}${exclusiveMinimum === true ? "" : " or more"}`);
    }
    if (typeof maximum === "number" && (exclusiveMaximum === true ? value >= maximum : value > maximum)) {
      ok = this.issue(shape, path, `expected a number ${exclusiveMaximum === true ? "less than" : "of"} ${maximum}${exclusiveMaximum === true ? "" : " or less"}`);
    }
    if (typeof exclusiveMinimum === "number" && value <= exclusiveMinimum) ok = this.issue(shape, path, `expected a number greater than ${exclusiveMinimum}`);
    if (typeof exclusiveMaximum === "number" && value >= exclusiveMaximum) ok = this.issue(shape, path, `expected a number less than ${exclusiveMaximum}`);
    if (multipleOf !== undefined && this.agrees("multipleOf", multipleOf, value) === false) ok = this.issue(shape, path, `expected a multiple of ${multipleOf}`);
    return ok;
  }

  private properties(shape: Extract<Shape, { kind: "object" }>, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    let ok = true;
    const properties = isPlainObject(schema["properties"]) ? schema["properties"] : {};
    const present = (key: string): boolean => {
      const entry = shape.entries.get(key);
      return entry !== undefined && !(entry.kind === "known" && entry.value === undefined);
    };
    if (Array.isArray(schema["required"]) && this.spend(schema["required"].length)) {
      for (const key of schema["required"]) {
        if (typeof key === "string" && !present(key)) ok = this.issue(shape, [...path, key], "the input has no value for this required key");
      }
    }
    const patterns = isPlainObject(schema["patternProperties"]) ? Object.entries(schema["patternProperties"]) : [];
    const additional = schema["additionalProperties"];
    for (const [key, entry] of shape.entries) {
      if (entry.kind === "known" && entry.value === undefined) continue;
      if (!this.spend(1 + patterns.length)) return ok;
      const place = [...path, key];
      let examined = false;
      if (Object.hasOwn(properties, key)) {
        examined = true;
        ok = this.validate(entry, properties[key] as Schema, place) && ok;
      }
      for (const [pattern, value] of patterns) {
        const agrees = this.agrees("pattern", pattern, key, "patternProperties");
        // A pattern that did not run can have this key, so `additionalProperties` cannot refuse it
        if (agrees !== false) examined = true;
        if (agrees) ok = this.validate(entry, value as Schema, place) && ok;
      }
      if (examined) continue;
      if (additional === false) ok = this.issue(entry, place, "the schema does not allow this key");
      else if (typeof additional === "object" && additional !== null) ok = this.validate(entry, additional as Schema, place) && ok;
    }
    return ok;
  }

  private items(shape: Extract<Shape, { kind: "array" }>, schema: Record<string, unknown>, path: readonly (string | number)[]): boolean {
    let ok = true;
    const minItems = schema["minItems"];
    const maxItems = schema["maxItems"];
    if (typeof minItems === "number" && shape.items.length < minItems) ok = this.issue(shape, path, `expected ${minItems} items or more`);
    if (typeof maxItems === "number" && shape.items.length > maxItems) ok = this.issue(shape, path, `expected ${maxItems} items or fewer`);
    const prefix = Array.isArray(schema["prefixItems"]) ? schema["prefixItems"] : Array.isArray(schema["items"]) ? schema["items"] : undefined;
    const rest = prefix ? (Array.isArray(schema["items"]) ? schema["additionalItems"] : schema["items"]) : schema["items"];
    shape.items.forEach((item, index) => {
      const itemSchema = prefix && index < prefix.length ? prefix[index] : rest;
      if (itemSchema !== undefined) ok = this.validate(item, itemSchema as Schema, [...path, index]) && ok;
    });
    return ok;
  }
}

/**
 * This function examines a partial input against a JSON Schema. It gives the definite problems of the input. It also
 * gives each rule of the schema that it did not apply. Such a rule is a `$ref` with no target, a pattern that is not
 * valid, or a check that is too long.
 */
export function examineShape(shape: Shape, schema: unknown, options: ShapeOptions = {}): ShapeReport {
  if (schema === undefined || schema === null || (typeof schema !== "object" && typeof schema !== "boolean")) return { issues: [], problems: [] };
  const validator = new Validator(schema as Schema, options);
  validator.validate(shape, schema as Schema, []);
  // Two schemas can refuse one value for the same reason
  const issues = new Map([...validator.issues].map((issue) => [`${issue.pointer} ${issue.path} ${issue.message}`, issue]));
  return { issues: [...issues.values()], problems: [...validator.problems.values()] };
}

/** This function gives the definite problems of a partial input against a JSON Schema. */
export function checkShape(shape: Shape, schema: unknown): SchemaIssue[] {
  return examineShape(shape, schema).issues;
}

/** The value of a shape that the compiler knows fully, or undefined. */
export function knownValue(shape: Shape): { readonly value: unknown } | undefined {
  switch (shape.kind) {
    case "known":
      return { value: shape.value };
    case "unknown":
      return undefined;
    case "array": {
      const items = shape.items.map(knownValue);
      return items.every((item) => item !== undefined) ? { value: items.map((item) => item.value) } : undefined;
    }
    case "object": {
      const entries = [...shape.entries].map(([key, entry]) => [key, knownValue(entry)] as const);
      return entries.every(([, entry]) => entry !== undefined) ? { value: Object.fromEntries(entries.map(([key, entry]) => [key, entry!.value])) } : undefined;
    }
  }
}
