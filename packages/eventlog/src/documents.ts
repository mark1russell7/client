/**
 * The event type `db.document.changed`: one write of one document of a table, with the names of the changed fields and
 * no field value.
 *
 * - A producer gives the document before and after the write. `documentChangedFact` gives the fact of the event.
 * - The fact has the table, the id, the names of the changed top-level fields and the removed flag. It also has the
 *   canonical hash of the document after the write. It has no field value.
 * - The JSON Schema of the data refuses each other field. Thus an append refuses an event that holds a value.
 * - `changedRows` folds the events after a cursor into one change for each row. A live query reads those rows again.
 *
 * This module has no browser and no Node import.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { canonicalHash, canonicalJson } from "@mark1russell7/rigor-generators";
import { JSON_SCHEMA_DRAFT, type EventTypeEntry, type Producer, type Retention, type ScopeRule } from "./catalog.js";
import { type EventEnvelope, type JsonValue } from "./envelope.js";
import { type EventFact } from "./identity.js";

/** The name of the event type. */
export const DOCUMENT_CHANGED: string = "db.document.changed";

/** The version of the schema of the data of `documentChangedFact`. */
export const DOCUMENT_CHANGED_VERSION: number = 1;

/** The retention of the type when the options give none: 90 days, because git also holds each change. */
export const DOCUMENT_CHANGED_RETENTION: Retention = { maxAgeDays: 90 };

/**
 * The key fields of the type. The time is part of the key, so two writes that give the same document get two events.
 * A reconciler finds the event of a write by the table, the id and the hash.
 */
export const DOCUMENT_CHANGED_KEY: readonly string[] = ["data.table", "data.id", "data.hash", "time"];

/** The JSON Schema of the data, draft 2020-12. It permits no other field, so the data holds no field value. */
export const DOCUMENT_CHANGED_SCHEMA: Readonly<Record<string, JsonValue>> = {
  $schema: JSON_SCHEMA_DRAFT,
  type: "object",
  required: ["table", "id", "fields", "removed", "hash"],
  additionalProperties: false,
  properties: {
    table: { type: "string", minLength: 1, maxLength: 200 },
    id: { type: "string", minLength: 1, maxLength: 500 },
    fields: { type: "array", maxItems: 1000, uniqueItems: true, items: { type: "string", minLength: 1, maxLength: 200 } },
    removed: { type: "boolean" },
    hash: { type: "string", pattern: "^[0-9a-f]{64}$" },
  },
};

/** The data of one event: the table, the row id, the changed field names, the removed flag and the hash after the write. */
export interface DocumentChangedData {
  readonly table: string;
  readonly id: string;
  /** The names of the top-level fields that the write changed, in sorted order. */
  readonly fields: readonly string[];
  /** It is true when the write removed the document. */
  readonly removed: boolean;
  /** The SHA-256 of the canonical JSON of the document after the write. A removed document gives the hash of `null`. */
  readonly hash: string;
}

/** One write of one document. An absent `before` is a new document. An absent `after` is a removed document. */
export interface DocumentWrite {
  readonly table: string;
  readonly id: string;
  readonly before?: JsonValue | undefined;
  readonly after?: JsonValue | undefined;
}

/** The facts of the envelope of `documentChangedFact` that the write does not give. */
export interface DocumentFactOptions {
  /** The source of the producer, for example `/example/site`. */
  readonly source: string;
  /** The workspace of the document. Each read applies the access rule to it. */
  readonly workspace: string;
  /** The time of the write: RFC 3339 in UTC with milliseconds. */
  readonly time: string;
  /** The W3C trace context of the span of the write. */
  readonly traceparent?: string | undefined;
}

/** The options of `documentChangedEntry`. */
export interface DocumentChangedEntryOptions {
  /** The producers that append the type: the capture of the writes, a reconciler, and each other. */
  readonly producers: readonly Producer[];
  /** The owner of the type. The default is `datastore`. */
  readonly owner?: string | undefined;
  /** The scope rule. The default is the rule `workspace`. */
  readonly scope?: ScopeRule | undefined;
  /** The retention. The default is `DOCUMENT_CHANGED_RETENTION`. */
  readonly retention?: Retention | undefined;
  /** The day of version 1 of the schema, for example `2026-12-19`. */
  readonly started: string;
}

/** This function gives the catalog entry of `db.document.changed` for the producers of a host. */
export function documentChangedEntry(options: DocumentChangedEntryOptions): EventTypeEntry {
  return {
    type: DOCUMENT_CHANGED,
    title: "A document changed",
    description: "A write changed one document of a table. The event names the changed fields and holds no field value.",
    owner: options.owner ?? "datastore",
    key: DOCUMENT_CHANGED_KEY,
    versions: [{ version: DOCUMENT_CHANGED_VERSION, schema: DOCUMENT_CHANGED_SCHEMA, started: options.started }],
    scope: options.scope ?? { rule: "workspace" },
    retention: options.retention ?? DOCUMENT_CHANGED_RETENTION,
    values: [],
    starts: true,
    producers: options.producers,
  };
}

/** This function gives the top-level fields of a document. A value that is not a record has no fields. */
function fieldsOf(document: JsonValue | undefined): Readonly<Record<string, JsonValue>> {
  return isRecord(document) && !Array.isArray(document) ? (document as Readonly<Record<string, JsonValue>>) : {};
}

/**
 * This function gives the data of the event of a write. A field is changed when its canonical JSON is different before
 * and after the write, or when one side does not have it. A new or a removed document changes each of its fields.
 */
export function documentChangedData(write: DocumentWrite): DocumentChangedData {
  const before = fieldsOf(write.before);
  const after = fieldsOf(write.after);
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  const fields = [...names]
    .filter((name) => {
      const one = before[name];
      const two = after[name];
      return one === undefined || two === undefined || canonicalJson(one) !== canonicalJson(two);
    })
    .sort();
  return { table: write.table, id: write.id, fields, removed: write.after === undefined, hash: canonicalHash(write.after ?? null) };
}

/** This function gives the fact of the event of a write. Its subject is `<table>/<id>`. */
export function documentChangedFact(write: DocumentWrite, options: DocumentFactOptions): EventFact {
  const data = documentChangedData(write);
  const fact: EventFact = {
    source: options.source,
    schemaversion: DOCUMENT_CHANGED_VERSION,
    time: options.time,
    workspace: options.workspace,
    subject: `${data.table}/${data.id}`,
    data: { ...data, fields: [...data.fields] },
  };
  return options.traceparent === undefined ? fact : { ...fact, traceparent: options.traceparent };
}

/** The change of one row after a cursor: the union of the changed fields, the last removed flag and the last sequence. */
export interface ChangedRow {
  readonly table: string;
  readonly id: string;
  readonly fields: readonly string[];
  readonly removed: boolean;
  /** The workspace of the last event of the row. */
  readonly workspace: string;
  /** The `sequence` of the last event of the row. */
  readonly sequence: string;
}

/** This function reads the data of an event of `db.document.changed`. It gives `undefined` for each other event. */
function changedData(event: EventEnvelope): DocumentChangedData | undefined {
  if (event.type !== DOCUMENT_CHANGED || !isRecord(event.data)) return undefined;
  const { table, id, fields, removed, hash } = event.data;
  if (typeof table !== "string" || typeof id !== "string" || typeof removed !== "boolean" || typeof hash !== "string") return undefined;
  if (!Array.isArray(fields) || !fields.every((field): field is string => typeof field === "string")) return undefined;
  return { table, id, fields, removed, hash };
}

/**
 * This function folds events in the order of the log into one change for each row. The rows have the order of their
 * last events. The function ignores each event of another type. `table` keeps only the rows of one table.
 */
export function changedRows(events: readonly EventEnvelope[], table?: string): readonly ChangedRow[] {
  const rows = new Map<string, { table: string; id: string; fields: Set<string>; removed: boolean; workspace: string; sequence: string }>();
  for (const event of events) {
    const data = changedData(event);
    if (data === undefined || (table !== undefined && data.table !== table)) continue;
    const key = canonicalJson([data.table, data.id]);
    const old = rows.get(key);
    rows.delete(key);
    rows.set(key, {
      table: data.table,
      id: data.id,
      fields: new Set([...(old?.fields ?? []), ...data.fields]),
      removed: data.removed,
      workspace: event.workspace,
      sequence: event.sequence ?? old?.sequence ?? "",
    });
  }
  return [...rows.values()].map((row) => ({ ...row, fields: [...row.fields].sort() }));
}
