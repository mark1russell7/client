/**
 * The log on a message broker: one backend for each broker that holds the contract of `broker.ts`.
 *
 * - The broker is a different process, so each check that two processes can race for is one conditional publish.
 * - The key of an event is its id. A second send finds the first record, and gives `duplicate`, `conflict` or `redacted`.
 * - The positions of the consumers, the dead letters, the budgets and the retention are documents in topics that keep the
 *   last record of each key.
 * - A redaction writes a stub under the id, and then removes the record with the body. A read gives no stub.
 * - A stub comes after newer events, so it stays until the age of its type passes from the redaction. It holds no body.
 * - The retention is `keep` or `age`. The two modes `count` and `latest` need a query that a broker does not have.
 *
 * Each call is a span of the log, and each call of the broker is a span below it. This module has no browser and no Node import.
 */

import { ok, type Result } from "@mark1russell7/optional";
import { ACTOR_ID, admissionOf, deadLetterOf, hasType, overBudget, prunedRange, sequenceText, startAppend, type StoredEvent } from "./admission.js";
import { backendProblems, type BackendDeadLetters, type BackendSupport, type EventBackend } from "./backend.js";
import { type Broker, type BrokerRecord, type BrokerTopic, type BrokerTopicName } from "./broker.js";
import { type CURSOR_UNKNOWN, cursorPosition, encodeCursor } from "./cursor.js";
import { MAX_DEAD_LETTERS, type DeadLetter } from "./dead-letters.js";
import { MAX_TIME_AHEAD_MS, type EventEnvelope } from "./envelope.js";
import { DEFAULT_DAILY_BYTES, DEFAULT_READ_EVENTS, MAX_READ_EVENTS, parseStored, type AppendResult, type Appender, type ConsumerPosition, type ReadPage, type ReadRequest, type SweepReport } from "./log.js";
import { type MemoryLogOptions } from "./memory-log.js";
import { settingsOf } from "./options.js";
import { observeAsync, observeBroker } from "./telemetry.js";

/** The options of `openBrokerLog`. `allowWeaker` accepts a type with a stronger durability than the broker holds. */
export interface BrokerLogOptions extends MemoryLogOptions {
  /** The connection to the broker. The log does not close it. */
  readonly broker: Broker;
}

/** The count of the records of one read of a topic. */
const PAGE_RECORDS: number = 500;

/** The record of a redacted event: its first position and no body. */
interface Stub {
  readonly redacted: string;
  readonly seq: number;
  readonly id: string;
  readonly type: string;
  readonly at: string;
}

/** What the sweep removed: for each type the end of the range and the last position. `low` refuses a late second send. */
interface Retained {
  readonly n: number;
  readonly types: Readonly<Record<string, { readonly low: string; readonly through: string; readonly last: number }>>;
}

/** The bytes that a producer appended in one UTC day. */
interface Usage {
  readonly day: string;
  readonly bytes: number;
}

/** The document of a consumer. */
interface Kept {
  readonly position: number;
  readonly at: string;
}

/** This function gives what a log on a broker holds. */
export function brokerSupport(broker: Pick<Broker, "name" | "durability">): BackendSupport {
  return { name: broker.name, durability: broker.durability, retention: ["keep", "age"] };
}

/** This function reads the record of an event. It throws on a record that the log did not write. */
function parseRecord(body: string): StoredEvent | Stub {
  const value: unknown = JSON.parse(body);
  return typeof value === "object" && value !== null && "redacted" in value ? (value as Stub) : parseStored(value);
}

/** This function gives the value of the last record of a key. Only this module writes the documents. */
async function valueOf<T>(topic: BrokerTopic, key: string): Promise<T | undefined> {
  const record = await topic.last(key);
  return record === undefined ? undefined : (JSON.parse(record.body) as T);
}

/** This function changes a document. When another process changed it first, the function reads it and changes it again. */
async function update<T>(topic: BrokerTopic, key: string, change: (before: T | undefined) => T | undefined): Promise<T | undefined> {
  for (;;) {
    const before = await topic.last(key);
    const after = change(before === undefined ? undefined : (JSON.parse(before.body) as T));
    if (after === undefined) return undefined;
    if ((await topic.publish(key, JSON.stringify(after), before?.position ?? 0)).kind === "published") return after;
  }
}

/** This function gives each record of a topic, page by page. */
async function* recordsOf(topic: BrokerTopic): AsyncGenerator<BrokerRecord, void> {
  for (let after = 0; ; ) {
    const page = await topic.read(after, PAGE_RECORDS);
    yield* page;
    const last = page.at(-1);
    if (last === undefined) return;
    after = last.position;
  }
}

/** This function puts each call of a topic into its span. */
function observed(system: string, name: BrokerTopicName, topic: BrokerTopic): BrokerTopic {
  const call = <T>(operation: string, run: () => Promise<T>): Promise<T> => observeBroker({ system, topic: name, operation }, run);
  return {
    publish: (key, body, expected) => call("publish", () => topic.publish(key, body, expected)),
    last: (key) => call("last", () => topic.last(key)),
    read: (after, limit) => call("read", () => topic.read(after, limit)),
    remove: (records) => call("remove", () => topic.remove(records)),
    head: () => call("head", () => topic.head()),
  };
}

/** This function opens the log of a broker. It rejects for a type that asks for more than the broker holds. */
export async function openBrokerLog(options: BrokerLogOptions): Promise<EventBackend> {
  const { broker, catalog, now, onAppend } = options;
  const [weak] = backendProblems(catalog, options.allowWeaker === true ? { ...brokerSupport(broker), durability: ["memory", "file", "sync", "replica"] } : brokerSupport(broker));
  if (weak !== undefined) throw new Error(weak);
  const admit = admissionOf(catalog);
  const dailyBytes = options.dailyBytes ?? (() => DEFAULT_DAILY_BYTES);
  const topic = async (name: BrokerTopicName): Promise<BrokerTopic> => observed(broker.name, name, await broker.topic(name, { latest: name !== "events" }));
  const [records, consumers, letters, state] = await Promise.all([topic("events"), topic("consumers"), topic("letters"), topic("state")]);
  // The first process gives the log its id, and each other process reads it.
  const { id } = (await update<{ readonly id: string }>(state, "log", (before) => before ?? { id: (options.newLogId ?? (() => crypto.randomUUID()))() }))!;
  if (onAppend !== undefined) await broker.onRing(onAppend);
  const time = (): string => new Date(now()).toISOString();
  const cursorAt = (position: number): string => encodeCursor({ log: id, position });

  const letterKey = (kind: string, actor: string, eventId: string): string => JSON.stringify([kind, actor, eventId]);
  const allLetters = async (): Promise<readonly { readonly record: BrokerRecord; readonly letter: DeadLetter }[]> => {
    const found: { readonly record: BrokerRecord; readonly letter: DeadLetter }[] = [];
    for await (const record of recordsOf(letters)) found.push({ record, letter: JSON.parse(record.body) as DeadLetter });
    return found;
  };
  /** This function compares two texts of a time in the ISO form. */
  const byTime = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  const deadLetters: BackendDeadLetters = {
    async add(kind, actor, letter) {
      const at = time();
      const { sequence } = letter;
      let first = true;
      await update<DeadLetter>(letters, letterKey(kind, actor, letter.id), (before) => {
        first = before === undefined;
        return { kind, actor, id: letter.id, ...(sequence === undefined ? {} : { sequence }), error: letter.error.slice(0, 500), tries: (before?.tries ?? 0) + (letter.tries ?? 1), firstAt: before?.firstAt ?? at, lastAt: at, retry: false };
      });
      // Only a new dead letter can put its actor above the limit.
      if (!first) return;
      const own = (await allLetters()).filter((one) => one.letter.kind === kind && one.letter.actor === actor).sort((a, b) => byTime(a.letter.lastAt, b.letter.lastAt));
      if (own.length > MAX_DEAD_LETTERS) await letters.remove(own.slice(0, own.length - MAX_DEAD_LETTERS).map((one) => one.record));
    },
    list: async (filter = {}) =>
      (await allLetters())
        .map((one) => one.letter)
        .filter((one) => (filter.kind ?? one.kind) === one.kind && (filter.actor ?? one.actor) === one.actor)
        .sort((a, b) => byTime(a.firstAt, b.firstAt))
        .slice(0, filter.limit ?? MAX_DEAD_LETTERS),
    async remove(kind, actor, eventId) {
      const record = await letters.last(letterKey(kind, actor, eventId));
      if (record !== undefined) await letters.remove([record]);
      return record !== undefined;
    },
    requestRetry: async (consumer, eventId) => (await update<DeadLetter>(letters, letterKey("consumer", consumer, eventId), (before) => (before === undefined ? undefined : { ...before, retry: true }))) !== undefined,
  };

  /** This function gives the answer for an event whose id has a record. */
  const known = (row: StoredEvent, record: BrokerRecord): AppendResult => {
    const stored = parseRecord(record.body);
    const same = "redacted" in stored ? "redacted" : stored.hash === row.hash ? "duplicate" : "conflict";
    return { kind: same, id: row.id, partition: row.event.partitionkey, sequence: sequenceText("redacted" in stored ? stored.seq : record.position) };
  };

  const publishEvent = async (row: StoredEvent): Promise<AppendResult> => {
    const body = JSON.stringify(row);
    for (;;) {
      const result = await records.publish(row.id, body, 0);
      if (result.kind === "published") return { kind: "added", id: row.id, partition: row.event.partitionkey, sequence: sequenceText(result.position) };
      if (result.record !== undefined) return known(row, result.record);
    }
  };

  /** The bytes that wait for the write of their budget, and the end of the last write. */
  const waiting = new Map<string, { bytes: number; readonly done: Promise<void> }>();
  let writing: Promise<void> = Promise.resolve();
  /** This function adds bytes to the budget of a producer. The appends of one moment share one write. */
  const spend = (producer: string, day: string, bytes: number): Promise<void> => {
    const key = JSON.stringify([producer, day]);
    const next = waiting.get(key);
    if (next !== undefined) {
      next.bytes += bytes;
      return next.done;
    }
    const write = async (): Promise<void> => {
      waiting.delete(key);
      await update<Usage>(state, `usage:${producer}`, (before) => ({ day, bytes: (before?.day === day ? before.bytes : 0) + batch.bytes }));
    };
    const batch = { bytes, done: writing.then(write) };
    writing = batch.done.catch(() => undefined);
    waiting.set(key, batch);
    return batch.done;
  };

  const append = async (events: readonly unknown[], appender: Appender): Promise<readonly AppendResult[]> => {
    const admission = startAppend(events.length, appender, now());
    const day = admission.recordedtime.slice(0, 10);
    const budget = dailyBytes(appender.producer);
    const admitted = events.map((input) => admit(input, admission));
    const [usage, retained] = await Promise.all([valueOf<Usage>(state, `usage:${appender.producer}`), valueOf<Retained>(state, "retention")]);
    const used = usage?.day === day ? usage.bytes : 0;
    let added = 0;
    const appendOne = async (row: StoredEvent): Promise<AppendResult> => {
      const low = retained?.types[row.type]?.low;
      const late = low !== undefined && Date.parse(row.event.time) <= Date.parse(low) + MAX_TIME_AHEAD_MS;
      const bytes = used + added + row.bytes;
      if (late || bytes > budget) {
        const record = await records.last(row.id);
        if (record !== undefined) return known(row, record);
        return late ? prunedRange(row.event, low) : overBudget(row, budget, day, bytes);
      }
      const result = await publishEvent(row);
      if (result.kind === "added") added += row.bytes;
      return result;
    };
    // The events go to the broker in their order with no wait. Near the budget, each event waits for the one before it.
    const near = used + admitted.reduce((sum, one) => sum + ("event" in one ? one.bytes : 0), 0) > budget;
    const pending: (AppendResult | Promise<AppendResult>)[] = [];
    for (const one of admitted) {
      const result = "event" in one ? appendOne(one) : one;
      pending.push(near ? await result : result);
    }
    const results = await Promise.all(pending);
    if (added > 0) {
      await spend(appender.producer, day, added);
      onAppend?.();
      // The events are in the log, so a lost ring is no error of the append. The span of the ring has the failure.
      await observeBroker({ system: broker.name, topic: "events", operation: "ring" }, () => broker.ring()).catch(() => undefined);
    }
    for (const result of results) {
      const letter = deadLetterOf(result);
      if (letter !== undefined) await deadLetters.add("producer", appender.producer, letter);
    }
    return results;
  };

  const read = async ({ topic: asked, readable, cursor, limit: most }: ReadRequest): Promise<Result<ReadPage, typeof CURSOR_UNKNOWN>> => {
    const head = await records.head();
    const from = cursorPosition(cursor, id, head);
    if (from.tag === "err") return from;
    const limit = Math.min(Math.max(Math.trunc(most ?? DEFAULT_READ_EVENTS), 1), MAX_READ_EVENTS);
    const events: EventEnvelope[] = [];
    let after = from.value;
    while (after < head && events.length < limit) {
      const page = await records.read(after, Math.max(limit, 100));
      for (const record of page) {
        // An event after the head of this read comes with the next read.
        if (record.position > head || events.length === limit) break;
        after = record.position;
        const stored = parseRecord(record.body);
        if ("redacted" in stored || !hasType(asked.types, stored.type)) continue;
        const { event } = stored;
        if (readable !== "all" && !readable.includes(event.workspace)) continue;
        if (asked.workspaces !== undefined && !asked.workspaces.includes(event.workspace)) continue;
        if (asked.subjectPrefix !== undefined && event.subject?.startsWith(asked.subjectPrefix) !== true) continue;
        events.push({ ...event, sequence: sequenceText(record.position) });
      }
      if ((page.at(-1)?.position ?? head) >= head && events.length < limit) after = head;
    }
    // The sweep writes its range before it removes an event, so a read after the records misses no range.
    const retained = await valueOf<Retained>(state, "retention");
    const pruned = Object.entries(retained?.types ?? {}).flatMap(([type, { through, last }]) => (last > from.value && hasType(asked.types, type) ? [{ type, through }] : []));
    return ok({ events, next: cursorAt(after), head: cursorAt(head), ...(pruned.length === 0 ? {} : { pruned }) });
  };

  /** A broker gives no count of the events after a position. The lag counts the positions, so it can be higher than the count. */
  const positionOf = (consumer: string, kept: Kept, head: number): ConsumerPosition => ({ consumer, cursor: cursorAt(kept.position), position: kept.position, lag: Math.max(0, head - kept.position), at: kept.at });

  const ack = async (consumer: string, cursor: string): Promise<Result<ConsumerPosition, typeof CURSOR_UNKNOWN>> => {
    if (!ACTOR_ID.test(consumer)) throw new RangeError(`The consumer id ${consumer} is not valid.`);
    const head = await records.head();
    const position = cursorPosition(cursor, id, head);
    if (position.tag === "err") return position;
    const kept = await update<Kept>(consumers, consumer, (before) => ({ position: Math.max(before?.position ?? 0, position.value), at: time() }));
    return ok(positionOf(consumer, kept!, head));
  };

  const sweep = async (request: { readonly limit?: number | undefined } = {}): Promise<SweepReport> => {
    const limit = request.limit ?? Number.POSITIVE_INFINITY;
    const head = await records.head();
    const ends = new Map(
      catalog.flatMap((entry) => {
        const { retention } = settingsOf(entry);
        return retention.mode === "age" ? [[entry.type, new Date(now() - retention.days * 86_400_000).toISOString()] as const] : [];
      }),
    );
    if (ends.size === 0) return { records: [], more: false };
    const gone = new Map<string, { readonly record: BrokerRecord; readonly at: string }[]>([...ends.keys()].map((type) => [type, []]));
    // The clocks of two producers differ, so the sweep reads some minutes after the newest end.
    const stop = new Date(Date.parse([...ends.values()].sort().at(-1)!) + MAX_TIME_AHEAD_MS).toISOString();
    for await (const record of recordsOf(records)) {
      const { type, at } = parseRecord(record.body);
      if (record.position >= head || at > stop) break;
      const old = gone.get(type);
      if (old !== undefined && at <= ends.get(type)! && old.length < limit) old.push({ record, at });
    }
    const reports: SweepReport["records"][number][] = [];
    for (const [type, old] of gone) {
      const [first] = old;
      const last = old.at(-1);
      if (first === undefined || last === undefined) continue;
      const through = ends.get(type)!;
      const complete = old.length < limit;
      const retained = await update<Retained>(state, "retention", (before) => ({ n: (before?.n ?? 0) + 1, types: { ...before?.types, [type]: { low: complete ? through : last.at, through, last: last.record.position } } }));
      await records.remove(old.map((one) => one.record));
      reports.push({ n: retained!.n, at: time(), types: [type], through, count: old.length, first: first.record.position, last: last.record.position, head, complete });
    }
    return { records: reports, more: reports.some((one) => !one.complete) };
  };

  const redact = async (eventId: string, reason: string): Promise<object | undefined> => {
    for (;;) {
      const record = await records.last(eventId);
      if (record === undefined) return undefined;
      const stored = parseRecord(record.body);
      const { type, at } = stored;
      const seq = "redacted" in stored ? stored.seq : record.position;
      if (!("redacted" in stored)) {
        const stub: Stub = { redacted: reason, seq, id: eventId, type, at };
        if ((await records.publish(eventId, JSON.stringify(stub), seq)).kind === "held") continue;
      }
      // A redaction that a cut stopped can have the stub and the body, so a second call removes the body again.
      await records.remove([{ key: eventId, position: seq }]);
      // The error text of a dead letter can quote the body.
      for (const { letter } of await allLetters()) if (letter.id === eventId) await update<DeadLetter>(letters, letterKey(letter.kind, letter.actor, eventId), (before) => (before === undefined ? undefined : { ...before, error: "" }));
      return { seq, id: eventId, type, at, reason, redactedAt: time() };
    }
  };

  return {
    id,
    append: (events, appender) => observeAsync("append", () => append(events, appender)),
    read,
    head: async () => cursorAt(await records.head()),
    ack,
    async positions() {
      const head = await records.head();
      const found: ConsumerPosition[] = [];
      for await (const record of recordsOf(consumers)) found.push(positionOf(record.key, JSON.parse(record.body) as Kept, head));
      return found.sort((a, b) => (a.consumer < b.consumer ? -1 : 1));
    },
    async position(consumer) {
      const [head, kept] = await Promise.all([records.head(), valueOf<Kept>(consumers, consumer)]);
      return kept === undefined ? undefined : positionOf(consumer, kept, head);
    },
    async get(eventId) {
      const record = await records.last(eventId);
      const stored = record === undefined ? undefined : parseRecord(record.body);
      return stored === undefined || "redacted" in stored ? undefined : { ...stored.event, sequence: sequenceText(record!.position) };
    },
    deadLetters,
    sweep: (request) => observeAsync("sweep", () => sweep(request)),
    redact: (eventId, reason) => observeAsync("redact", () => redact(eventId, reason)),
  };
}
