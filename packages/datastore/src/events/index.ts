/**
 * The entry `@procedures/datastore/events`: an event log as a store. The types of the events are the tables, and the events
 * are the rows. The readers of the log are one more table, each with its position.
 *
 * No program changes an event: a producer appends to the log. The adapter reads the log through `EventLogSource`, and the
 * log of `@procedures/eventlog` has this form.
 */

import type { Result } from "@mark1russell7/optional";
import { isRecord } from "@mark1russell7/optional/read";
import type { DatastoreRow, StoreAdapter, StoreCondition } from "../contract/adapter.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { placeOf } from "../contract/container-tables.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { line, sourceAdapter, sourceCapabilities } from "../source/adapter.js";
import type { ContainerDraft } from "../source/import.js";
import { fieldsOfSchema } from "../source/json-fields.js";

/** The events of one read. */
export interface EventTopic {
  /** The types: a name, a prefix, for example `document.*`, or `*` for each type. */
  readonly types: readonly string[];
  readonly workspaces?: readonly string[] | undefined;
  /** The start of the subject. */
  readonly subjectPrefix?: string | undefined;
}

/** The fields of an event that a row has. */
export interface LogEvent {
  readonly id: string;
  readonly type: string;
  readonly time: string;
  readonly source: string;
  readonly workspace: string;
  readonly subject?: string | undefined;
  readonly authid?: string | undefined;
  readonly data?: unknown;
}

/** The position of one reader of a log. */
export interface LogReader {
  readonly consumer: string;
  readonly position: number;
  readonly lag: number;
  readonly at: string;
}

/** The part of an event log that the adapter reads. */
export interface EventLogSource {
  /** This method gives the events after a cursor. A page with fewer events than the limit is the last one. */
  read(request: { readonly topic: EventTopic; readonly cursor?: string | undefined; readonly limit: number; readonly readable: readonly string[] | "all" }): LogAnswer | Promise<LogAnswer>;
  /** This method gives one event of each workspace, or nothing. */
  get(id: string): LogEvent | undefined | Promise<LogEvent | undefined>;
  positions(): readonly LogReader[] | Promise<readonly LogReader[]>;
}

/** The answer of a read: one page of events with the cursor of the next page, or the code of a problem. */
export type LogAnswer = Result<{ readonly events: readonly LogEvent[]; readonly next: string }, string>;

/** The options of `eventAdapter`. */
export interface EventAdapterOptions {
  readonly log: EventLogSource;
  /** The workspaces that the caller can read, from the access rule of the caller: a list, or `all`. */
  readonly readable: readonly string[] | "all";
  /** The most events of one read of the log, from 1 to 1000. The default is 1000. */
  readonly pageSize?: number | undefined;
}

const NO_WRITE = "An event of a log does not change. The producer appends a new event.";

/** The capability list of the adapter of an event log. */
export const EVENT_CAPABILITIES: CapabilityList = /* @__PURE__ */ sourceCapabilities(NO_WRITE, {
  "event-rows": line("store", "Each type of the log is a table, and each event is a row that does not change."),
  "feed": line("none", "A reader of the log has a position, and it gets each event with it. Use the subscription of the log."),
});

const equalText = ({ operator, value }: StoreCondition): string | undefined => (operator === "$eq" && typeof value === "string" ? value : undefined);

/** This function gives the part of a topic for a condition, or the reason why the log does not filter with it. */
function topicOf(condition: StoreCondition, whole: boolean): Partial<EventTopic> | string {
  const { column, operator, value } = condition;
  const one = equalText(condition);
  const list = one !== undefined ? [one] : operator === "$in" && Array.isArray(value) && value.every((item) => typeof item === "string") ? (value as string[]) : undefined;
  if (column === "$type" && whole && list !== undefined) return { types: list };
  if (column === "$workspace" && list !== undefined) return { workspaces: list };
  if (column === "$subject" && one !== undefined) return { subjectPrefix: one };
  if (column === "$time") return "The log reads its events by position, and not by time.";
  return "The log filters by the type, the workspace and the start of the subject only.";
}

/** This function makes the row of an event. The row of a typed table has no type and no data, because the table has them. */
function eventRow({ id, type, time, source, workspace, subject, authid, data }: LogEvent, whole: boolean): DatastoreRow {
  const cells = { $time: time, $source: source, $workspace: workspace, ...(subject === undefined ? {} : { $subject: subject }), ...(authid === undefined ? {} : { $actor: authid }) };
  if (whole) return { id, values: { $type: type, ...cells, ...(data === undefined ? {} : { $data: data }) } };
  return { id, values: { ...(isRecord(data) ? data : {}), ...cells } };
}

const readerRow = ({ consumer, position, lag, at }: LogReader): DatastoreRow => ({ id: consumer, values: { $consumer: consumer, $position: String(position), $lag: lag, $time: at } });

/** This function makes the adapter of an event log. The adapter does not close the log. */
export function eventAdapter({ log, readable, pageSize = 1000 }: EventAdapterOptions): StoreAdapter {
  /** This function gives the type of a table, `*` for each type, or nothing for the readers. */
  const typeOf = (stored: string): string | undefined => {
    const place = placeOf(stored);
    if (place === undefined) return stored;
    return place.readers === true ? undefined : (place.type ?? "*");
  };
  const readers = async (): Promise<DatastoreRow[]> => {
    // The lag of a reader counts the events of each workspace.
    if (readable !== "all") throw new DatastoreRefusal("NO_CAPABILITY", "The position of a reader tells the count of all events. Only a caller that reads each workspace gets it.", { capability: "event-rows" });
    return (await log.positions()).map(readerRow);
  };
  return sourceAdapter({
    system: "eventlog",
    capabilities: EVENT_CAPABILITIES,
    source: {
      takes: (stored, condition) => {
        const type = typeOf(stored);
        if (type === undefined) return "The log gives each reader.";
        const part = topicOf(condition, type === "*");
        return typeof part === "string" ? part : true;
      },
      get: async (stored, id) => {
        const type = typeOf(stored);
        if (type === undefined) return (await readers()).find((row) => row.id === id);
        const event = await log.get(id);
        if (event === undefined || (readable !== "all" && !readable.includes(event.workspace)) || (type !== "*" && event.type !== type)) return undefined;
        return eventRow(event, type === "*");
      },
      async *pages(stored, where) {
        const type = typeOf(stored);
        if (type === undefined) {
          yield await readers();
          return;
        }
        const whole = type === "*";
        const topic: EventTopic = Object.assign({ types: [type] }, ...where.map((condition) => topicOf(condition, whole)));
        for (let cursor: string | undefined; ; ) {
          const page = await log.read({ topic, limit: pageSize, readable, ...(cursor === undefined ? {} : { cursor }) });
          if (page.tag === "err") throw new Error(`The event log refused the read: ${page.error}`);
          yield page.value.events.map((event) => eventRow(event, whole));
          if (page.value.events.length < pageSize) return;
          cursor = page.value.next;
        }
      },
    },
  });
}

/** One type of a catalog of events. An entry of the catalog of `@procedures/eventlog` has this form. */
export interface EventTypeSource {
  readonly type: string;
  /** The versions of the JSON Schema of the data. The last one gives the fields. */
  readonly versions: readonly { readonly schema: unknown }[];
  /** The time that the log keeps the events: `keep`, or an age in days. */
  readonly retention?: "keep" | { readonly maxAgeDays: number } | undefined;
}

/** The seconds of one day. */
const DAY_SECONDS = 86_400;

/**
 * This function gives the definitions of an event log for `importChanges`. The container has a time limit when each type
 * has an age: the longest one.
 */
export function eventLogDraft({ name, title, types }: { readonly name: string; readonly title: string; readonly types: readonly EventTypeSource[] }): ContainerDraft {
  const days = types.map(({ retention }) => (typeof retention === "object" ? retention.maxAgeDays : undefined));
  const isLimited = days.length > 0 && days.every((one) => one !== undefined);
  return {
    shape: "event",
    name,
    title,
    ...(isLimited ? { timeLimit: { seconds: Math.max(...days) * DAY_SECONDS } } : {}),
    types: types.map(({ type, versions }) => ({ name: type, fields: fieldsOfSchema(versions.at(-1)?.schema) })),
  };
}
