/**
 * The procedures of one live query. A host gives the path and the source, and registers the two procedures:
 *
 * - `<path>.watch` is a stream of the messages. It is for WebSocket, the HTTP stream and a call in process.
 * - `<path>.read` gives the messages after a position in one answer. With `waitMs`, it is a long poll, else a poll.
 *
 * The two procedures give the same messages of the format `live-query/1`, so a reader applies them with one rule.
 */

import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { DATASTORE_ATTRIBUTES, countLiveMessage, observed, observedLiveSession } from "../../telemetry.js";
import { LiveReadInputSchema, LiveReadOutputSchema, LiveMessageSchema, LiveWatchInputSchema, type LiveMessage, type LiveReadInput, type LiveReadOutput, type LiveWatchInput } from "./format.js";
import { liveAnswer, liveSession, type AsyncLiveSource } from "./source.js";

/** The effects of a live read: it reads the rows of the store. */
const LIVE_READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };

/** The options of the procedures of one live query. */
export interface LiveQueryProceduresOptions {
  /** The path before `watch` and `read`, for example `["asks", "live"]`. */
  readonly path: readonly string[];
  /** This function gives the source of the query for the caller of a context. A host checks the rights of the caller here. */
  readonly sourceOf: (context: ProcedureContext) => AsyncLiveSource | Promise<AsyncLiveSource>;
  /** The time between two beats of an idle stream, in ms. */
  readonly beatMs?: number | undefined;
  /** The words of the query in the descriptions, for example "the open asks". The default is "a live query". */
  readonly words?: string | undefined;
}

/** This function gives the count of the rows and outs of some messages. */
const rowCount = (messages: readonly LiveMessage[]): number => messages.reduce((count, message) => count + (message.type === "snapshot" ? message.rows.length : message.type === "changes" ? message.rows.length + message.out.length : 0), 0);

/** This function makes the procedures `<path>.watch` and `<path>.read` of one live query. */
export function liveQueryProcedures(options: LiveQueryProceduresOptions): AnyProcedure[] {
  const { path, sourceOf, beatMs, words = "a live query" } = options;
  const watchPath = [...path, "watch"];
  const readPath = [...path, "read"];
  const watchMethod = pathToKey(watchPath);
  const readMethod = pathToKey(readPath);

  async function* watch({ since, log }: LiveWatchInput, context: ProcedureContext): AsyncGenerator<LiveMessage> {
    const source = await sourceOf(context);
    yield* observedLiveSession(watchMethod, liveSession(source, { since, log, beatMs, signal: context.signal }));
  }

  return [
    createProcedure()
      .path(watchPath)
      .input(LiveWatchInputSchema)
      .output(LiveMessageSchema)
      .meta({
        description: `Watch ${words}: a snapshot or the changes after a position, then each change, with beats (format live-query/1)`,
        tags: ["datastore", "live", "stream"],
        shorts: {},
        output: "json",
        streaming: true,
        stream: { unbounded: true },
        effects: LIVE_READ,
      })
      // The schemas give mutable types, and the messages are readonly.
      .handler(watch as never)
      .build(),
    createProcedure()
      .path(readPath)
      .input(LiveReadInputSchema)
      .output(LiveReadOutputSchema)
      .meta({
        description: `Read ${words}: a snapshot or the changes after a position. With waitMs, the read waits for a change (format live-query/1)`,
        tags: ["datastore", "live", "poll"],
        shorts: {},
        output: "json",
        effects: LIVE_READ,
      })
      .handler((async ({ since, log, waitMs }: LiveReadInput, context: ProcedureContext) =>
        observed(
          readMethod,
          async (): Promise<LiveReadOutput> => {
            const messages = await liveAnswer(await sourceOf(context), since, waitMs, context.signal, log);
            for (const message of messages) countLiveMessage("server", message.type);
            return { messages };
          },
          ({ messages }) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: rowCount(messages) } }),
        )) as never,
      )
      .build(),
  ];
}
