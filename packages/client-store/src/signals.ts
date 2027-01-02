/**
 * The telemetry of the sync engine, of the tab coordinator and of the IndexedDB stores, with the API of OpenTelemetry.
 *
 * - Each push, pull and apply of a `HybridStorage` is one span and one point of `procedure.store.sync.duration`.
 * - Each transaction of an IndexedDB store is one span and one point of `db.client.operation.duration`.
 * - The counters give the conflicts, the dropped writes, the elections and the failed setups.
 * - The gauges `procedure.store.queue.depth` and `procedure.store.tab.outbox.depth` give the sum over the open storages of the page.
 * - An error is a log record with its `error.type`. No signal holds the message of an error, an id, a value or the name of a collection.
 * - The names `procedure.store.*` are names of this package: the semantic conventions have no name for a sync engine.
 * - With no SDK, the API does nothing. A browser can load this module.
 */

import { diagnostics } from "@mark1russell7/otel-ts/log";
import { createDurationHistograms, errorTypeOf, OBSERVED_DURATION_BUCKETS } from "@procedures/client/observed";
import { context, metrics, SpanKind, SpanStatusCode, trace, type Attributes, type Counter, type Meter, type MeterProvider, type Span } from "@opentelemetry/api";

/** The name of the tracer, the meter and the logger. */
const SCOPE = "@procedures/store";

const SYNC_DURATION = "procedure.store.sync.duration";
const DB_DURATION = "db.client.operation.duration";
const LEADERLESS_DURATION = "procedure.store.tab.leaderless.duration";

/** The name of the attribute with the work of a sync: `push`, `pull`, `apply`, `load`, `store` (the queue store) or `state` (the store of the sync state). */
const OPERATION = "procedure.store.sync.operation";
/** The name of the attribute with the reason of a dropped write. */
const REASON = "procedure.store.sync.reason";
/** The name of the attribute with the role of a tab. */
const ROLE = "procedure.store.tab.role";
const ERROR_TYPE = "error.type";

const log = diagnostics(SCOPE);

/** This function gives the time in milliseconds from the clock of the host. */
const now = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

const syncDuration = createDurationHistograms({
  scope: SCOPE,
  descriptions: { [SYNC_DURATION]: "The duration of each push, pull and apply of a sync." },
  // A push of a long queue can last for minutes
  buckets: [...OBSERVED_DURATION_BUCKETS, 30, 60, 300],
});
const dbDuration = createDurationHistograms({
  scope: SCOPE,
  descriptions: { [DB_DURATION]: "The duration of each transaction of an IndexedDB store." },
  buckets: OBSERVED_DURATION_BUCKETS,
});
const leaderlessDuration = createDurationHistograms({
  scope: SCOPE,
  descriptions: { [LEADERLESS_DURATION]: "The time in which a tab knew no leader, until a tab leads." },
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2.5, 5, 10, 30, 60, 300, 600],
});

/** This function keeps one value for each global meter provider, because a host registers its provider after this module loads. */
function perProvider<V>(make: (meter: Meter) => V): () => V {
  const known = new WeakMap<MeterProvider, V>();
  return () => {
    const provider = metrics.getMeterProvider();
    let value = known.get(provider);
    if (value === undefined) known.set(provider, (value = make(provider.getMeter(SCOPE))));
    return value;
  };
}

const counters = perProvider((meter) => {
  const counter = (name: string, unit: string, description: string): Counter => meter.createCounter(name, { unit, description });
  return {
    conflicts: counter("procedure.store.sync.conflicts", "{conflict}", "The conflicts between a local write and a remote write."),
    dropped: counter("procedure.store.sync.dropped", "{write}", "The local writes that the sync dropped, by reason."),
    overlaps: counter("procedure.store.sync.overlaps", "{overlap}", "The overlaps of the merges."),
    elections: counter("procedure.store.tab.elections", "{election}", "The times that a tab started to run the sync, by role."),
    failedSetups: counter("procedure.store.tab.failed_setups", "{setup}", "The setups of a sync that failed in a tab."),
    olderChanges: counter("procedure.store.tab.older_changes", "{change}", "The late changes of another tab that a newer write replaced."),
  };
});

/**
 * A gauge with the sum of a count over the open storages. Each storage has one share of it, and the last set of the
 * share is its part of the sum. Thus two storages do not write over each other.
 */
class SharedGauge {
  private total = 0;
  /** This function gives the series to the meter provider of this moment, one time for each provider. */
  readonly observe: () => unknown;

  constructor(name: string, unit: string, description: string) {
    this.observe = perProvider((meter) => {
      meter.createObservableUpDownCounter(name, { unit, description }).addCallback((result) => result.observe(this.total));
      return true;
    });
  }

  /** This method gives the function that sets the part of one storage. A closed storage sets 0. */
  share(): (count: number) => void {
    let last = 0;
    return (count) => {
      this.total += count - last;
      last = count;
      this.observe();
    };
  }
}

/** The gauge of the operations that wait in the queues of the open storages. */
export const queueDepth: SharedGauge = new SharedGauge("procedure.store.queue.depth", "{operation}", "The local writes that wait for the remote.");

/** The gauge of the batches that wait for the acknowledgement of a leader. */
export const outboxDepth: SharedGauge = new SharedGauge("procedure.store.tab.outbox.depth", "{batch}", "The batches of a tab that no leader acknowledged.");

/**
 * This function gives the two gauges to the meter provider of this moment. Each other signal calls it, because a host
 * can register its provider after the last change of a count. A queue that does not move then still has its series.
 */
function showDepths(): void {
  queueDepth.observe();
  outboxDepth.observe();
}

/** This function runs work in one span, and gives its duration to `record`. A failure sets the status ERROR and `error.type`. */
async function observed<R>(
  name: string,
  kind: SpanKind,
  attributes: Attributes,
  record: (seconds: number, attributes: Attributes) => void,
  work: (span: Span) => Promise<R>,
): Promise<R> {
  showDepths();
  const parent = context.active();
  const span = trace.getTracer(SCOPE).startSpan(name, { kind, attributes }, parent);
  const start = now();
  let point = attributes;
  try {
    return await context.with(trace.setSpan(parent, span), () => work(span));
  } catch (error) {
    const type = errorTypeOf(error);
    point = { ...attributes, [ERROR_TYPE]: type };
    span.setAttribute(ERROR_TYPE, type);
    // The status has no message: the text of an error can hold an id
    span.setStatus({ code: SpanStatusCode.ERROR });
    throw error;
  } finally {
    span.end();
    record((now() - start) / 1000, point);
  }
}

/** This function runs a push, a pull or an apply of a sync in its span. The work sets counts on the span. */
export function observeSync<R>(operation: "push" | "pull" | "apply", work: (span: Span) => Promise<R>): Promise<R> {
  return observed(`store.sync.${operation}`, SpanKind.INTERNAL, { [OPERATION]: operation }, (seconds, point) => syncDuration(SYNC_DURATION).record(seconds, point), work);
}

/** This function sets the counts of a sync on its span, for example `sent`. */
export function syncCounts(span: Span, counts: Readonly<Record<string, number>>): void {
  for (const [name, count] of Object.entries(counts)) span.setAttribute(`procedure.store.sync.${name}`, count);
}

/** This function records a failure of a sync, or of the store of its queue or its state. */
export function syncFailed(operation: string, error: unknown): void {
  const attributes = { [OPERATION]: operation, [ERROR_TYPE]: errorTypeOf(error) };
  // After a failed load the storage refuses each operation. The sync tries each other work again.
  if (operation === "load") log.error("The storage could not load its queue: it refuses each operation", undefined, attributes);
  else log.warn("The sync of a storage failed, and it tries again", attributes);
}

/** This function counts a conflict. */
export function syncConflict(): void {
  counters().conflicts.add(1);
}

/** This function records a local write that the sync dropped. */
export function syncDropped(reason: string, during: string): void {
  const attributes = { [REASON]: reason, [OPERATION]: during };
  counters().dropped.add(1, attributes);
  log.warn("The sync dropped a local write", attributes);
}

/** This function counts an overlap of a merge. */
export function syncOverlap(): void {
  counters().overlaps.add(1);
}

/** This function records that a tab starts to run the sync, as the leader or alone. */
export function tabElected(role: "leader" | "single"): void {
  counters().elections.add(1, { [ROLE]: role });
  log.info("The tab runs the sync", { [ROLE]: role });
}

/** This function counts a setup of a sync that failed in a tab. */
export function tabSetupFailed(error: unknown): void {
  counters().failedSetups.add(1, { [ERROR_TYPE]: errorTypeOf(error) });
}

/** This function records an error that the coordinator of the tabs gives to `onError`. */
export function tabError(error: unknown): void {
  showDepths();
  log.warn("The coordinator of the tabs had an error", { [ERROR_TYPE]: errorTypeOf(error) });
}

/** This function records the late changes of another tab that the tab dropped, because it has a newer write. */
export function tabDroppedOlder(count: number): void {
  if (count <= 0) return;
  counters().olderChanges.add(count);
  log.info("The tab dropped late changes of another tab: a newer write replaces them", { "procedure.store.tab.changes": count });
}

/** This function records the time in which a tab knew no leader. `role`: this tab leads, or it follows another tab. */
export function tabLeaderless(ms: number, role: "leader" | "single" | "follower"): void {
  leaderlessDuration(LEADERLESS_DURATION).record(ms / 1000, { [ROLE]: role });
}

/** This function runs one transaction of an IndexedDB store in its span. The name of the database stays out: the application gives it. */
export function observeTransaction<R>(mode: "readonly" | "readwrite", work: () => Promise<R>): Promise<R> {
  const attributes = { "db.system.name": "indexeddb", "db.operation.name": mode };
  return observed(`indexeddb ${mode}`, SpanKind.CLIENT, attributes, (seconds, point) => dbDuration(DB_DURATION).record(seconds, point), work);
}

/** This function records a failure of IndexedDB: of the open of a database, or of a transaction. */
export function databaseFailed(what: "open" | "transaction", error: unknown): void {
  log.warn(what === "open" ? "IndexedDB could not open a database" : "An IndexedDB transaction failed", { [ERROR_TYPE]: errorTypeOf(error) });
}

/** This function records that a connection to a database closed while its store is open. The next operation opens it again. */
export function databaseClosed(reason: "version-change" | "browser"): void {
  log.warn("The connection to an IndexedDB database closed: the next operation opens it again", { "procedure.store.indexeddb.reason": reason });
}
