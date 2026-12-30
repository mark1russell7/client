/**
 * The telemetry of the package, with the API of OpenTelemetry. The host registers the providers, for
 * example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each call of a procedure is one span of kind INTERNAL, with the name of the procedure, for example `datastore.catalog.check`. Its parent
 *   is the active span, for example the server span of the host.
 * - Each call of a procedure is one point of the histogram `procedures.datastore.duration`, in seconds. The count of the points gives
 *   the rate. The points with `error.type` give the errors. The values give the durations.
 * - A check that finds a problem has the outcome `problems`. This is an answer, not an error.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - Each operation of an open datastore is a span `datastore.<operation>`, and one point of `procedures.datastore.operation.duration`.
 * - Each call to the store is a span of kind CLIENT, and one point of `db.client.operation.duration` of the semantic conventions.
 *   The name of the span is the operation and the id of the table, for example `getAll tbl-plants0000`. A call for more than one
 *   table has only the operation.
 * - A move of the schema documents that stops is an answer too. It has the outcome `refused`, and its log record has the codes.
 * - A refusal has the outcome `refused` and a log record of severity WARN. It is an answer of the rules, so its span has no error status.
 * - No span, point or record holds a name that a person gave, a value of a row, or the text of an error. They can hold private data.
 *   The stored name of a table is its first name, so no signal has it, and the span does not set `db.collection.name`.
 * - The id of a table is on the span only. A point with it makes one series for each table.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Counter, type Histogram, type Meter, type MeterProvider } from "@opentelemetry/api";
import { createProcedureTelemetry, errorTypeOf, OBSERVED_DURATION_BUCKETS, type CallReport as SharedCallReport } from "@procedures/client/observed";
import type { PlanStep } from "./contract/planner.js";

export { errorTypeOf };

/** The name of the tracer, the meter and the logger of the procedures `datastore.*`. */
export const DATASTORE_SCOPE = "@procedures/datastore";

/** The name of the histogram of the durations of the procedures `datastore.*`. */
export const DATASTORE_DURATION = "procedures.datastore.duration";

/** The name of the histogram of the durations of the operations of an open datastore: `write`, `query`, `search`, `explain` and `change`. */
export const DATASTORE_OPERATION_DURATION = "procedures.datastore.operation.duration";

/** The name of the histogram of the durations of the calls to a store. It is a name of the semantic conventions. */
export const DATASTORE_STORE_DURATION = "db.client.operation.duration";

/** The name of the counter of the rows that the core reads from a store for its own work. */
export const DATASTORE_CORE_ROWS = "procedures.datastore.core.rows";

/** The name of the counter of the transactions that the SQL layer starts again after a conflict with a different transaction. */
export const DATASTORE_SQL_RETRIES = "procedures.datastore.sql.retries";

/** The event name of the log record of a failed call. */
export const DATASTORE_FAILURE_EVENT = "procedures.datastore.failure";

/** The event name of the log record of a line of a change watcher of an adapter. */
export const DATASTORE_WATCH_EVENT = "procedures.datastore.watch";

/** The event name of the log record of an error in the feed of a store. */
export const DATASTORE_FEED_EVENT = "procedures.datastore.feed";

/** The event name of the log record of a refusal. */
export const DATASTORE_REFUSAL_EVENT = "procedures.datastore.refusal";

/** The event name of the log record of a change of the catalog. */
export const DATASTORE_CHANGE_EVENT = "procedures.datastore.change";

/** The names of the attributes. `rpc.method`, `error.type` and the names with `db.` are names of the semantic conventions. */
export const DATASTORE_ATTRIBUTES = {
  /** The name of the procedure, for example `datastore.catalog.check`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `problems`, `refused` or `error`. */
  outcome: "procedures.datastore.outcome",
  /** The count of the problems of a catalog or a change. Only the span has it. */
  problems: "procedures.datastore.problems",
  /** The rules that a catalog breaks, for example `["C2"]`. Only the span has them. */
  rules: "procedures.datastore.rules",
  /** The count of the typed changes of a catalog. Only the span has it. */
  changes: "procedures.datastore.changes",
  /** The kinds of the typed changes, for example `["rename-table"]`. Only the span has them. */
  changeKinds: "procedures.datastore.change.kinds",
  /** The codes of the problems of a change, for example `["HAS_READERS"]`. Only the span has them. */
  problemCodes: "procedures.datastore.problem.codes",
  /** The operation of an open datastore: `write`, `query`, `search`, `explain`, `change` or `native-read`. */
  operation: "procedures.datastore.operation",
  /** The kind of the store, for example `sqlite`. */
  system: "db.system.name",
  /** The operation of the store, for example `getAll`. */
  storeOperation: "db.operation.name",
  /** The id of the table of a call to the store, when the call is for one table. Only the span has it. */
  table: "procedures.datastore.table",
  /** The count of the writes of a batch, when it is 2 or more. Only the span has it. */
  batchSize: "db.operation.batch.size",
  /** The capability that a refused call needs. Only the span and the log record have it. */
  capability: "procedures.datastore.capability",
  /** The count of the schema documents of a move, or of the documents of a mapping. Only the span and the log record have it, as each count of a move. */
  documents: "procedures.datastore.move.documents",
  /** The count of the tables of a move or of a mapping. */
  tables: "procedures.datastore.move.tables",
  /** The count of the columns of a move. */
  columns: "procedures.datastore.move.columns",
  /** The count of the links of a move. */
  links: "procedures.datastore.move.links",
  /** The count of the refusals of a move. */
  refusals: "procedures.datastore.move.refusals",
  /** The codes of the refusals of a move, for example `["UNKNOWN_FIELD"]`. */
  codes: "procedures.datastore.move.codes",
  /** The count of the files of a cell. Only the span has it. */
  files: "procedures.datastore.files",
  /** The count of the bytes of a read or a write of a file. Only the span has it. */
  fileBytes: "procedures.datastore.file.bytes",
  /** The count of the containers of the definitions of a store. Only the span has it. */
  containers: "procedures.datastore.containers",
  /** The count of the rows or records of the result. Only the span has it. */
  rows: "procedures.datastore.rows",
  /** The kind of a GraphQL operation: `query` or `mutation`. Only the span has it. */
  graphqlOperation: "graphql.operation.type",
  /** The number of fields inside each other in a GraphQL request. Only the span has it. */
  graphqlDepth: "procedures.datastore.graphql.depth",
  /** The language of a definition text: `graphql`, `sql` or `json-schema`. Only the span has it. */
  textLanguage: "procedures.datastore.text.language",
  /** The outcome of the run of a migration: `done`, `stopped`, `failed` or `undone`. Only the span has it. */
  run: "procedures.datastore.migration.outcome",
  /** The steps of a query that the store does, for example `["from", "where"]`. Only the span has them. */
  planStore: "procedures.datastore.plan.store",
  /** The steps of a query that the core does. Only the span has them. */
  planCore: "procedures.datastore.plan.core",
} as const;

/** This function gives the span attributes of a plan: the steps of the store and the steps of the core. */
export const planAttributes = (steps: readonly PlanStep[]): Attributes => ({
  [DATASTORE_ATTRIBUTES.planStore]: steps.filter(({ by }) => by === "store").map(({ step }) => step),
  [DATASTORE_ATTRIBUTES.planCore]: steps.filter(({ by }) => by === "core").map(({ step }) => step),
});

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const DATASTORE_DURATION_BUCKETS: readonly number[] = OBSERVED_DURATION_BUCKETS;

/** The outcome of a call. */
export type DatastoreOutcome = "ok" | "problems" | "refused" | "error";

/** The instruments of each meter provider, by name. A test or a host can replace the global provider. */
const instruments = new WeakMap<MeterProvider, Map<string, Histogram | Counter>>();

/** This function gives the time in milliseconds from the clock of the host. */
const now = (): number => (globalThis as unknown as { performance: { now(): number } }).performance.now();

/** This function gives an instrument of the global meter provider. It makes each instrument one time. */
function instrument<I extends Histogram | Counter>(name: string, make: (meter: Meter) => I): I {
  const provider = metrics.getMeterProvider();
  const own = instruments.get(provider) ?? new Map<string, Histogram | Counter>();
  instruments.set(provider, own);
  const found = (own.get(name) as I | undefined) ?? make(provider.getMeter(DATASTORE_SCOPE));
  own.set(name, found);
  return found;
}

/** The telemetry of the procedures `datastore.*`: the shared wrapper of the packages of procedures. */
const procedures = createProcedureTelemetry<Exclude<DatastoreOutcome, "error">>({
  scope: DATASTORE_SCOPE,
  durationMetric: DATASTORE_DURATION,
  durationDescription: "The duration of each call of a procedure datastore.*. The count gives the rate, and the points with error.type give the errors.",
  buckets: DATASTORE_DURATION_BUCKETS,
  failureEvent: DATASTORE_FAILURE_EVENT,
  failureBody: (method, errorType) => `The procedure ${method} failed: ${errorType}`,
  outcomeAttribute: DATASTORE_ATTRIBUTES.outcome,
});

/** The descriptions of the histograms of the operations and of the calls to a store. */
const DURATIONS = {
  [DATASTORE_OPERATION_DURATION]: "The duration of each operation of an open datastore. The count gives the rate, and the outcome gives the refusals and the errors.",
  [DATASTORE_STORE_DURATION]: "The duration of each call to a store.",
} as const;

/** This function gives a histogram of durations from the global meter provider. */
const durationHistogram = (name: keyof typeof DURATIONS): Histogram =>
  instrument(name, (meter) => meter.createHistogram(name, { unit: "s", description: DURATIONS[name], advice: { explicitBucketBoundaries: [...DATASTORE_DURATION_BUCKETS] } }));

/** The report of a call: its outcome, and attributes that go only to the span. */
export type CallReport = SharedCallReport<Exclude<DatastoreOutcome, "error">>;

/** One kind of call: its span, its histogram and its log records. */
interface Watched<T> {
  readonly name: string;
  readonly kind: SpanKind;
  readonly attributes: Attributes;
  /** The attributes that only the span has. */
  readonly spanAttributes?: Attributes | undefined;
  readonly duration: keyof typeof DURATIONS;
  /** The attributes of a result: for the point and the span, and for the span only. */
  readonly done: (value: T) => { readonly point?: Attributes; readonly span?: Attributes | undefined };
  /** The outcome of an error. A call with no outcome has only `error.type`. */
  readonly outcomeOf?: (error: unknown) => "refused" | "error";
  /** The words of the log record of an error. A call inside an operation has none, because the operation gives the record. */
  readonly words?: string | undefined;
}

/** This function gives the log record of a refusal, in the active context. */
function emitRefusal(body: string, attributes: Attributes): void {
  logs.getLogger(DATASTORE_SCOPE).emit({ eventName: DATASTORE_REFUSAL_EVENT, severityNumber: SeverityNumber.WARN, severityText: "WARN", body, attributes, context: context.active() });
}

/** This function observes one call in an active span. The error goes to the caller. */
async function watched<T>(call: Watched<T>, run: () => T | Promise<T>): Promise<T> {
  const started = now();
  return trace.getTracer(DATASTORE_SCOPE).startActiveSpan(call.name, { kind: call.kind, attributes: { ...call.attributes, ...call.spanAttributes } }, async (span) => {
    let point = call.attributes;
    try {
      const value = await run();
      const { point: more, span: own } = call.done(value);
      point = { ...point, ...more };
      span.setAttributes({ ...point, ...own });
      if (point[DATASTORE_ATTRIBUTES.outcome] === "refused") emitRefusal(`${call.words} was refused`, { ...point, ...own });
      return value;
    } catch (error) {
      const type = errorTypeOf(error);
      const outcome = call.outcomeOf?.(error);
      const capability = (error as { capability?: unknown } | null | undefined)?.capability;
      const refused = outcome === "refused";
      point = { ...point, [DATASTORE_ATTRIBUTES.errorType]: type, ...(outcome === undefined ? {} : { [DATASTORE_ATTRIBUTES.outcome]: outcome }) };
      const attributes: Attributes = { ...point, ...(refused && typeof capability === "string" ? { [DATASTORE_ATTRIBUTES.capability]: capability } : {}) };
      span.setAttributes(attributes);
      if (!refused) {
        span.addEvent("exception", { "exception.type": type });
        span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      }
      if (call.words !== undefined) {
        if (refused) emitRefusal(`${call.words} was refused: ${type}`, attributes);
        else {
          procedures.failureRecord(`${call.words} failed: ${type}`, attributes);
        }
      }
      throw error;
    } finally {
      span.end();
      durationHistogram(call.duration).record((now() - started) / 1000, point);
    }
  });
}

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller. An answer with the outcome `refused` also gives a log record.
 *
 * @param method - The name of the procedure, for example `datastore.catalog.check`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export function observed<T>(method: string, run: () => T | Promise<T>, report: (value: T) => CallReport): Promise<T> {
  let answer: CallReport = { outcome: "ok" };
  return procedures.observed(
    method,
    async () => {
      const value = await run();
      answer = report(value);
      if (answer.outcome === "refused") {
        emitRefusal(`The procedure ${method} was refused`, { [DATASTORE_ATTRIBUTES.method]: method, [DATASTORE_ATTRIBUTES.outcome]: "refused", ...answer.spanAttributes });
      }
      return value;
    },
    () => answer,
  );
}

/** The options of one call to the store. */
export interface StoreCallOptions {
  /** This option is `true` for a call outside an operation. Such a call gives its own log record for an error. */
  readonly alone?: boolean;
  /** The count of the writes. */
  readonly batch?: number;
  /** The id of the table, when the call is for one table. */
  readonly table?: string | undefined;
}

/** The telemetry of one open datastore: its operations, its calls to the store, and the rows that the core reads. */
export interface DatastoreTelemetry {
  /** This function observes one operation, for example `write`. `isRefusal` tells a refusal from a failure. */
  readonly operation: <T>(name: "write" | "query" | "search" | "explain" | "change" | "check" | "path" | "definitions" | "features" | "open" | "stored-catalog" | "native-read" | "native-write" | "save-entries" | "delete-entries", run: () => Promise<T>, report: (value: T) => CallReport) => Promise<T>;
  /** This function observes one call to the store. */
  readonly store: <T>(name: string, run: () => Promise<T>, options?: StoreCallOptions) => Promise<T>;
  /** This function adds the rows that the core read. */
  readonly coreRows: (count: number) => void;
  /** This function gives the log record of a change of the catalog. */
  readonly changed: (records: number) => void;
}

/** This function makes the telemetry of one open datastore. `system` is the kind of its store. */
export function datastoreTelemetry(system: string, isRefusal: (error: unknown) => boolean): DatastoreTelemetry {
  const base: Attributes = { [DATASTORE_ATTRIBUTES.system]: system };
  return {
    operation: (name, run, report) =>
      watched(
        {
          name: `datastore.${name}`,
          kind: SpanKind.INTERNAL,
          attributes: { ...base, [DATASTORE_ATTRIBUTES.operation]: name },
          duration: DATASTORE_OPERATION_DURATION,
          done: (value) => {
            const { outcome, spanAttributes } = report(value);
            return { point: { [DATASTORE_ATTRIBUTES.outcome]: outcome }, span: spanAttributes };
          },
          outcomeOf: (error) => (isRefusal(error) ? "refused" : "error"),
          words: `The operation ${name} of the datastore`,
        },
        run,
      ),
    store: (name, run, { alone = false, batch = 0, table } = {}) =>
      watched(
        {
          name: table === undefined ? name : `${name} ${table}`,
          kind: SpanKind.CLIENT,
          attributes: { ...base, [DATASTORE_ATTRIBUTES.storeOperation]: name },
          spanAttributes: table === undefined ? undefined : { [DATASTORE_ATTRIBUTES.table]: table },
          duration: DATASTORE_STORE_DURATION,
          done: () => ({ span: batch > 1 ? { [DATASTORE_ATTRIBUTES.batchSize]: batch } : undefined }),
          words: alone ? `The call ${name} of the store` : undefined,
        },
        run,
      ),
    coreRows: (count) =>
      instrument(DATASTORE_CORE_ROWS, (meter) => meter.createCounter(DATASTORE_CORE_ROWS, { unit: "{row}", description: "The rows that the core reads from a store for its own work." })).add(count, base),
    changed: (records) =>
      logs.getLogger(DATASTORE_SCOPE).emit({
        eventName: DATASTORE_CHANGE_EVENT,
        severityNumber: SeverityNumber.INFO,
        severityText: "INFO",
        body: "The catalog of the datastore changed",
        attributes: { ...base, [DATASTORE_ATTRIBUTES.rows]: records },
        context: context.active(),
      }),
  };
}

/** The severity of each level of a line of a change watcher. */
const WATCH_SEVERITY: Readonly<Record<"debug" | "info" | "warn" | "error", SeverityNumber>> = { debug: SeverityNumber.DEBUG, info: SeverityNumber.INFO, warn: SeverityNumber.WARN, error: SeverityNumber.ERROR };

/** The facts of a line of a change watcher: the count of tries, the kind of the event and the error. */
export interface WatchFacts {
  readonly attempt?: unknown;
  readonly operationType?: unknown;
  readonly error?: unknown;
}

/**
 * This function gives the log record of a line of a change watcher, in the context of the caller. The record has the level, the count of
 * tries and the class of an error. It has no text of the watcher, because that text can name a table.
 */
export function watchLogged(system: string, level: "debug" | "info" | "warn" | "error", { attempt, operationType, error }: WatchFacts): void {
  const attributes: Attributes = { [DATASTORE_ATTRIBUTES.system]: system, "procedures.datastore.watch.level": level };
  if (typeof attempt === "number") attributes["procedures.datastore.watch.attempt"] = attempt;
  if (typeof operationType === "string") attributes["procedures.datastore.watch.operation"] = operationType;
  if (error !== undefined) attributes[DATASTORE_ATTRIBUTES.errorType] = errorTypeOf(error);
  logs.getLogger(DATASTORE_SCOPE).emit({
    eventName: DATASTORE_WATCH_EVENT,
    severityNumber: WATCH_SEVERITY[level],
    severityText: level.toUpperCase(),
    body: "The change watcher of a table logged a line.",
    attributes,
    context: context.active(),
  });
}

/**
 * This function gives the log record of an error in the feed of a store. No caller waits for the feed, so the record is the
 * only sign. It has the class of the error, not its text.
 */
export function feedFailed(system: string, error: unknown): void {
  const type = errorTypeOf(error);
  logs.getLogger(DATASTORE_SCOPE).emit({
    eventName: DATASTORE_FEED_EVENT,
    severityNumber: SeverityNumber.ERROR,
    severityText: "ERROR",
    body: `The feed of the store failed: ${type}`,
    attributes: { [DATASTORE_ATTRIBUTES.system]: system, [DATASTORE_ATTRIBUTES.errorType]: type },
    context: context.active(),
  });
}

/** This function counts one more try of a transaction of the SQL layer. `system` is the kind of the store. */
export function sqlRetried(system: string): void {
  instrument(DATASTORE_SQL_RETRIES, (meter) => meter.createCounter(DATASTORE_SQL_RETRIES, { unit: "{transaction}", description: "The transactions that the SQL layer starts again after a conflict with a different transaction." })).add(1, { [DATASTORE_ATTRIBUTES.system]: system });
}

/** The name of the counter of the messages of the live queries, by kind and side. */
export const DATASTORE_LIVE_MESSAGES = "procedures.datastore.live.messages";

/** The name of the counter of the stale rows and outs of a live query. A reader did not apply them, because it knew a later version. */
export const DATASTORE_LIVE_STALE = "procedures.datastore.live.stale";

/** The name of the counter of the new sessions that a reader of a live query opens, by reason. */
export const DATASTORE_LIVE_REOPENS = "procedures.datastore.live.reopens";

/** The name of the counter of the starts of the sessions of a saved copy, by what the server gave: `changes` or `snapshot`. */
export const DATASTORE_LIVE_OPENINGS = "procedures.datastore.live.openings";

/** The event name of the log record of a new session of a reader. */
export const DATASTORE_LIVE_REOPEN_EVENT = "procedures.datastore.live.reopen";

/** The name of the counter of the changes of a strategy that a fallback strategy makes, by the strategy that gave no message. */
export const DATASTORE_LIVE_FALLBACKS = "procedures.datastore.live.fallbacks";

/** The event name of the log record of a change of the strategy. */
export const DATASTORE_LIVE_FALLBACK_EVENT = "procedures.datastore.live.fallback";

/** The names of the attributes of the live queries. */
export const DATASTORE_LIVE_ATTRIBUTES = {
  /** The kind of a message, for example `changes`. */
  type: "procedures.datastore.live.type",
  /** The side of a count: `server` or `client`. */
  side: "procedures.datastore.live.side",
  /** The strategy of a reader, for example `long-poll`. */
  strategy: "procedures.datastore.live.strategy",
  /** The next strategy of a fallback. The value `none` tells that no strategy gave a message. */
  next: "procedures.datastore.live.strategy.next",
  /** The reason of a new session: `error`, `end` or `behind`. */
  reason: "procedures.datastore.live.reason",
  /** What a session gave to a saved copy at its start: `changes` or `snapshot`. */
  opening: "procedures.datastore.live.opening",
  /** The position of a message. Only the span has it. */
  position: "procedures.datastore.live.position",
  /** The count of the messages of a session. Only the span has it. */
  messages: "procedures.datastore.live.message.count",
} as const;

/** The side of a count of the live queries. */
export type LiveSide = "server" | "client";

/** The reason that a reader opens a new session: an error of the transport, the end of a stream, or a gap of changes. */
export type LiveReopenReason = "error" | "end" | "behind";

/** One message for the telemetry: its kind, its position and the count of its rows and outs. */
interface LiveMessageFacts {
  readonly type: string;
  readonly position?: number | undefined;
  readonly rows?: readonly unknown[] | undefined;
  readonly out?: readonly unknown[] | undefined;
}

/** This function counts one message of a live query. */
export function countLiveMessage(side: LiveSide, type: string): void {
  instrument(DATASTORE_LIVE_MESSAGES, (meter) => meter.createCounter(DATASTORE_LIVE_MESSAGES, { unit: "{message}", description: "The messages of the live queries, by kind and side." })).add(1, {
    [DATASTORE_LIVE_ATTRIBUTES.type]: type,
    [DATASTORE_LIVE_ATTRIBUTES.side]: side,
  });
}

/** This function counts the rows and outs of a live query that a reader did not apply. */
export function countLiveStale(count: number, strategy: string): void {
  if (count === 0) return;
  instrument(DATASTORE_LIVE_STALE, (meter) => meter.createCounter(DATASTORE_LIVE_STALE, { unit: "{row}", description: "The rows and outs of a live query that a reader did not apply, because it knew a later version." })).add(count, {
    [DATASTORE_LIVE_ATTRIBUTES.strategy]: strategy,
  });
}

/** This function counts the start of a session of a saved copy. A snapshot tells that the copy read each row again. */
export function countLiveOpening(strategy: string, opening: "changes" | "snapshot"): void {
  instrument(DATASTORE_LIVE_OPENINGS, (meter) => meter.createCounter(DATASTORE_LIVE_OPENINGS, { unit: "{session}", description: "The starts of the sessions of the saved copies, by what the server gave." })).add(1, {
    [DATASTORE_LIVE_ATTRIBUTES.strategy]: strategy,
    [DATASTORE_LIVE_ATTRIBUTES.opening]: opening,
  });
}

/** This function counts a new session of a reader, and gives its log record. The record has the class of the error, not its text. */
export function liveReopened(strategy: string, reason: LiveReopenReason, error?: unknown): void {
  const attributes: Attributes = { [DATASTORE_LIVE_ATTRIBUTES.strategy]: strategy, [DATASTORE_LIVE_ATTRIBUTES.reason]: reason };
  instrument(DATASTORE_LIVE_REOPENS, (meter) => meter.createCounter(DATASTORE_LIVE_REOPENS, { unit: "{session}", description: "The new sessions that a reader of a live query opens, by reason." })).add(1, attributes);
  logs.getLogger(DATASTORE_SCOPE).emit({
    eventName: DATASTORE_LIVE_REOPEN_EVENT,
    severityNumber: reason === "error" ? SeverityNumber.WARN : SeverityNumber.INFO,
    severityText: reason === "error" ? "WARN" : "INFO",
    body: `A reader of a live query opens a new session: ${reason}`,
    attributes: error === undefined ? attributes : { ...attributes, [DATASTORE_ATTRIBUTES.errorType]: errorTypeOf(error) },
    context: context.active(),
  });
}

/** This function counts a strategy that gave no message, and gives its log record. The record has the class of the error, not its text. */
export function liveFellBack(strategy: string, next: string | undefined, error: unknown): void {
  const attributes: Attributes = { [DATASTORE_LIVE_ATTRIBUTES.strategy]: strategy, [DATASTORE_LIVE_ATTRIBUTES.next]: next ?? "none", [DATASTORE_ATTRIBUTES.errorType]: errorTypeOf(error) };
  instrument(DATASTORE_LIVE_FALLBACKS, (meter) => meter.createCounter(DATASTORE_LIVE_FALLBACKS, { unit: "{session}", description: "The sessions of a live query with no message, by the strategy and the strategy after it." })).add(1, attributes);
  logs.getLogger(DATASTORE_SCOPE).emit({
    eventName: DATASTORE_LIVE_FALLBACK_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `The strategy ${strategy} of a live query gave no message. The next strategy: ${next ?? "none"}`,
    attributes,
    context: context.active(),
  });
}

/**
 * This function observes one stream session of a live query. The session is one span `datastore.live.session` of kind
 * INTERNAL, with the name of the procedure. Each message with rows is a child span `datastore.live.send`, and each message
 * is one point of `procedures.datastore.live.messages`. An error of the session goes to the caller.
 */
export async function* observedLiveSession<M extends LiveMessageFacts>(method: string, messages: AsyncIterable<M>): AsyncGenerator<M> {
  const tracer = trace.getTracer(DATASTORE_SCOPE);
  const session = tracer.startSpan("datastore.live.session", { kind: SpanKind.INTERNAL, attributes: { [DATASTORE_ATTRIBUTES.method]: method } });
  const parent = trace.setSpan(context.active(), session);
  let count = 0;
  try {
    for await (const message of messages) {
      count++;
      countLiveMessage("server", message.type);
      if (message.rows !== undefined) {
        const rows = message.rows.length + (message.out?.length ?? 0);
        tracer
          .startSpan(
            "datastore.live.send",
            {
              kind: SpanKind.INTERNAL,
              attributes: { [DATASTORE_LIVE_ATTRIBUTES.type]: message.type, [DATASTORE_ATTRIBUTES.rows]: rows, ...(message.position === undefined ? {} : { [DATASTORE_LIVE_ATTRIBUTES.position]: message.position }) },
            },
            parent,
          )
          .end();
      }
      yield message;
    }
  } catch (error) {
    const type = errorTypeOf(error);
    session.setAttributes({ [DATASTORE_ATTRIBUTES.errorType]: type });
    session.addEvent("exception", { "exception.type": type });
    session.setStatus({ code: SpanStatusCode.ERROR, message: type });
    context.with(parent, () =>
      logs.getLogger(DATASTORE_SCOPE).emit({
        eventName: DATASTORE_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `The live session ${method} failed: ${type}`,
        attributes: { [DATASTORE_ATTRIBUTES.method]: method, [DATASTORE_ATTRIBUTES.errorType]: type },
        context: context.active(),
      }),
    );
    throw error;
  } finally {
    session.setAttribute(DATASTORE_LIVE_ATTRIBUTES.messages, count);
    session.end();
  }
}
