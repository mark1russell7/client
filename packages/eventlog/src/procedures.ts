/**
 * The procedures `eventlog.*` of one log. A host gives the log and a function that tells the rights of each caller, and
 * registers the procedures. An import of this file registers nothing.
 *
 * - `append`, `read`, `follow`, `ack` and `positions` are the procedures of producers and consumers.
 * - `deadLetters` and `retry` show the dead letters and ask for one more delivery.
 * - `redact` and `sweep` remove data. Only an administrator uses them.
 *
 * The answers of `read` and `follow` have cursors and positions of the log. A host does not serve them to a guest.
 */

import { createProcedure, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { ServerError } from "@procedures/client/server";
import type { Clock } from "@mark1russell7/algebra/clock";
import { z } from "zod";
import { type Doorbell } from "./doorbell.js";
import { followEvents, FollowError, type FollowItem } from "./follow-stream.js";
import { MAX_APPEND_EVENTS, MAX_READ_EVENTS, type Appender, type Log, type ReadRequest, type Topic } from "./log.js";

/** The rights of one caller. */
export interface EventlogCaller {
  /** The workspaces that the caller can read. */
  readonly readable: ReadRequest["readable"];
  /** The producer of an append. A caller with none cannot append. */
  readonly appender?: Appender | undefined;
  /** This function tells if the caller is the owner of a consumer. */
  readonly owns?: ((consumer: string) => boolean) | undefined;
  /** True for a caller that can do each operation. */
  readonly admin?: boolean | undefined;
}

/** The options of the procedures. */
export interface EventlogProceduresOptions {
  readonly log: Log;
  readonly doorbell: Doorbell;
  /** This function gives the rights of the caller of a context. The host proves the caller. */
  readonly callerOf: (context: ProcedureContext) => EventlogCaller | Promise<EventlogCaller>;
  readonly clock?: Clock | undefined;
}

const Id = z.string().min(1).max(200);
const TopicSchema = z.object({ types: z.array(Id).max(100), workspaces: z.array(Id).max(1000).optional(), subjectPrefix: z.string().max(500).optional() });
const ReadSchema = z.object({ topic: TopicSchema, cursor: z.string().max(200).optional(), limit: z.number().int().min(1).max(MAX_READ_EVENTS).optional() });
const ConsumerSchema = z.object({ consumer: Id });

const READS: Effects = { reads: ["eventlog"], writes: [], idempotent: true, destructive: false };
const WRITES: Effects = { reads: ["eventlog"], writes: ["eventlog"], idempotent: true, destructive: false };
const REMOVES: Effects = { reads: ["eventlog"], writes: ["eventlog"], idempotent: true, destructive: true };

/** This function refuses a call with no right. */
function need(right: boolean, what: string): void {
  if (!right) throw new ServerError(`The caller cannot ${what}.`, "FORBIDDEN", false);
}

/** This function makes one procedure of the path `eventlog.<name>`. */
function procedure<I>(name: string, description: string, input: z.ZodType<I>, effects: Effects, handler: (input: I, context: ProcedureContext) => Promise<unknown>): AnyProcedure {
  return createProcedure()
    .path(["eventlog", name])
    .input(input)
    .output(z.unknown())
    .meta({ description, tags: ["eventlog"], shorts: {}, output: "json", effects })
    .handler(handler as never)
    .build();
}

/** This function makes the procedures of one log. */
export function eventlogProcedures(options: EventlogProceduresOptions): AnyProcedure[] {
  const { log, doorbell, callerOf, clock } = options;

  /** This function needs the owner of a consumer, or an administrator. */
  const ownerOf = async (context: ProcedureContext, consumer: string): Promise<void> => {
    const caller = await callerOf(context);
    need(caller.admin === true || caller.owns?.(consumer) === true, "use this consumer");
  };

  async function* follow(input: { topic: Topic; cursor?: string | undefined; limit?: number | undefined }, context: ProcedureContext): AsyncGenerator<FollowItem> {
    // Each read asks for the rights again, so a change of a right applies to an open follow.
    const readable = async (): Promise<ReadRequest["readable"]> => (await callerOf(context)).readable;
    try {
      yield* followEvents({ log, doorbell, clock, topic: input.topic, cursor: input.cursor, limit: input.limit, signal: context.signal, readable });
    } catch (error) {
      if (error instanceof FollowError) throw new ServerError(error.message, error.code, error.retryable);
      throw error;
    }
  }

  return [
    procedure("append", "Append events to the log. Each event gets its own result", z.object({ events: z.array(z.unknown()).max(MAX_APPEND_EVENTS) }), WRITES, async ({ events }, context) => {
      const { appender } = await callerOf(context);
      need(appender !== undefined, "append");
      return { results: log.append(events, appender!) };
    }),
    procedure("read", "Read the events of a topic after a cursor", ReadSchema, READS, async ({ topic, cursor, limit }, context) => {
      const page = log.read({ topic, cursor, limit, readable: (await callerOf(context)).readable });
      if (page.tag === "err") throw new ServerError("The log does not know the cursor.", page.error, false);
      return page.value;
    }),
    createProcedure()
      .path(["eventlog", "follow"])
      .input(ReadSchema)
      .output(z.unknown())
      .meta({
        description: "Follow a topic: the events after a cursor, an item caught-up, then each new event",
        tags: ["eventlog", "stream"],
        shorts: {},
        output: "json",
        streaming: true,
        stream: { unbounded: true },
        effects: READS,
      })
      .handler(follow as never)
      .build(),
    procedure("ack", "Keep the position of a consumer", ConsumerSchema.extend({ cursor: z.string().max(200) }), WRITES, async ({ consumer, cursor }, context) => {
      await ownerOf(context, consumer);
      const position = log.ack(consumer, cursor);
      if (position.tag === "err") throw new ServerError("The log does not know the cursor.", position.error, false);
      return position.value;
    }),
    procedure("positions", "Give the position and the lag of one consumer, or of each consumer", z.object({ consumer: Id.optional() }), READS, async ({ consumer }, context) => {
      if (consumer === undefined) {
        need((await callerOf(context)).admin === true, "see each consumer");
        return { positions: log.positions() };
      }
      await ownerOf(context, consumer);
      return { positions: [log.position(consumer)].filter((one) => one !== undefined) };
    }),
    procedure("deadLetters", "Give the dead letters of a consumer, or of each producer and consumer", z.object({ consumer: Id.optional() }), READS, async ({ consumer }, context) => {
      if (consumer === undefined) {
        need((await callerOf(context)).admin === true, "see each dead letter");
        return { deadLetters: log.deadLetters.list() };
      }
      await ownerOf(context, consumer);
      return { deadLetters: log.deadLetters.list({ kind: "consumer", actor: consumer }) };
    }),
    procedure("retry", "Ask for one more delivery of a dead letter to its consumer", ConsumerSchema.extend({ id: Id }), WRITES, async ({ consumer, id }, context) => {
      await ownerOf(context, consumer);
      return { retry: log.deadLetters.requestRetry(consumer, id) };
    }),
    procedure("redact", "Remove the body of one event. The event keeps its id and its position", z.object({ id: Id, reason: z.string().min(1).max(500) }), REMOVES, async ({ id, reason }, context) => {
      need((await callerOf(context)).admin === true, "redact");
      return { redaction: log.redact(id, reason) };
    }),
    procedure("sweep", "Remove the events that are older than the retention rule of their type", z.object({ limit: z.number().int().min(1).max(10_000).optional() }), REMOVES, async ({ limit }, context) => {
      need((await callerOf(context)).admin === true, "sweep");
      return log.sweep({ limit });
    }),
  ];
}
