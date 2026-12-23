/**
 * The validator of a document container: the fields and the rules as one JSON Schema with the stored names. A store holds
 * it, so the store refuses a bad document of a different program too. It does not refuse a document that the core accepts:
 * a rule with a word that stores read in different ways stays with the core.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { ValueType } from "../catalog/shapes.js";
import type { DocumentField, DocumentForm, DocumentRule } from "./form.js";

/** A JSON Schema as data. */
export type JsonSchema = Readonly<Record<string, unknown>>;

/** The words of a rule that each store reads in one way, with the form of the value. */
const PLAIN: ReadonlySet<string> = new Set(["minLength", "maxLength", "minimum", "maximum", "minItems", "maxItems", "uniqueItems", "minProperties", "maxProperties", "enum"]);
const LISTS: ReadonlySet<string> = new Set(["allOf", "anyOf", "oneOf"]);
/** The words that refuse no value. */
const NOTES: ReadonlySet<string> = new Set(["title", "description", "$comment", "examples", "default", "format"]);

/** This function gives the words of a type. A store can have no type `integer`, so a whole number is a multiple of one. */
function typeWords({ type, items }: ValueType): JsonSchema {
  if (type === undefined) return {};
  if (type === "integer") return { type: "number", multipleOf: 1 };
  return { type, ...(type === "array" && items !== undefined ? { items: typeWords(items) } : {}) };
}

/** This function gives a rule in the words that each store reads, or nothing. */
export function portableRule(schema: unknown): JsonSchema | undefined {
  if (!isRecord(schema)) return undefined;
  const words: Record<string, unknown> = {};
  for (const [word, value] of Object.entries(schema)) {
    if (NOTES.has(word)) continue;
    // Two stores can compare the objects and the lists of an `enum` in two ways.
    if (word === "enum" && (value as unknown[]).some((one) => typeof one === "object" && one !== null)) return undefined;
    if (PLAIN.has(word)) words[word] = value;
    // The parts of a decimal number are not exact, and two stores can round them in two ways.
    else if (word === "multipleOf" && Number.isInteger(value)) words[word] = value;
    else if (word === "type" && typeof value === "string" && value !== "integer") words[word] = value;
    else if (LISTS.has(word)) {
      const parts = (value as unknown[]).map(portableRule);
      if (parts.includes(undefined)) return undefined;
      words[word] = parts;
    } else if (word === "not" || word === "items") {
      const part = portableRule(value);
      if (part === undefined) return undefined;
      words[word] = part;
    } else return undefined;
  }
  return words;
}

/** This function gives the schema of a value that can be empty, or not. */
const emptyOr = (schema: JsonSchema, required: boolean): JsonSchema => (required || Object.keys(schema).length === 0 ? schema : { anyOf: [{ type: "null" }, schema] });

/** This function puts the schema of a level at the objects of a type. They are the items of a list, or the value itself. */
function atObjects(value: ValueType, level: JsonSchema): JsonSchema {
  return value.type === "array" ? { type: "array", items: atObjects(value.items!, level) } : level;
}

/** This function gives the schema of one level of a document. */
function levelSchema(level: readonly DocumentField[], rules: ReadonlyMap<string, readonly JsonSchema[]>, more: JsonSchema): JsonSchema {
  if (level.length === 0) return { type: "object" };
  const required = level.filter((field) => field.required && !field.dropped).map(({ stored }) => stored);
  const properties = level.map(({ id, stored, value, required: isRequired, dropped, fields }): [string, JsonSchema] => {
    if (dropped) return [stored, {}];
    // A required field of each type refuses only the empty value.
    const words = fields !== undefined ? atObjects(value, levelSchema(fields, rules, {})) : isRequired && value.type === undefined ? { not: { type: "null" } } : typeWords(value);
    // The only value of the type `null` is an empty value, and no rule checks one.
    const own = value.type === "null" ? [] : (rules.get(id) ?? []);
    return [stored, emptyOr(own.length === 0 ? words : { ...words, allOf: own }, isRequired)];
  });
  return { type: "object", ...(required.length === 0 ? {} : { required }), properties: { ...Object.fromEntries(properties), ...more }, additionalProperties: false };
}

/** This function gives the portable rules of the fields, by the id of the field. */
function rulesOf(rules: readonly DocumentRule[]): Map<string, JsonSchema[]> {
  const found = new Map<string, JsonSchema[]>();
  for (const { field, schema } of rules) {
    const words = field === undefined ? undefined : portableRule(schema);
    if (words !== undefined && Object.keys(words).length > 0) found.set(field!.id, [...(found.get(field!.id) ?? []), words]);
  }
  return found;
}

/**
 * This function gives the validator of a container.
 *
 * @param own The names of the fields that the store adds to each document
 */
export function validatorOf(form: DocumentForm, own: readonly string[] = []): JsonSchema {
  return levelSchema(form.fields, rulesOf(form.rules), Object.fromEntries(own.map((name) => [name, {}])));
}
