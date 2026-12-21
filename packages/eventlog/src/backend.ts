/**
 * The interface of an event log, and what each backend can hold.
 *
 * - `EventBackend` is the log as a consumer, a producer and the procedures see it. Each function can give a promise, so a
 *   backend can be in this process, in a file or behind a network. The log of `openLog` is a backend as it is.
 * - `BackendSupport` tells the switches that a backend holds. `backendProblems` finds each type of a catalog that asks for
 *   more. A backend refuses such a catalog at its open, so no type has a promise that nothing holds.
 *
 * This module has no browser and no Node import.
 */

import { type Result } from "@mark1russell7/optional";
import { type EventTypeEntry } from "./catalog.js";
import { type CURSOR_UNKNOWN } from "./cursor.js";
import { type DeadLetter, type DeadLetterInput, type DeadLetterKind } from "./dead-letters.js";
import { type EventEnvelope } from "./envelope.js";
import { type AppendResult, type Appender, type ConsumerPosition, type ReadPage, type ReadRequest, type SweepReport } from "./log.js";
import { settingsOf, type SwitchValueId } from "./options.js";

/** A value, or the promise of a value. */
export type Awaitable<T> = T | Promise<T>;

/** The dead letters of a backend. */
export interface BackendDeadLetters {
  add(kind: DeadLetterKind, actor: string, letter: DeadLetterInput): Awaitable<void>;
  list(filter?: { readonly kind?: DeadLetterKind | undefined; readonly actor?: string | undefined; readonly limit?: number | undefined }): Awaitable<readonly DeadLetter[]>;
  remove(kind: DeadLetterKind, actor: string, id: string): Awaitable<boolean>;
  requestRetry(consumer: string, id: string): Awaitable<boolean>;
}

/** The log as a consumer, a producer and the procedures see it. Refer to `Log` for each function. */
export interface EventBackend {
  /** The id of the log. Each cursor of the log has it. */
  readonly id: string;
  append(events: readonly unknown[], appender: Appender): Awaitable<readonly AppendResult[]>;
  read(request: ReadRequest): Awaitable<Result<ReadPage, typeof CURSOR_UNKNOWN>>;
  head(): Awaitable<string>;
  ack(consumer: string, cursor: string): Awaitable<Result<ConsumerPosition, typeof CURSOR_UNKNOWN>>;
  positions(): Awaitable<readonly ConsumerPosition[]>;
  position(consumer: string): Awaitable<ConsumerPosition | undefined>;
  get(id: string): Awaitable<EventEnvelope | undefined>;
  readonly deadLetters: BackendDeadLetters;
  sweep(options?: { readonly limit?: number | undefined }): Awaitable<SweepReport>;
  /** This function removes the body of one event. It gives `undefined` for an unknown id. */
  redact(id: string, reason: string): Awaitable<object | undefined>;
}

/** What a backend holds. The switches of the delivery operate in the consumer, so each backend gives them. */
export interface BackendSupport {
  readonly name: string;
  readonly durability: readonly SwitchValueId<"durability">[];
  readonly retention: readonly SwitchValueId<"retention">[];
}

/** The support of the log in the memory of one process. */
export const MEMORY_SUPPORT: BackendSupport = { name: "memory", durability: ["memory"], retention: ["keep", "age", "count", "latest"] };

/** The support of the log in one SQLite file. The file holds more than the durability `memory` asks for. */
export const SQLITE_SUPPORT: BackendSupport = { name: "sqlite", durability: ["memory", "file", "sync"], retention: ["keep", "age", "count", "latest", "archive"] };

/** The support of a SQLite file with a copy on a second host. */
export const REPLICATED_SUPPORT: BackendSupport = { name: "sqlite-replicated", durability: ["memory", "file", "sync", "replica"], retention: ["keep", "age", "count", "latest", "archive"] };

/** This function gives each switch of a catalog that a backend does not hold, as a sentence. */
export function backendProblems(catalog: readonly EventTypeEntry[], support: BackendSupport): readonly string[] {
  return catalog.flatMap((entry) => {
    const { durability, retention } = settingsOf(entry);
    return [
      ...(support.durability.includes(durability) ? [] : [`The type ${entry.type} has the durability ${durability}, and the backend ${support.name} does not hold it.`]),
      ...(support.retention.includes(retention.mode) ? [] : [`The type ${entry.type} has the retention ${retention.mode}, and the backend ${support.name} does not hold it.`]),
    ];
  });
}
