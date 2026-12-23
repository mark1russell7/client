/**
 * The catalog entry of an event type, as data. The entry has its schema versions, its key fields and its owner. It
 * also has its producers, its scope rule and its retention rule.
 *
 * - The decoder refuses each value outside the format, and names the path of the first bad field.
 * - The decoder refuses each unknown field. Thus a misspelled key of a catalog file does not go unseen.
 * - This module holds the format only. It does not evaluate a scope rule, and it names no event type.
 *
 * This module has no hash code, no browser import and no Node import.
 */

import { err, mapResult, ok } from "@mark1russell7/optional";
import {
  decodeAbsentOr,
  decodeArray,
  decodeBoolean,
  decodeError,
  decodeFields,
  decodeOneOf,
  decodeRecord,
  decodeUniqueList,
  decoderOf,
  isRecord,
  readTime,
  type Decoder,
  type Fields,
} from "@mark1russell7/optional/read";
import { decodeSource, decodeTypeName } from "./envelope.js";
import { decodeEventOptions, type EventOptions } from "./options.js";
import { decodeCount, decodeExactText, present } from "./read.js";

/** The name of draft 2020-12 of JSON Schema. A schema of a version has no `$schema`, or this value. */
export const JSON_SCHEMA_DRAFT: string = "https://json-schema.org/draft/2020-12/schema";

/**
 * The fields of the envelope that a key field can name. The producer sets each of them. Thus a key field does not
 * name the id, the trace context or a field that the log sets.
 */
export const KEY_ROOTS: readonly string[] = ["source", "type", "schemaversion", "time", "subject", "data", "dataref", "workspace", "causationid"];

/** The kind of a scope rule: the readers of the events of a type. */
export type ScopeKind = "workspace" | "role" | "owner" | "public";

/** The kinds of a scope rule. */
export const SCOPE_KINDS: readonly ScopeKind[] = ["workspace", "role", "owner", "public"];

/** The scope rule of an event type. The host of the log evaluates it. */
export interface ScopeRule {
  /** The kind of the rule. */
  readonly rule: ScopeKind;
  /** The name of a row rule that refines the kind, for example `document`. */
  readonly row?: string;
}

/** The retention rule of an event type: the log keeps its events, or prunes them after an age in days. */
export type Retention = "keep" | { readonly maxAgeDays: number };

/** One version of the schema of the data of an event type. */
export interface SchemaVersion {
  /** The version: a whole number from 1. */
  readonly version: number;
  /** The JSON Schema of the data, of draft 2020-12. */
  readonly schema: Fields;
  /** The day that the version started, for example `2026-01-02`. */
  readonly started: string;
  /** True when no stored event has the version. A new event cannot have a retired version. */
  readonly retired?: boolean;
}

/** One producer of an event type: an actor that can append the type, and the `source` values that it can use. */
export interface Producer {
  /** The id of the producer. */
  readonly id: string;
  /** The `source` values of the events of the producer. */
  readonly sources: readonly string[];
}

/** The catalog entry of one event type. */
export interface EventTypeEntry {
  /** The name of the type, for example `document.changed`. */
  readonly type: string;
  /** The title that a page shows. */
  readonly title: string;
  /** The description that a page shows. */
  readonly description: string;
  /** The id of the owner of the type. */
  readonly owner: string;
  /** The key fields of one occurrence, as paths in the envelope, for example `["data.id", "time"]`. */
  readonly key: readonly string[];
  /** The versions of the schema of the data. */
  readonly versions: readonly SchemaVersion[];
  /** The scope rule of the type. */
  readonly scope: ScopeRule;
  /** The retention rule of the type. The default is `keep`. A rule with another form is the switch `retention` of `options`. */
  readonly retention: Retention;
  /** The switches of the type that are not at their defaults. `settingsOf` gives each switch. */
  readonly options?: EventOptions;
  /** The names of the collections or fields whose values can go into the data. The default is none. */
  readonly values: readonly string[];
  /** True when a workflow can start from an event of the type. The default is false. */
  readonly starts: boolean;
  /** The producers that can append the type. An entry with no producer fails its check. */
  readonly producers: readonly Producer[];
}

/** This function gives the segments of a key field: the names between its `.` characters. */
export function keySegments(path: string): readonly string[] {
  // path-check: The path of a field in an event envelope (`data.id`), not a procedure path.
  return path.split(".");
}

/** This decoder gives a key field: a name of `KEY_ROOTS`, or a path in `data`. */
const decodeKeyField: Decoder<string> = decoderOf((value) => {
  if (typeof value !== "string" || !value.isWellFormed()) return undefined;
  const [root, ...rest] = keySegments(value);
  const good = root !== undefined && KEY_ROOTS.includes(root) && (rest.length === 0 || root === "data") && rest.every((segment) => segment.length > 0);
  return good ? value : undefined;
}, "a field that the producer sets, or a path in data, for example data.id");

/** This decoder gives a calendar day, for example `2026-01-02`. It refuses a day that its month does not have. */
const decodeDay: Decoder<string> = decoderOf(
  (value) => (typeof value === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) && readTime(value) !== undefined ? value : undefined),
  "a day, for example 2026-01-02",
);

/** This decoder gives a JSON Schema: a record with no `$schema`, or with the name of draft 2020-12. */
const decodeSchema: Decoder<Fields> = (value) => {
  const schema = decodeRecord(value);
  if (schema.tag === "err") return schema;
  const draft = schema.value["$schema"];
  return draft === undefined || draft === JSON_SCHEMA_DRAFT ? schema : err(decodeError(["$schema"], `the text ${JSON_SCHEMA_DRAFT}`, draft));
};

const decodeVersionFields = decodeFields({ version: decodeCount, schema: decodeSchema, started: decodeDay, retired: decodeAbsentOr(decodeBoolean) }, { unknown: "refuse" });

const decodeVersion: Decoder<SchemaVersion> = (value) => mapResult(decodeVersionFields(value), (fields): SchemaVersion => present(fields));

const decodeScopeFields = decodeFields({ rule: decodeOneOf(SCOPE_KINDS, "workspace, role, owner or public"), row: decodeAbsentOr(decodeExactText) }, { unknown: "refuse" });

const decodeScope: Decoder<ScopeRule> = (value) => mapResult(decodeScopeFields(value), (fields): ScopeRule => present(fields));

const decodeMaxAge = decodeFields({ maxAgeDays: decodeCount }, { unknown: "refuse" });

const decodeRetention: Decoder<Retention> = (value) => {
  if (value === "keep") return ok(value);
  return isRecord(value) ? decodeMaxAge(value) : err(decodeError([], "the text keep, or a record with maxAgeDays", value));
};

const decodeProducer: Decoder<Producer> = decodeFields(
  { id: decodeExactText, sources: decodeUniqueList(decodeSource, "one source or more", (source) => source) },
  { unknown: "refuse" },
);

const decodeEntryFields = decodeFields(
  {
    type: decodeTypeName,
    title: decodeExactText,
    description: decodeExactText,
    owner: decodeExactText,
    key: decodeUniqueList(decodeKeyField, "one key field or more", (field) => field),
    versions: decodeUniqueList(decodeVersion, "one version or more", (version) => version.version),
    scope: decodeScope,
    retention: decodeAbsentOr(decodeRetention),
    options: decodeAbsentOr(decodeEventOptions),
    values: decodeAbsentOr(decodeArray(decodeExactText)),
    starts: decodeAbsentOr(decodeBoolean),
    producers: decodeUniqueList(decodeProducer, "one producer or more", (producer) => producer.id),
  },
  { unknown: "refuse" },
);

/**
 * This decoder gives the catalog entry of an event type, or the path of its first bad field.
 *
 * - The lists `key`, `versions` and `producers` have one item or more, and no item two times.
 * - Each producer has one source or more.
 * - An absent `retention` gives `keep`. An absent `values` gives no values. An absent `starts` gives false.
 * - An entry with the field `retention` and the switch `retention` fails, because the two can disagree.
 */
export const decodeCatalogEntry: Decoder<EventTypeEntry> = (value) => {
  const decoded = decodeEntryFields(value);
  if (decoded.tag === "err") return decoded;
  const { retention, values = [], starts = false, options, ...fields } = decoded.value;
  if (retention !== undefined && options?.retention !== undefined) return err(decodeError(["options", "retention"], "no value: the field retention of the entry has the rule", options.retention));
  return ok({ ...fields, retention: retention ?? "keep", values, starts, ...(options === undefined ? {} : { options }) });
};
