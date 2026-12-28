/** The newest events of a log in pages, and a log with only the events that a reader sees. */

import { isRecord } from "@mark1russell7/optional/read";
import { DatastoreRefusal } from "../contract/refusal.js";
import type { EventLogSource, EventTypeSource, LogEvent } from "../events/index.js";

/** The request of one page of the newest events. */
export interface NewestRequest {
  readonly limit: number;
  /** The id of the last event of the page before. */
  readonly after?: string | undefined;
}

/** One page of events, with the newest event first. The log no longer has the last event of the page before for `ok: false`. */
export type NewestPage<E> = { readonly ok: true; readonly items: readonly E[]; readonly next?: string } | { readonly ok: false; readonly reason: "gone" };

/**
 * This function gives a page of the newest events of a log that reads from its start.
 *
 * @param readLast - The read of the last events, in the order of the log. It gives each event to the test in that order,
 *   and it leaves out each event that the test refuses.
 */
export async function newestEvents<E extends { readonly id: string }>(readLast: (limit: number, takes: (event: E) => boolean) => Promise<readonly E[]>, { limit, after }: NewestRequest): Promise<NewestPage<E>> {
  let isPassed = false;
  const events = await readLast(limit + 1, ({ id }) => {
    isPassed ||= id === after;
    return !isPassed;
  });
  if (after !== undefined && !isPassed) return { ok: false, reason: "gone" };
  const items = [...events].reverse().slice(0, limit);
  return { ok: true, items, ...(events.length > limit ? { next: items.at(-1)!.id } : {}) };
}

/** The options of `cutEventLog`. */
export interface CutLogOptions {
  /** The types that the reader sees, by their names in the log. */
  readonly types: readonly string[];
  /** This function tells if the reader sees an event. The default is each event of the types. */
  readonly sees?: ((event: LogEvent) => boolean) | undefined;
  /** The most pages of the log that this source reads. After them, it refuses with `TOO_MANY_ROWS`. */
  readonly mostPages: number;
  /** This function lets the other work of the host go on after each page. The default does not wait. */
  readonly turn?: (() => Promise<unknown>) | undefined;
}

/** This function tells if a type is in a topic: by its name, by a prefix (for example `order.*`), or by `*`. */
const isIn = (topic: readonly string[], type: string): boolean => topic.some((one) => one === type || (one.endsWith("*") && type.startsWith(one.slice(0, -1))));

/**
 * This function gives the source of one query over a log, with only the events that a reader sees.
 *
 * - An adapter stops at a page with fewer events than its limit. So this source reads more pages of the log until it has
 *   enough events, or until the log ends. Without that, a page with hidden events ends the query too early.
 * - The position of a reader tells the count of all events, also the hidden ones. So this source refuses the positions.
 */
export function cutEventLog(log: EventLogSource, { types, sees = () => true, mostPages, turn }: CutLogOptions): EventLogSource {
  const own = new Set(types);
  let pages = 0;
  return {
    read: async ({ topic, cursor: first, limit, readable }) => {
      const wanted = types.filter((type) => isIn(topic.types, type));
      if (wanted.length === 0) return { tag: "ok", value: { events: [], next: first ?? "" } };
      const events: LogEvent[] = [];
      for (let cursor = first; ; ) {
        pages += 1;
        if (pages > mostPages) throw new DatastoreRefusal("TOO_MANY_ROWS", `The log has more than ${mostPages * limit} events for this read. Choose one type of events or the start of a subject`, { capability: "event-rows" });
        const page = await log.read({ topic: { ...topic, types: wanted }, limit, readable, ...(cursor === undefined ? {} : { cursor }) });
        if (page.tag === "err") return page;
        events.push(...page.value.events.filter(sees));
        cursor = page.value.next;
        await turn?.();
        if (page.value.events.length < limit || events.length >= limit) return { tag: "ok", value: { events, next: cursor } };
      }
    },
    get: async (id) => {
      const event = await log.get(id);
      return event !== undefined && own.has(event.type) && sees(event) ? event : undefined;
    },
    positions: () => {
      throw new DatastoreRefusal("NO_CAPABILITY", "The position of a reader tells the count of all events, also of the hidden ones", { capability: "event-rows" });
    },
  };
}

/**
 * This function reads one entry of a catalog of event types that comes as JSON, for `eventLogDraft`. It gives nothing for a
 * value that is not such an entry.
 */
export function eventTypeOf(entry: unknown): EventTypeSource | undefined {
  if (!isRecord(entry)) return undefined;
  const { type, versions, retention } = entry;
  if (typeof type !== "string" || !Array.isArray(versions)) return undefined;
  const days = isRecord(retention) ? retention["maxAgeDays"] : undefined;
  return { type, versions: versions.filter(isRecord).map(({ schema }) => ({ schema })), retention: typeof days === "number" ? { maxAgeDays: days } : "keep" };
}
