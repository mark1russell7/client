/**
 * The messages of a live query (format `live-query/1`). A server sends them to each reader of a query, over any transport.
 *
 * - A position is the number of the last change of the store that a message holds. Positions are whole numbers from 0.
 * - The version of a row is the position of the change that wrote it. So a larger version is a later row.
 * - `snapshot` gives each row of the query at its position.
 * - `changes` gives the rows that came into the query or changed, and the ids that left it, after `from` up to `position`.
 * - `caught-up` tells that the session sent each change up to its position.
 * - `beat` tells that the session is alive. It has the position of the last change that the session sent.
 * - `reset` tells the reader to drop its rows. A snapshot follows it.
 * - A store can lose its log and start a new one. Then the same position is a different change. So a snapshot can name its
 *   log, and the reader gives that name back with its position.
 */

import * as z from "zod";

/** The name of the format. */
export const LIVE_QUERY_FORMAT = "live-query/1";

/** The kinds of the messages, in the order of a usual session. */
export const LIVE_MESSAGE_TYPES = ["snapshot", "changes", "caught-up", "beat", "reset"] as const;

/** The kind of a message. */
export type LiveMessageType = (typeof LIVE_MESSAGE_TYPES)[number];

/** The reasons of a `reset`. */
export const LIVE_RESET_REASONS = ["too-old", "ahead", "query-changed"] as const;

/**
 * The reason of a `reset`.
 *
 * - `too-old`: the server does not keep the changes after the position of the reader.
 * - `ahead`: the position of the reader is after the last change of the server, or it is a position of another log. The
 *   positions of the server started again.
 * - `query-changed`: the query or its rights changed, so the old rows do not apply.
 */
export type LiveResetReason = (typeof LIVE_RESET_REASONS)[number];

/** A position or a version: a whole number from 0. */
const PositionSchema = z.number().int().min(0).describe("A position: the number of a change of the store");

/** The name of a log of changes. */
const LogSchema = z.string().min(1).max(200).describe("The name of the log of the position, from the last snapshot");

/** One row of a live query: its id, its version and its cells. */
export const LiveRowSchema: z.ZodType<LiveRow> = z.object({ id: z.string(), version: PositionSchema, values: z.record(z.string(), z.unknown()) });

/** One row of a live query. */
export interface LiveRow {
  readonly id: string;
  /** The position of the change that wrote the row. */
  readonly version: number;
  readonly values: Readonly<Record<string, unknown>>;
}

/** One row that left the query: its id, and the position of the change that took it out. */
export const LiveOutSchema: z.ZodType<LiveOut> = z.object({ id: z.string(), version: PositionSchema });

/** One row that left the query. A delete and a change that the query does not admit both take a row out. */
export interface LiveOut {
  readonly id: string;
  /** The position of the change that took the row out. */
  readonly version: number;
}

/** The schema of each message of the format. */
export const LiveMessageSchema: z.ZodType<LiveMessage> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("snapshot"), position: PositionSchema, log: LogSchema.optional(), rows: z.array(LiveRowSchema) }),
  z.object({ type: z.literal("changes"), from: PositionSchema, position: PositionSchema, rows: z.array(LiveRowSchema), out: z.array(LiveOutSchema) }),
  z.object({ type: z.literal("caught-up"), position: PositionSchema }),
  z.object({ type: z.literal("beat"), position: PositionSchema }),
  z.object({ type: z.literal("reset"), reason: z.enum(LIVE_RESET_REASONS) }),
]);

/** Each row of the query at `position`. */
export interface LiveSnapshot {
  readonly type: "snapshot";
  readonly position: number;
  /** The name of the log of the position. It is absent for a source with no name. */
  readonly log?: string | undefined;
  readonly rows: readonly LiveRow[];
}

/** The changes of the query after `from`, up to and with `position`. Each id is one time in `rows` or `out`, with its last change. */
export interface LiveChanges {
  readonly type: "changes";
  readonly from: number;
  readonly position: number;
  readonly rows: readonly LiveRow[];
  readonly out: readonly LiveOut[];
}

/** The session sent each change up to `position`. */
export interface LiveCaughtUp {
  readonly type: "caught-up";
  readonly position: number;
}

/** The session is alive. `position` is the position of the last change that it sent. */
export interface LiveBeat {
  readonly type: "beat";
  readonly position: number;
}

/** The reader drops its rows. A snapshot follows. */
export interface LiveReset {
  readonly type: "reset";
  readonly reason: LiveResetReason;
}

/** One message of a live query. */
export type LiveMessage = LiveSnapshot | LiveChanges | LiveCaughtUp | LiveBeat | LiveReset;

/** The input of a live read: the position of the reader, and the longest wait for a change in ms. */
export const LiveReadInputSchema: z.ZodType<LiveReadInput> = z.object({
  since: PositionSchema.optional(),
  log: LogSchema.optional(),
  waitMs: z.number().int().min(0).max(60_000).optional(),
});

/** The input of a live read. With no `since`, the answer starts with a snapshot. With `waitMs`, the read is a long poll. */
export interface LiveReadInput {
  readonly since?: number | undefined;
  /** The log of the last snapshot of the reader. A position of another log gives a reset. */
  readonly log?: string | undefined;
  readonly waitMs?: number | undefined;
}

/** The answer of a live read: the messages, in their order. */
export const LiveReadOutputSchema: z.ZodType<LiveReadOutput> = z.object({ messages: z.array(LiveMessageSchema) });

/** The answer of a live read. */
export interface LiveReadOutput {
  readonly messages: readonly LiveMessage[];
}

/** The input of a live watch: the position of the reader. With no `since`, the stream starts with a snapshot. */
export const LiveWatchInputSchema: z.ZodType<LiveWatchInput> = z.object({ since: PositionSchema.optional(), log: LogSchema.optional() });

/** The input of a live watch. */
export interface LiveWatchInput {
  readonly since?: number | undefined;
  /** The log of the last snapshot of the reader. A position of another log gives a reset. */
  readonly log?: string | undefined;
}

/** The abort signal of a session: the part of an `AbortSignal` that the live queries use. */
export interface LiveSignal {
  readonly aborted: boolean;
  addEventListener(type: "abort", listener: () => void, options?: { readonly once?: boolean }): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

/** An abort controller of a session. */
export interface LiveAbort {
  readonly signal: LiveSignal;
  abort(): void;
}

/** This function gives an `AbortController` of the host. */
export function liveAbort(): LiveAbort {
  return new (globalThis as unknown as { AbortController: new () => LiveAbort }).AbortController();
}

/** This function reads a message of the format from unknown data. It gives `undefined` for data that is not a message. */
export function readLiveMessage(data: unknown): LiveMessage | undefined {
  const parsed = LiveMessageSchema.safeParse(data);
  return parsed.success ? parsed.data : undefined;
}
