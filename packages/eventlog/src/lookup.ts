/**
 * The lookup of a log: the event of an id, the events of a trace and the last events of a type.
 *
 * - A log gives one event by its id, and it reads the other events from a cursor only. So the lookup keeps an index of the
 *   cursors of each trace and of each type. The index holds ids and cursors, and no event. Each answer reads the log.
 * - Each lookup reads the new events of the log first. The first lookup reads the full log, with a turn of the event loop
 *   between two pages.
 * - The index keeps the newest `LOOKUP_TRACES` traces, and the last `LOOKUP_LIMIT` cursors of each key.
 *
 * This module has no browser and no Node import.
 */

import { delay, platformClock, type Clock } from "@mark1russell7/algebra/clock";
import { type EventBackend } from "./backend.js";
import { type EventEnvelope } from "./envelope.js";
import { type ReadPage } from "./log.js";
import { observeAsync } from "./telemetry.js";

/** The most traces that an index keeps: the newest ones. */
export const LOOKUP_TRACES = 100_000;

/** The most events of one answer. */
export const LOOKUP_LIMIT = 50;

/** The count of events of one page of the index. */
const INDEX_PAGE = 200;

/** The key of a lookup: one of the three. */
export type EventKey =
  | { readonly event: string }
  /** The id of a trace: 32 hexadecimal digits. */
  | { readonly trace: string }
  | { readonly type: string };

/** The answer of a lookup. */
export interface LookupAnswer {
  /** The events, the newest first. An unknown key gives an empty list. */
  readonly events: readonly EventEnvelope[];
  /** The count of the events that the index read. The lookup of an id does not read the index. */
  readonly indexed: number;
  /** False when the log has older traces that the index dropped. */
  readonly complete: boolean;
}

/** The options of a lookup. */
export interface LookupOptions {
  readonly log: Pick<EventBackend, "get" | "read">;
  /** The most traces of the index. The default is `LOOKUP_TRACES`. */
  readonly maxTraces?: number | undefined;
  /** The clock of the turns between two pages. */
  readonly clock?: Clock | undefined;
}

/** The lookup of one log. */
export interface EventLookup {
  /** This function gives the events of a key, the newest first. Two lookups at one time read each new event one time. */
  find(key: EventKey): Promise<LookupAnswer>;
}

/** This function gives the id of the trace of an event, or undefined for an event with no trace. */
const traceOf = (event: EventEnvelope): string | undefined => event.traceparent?.split("-")[1];

/** This function adds a cursor to the last cursors of a key, one time. */
function addCursor(map: Map<string, readonly string[]>, key: string, cursor: string): void {
  const kept = map.get(key) ?? [];
  if (kept.at(-1) === cursor) return;
  // The key goes to the end of the map, so the first key is the one with the oldest last event.
  map.delete(key);
  map.set(key, [...kept, cursor].slice(-LOOKUP_LIMIT));
}

/** The state of an index. An empty cursor is the start of the log. */
interface Index {
  readonly traces: Map<string, readonly string[]>;
  readonly types: Map<string, readonly string[]>;
  cursor: string;
  indexed: number;
  complete: boolean;
}

const emptyIndex = (): Index => ({ traces: new Map(), types: new Map(), cursor: "", indexed: 0, complete: true });

/** This function opens the lookup of a log. It reads nothing before the first call. */
export function openLookup(options: LookupOptions): EventLookup {
  const { log, maxTraces = LOOKUP_TRACES, clock = platformClock({ unref: true }) } = options;
  let index = emptyIndex();
  let last: Promise<unknown> = Promise.resolve();

  /** This function gives the page after a cursor, or undefined when the log does not know the cursor. */
  const pageAt = async (cursor: string): Promise<ReadPage | undefined> => {
    const page = await log.read({ topic: { types: ["*"] }, ...(cursor === "" ? {} : { cursor }), limit: INDEX_PAGE, readable: "all" });
    return page.tag === "ok" ? page.value : undefined;
  };

  const add = (event: EventEnvelope, at: string): void => {
    index.indexed += 1;
    addCursor(index.types, event.type, at);
    const trace = traceOf(event);
    if (trace === undefined) return;
    addCursor(index.traces, trace, at);
    const [oldest] = index.traces.keys();
    if (index.traces.size <= maxTraces || oldest === undefined) return;
    index.traces.delete(oldest);
    index.complete = false;
  };

  /** This function reads the new events of the log into the index. */
  const catchUp = async (): Promise<void> => {
    for (;;) {
      const at = index.cursor;
      const page = await pageAt(at);
      if (page === undefined) {
        // The log is another one, for example after a restore. The index starts again.
        if (at === "") throw new Error("The log did not give its first page.");
        index = emptyIndex();
        continue;
      }
      for (const event of page.events) add(event, at);
      index.cursor = page.next;
      if (page.events.length < INDEX_PAGE) return;
      await delay(clock, 0);
    }
  };

  /** This function reads the events of the cursors that agree with a test, the newest first. */
  const eventsAt = async (cursors: readonly string[], wanted: (event: EventEnvelope) => boolean): Promise<readonly EventEnvelope[]> => {
    // After a prune, two pages can have the same event.
    const events = new Map<string, EventEnvelope>();
    for (const cursor of [...cursors].reverse()) {
      if (events.size >= LOOKUP_LIMIT) break;
      const page = await pageAt(cursor);
      for (const event of (page?.events ?? []).filter(wanted).reverse()) if (!events.has(event.id)) events.set(event.id, event);
    }
    return [...events.values()].slice(0, LOOKUP_LIMIT);
  };

  const find = async (key: EventKey): Promise<LookupAnswer> => {
    if ("event" in key) {
      const event = await log.get(key.event);
      return { events: event === undefined ? [] : [event], indexed: index.indexed, complete: true };
    }
    await catchUp();
    const events =
      "trace" in key
        ? await eventsAt(index.traces.get(key.trace) ?? [], (event) => traceOf(event) === key.trace)
        : await eventsAt(index.types.get(key.type) ?? [], (event) => event.type === key.type);
    return { events, indexed: index.indexed, complete: index.complete };
  };

  return {
    find(key) {
      const work = last.then(() => observeAsync("lookup", () => find(key)));
      last = work.catch(() => undefined);
      return work;
    },
  };
}
