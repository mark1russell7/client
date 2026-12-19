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

/** The name of the tracer, the meter and the logger of the procedures `datastore.*`. */
export const DATASTORE_SCOPE = "@procedures/datastore";

/** The name of the histogram of the durations of the procedures `datastore.*`. */
export const DATASTORE_DURATION = "procedures.datastore.duration";

/** The name of the histogram of the durations of the operations of an open datastore: `write`, `query` and `change`. */
export const DATASTORE_OPERATION_DURATION = "procedures.datastore.operation.duration";

/** The name of the histogram of the durations of the calls to a store. It is a name of the semantic conventions. */
export const DATASTORE_STORE_DURATION = "db.client.operation.duration";

/** The name of the counter of the rows that the core reads from a store for its own work. */
export const DATASTORE_CORE_ROWS = "procedures.datastore.core.rows";

/** The event name of the log record of a failed call. */
export const DATASTORE_FAILURE_EVENT = "procedures.datastore.failure";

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
  /** The operation of an open datastore: `write`, `query` or `change`. */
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
  /** The count of the schema documents of a move. Only the span and the log record have it, as each count of a move. */
  documents: "procedures.datastore.move.documents",
  /** The count of the tables of a move. */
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
  /** The count of the bytes of a read of a file. Only the span has it. */
  fileBytes: "procedures.datastore.file.bytes",
  /** The count of the rows or records of the result. Only the span has it. */
  rows: "procedures.datastore.rows",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const DATASTORE_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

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

/** The descriptions of the histograms. */
const DURATIONS = {
  [DATASTORE_DURATION]: "The duration of each call of a procedure datastore.*. The count gives the rate, and the points with error.type give the errors.",
  [DATASTORE_OPERATION_DURATION]: "The duration of each operation of an open datastore. The count gives the rate, and the outcome gives the refusals and the errors.",
  [DATASTORE_STORE_DURATION]: "The duration of each call to a store.",
} as const;

/** This function gives a histogram of durations from the global meter provider. */
const durationHistogram = (name: keyof typeof DURATIONS): Histogram =>
  instrument(name, (meter) => meter.createHistogram(name, { unit: "s", description: DURATIONS[name], advice: { explicitBucketBoundaries: [...DATASTORE_DURATION_BUCKETS] } }));

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error && error.name !== "" ? error.name : "_OTHER";
}

/** The report of a call: its outcome, and attributes that go only to the span. */
export interface CallReport {
  readonly outcome: Exclude<DatastoreOutcome, "error">;
  readonly spanAttributes?: Attributes;
}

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
          logs.getLogger(DATASTORE_SCOPE).emit({
            eventName: DATASTORE_FAILURE_EVENT,
            severityNumber: SeverityNumber.ERROR,
            severityText: "ERROR",
            body: `${call.words} failed: ${type}`,
            attributes,
            context: context.active(),
          });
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
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `datastore.catalog.check`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export function observed<T>(method: string, run: () => T | Promise<T>, report: (value: T) => CallReport): Promise<T> {
  return watched(
    {
      name: method,
      kind: SpanKind.INTERNAL,
      attributes: { [DATASTORE_ATTRIBUTES.method]: method },
      duration: DATASTORE_DURATION,
      done: (value) => {
        const { outcome, spanAttributes } = report(value);
        return { point: { [DATASTORE_ATTRIBUTES.outcome]: outcome }, span: spanAttributes };
      },
      outcomeOf: () => "error",
      words: `The procedure ${method}`,
    },
    run,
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
  readonly operation: <T>(name: "write" | "query" | "change", run: () => Promise<T>, report: (value: T) => CallReport) => Promise<T>;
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
