/**
 * The telemetry of the waits for a lock file, with the API of OpenTelemetry.
 *
 * - Each wait is one point of the histogram `procedure.file_lock.wait.duration`, in seconds. The attribute
 *   `procedure.file_lock.outcome` has the end of the wait: `held`, `timeout`, `abandoned` or `error`.
 * - A lock that its holder lost while its work ran is a log record of severity WARN.
 * - A wait with a pause is one span. A lock that is free gives no span, because its wait is a few file calls.
 * - The removal of the lock of another holder is a log record of severity WARN. The record has the reason and the age.
 * - A lock that its holder cannot remove at the end of its work is a log record of severity WARN too.
 * - The span and the record have the base name of the lock file. Nothing has its folder or the owner record.
 * - The names `procedure.file_lock.*` are names of this package: the semantic conventions have no name for a lock file.
 * - With no SDK, the API does nothing.
 */

import { basename } from "node:path";
import { createDurationHistograms, errorTypeOf } from "@procedures/client/observed";
import { context, logs, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";

/** The name of the tracer, the meter and the logger of the lock files */
export const FILE_LOCK_SCOPE = "@procedures/shell/lock";

/** The name of the histogram of the waits for a lock file */
export const FILE_LOCK_WAIT = "procedure.file_lock.wait.duration";

/** The event name of the log record of a removed lock of another holder */
export const FILE_LOCK_FREED_EVENT = "procedure.file_lock.freed";

/** The event name of the log record of a lock that its holder cannot remove */
export const FILE_LOCK_KEPT_EVENT = "procedure.file_lock.kept";

/** The names of the attributes of the span, the point and the record of a lock file */
export const FILE_LOCK_ATTRIBUTES = {
  /** The base name of the lock file. It is only on the span and the record. */
  name: "procedure.file_lock.name",
  /** The end of the wait */
  outcome: "procedure.file_lock.outcome",
  /** The class of the reason of a removal: `owner-stopped`, `stale` or `pid-reused`. It is only on the record. */
  reason: "procedure.file_lock.reason",
  /** The age of the removed lock, in seconds. It is only on the record. */
  age: "procedure.file_lock.age",
  /** The class of the error of a wait that failed */
  errorType: "error.type",
} as const;

/** The end of a wait: this process has the lock, the tries ended, the waiter had no more need, or a file call failed. */
export type LockWaitEnd = "held" | "timeout" | "abandoned" | "error";

/** The bucket boundaries of the histogram, in seconds: from 1 millisecond to 10 minutes */
const WAIT_BUCKETS: readonly number[] = [0.001, 0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600];

const waitHistogram = createDurationHistograms({
  scope: FILE_LOCK_SCOPE,
  descriptions: { [FILE_LOCK_WAIT]: "The duration of each wait for a lock file, by the end of the wait." },
  buckets: WAIT_BUCKETS,
});

/** This function records that this process cannot remove its own lock file now. The next try comes later. */
export function lockKept(file: string): void {
  logs.getLogger(FILE_LOCK_SCOPE).emit({
    eventName: FILE_LOCK_KEPT_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: "The holder cannot remove its lock now, and it tries again",
    attributes: { [FILE_LOCK_ATTRIBUTES.name]: basename(file) },
    context: context.active(),
  });
}

/** The event name of the log record of a holder that lost its lock while its work ran */
export const FILE_LOCK_LOST_EVENT = "procedure.file_lock.lost";

/** This function records that this process lost its lock while its work ran. Another process can do the same work now. */
export function lockLost(file: string): void {
  logs.getLogger(FILE_LOCK_SCOPE).emit({
    eventName: FILE_LOCK_LOST_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: "The holder lost its lock while its work ran",
    attributes: { [FILE_LOCK_ATTRIBUTES.name]: basename(file) },
    context: context.active(),
  });
}

/** The telemetry of one wait for a lock file */
export interface LockWaitTelemetry {
  /** This method records a pause. The first pause makes the wait a span. */
  paused(): void;
  /** This method records the removal of the lock of another holder. */
  freed(reason: string, ageMs: number): void;
  /** This method ends the wait. A second end does nothing. */
  end(end: LockWaitEnd, error?: unknown): void;
}

/** This function starts the telemetry of a wait for the lock file `file` in the active context. */
export function startLockWait(file: string): LockWaitTelemetry {
  const parent = context.active();
  const name = basename(file);
  const startTime = Date.now();
  const start = performance.now();
  let paused = false;
  let ended = false;
  return {
    paused() {
      paused = true;
    },
    freed(reason, ageMs) {
      logs.getLogger(FILE_LOCK_SCOPE).emit({
        eventName: FILE_LOCK_FREED_EVENT,
        severityNumber: SeverityNumber.WARN,
        severityText: "WARN",
        body: `The lock of another holder is removed: ${reason}`,
        attributes: { [FILE_LOCK_ATTRIBUTES.name]: name, [FILE_LOCK_ATTRIBUTES.reason]: reason, [FILE_LOCK_ATTRIBUTES.age]: Math.round(ageMs) / 1000 },
        context: parent,
      });
    },
    end(end, error) {
      if (ended) return;
      ended = true;
      const attributes: Attributes = { [FILE_LOCK_ATTRIBUTES.outcome]: end };
      if (end === "error") attributes[FILE_LOCK_ATTRIBUTES.errorType] = errorTypeOf(error);
      if (paused) {
        const span = trace
          .getTracer(FILE_LOCK_SCOPE)
          .startSpan("file_lock.wait", { kind: SpanKind.INTERNAL, startTime, attributes: { ...attributes, [FILE_LOCK_ATTRIBUTES.name]: name } }, parent);
        // The status has no message: the text of a file error holds the path
        if (end === "timeout" || end === "error") span.setStatus({ code: SpanStatusCode.ERROR });
        span.end();
      }
      waitHistogram(FILE_LOCK_WAIT).record((performance.now() - start) / 1000, attributes, parent);
    },
  };
}
