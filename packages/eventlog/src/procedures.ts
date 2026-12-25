/**
 * The procedures `eventlog.*` of one log. A host gives the log and a function that tells the rights of each caller, and
 * registers the procedures. An import of this file registers nothing.
 *
 * - `append`, `read`, `follow`, `ack` and `positions` are the procedures of producers and consumers.
 * - `lookup` gives the event of an id, the events of a trace or the last events of a type.
 * - `deadLetters` and `retry` show the dead letters and ask for one more delivery.
 * - `redact` and `sweep` remove data. Only an administrator uses them.
 *
 * The answers of `read` and `follow` have cursors and positions of the log. A host does not serve them to a guest.
 *
 * Each backend of the log has the same procedures. `eventOptionsProcedures` gives `eventlog.options.*`: the switches of
 * an event type for an editor. `thresholdProcedures` gives `eventlog.threshold.*`: the events of a telemetry query.
 * `replicaProcedures` gives `eventlog.replica.*`: the replica of a log on a second host.
 */

import { createProcedure, pathToMethod, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { ServerError } from "@procedures/client/server";
import type { Clock } from "@mark1russell7/algebra/clock";
import { z } from "zod";
import { type EventBackend } from "./backend.js";
import { type EventTypeEntry } from "./catalog.js";
import { type Doorbell } from "./doorbell.js";
import { followEvents, FollowError, type FollowItem } from "./follow-stream.js";
import { LOOKUP_LIMIT, openLookup, type EventKey } from "./lookup.js";
import { MAX_APPEND_EVENTS, MAX_READ_EVENTS, type Appender, type ReadRequest, type Topic } from "./log.js";
import { SWITCHES, SWITCH_NAMES, SWITCH_RULES, decodeEventOptions, entryOptions, previewOptions, type OptionsPreview, type SwitchInfo, type SwitchName } from "./options.js";
import { CROSSING_STATES, alertState, crossingLine, parseThresholdRule, thresholdCrossedFact, type ThresholdRule } from "./threshold.js";
import { REPLICA_BATCH, type Replica, type ReplicaAnswer, type ReplicaBatch, type ReplicaPort } from "./replica.js";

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
  readonly log: EventBackend;
  readonly doorbell: Doorbell;
  /** This function gives the rights of the caller of a context. The host proves the caller. */
  readonly callerOf: (context: ProcedureContext) => EventlogCaller | Promise<EventlogCaller>;
  readonly clock?: Clock | undefined;
}

const Id = z.string().min(1).max(200);
const TopicSchema = z.object({ types: z.array(Id).max(100), workspaces: z.array(Id).max(1000).optional(), subjectPrefix: z.string().max(500).optional() });
const ReadSchema = z.object({ topic: TopicSchema, cursor: z.string().max(200).optional(), limit: z.number().int().min(1).max(MAX_READ_EVENTS).optional() });
const LookupSchema = z
  .object({ event: Id.optional(), trace: z.string().regex(/^[0-9a-f]{32}$/u).optional(), type: Id.optional() })
  .refine((input) => Object.values(input).filter((value) => value !== undefined).length === 1, "Give one of event, trace and type.");
const ConsumerSchema = z.object({ consumer: Id });

const READS: Effects = { reads: ["eventlog"], writes: [], idempotent: true, destructive: false };
const WRITES: Effects = { reads: ["eventlog"], writes: ["eventlog"], idempotent: true, destructive: false };
const REMOVES: Effects = { reads: ["eventlog"], writes: ["eventlog"], idempotent: true, destructive: true };

/** This function refuses a call with no right. */
function need(right: boolean, what: string): void {
  if (!right) throw new ServerError(`The caller cannot ${what}.`, "FORBIDDEN", false);
}

/** The method of the rows of a primary. */
const REPLICA_METHOD: { readonly service: string; readonly operation: string } = pathToMethod(["eventlog", "replica", "apply"]);

/** This function makes one procedure of the path `eventlog.<name>`, or `eventlog.<group>.<name>` for a list of two names. */
function procedure<I>(name: string | readonly [group: string, name: string], description: string, input: z.ZodType<I>, effects: Effects, handler: (input: I, context: ProcedureContext) => Promise<unknown>): AnyProcedure {
  return createProcedure()
    .path(["eventlog", ...[name].flat()])
    .input(input)
    .output(z.unknown())
    .meta({ description, tags: ["eventlog"], shorts: {}, output: "json", effects })
    .handler(handler as never)
    .build();
}

/** This function makes the procedures of one log. */
export function eventlogProcedures(options: EventlogProceduresOptions): AnyProcedure[] {
  const { log, doorbell, callerOf, clock } = options;
  const lookup = openLookup({ log, clock });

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
      return { results: await log.append(events, appender!) };
    }),
    procedure("read", "Read the events of a topic after a cursor", ReadSchema, READS, async ({ topic, cursor, limit }, context) => {
      const page = await log.read({ topic, cursor, limit, readable: (await callerOf(context)).readable });
      if (page.tag === "err") throw new ServerError("The log does not know the cursor.", page.error, false);
      return page.value;
    }),
    procedure("lookup", `Give the event of an id, the events of a trace or the last events of a type: at most ${LOOKUP_LIMIT}, the newest first`, LookupSchema, READS, async (key, context) => {
      const caller = await callerOf(context);
      // The index has the events of each workspace, so a caller of some workspaces cannot use it.
      need(caller.admin === true || caller.readable === "all", "look up an event");
      return lookup.find(key as EventKey);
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
      const position = await log.ack(consumer, cursor);
      if (position.tag === "err") throw new ServerError("The log does not know the cursor.", position.error, false);
      return position.value;
    }),
    procedure("positions", "Give the position and the lag of one consumer, or of each consumer", z.object({ consumer: Id.optional() }), READS, async ({ consumer }, context) => {
      if (consumer === undefined) {
        need((await callerOf(context)).admin === true, "see each consumer");
        return { positions: await log.positions() };
      }
      await ownerOf(context, consumer);
      return { positions: [await log.position(consumer)].filter((one) => one !== undefined) };
    }),
    procedure("deadLetters", "Give the dead letters of a consumer, or of each producer and consumer", z.object({ consumer: Id.optional() }), READS, async ({ consumer }, context) => {
      if (consumer === undefined) {
        need((await callerOf(context)).admin === true, "see each dead letter");
        return { deadLetters: await log.deadLetters.list() };
      }
      await ownerOf(context, consumer);
      return { deadLetters: await log.deadLetters.list({ kind: "consumer", actor: consumer }) };
    }),
    procedure("retry", "Ask for one more delivery of a dead letter to its consumer", ConsumerSchema.extend({ id: Id }), WRITES, async ({ consumer, id }, context) => {
      await ownerOf(context, consumer);
      return { retry: await log.deadLetters.requestRetry(consumer, id) };
    }),
    procedure("redact", "Remove the body of one event. The event keeps its id and its position", z.object({ id: Id, reason: z.string().min(1).max(500) }), REMOVES, async ({ id, reason }, context) => {
      need((await callerOf(context)).admin === true, "redact");
      return { redaction: await log.redact(id, reason) };
    }),
    procedure("sweep", "Remove the events that are older than the retention rule of their type", z.object({ limit: z.number().int().min(1).max(10_000).optional() }), REMOVES, async ({ limit }, context) => {
      need((await callerOf(context)).admin === true, "sweep");
      return log.sweep({ limit });
    }),
  ];
}

/** One event type for an editor: its switches in one spelling, the id of the set and its promises. */
export interface EventTypeOptions {
  readonly type: string;
  readonly title: string;
  readonly preview: OptionsPreview;
}

/** The answer of `eventlog.options.switches`: each switch with its values, and each pair of values that a rule refuses. */
export interface SwitchList {
  readonly switches: readonly SwitchInfo[];
  readonly rules: readonly { readonly switches: readonly [SwitchName, SwitchName]; readonly values: readonly [string, string]; readonly reason: string }[];
}

/** This function gives the switches and the rules, for an editor. */
export function switchList(): SwitchList {
  return {
    switches: SWITCHES,
    rules: SWITCH_RULES.map(({ constraint, reason }) => {
      const { not } = constraint.then as { readonly not: { readonly stage: string; readonly option: string } };
      return { switches: [constraint.if.stage as SwitchName, not.stage as SwitchName], values: [constraint.if.option!, not.option], reason };
    }),
  };
}

/**
 * This function makes the procedures `eventlog.options.*` of a catalog: the switches, the event types with their
 * promises, and the preview of a set of switches. They read no event, so each caller can use them.
 */
export function eventOptionsProcedures(options: { readonly catalog: readonly EventTypeEntry[] }): AnyProcedure[] {
  const reads: Effects = { reads: [], writes: [], idempotent: true, destructive: false };
  return [
    procedure(["options", "switches"], "Give each switch of an event type with its values, and the pairs of values that a rule refuses", z.object({}), reads, async () => switchList()),
    procedure(["options", "types"], "Give each event type of the catalog with its switches and its promises", z.object({}), reads, async () => ({
      types: options.catalog.map((entry): EventTypeOptions => ({ type: entry.type, title: entry.title, preview: previewOptions(entryOptions(entry)) })),
    })),
    procedure(
      ["options", "preview"],
      `Give the promises of a set of switches, or the reason that refuses it. The switches: ${SWITCH_NAMES.join(", ")}`,
      z.object({ options: z.record(z.string(), z.unknown()) }),
      reads,
      async (input): Promise<OptionsPreview> => {
        const decoded = decodeEventOptions(input.options);
        if (decoded.tag === "ok") return previewOptions(decoded.value);
        const { path, expected } = decoded.error;
        return { kind: "refused", problems: [{ switches: SWITCH_NAMES.filter((name) => name === path[0]), text: expected }] };
      },
    ),
  ];
}

const Window = z.object({ name: z.string().min(1).max(8), burn: z.number() });
const CrossingSchema = z.object({
  query: z.object({ slo: Id, service: Id, alert: Id }),
  direction: z.enum(["up", "down"]),
  timeMs: z.number().int().min(0).max(8.64e15),
  value: z.number(),
  threshold: z.number(),
  clearBelow: z.number(),
  long: Window,
  short: Window,
  sample: z.object({ objective: z.number(), spent: z.number().nullable() }),
});

/**
 * This function makes the procedures `eventlog.threshold.*`. They check a rule, and they give the lines of the crossings of
 * one pass. They also give the state of the alerts and the facts of the events. They read no event and no telemetry, so each caller can use them.
 */
export function thresholdProcedures(): AnyProcedure[] {
  const pure: Effects = { reads: [], writes: [], idempotent: true, destructive: false };
  const ruleOf = (document: unknown): ThresholdRule => {
    const { value, problems } = parseThresholdRule(document);
    if (value === null) throw new ServerError(`The rule has a problem: ${problems.join(", ")}.`, "BAD_REQUEST", false);
    return value;
  };
  return [
    procedure(["threshold", "check"], "Examine the rule that makes events from the crossings of a telemetry query", z.object({ rule: z.unknown() }), pure, async ({ rule }) => parseThresholdRule(rule)),
    procedure(
      ["threshold", "lines"],
      "Give the log lines of the crossings of one pass over the error budgets",
      z.object({ rule: z.unknown(), crossings: z.array(CrossingSchema).max(1000), traceparent: z.string().max(100).optional() }),
      pure,
      async ({ rule, crossings, traceparent }) => {
        const good = ruleOf(rule);
        return { lines: crossings.map((crossing) => crossingLine(crossing, good, traceparent ?? null)) };
      },
    ),
    procedure(["threshold", "state"], `Give the alerts that are on after the lines of a log of crossings. The states: ${CROSSING_STATES.join(", ")}`, z.object({ text: z.string().max(10_000_000) }), pure, async ({ text }) => alertState(text)),
    procedure(["threshold", "facts"], "Give the fact of the event of each line. A line that is not a crossing gives null", z.object({ lines: z.array(z.unknown()).max(1000), source: Id }), pure, async ({ lines, source }) => ({
      facts: lines.map((line) => thresholdCrossedFact(line, { source })),
    })),
  ];
}

const Count = z.number().int().min(0);
const BatchSchema = z.object({ log: Id, epoch: Count, after: Count, afterId: Id.optional(), rows: z.array(z.object({ seq: Count }).loose()).max(REPLICA_BATCH), changes: z.array(z.object({ kind: Id }).loose()).max(10_000) });

/** This function makes the procedures `eventlog.replica.*` of a replica. Only an administrator uses them: the primary, and the person or the watch that does a failover. */
export function replicaProcedures(options: { readonly replica: Replica; readonly callerOf: EventlogProceduresOptions["callerOf"] }): AnyProcedure[] {
  const { replica, callerOf } = options;
  const admin = async (context: ProcedureContext): Promise<void> => need((await callerOf(context)).admin === true, "use the replica");
  return [
    procedure(["replica", "apply"], "Keep the next rows of the primary", BatchSchema, WRITES, async (batch, context) => {
      await admin(context);
      return replica.apply(batch as unknown as ReplicaBatch);
    }),
    procedure(["replica", "position"], "Give the position and the epoch of the replica", z.object({}), READS, async (_, context) => {
      await admin(context);
      return { position: replica.position(), epoch: replica.epoch() };
    }),
    procedure(["replica", "promote"], "Make the replica the primary. The old primary can append no more", z.object({}), { ...WRITES, idempotent: false, destructive: true }, async (_, context) => {
      await admin(context);
      return { epoch: replica.promote() };
    }),
  ];
}

/** The part of a client of procedures that the port of a replica uses: `Client` of `@procedures/client` has it. */
export interface ReplicaClient {
  call<TReq, TRes>(method: { readonly service: string; readonly operation: string }, payload: TReq, options?: { readonly signal?: AbortSignal | undefined }): Promise<TRes>;
}

/** The time that the primary waits for one answer of the replica, in ms. */
export const REPLICA_TIMEOUT_MS: number = 10_000;

/** This function gives the way of a primary to the replica of another host, through `eventlog.replica.apply`. */
export function replicaPort(client: ReplicaClient, options: { readonly timeoutMs?: number | undefined } = {}): ReplicaPort {
  const { timeoutMs = REPLICA_TIMEOUT_MS } = options;
  return { apply: (batch) => client.call<ReplicaBatch, ReplicaAnswer>(REPLICA_METHOD, batch, { signal: AbortSignal.timeout(timeoutMs) }) };
}
