/** The statements that make, change and drop a feature. They are the other way of the reader: a statement of a feature gives the same feature. */

import type { SequenceNumbers } from "../../catalog/shapes.js";
import type { StoreFeature } from "../../contract/features.js";
import { DatastoreRefusal } from "../../contract/refusal.js";
import { quotedName, tableName, type SqlDialect, type SqlFeatures } from "../dialect.js";
import { isRule } from "./read.js";
import { tokensOf } from "./tokens.js";

/** This function gives the parts that are there, with one space between them. */
const joined = (...parts: readonly (string | false | undefined)[]): string => parts.filter((part) => typeof part === "string" && part !== "").join(" ");

/** The fields of a feature that go into a statement as they are. */
const TEXTS = ["text", "where", "options", "event", "head", "type", "arguments"] as const;

/**
 * This function refuses a text that ends its statement or leaves a parenthesis. Such a text changes the parts around it. The body of a
 * trigger and of a routine can have more statements, so only their short parts have this check.
 */
export function checkTexts({ marks }: SqlFeatures, feature: StoreFeature): void {
  const hasBody = feature.kind === "trigger" || feature.kind === "routine";
  for (const field of TEXTS) {
    const text = feature[field];
    if (text === undefined || (hasBody && field === "text")) continue;
    const tokens = tokensOf(marks, text);
    const last = tokens.at(-1);
    const ends = last === undefined ? 0 : last.kind === "mark" && last.value === "(" ? last.depth + 1 : last.depth;
    if (ends !== 0 || tokens.some(({ kind, value, depth }) => depth < 0 || (kind === "mark" && value === ";"))) throw new DatastoreRefusal("BAD_CATALOG", `The field ${field} of the feature "${feature.stored}" is not one part of a statement. It has a semicolon, or a parenthesis with no partner`);
  }
}

/** This function gives the text of a check or a generated column in the list of a table. */
export function clauseOf(dialect: SqlDialect, { kind, stored, text, options, type, kept }: StoreFeature): string {
  const name = quotedName(dialect, stored);
  if (kind === "check") return joined(`CONSTRAINT ${name} CHECK (${text})`, options);
  return joined(name, type, `GENERATED ALWAYS AS (${text})`, kept === true ? "STORED" : "VIRTUAL", options);
}

/** This function tells if a partition is the way of its table to divide its rows. The other partitions are tables of their own. */
export const isDivision = ({ kind, text }: StoreFeature): boolean => kind === "partition" && /^\s*PARTITION\s+BY\b/i.test(text ?? "");

/** This function tells if a feature is a type with a list of values. A type of the other form has parts. */
export const isValueList = ({ kind, text }: StoreFeature): boolean => kind === "type" && /^\s*AS\s+ENUM\b/i.test(text ?? "");

/** This function gives the text of a table with its clauses, each one at its place in the list. */
function tableText(dialect: SqlDialect, { text = "" }: StoreFeature, clauses: readonly StoreFeature[]): string {
  const lines = clauses.filter((one) => !isDivision(one)).sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || 0);
  const divisions = clauses.filter(isDivision).map((one) => one.text);
  if (lines.length === 0) return joined(text, ...divisions);
  const tokens = tokensOf(dialect.features!.marks, text);
  if (tokens[0]?.value !== "(" || tokens[0].kind !== "mark") throw new DatastoreRefusal("BAD_CATALOG", "A check or a generated column is a part of a table with a list of columns");
  const end = tokens.findIndex(({ kind, value, depth }) => kind === "mark" && value === ")" && depth === 0);
  const breaks = [0, ...tokens.flatMap(({ kind, value, depth }, index) => (index < end && depth === 1 && kind === "mark" && value === "," ? [index] : [])), end];
  const items = breaks.slice(1).map((to, index) => text.slice(tokens[breaks[index]!]!.end, tokens[to]!.at).trim()).filter((item) => item !== "");
  for (const line of lines) {
    // The columns come before the first rule of a table.
    const rule = line.kind === "check" ? -1 : items.findIndex((item) => isRule(dialect.features!.marks, item));
    items.splice(line.position ?? (rule === -1 ? items.length : rule), 0, clauseOf(dialect, line));
  }
  return joined(`(${items.join(", ")})`, text.slice(tokens[end]!.end).trim(), ...divisions);
}

/** This function gives the numbers of a sequence as text. */
const numbersOf = ({ start, step, least, most, cache, cycle }: SequenceNumbers, first: string): string =>
  joined(start && `${first} ${start}`, step && `INCREMENT BY ${step}`, least && `MINVALUE ${least}`, most && `MAXVALUE ${most}`, cache && `CACHE ${cache}`, cycle === true && "CYCLE");

/** This function gives the statement that makes a feature. `clauses` are the features in the list of a table with its own text. */
export function makeText(dialect: SqlDialect, feature: StoreFeature, clauses: readonly StoreFeature[] = []): string {
  const { kind, stored, owner, head, text, unique, where, event, type, sequence, routine } = feature;
  // An index and a trigger are in the schema of their table.
  const [name, full, of] = [quotedName(dialect, stored), tableName(dialect, stored), owner === undefined ? "" : tableName(dialect, owner)];
  switch (kind) {
    case "table":
      return joined("CREATE", head, `TABLE ${full}`, tableText(dialect, feature, clauses));
    case "view":
      return joined("CREATE", head, `VIEW ${full}`, text);
    case "kept-view":
      return joined("CREATE", head, `MATERIALIZED VIEW ${full}`, text);
    case "check":
      return `ALTER TABLE ${of} ADD ${clauseOf(dialect, feature)}`;
    case "generated":
      return `ALTER TABLE ${of} ADD COLUMN ${clauseOf(dialect, feature)}`;
    case "sequence":
      return joined("CREATE", `SEQUENCE ${full}`, type && `AS ${type}`, numbersOf(sequence ?? {}, "START WITH"));
    case "index":
      return joined("CREATE", head, unique === true && "UNIQUE", `INDEX ${name} ON ${of}`, text, where !== undefined && `WHERE ${where}`);
    case "partition":
      return joined(`CREATE TABLE ${full} PARTITION OF ${of}`, text);
    case "trigger":
      return joined("CREATE", head, `TRIGGER ${name} ${event} ON ${of}`, text);
    case "routine":
      return joined("CREATE", head, `${routine === "procedure" ? "PROCEDURE" : "FUNCTION"} ${full}`, text);
    case "type":
      return joined(`CREATE TYPE ${full}`, text);
  }
}

/** This function gives the statement that changes the numbers of a sequence. The count goes on from its last number. */
export const alterSequence = (dialect: SqlDialect, { stored, type, sequence }: StoreFeature): string => joined(`ALTER SEQUENCE ${tableName(dialect, stored)}`, type && `AS ${type}`, numbersOf(sequence ?? {}, "START WITH"));

/**
 * This function gives the statements that add the new values of a type, each one at its place. The rows of the tables have the old
 * values, so a type that loses a value or changes its order is a refusal. A type with parts has no change in place.
 */
export function growType(dialect: SqlDialect, before: StoreFeature, after: StoreFeature): readonly string[] {
  // Postgres writes a value with a backslash as a text with an `E` before it.
  const valuesOf = (feature: StoreFeature): string[] => tokensOf(dialect.features!.marks, feature.text!).flatMap(({ kind, value }, index, tokens) => (kind === "text" ? [`${tokens[index - 1]?.value === "E" ? "E" : ""}${value}`] : []));
  const [old, next] = [valuesOf(before), valuesOf(after)];
  const kept = next.filter((value) => old.includes(value));
  if (![before, after].every(isValueList) || kept.join() !== old.join()) throw new DatastoreRefusal("BAD_CATALOG", `The type "${after.stored}" only gets new values. Its rows can have each old one, so make a new type, and move the rows to it`);
  return next.flatMap((value, index) => {
    if (old.includes(value)) return [];
    const following = next.slice(index).find((one) => old.includes(one));
    return [joined(`ALTER TYPE ${tableName(dialect, after.stored)} ADD VALUE ${value}`, following && `BEFORE ${following}`)];
  });
}

/** This function gives the statement that drops a feature. */
export function dropText(dialect: SqlDialect, { kind, stored, owner = "", arguments: types, routine }: StoreFeature): string {
  const [name, full, of] = [quotedName(dialect, stored), tableName(dialect, stored), tableName(dialect, owner)];
  switch (kind) {
    case "table":
    case "partition":
      return `DROP TABLE IF EXISTS ${full}`;
    case "sequence":
      return `DROP SEQUENCE IF EXISTS ${full}`;
    case "view":
      return `DROP VIEW IF EXISTS ${full}`;
    case "kept-view":
      return `DROP MATERIALIZED VIEW IF EXISTS ${full}`;
    case "check":
      return `ALTER TABLE ${of} DROP ${dialect.features!.dropCheck} ${name}`;
    case "generated":
      return `ALTER TABLE ${of} DROP COLUMN ${name}`;
    case "index":
      return dialect.dropIndex(of, stored, owner);
    case "trigger":
      return `DROP TRIGGER IF EXISTS ${name}${dialect.features!.triggerOfTable ? ` ON ${of}` : ""}`;
    case "routine":
      return `DROP ${routine === "procedure" ? "PROCEDURE" : "FUNCTION"} IF EXISTS ${full}${types === undefined ? "" : `(${types})`}`;
    case "type":
      return `DROP TYPE IF EXISTS ${full}`;
  }
}
