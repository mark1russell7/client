/**
 * The log in the memory of one process: a backend with no file, for events that can go when the process stops.
 *
 * It has the same append checks, positions, cursors, dead letters and retention as the log on SQLite, on plain maps. The
 * conformance suite holds both to the same promises. A type with a stronger durability than `memory` is an error, except
 * with `allowWeaker` for a test or a demonstration.
 *
 * This module has no browser and no Node import.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import { ACTOR_ID, admissionOf, deadLetterOf, hasType, overBudget, prunedRange, sequenceText, startAppend, type StoredEvent } from "./admission.js";
import { backendProblems, MEMORY_SUPPORT, type EventBackend } from "./backend.js";
import { type EventTypeEntry } from "./catalog.js";
import { type CURSOR_UNKNOWN, cursorPosition, encodeCursor } from "./cursor.js";
import { MAX_DEAD_LETTERS, type DeadLetter, type DeadLetters } from "./dead-letters.js";
import { MAX_TIME_AHEAD_MS, type EventEnvelope } from "./envelope.js";
import { DEFAULT_DAILY_BYTES, DEFAULT_READ_EVENTS, MAX_READ_EVENTS, type AppendResult, type Appender, type ConsumerPosition, type PrunedRange, type ReadPage, type ReadRequest, type SweepReport } from "./log.js";
import { settingsOf } from "./options.js";
import { observeOperation } from "./telemetry.js";

/** The options of `openMemoryLog`. */
export interface MemoryLogOptions {
  readonly catalog: readonly EventTypeEntry[];
  /** The clock: the time in milliseconds since 1970-01-01T00:00:00Z. */
  readonly now: () => number;
  /** The bytes that a producer can append in one UTC day. The default is `DEFAULT_DAILY_BYTES` for each producer. */
  readonly dailyBytes?: ((producer: string) => number) | undefined;
  /** This function makes the id of the log. The default is `crypto.randomUUID`. */
  readonly newLogId?: (() => string) | undefined;
  /** This function is the ring of a doorbell. The log starts it after an append that added an event. */
  readonly onAppend?: (() => void) | undefined;
  /** True to accept a type with a stronger durability than `memory`. Its promise of the durability does not hold. */
  readonly allowWeaker?: boolean | undefined;
}

/** One row: the stored event, or a stub with no body after a redaction. */
interface Row {
  readonly seq: number;
  readonly id: string;
  readonly type: string;
  readonly at: string;
  readonly stored: StoredEvent | undefined;
}

/** One prune, for the readers that come later. */
interface Pruned {
  readonly type: string;
  readonly through: string;
  readonly last: number;
}

/** The time that a stub of a replaced event stays, in ms. */
const STUB_MS: number = 86_400_000;

/** This function opens a log in memory. It throws for a type that asks for more than the memory holds. */
export function openMemoryLog(options: MemoryLogOptions): EventBackend {
  const { catalog, now } = options;
  const [weak] = options.allowWeaker === true ? [] : backendProblems(catalog, MEMORY_SUPPORT);
  if (weak !== undefined) throw new Error(weak);
  const id = (options.newLogId ?? (() => crypto.randomUUID()))();
  const dailyBytes = options.dailyBytes ?? (() => DEFAULT_DAILY_BYTES);
  const admit = admissionOf(catalog);
  const settings = new Map(catalog.map((entry) => [entry.type, settingsOf(entry)] as const));
  let rows: Row[] = [];
  let head = 0;
  const byId = new Map<string, Row>();
  const usage = new Map<string, number>();
  const consumers = new Map<string, { position: number; at: string }>();
  const letters = new Map<string, DeadLetter>();
  const lowWater = new Map<string, string>();
  const prunes: Pruned[] = [];
  const time = (): string => new Date(now()).toISOString();

  /** This function gives the index of the first row after a position. The rows are in the order of their positions. */
  const indexAfter = (position: number): number => {
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[middle]!.seq > position) high = middle;
      else low = middle + 1;
    }
    return low;
  };

  const eventOf = (row: Row): EventEnvelope | undefined => (row.stored === undefined ? undefined : { ...row.stored.event, sequence: sequenceText(row.seq) });

  const letterKey = (kind: string, actor: string, eventId: string): string => JSON.stringify([kind, actor, eventId]);
  const deadLetters: DeadLetters = {
    add(kind, actor, letter) {
      const at = time();
      const key = letterKey(kind, actor, letter.id);
      const before = letters.get(key);
      const { sequence } = letter;
      letters.set(key, { kind, actor, id: letter.id, ...(sequence === undefined ? {} : { sequence }), error: letter.error.slice(0, 500), tries: (before?.tries ?? 0) + (letter.tries ?? 1), firstAt: before?.firstAt ?? at, lastAt: at, retry: false });
      const own = [...letters].filter(([, one]) => one.kind === kind && one.actor === actor).sort(([, a], [, b]) => Date.parse(a.lastAt) - Date.parse(b.lastAt));
      for (const [old] of own.slice(0, Math.max(0, own.length - MAX_DEAD_LETTERS))) letters.delete(old);
    },
    list: (filter = {}) => [...letters.values()].filter((one) => (filter.kind ?? one.kind) === one.kind && (filter.actor ?? one.actor) === one.actor).slice(0, filter.limit ?? MAX_DEAD_LETTERS),
    remove: (kind, actor, eventId) => letters.delete(letterKey(kind, actor, eventId)),
    requestRetry(consumer, eventId) {
      const key = letterKey("consumer", consumer, eventId);
      const letter = letters.get(key);
      if (letter !== undefined) letters.set(key, { ...letter, retry: true });
      return letter !== undefined;
    },
    clearError(eventId) {
      for (const [key, letter] of letters) if (letter.id === eventId) letters.set(key, { ...letter, error: "" });
    },
  };

  const appendOne = (row: StoredEvent, day: string, budget: number): AppendResult => {
    const known = byId.get(row.id);
    const result = (kind: "added" | "duplicate" | "conflict" | "redacted", seq: number): AppendResult => ({ kind, id: row.id, partition: row.event.partitionkey, sequence: sequenceText(seq) });
    if (known !== undefined) return result(known.stored === undefined ? "redacted" : known.stored.hash === row.hash ? "duplicate" : "conflict", known.seq);
    const low = lowWater.get(row.type);
    if (low !== undefined && Date.parse(row.event.time) <= Date.parse(low) + MAX_TIME_AHEAD_MS) return prunedRange(row.event, low);
    const key = JSON.stringify([row.producer, day]);
    const bytes = (usage.get(key) ?? 0) + row.bytes;
    if (bytes > budget) return overBudget(row, budget, day, bytes);
    usage.set(key, bytes);
    head += 1;
    const added: Row = { seq: head, id: row.id, type: row.type, at: row.at, stored: row };
    rows.push(added);
    byId.set(row.id, added);
    return result("added", head);
  };

  const append = (events: readonly unknown[], appender: Appender): readonly AppendResult[] => {
    const admission = startAppend(events.length, appender, now());
    const day = admission.recordedtime.slice(0, 10);
    const budget = dailyBytes(appender.producer);
    const results = events.map((input) => {
      const one = admit(input, admission);
      return "event" in one ? appendOne(one, day, budget) : one;
    });
    for (const result of results) {
      const letter = deadLetterOf(result);
      if (letter !== undefined) deadLetters.add("producer", appender.producer, letter);
    }
    if (results.some((result) => result.kind === "added")) options.onAppend?.();
    return results;
  };

  const prunedAfter = (position: number, types: readonly string[]): PrunedRange[] => {
    const latest = new Map<string, string>();
    for (const one of prunes) if (one.last > position && hasType(types, one.type) && (latest.get(one.type) ?? "") < one.through) latest.set(one.type, one.through);
    return [...latest].map(([type, through]) => ({ type, through }));
  };

  const read = ({ topic, readable, cursor, limit: asked }: ReadRequest): Result<ReadPage, typeof CURSOR_UNKNOWN> => {
    const from = cursorPosition(cursor, id, head);
    if (from.tag === "err") return from;
    const limit = Math.min(Math.max(Math.trunc(asked ?? DEFAULT_READ_EVENTS), 1), MAX_READ_EVENTS);
    const events: EventEnvelope[] = [];
    let last = from.value;
    for (let index = indexAfter(from.value); index < rows.length && events.length < limit; index += 1) {
      const row = rows[index]!;
      const event = eventOf(row);
      if (event === undefined || !hasType(topic.types, event.type)) continue;
      if (readable !== "all" && !readable.includes(event.workspace)) continue;
      if (topic.workspaces !== undefined && !topic.workspaces.includes(event.workspace)) continue;
      if (topic.subjectPrefix !== undefined && event.subject?.startsWith(topic.subjectPrefix) !== true) continue;
      events.push(event);
      last = row.seq;
    }
    const pruned = prunedAfter(from.value, topic.types);
    return ok({ events, next: encodeCursor({ log: id, position: events.length < limit ? head : last }), head: encodeCursor({ log: id, position: head }), ...(pruned.length === 0 ? {} : { pruned }) });
  };

  const positionOf = (consumer: string): ConsumerPosition | undefined => {
    const kept = consumers.get(consumer);
    if (kept === undefined) return undefined;
    const lag = rows.slice(indexAfter(kept.position)).filter((row) => row.stored !== undefined).length;
    return { consumer, cursor: encodeCursor({ log: id, position: kept.position }), position: kept.position, lag, at: kept.at };
  };

  const ack = (consumer: string, cursor: string): Result<ConsumerPosition, typeof CURSOR_UNKNOWN> => {
    if (!ACTOR_ID.test(consumer)) throw new RangeError(`The consumer id ${consumer} is not valid.`);
    const position = cursorPosition(cursor, id, head);
    if (position.tag === "err") return err(position.error);
    consumers.set(consumer, { position: Math.max(consumers.get(consumer)?.position ?? 0, position.value), at: time() });
    return ok(positionOf(consumer)!);
  };

  /** This function takes the body of a row away. The stub keeps the id and the position. */
  const strip = (row: Row): void => {
    const stub: Row = { ...row, stored: undefined };
    rows[indexAfter(row.seq - 1)] = stub;
    byId.set(row.id, stub);
  };

  const sweep = (request: { readonly limit?: number | undefined } = {}): SweepReport =>
    observeOperation("sweep", () => {
      const limit = request.limit ?? Number.POSITIVE_INFINITY;
      const records: SweepReport["records"][number][] = [];
      let more = false;
      let superseded = 0;
      for (const [type, { retention }] of settings) {
        let through: number | undefined;
        if (retention.mode === "age") through = now() - retention.days * 86_400_000;
        if (retention.mode === "count" || retention.mode === "latest") {
          const seen = new Map<string, number>();
          const old = rows
            .filter((row) => row.type === type && row.stored !== undefined)
            .reverse()
            .filter((row) => {
              const { workspace, subject } = row.stored!.event;
              const key = retention.mode === "count" ? "" : JSON.stringify([workspace, subject ?? row.id]);
              seen.set(key, (seen.get(key) ?? 0) + 1);
              return seen.get(key)! > (retention.mode === "count" ? retention.events : 1);
            })
            .reverse()
            .slice(0, limit);
          old.forEach(strip);
          superseded += old.length;
          more ||= old.length === limit;
          const oldest = rows.find((row) => row.type === type && row.stored !== undefined);
          if (oldest !== undefined) through = Math.min(Date.parse(oldest.at) - 1, now() - STUB_MS);
        }
        if (through === undefined) continue;
        const end = new Date(through).toISOString();
        const gone = rows.filter((row) => row.type === type && row.at <= end && row.seq < head).slice(0, limit);
        const [first] = gone;
        const last = gone.at(-1);
        if (first === undefined || last === undefined) continue;
        const removed = new Set(gone);
        rows = rows.filter((row) => !removed.has(row));
        for (const row of gone) byId.delete(row.id);
        const complete = gone.length < limit;
        lowWater.set(type, complete ? end : last.at);
        prunes.push({ type, through: end, last: last.seq });
        records.push({ n: prunes.length, at: time(), types: [type], through: end, count: gone.length, first: first.seq, last: last.seq, head, complete });
        more ||= !complete;
      }
      return { records, more, ...(superseded === 0 ? {} : { superseded }) };
    });

  return {
    id,
    append: (events, appender) => observeOperation("append", () => append(events, appender)),
    read,
    head: () => encodeCursor({ log: id, position: head }),
    ack,
    positions: () => [...consumers.keys()].sort().map((consumer) => positionOf(consumer)!),
    position: positionOf,
    get: (eventId) => {
      const row = byId.get(eventId);
      return row === undefined ? undefined : eventOf(row);
    },
    deadLetters,
    sweep,
    redact: (eventId, reason) =>
      observeOperation("redact", () => {
        const row = byId.get(eventId);
        if (row === undefined) return undefined;
        strip(row);
        deadLetters.clearError(eventId);
        return { seq: row.seq, id: row.id, type: row.type, at: row.at, reason, redactedAt: time() };
      }),
  };
}
